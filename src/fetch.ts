// Incremental release sync — fetch strategies:
//   - gh-releases:   GitHub Releases API (uniform; preferred when available)
//   - rss:           RSS 2.0 feed (Cursor, Cody Enterprise)
//   - raw-changelog: raw markdown CHANGELOG/HISTORY.md — dispatches on parser:
//                      • aider-history    (Aider HISTORY.md)
//                      • keep-a-changelog (generic Keep-a-Changelog format)
//   - html-scrape:   cheerio-based HTML parser (GitHub blog, VS Code updates)
//   - playwright:    headless Chromium for client-rendered pages (Windsurf)
//   - catalog:       MCP registry snapshots (Official + Smithery)

import { writeFileSync, mkdirSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type Database from 'better-sqlite3';
import { fetchRssReleases } from './fetch-rss.js';
import { fetchAiderHistory, fetchKeepAChangelog, type ChangelogParserName, type ChangelogItem } from './fetch-changelog.js';
import { fetchHtmlReleases, sanitizeScrapedHtml, type HtmlParserName, type HtmlItem } from './fetch-html.js';
import { fetchCatalog, writeCatalog, type CatalogType } from './fetch-mcp-registry.js';
import { loadProductsConfig } from './products-config.js';
import { createFetchAllController, DEFAULT_FETCH_ALL_TIMEOUT_MS, runGhApi } from './fetch-utils.js';
import { redactVendorPii } from './screen.js';

// ─── Security helpers ──────────────────────────────────────────────────────
//
// All filesystem-name inputs from external sources (GH tag names, RSS slugs,
// HTML headings, Playwright DOM ids, etc.) flow through sanitizeFilename()
// before being passed to join(). External shell inputs (gh CLI `repo` field)
// flow through assertRepoShape() and are passed as an argv array to async execFile().

const REPO_PATTERN = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const PRODUCT_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

function assertRepoShape(repo: string): void {
  if (!REPO_PATTERN.test(repo)) {
    throw new Error(
      `invalid repo: ${JSON.stringify(repo)} — expected "<org>/<repo>" with safe chars [A-Za-z0-9._-]`
    );
  }
}

function assertProductShape(product: string): void {
  if (!PRODUCT_PATTERN.test(product)) {
    throw new Error(
      `invalid product name: ${JSON.stringify(product)} — expected [a-z0-9][a-z0-9-]*`
    );
  }
}

function sanitizeFilename(s: string): string {
  const cleaned = s
    .replace(/[\/\\]/g, '-') // path separators → dash
    .replace(/^\.+/, '') // strip leading dots
    .replace(/\.\./g, '-') // strip embedded ..
    .replace(/[<>:"|?*\x00-\x1f]/g, '-') // Windows-reserved + control
    .slice(0, 100);
  // Defensive double-check: refuse to return a string that still has traversal chars.
  if (cleaned.includes('..') || cleaned.includes('/') || cleaned.includes('\\')) {
    throw new Error(`sanitizeFilename produced unsafe output: ${JSON.stringify(cleaned)}`);
  }
  return cleaned;
}

function assertSafeFilename(name: string, context: string): void {
  if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
    throw new Error(`unsafe filename in ${context}: ${JSON.stringify(name)}`);
  }
}

interface GhRelease {
  tag_name: string;
  published_at: string;
  name: string | null;
  body: string | null;
  html_url: string;
}

export interface FetchTarget {
  product: string;
  strategy: 'gh-releases' | 'rss' | 'raw-changelog' | 'html-scrape' | 'catalog' | 'playwright';
  // gh-releases
  repo?: string;
  multiPackage?: boolean;
  // rss
  rssUrl?: string;
  /** Optional filter for RSS feeds that mix multiple products (e.g. Sourcegraph carries non-Cody entries) */
  rssTitleFilter?: RegExp;
  // raw-changelog
  rawChangelogUrl?: string;
  rawChangelogParser?: ChangelogParserName;
  // html-scrape
  htmlParser?: HtmlParserName;
  // catalog
  catalogType?: CatalogType;
  catalogMaxEntries?: number;
}

// Hardcoded fallback used when products.yaml is missing (e.g. in some test
// environments that exercise this module without the full repo tree).
// Single source of truth lives in products.yaml at repo root.
const HARDCODED_FALLBACK_TARGETS: FetchTarget[] = [
  // ── Existing Anthropic GH-Releases sources ────────────────────────────────
  // FE-1: claude-code is the flagship product — wired to gh-releases because the
  // repo publishes Releases whose bodies mirror CHANGELOG.md but carry real dates.
  { product: 'claude-code', strategy: 'gh-releases', repo: 'anthropics/claude-code' },
  { product: 'claude-agent-sdk-python', strategy: 'gh-releases', repo: 'anthropics/claude-agent-sdk-python' },
  { product: 'claude-agent-sdk-typescript', strategy: 'gh-releases', repo: 'anthropics/claude-agent-sdk-typescript' },
  { product: 'anthropic-cli', strategy: 'gh-releases', repo: 'anthropics/anthropic-cli' },
  { product: 'anthropic-sdk-python', strategy: 'gh-releases', repo: 'anthropics/anthropic-sdk-python' },
  { product: 'anthropic-sdk-typescript', strategy: 'gh-releases', repo: 'anthropics/anthropic-sdk-typescript', multiPackage: true },
  { product: 'anthropic-sdk-go', strategy: 'gh-releases', repo: 'anthropics/anthropic-sdk-go' },
  { product: 'anthropic-sdk-java', strategy: 'gh-releases', repo: 'anthropics/anthropic-sdk-java' },
  { product: 'anthropic-sdk-ruby', strategy: 'gh-releases', repo: 'anthropics/anthropic-sdk-ruby' },
  { product: 'anthropic-sdk-csharp', strategy: 'gh-releases', repo: 'anthropics/anthropic-sdk-csharp', multiPackage: true },
  { product: 'anthropic-sdk-php', strategy: 'gh-releases', repo: 'anthropics/anthropic-sdk-php' },
  { product: 'claude-code-action', strategy: 'gh-releases', repo: 'anthropics/claude-code-action' },
  { product: 'claude-code-security-review', strategy: 'gh-releases', repo: 'anthropics/claude-code-security-review' },

  // ── Tier 4a additions ─────────────────────────────────────────────────────
  // MCP ecosystem SDKs (modelcontextprotocol/*)
  { product: 'mcp-python-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/python-sdk' },
  { product: 'mcp-typescript-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/typescript-sdk', multiPackage: true },
  { product: 'mcp-go-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/go-sdk' },
  { product: 'mcp-java-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/java-sdk' },
  { product: 'mcp-csharp-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/csharp-sdk' },
  { product: 'mcp-kotlin-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/kotlin-sdk' },
  { product: 'mcp-ruby-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/ruby-sdk' },
  { product: 'mcp-swift-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/swift-sdk' },
  { product: 'mcp-rust-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/rust-sdk' },
  { product: 'mcp-php-sdk', strategy: 'gh-releases', repo: 'modelcontextprotocol/php-sdk' },
  { product: 'mcp-spec', strategy: 'gh-releases', repo: 'modelcontextprotocol/modelcontextprotocol' },
  { product: 'mcp-inspector', strategy: 'gh-releases', repo: 'modelcontextprotocol/inspector' },
  { product: 'mcp-registry', strategy: 'gh-releases', repo: 'modelcontextprotocol/registry' },
  { product: 'mcp-mcpb', strategy: 'gh-releases', repo: 'modelcontextprotocol/mcpb' },
  { product: 'mcp-conformance', strategy: 'gh-releases', repo: 'modelcontextprotocol/conformance' },

  // Continue.dev (multi-platform tagged releases)
  { product: 'continue-dev', strategy: 'gh-releases', repo: 'continuedev/continue', multiPackage: true },
  { product: 'continue-cli', strategy: 'gh-releases', repo: 'continuedev/continue-cli' },

  // RSS-based feeds
  { product: 'cursor', strategy: 'rss', rssUrl: 'https://cursor.com/changelog/rss.xml' },
  { product: 'cody-enterprise', strategy: 'rss', rssUrl: 'https://sourcegraph.com/changelog/featured.rss', rssTitleFilter: /cody|sourcegraph/i },

  // Raw markdown CHANGELOG
  { product: 'aider', strategy: 'raw-changelog', rawChangelogUrl: 'https://raw.githubusercontent.com/Aider-AI/aider/main/HISTORY.md', rawChangelogParser: 'aider-history' },

  // ── Tier 3 / HTML-scraped Anthropic release notes ────────────────────────
  { product: 'claude-api', strategy: 'html-scrape', htmlParser: 'claude-api-release-notes' },
  { product: 'anthropic-apps', strategy: 'html-scrape', htmlParser: 'anthropic-apps-release-notes' },

  // ── Tier 4b additions — HTML-scraped sources ──────────────────────────────
  { product: 'github-copilot', strategy: 'html-scrape', htmlParser: 'github-copilot-blog' },
  { product: 'vscode-copilot-chat', strategy: 'html-scrape', htmlParser: 'vscode-updates' },
  { product: 'windsurf', strategy: 'html-scrape', htmlParser: 'windsurf-changelog' },
];

// Load TARGETS from products.yaml; fall back to hardcoded if YAML is unavailable.
const TARGETS: FetchTarget[] = (loadProductsConfig()?.fetchTargets as FetchTarget[]) ?? HARDCODED_FALLBACK_TARGETS;

export interface FetchStats {
  product: string;
  fetched: number;
  newSince: string;
  latest: string | null;
  errors: string[];
}

// ─── Progress & Summary types (Stage C — behavioral humanization) ──────────

/** Emitted by fetchAll for each product as it progresses through the sync loop. */
export interface FetchProgressEvent {
  type: 'start' | 'done' | 'error' | 'skip';
  product: string;
  index: number;
  total: number;
  error?: string;
}

/** Callback signature for progress reporting. The CLI wires this to stderr. */
export type OnProgress = (event: FetchProgressEvent) => void;

/** Consolidated summary returned alongside per-product stats from fetchAll. */
export interface FetchAllSummary {
  total: number;
  succeeded: number;
  failed: number;
  skipped: number;
  newChanges: number;
  errors: Array<{ product: string; error: string }>;
}

/** FetchStats array augmented with a summary property for consolidated reporting. */
export type FetchAllResult = FetchStats[] & { summary: FetchAllSummary };

export async function fetchAll(
  db: Database.Database,
  productsRoot: string,
  opts: {
    product?: string;
    sinceOverride?: string;
    timeoutMs?: number;
    signal?: AbortSignal;
    onProgress?: OnProgress;
    concurrency?: number;
  } = {}
): Promise<FetchAllResult> {
  const targets = opts.product ? TARGETS.filter((t) => t.product === opts.product) : TARGETS;
  if (targets.length === 0) {
    throw new Error(`unknown product: ${opts.product} (available: ${TARGETS.map((t) => t.product).join(', ')})`);
  }

  const total = targets.length;
  const onProgress = opts.onProgress;
  const rawConcurrency = opts.concurrency ?? 4;
  const workerCount = Math.max(1, Math.min(Math.floor(rawConcurrency) || 1, total));

  // H-2: Global timeout for the entire fetchAll run. Propagates AbortSignal to all
  // individual fetches so they bail if the parent is cancelled (timeout or SIGINT).
  const globalTimeoutMs = opts.timeoutMs ?? DEFAULT_FETCH_ALL_TIMEOUT_MS;
  const deadlineMs = Date.now() + globalTimeoutMs;
  const { controller, signal: localSignal, cleanup } = createFetchAllController(globalTimeoutMs);
  const signal = opts.signal ? AbortSignal.any([localSignal, opts.signal]) : localSignal;

  const results: FetchStats[] = new Array(total);
  let nextIdx = 0;

  const runWorker = async (): Promise<void> => {
    while (true) {
      const i = nextIdx++;
      if (i >= total) return;
      const target = targets[i];

      if (signal.aborted || Date.now() >= deadlineMs) {
        onProgress?.({ type: 'skip', product: target.product, index: i, total, error: 'global timeout exceeded' });
        results[i] = {
          product: target.product,
          fetched: 0,
          newSince: opts.sinceOverride ?? '',
          latest: null,
          errors: ['skipped: global timeout exceeded'],
        };
        continue;
      }

      onProgress?.({ type: 'start', product: target.product, index: i, total });

      const stats = await fetchOne(db, productsRoot, target, opts.sinceOverride, signal, deadlineMs);
      results[i] = stats;

      if (stats.errors.length > 0) {
        onProgress?.({ type: 'error', product: target.product, index: i, total, error: stats.errors[0] });
      } else {
        onProgress?.({ type: 'done', product: target.product, index: i, total });
      }
    }
  };

  try {
    if (workerCount === 1) {
      await runWorker();
    } else {
      await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    }
  } finally {
    // Clean up the global timeout timer
    cleanup();
    controller.abort();
  }

  // Augment the results array with a consolidated summary for CLI consumption.
  // The array is still iterable/indexable as FetchStats[], preserving backward compat.
  const augmented = results as FetchAllResult;
  augmented.summary = buildSummary(results);
  return augmented;
}

function buildSummary(results: FetchStats[]): FetchAllSummary {
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;
  let newChanges = 0;
  const errors: Array<{ product: string; error: string }> = [];

  for (const r of results) {
    const isSkipped = r.errors.some((e) => e.startsWith('skipped:'));
    const isFailed = r.errors.length > 0 && !isSkipped;

    if (isSkipped) {
      skipped++;
    } else if (isFailed) {
      failed++;
      for (const e of r.errors) {
        errors.push({ product: r.product, error: e });
      }
    } else {
      succeeded++;
    }
    newChanges += r.fetched;
  }

  return { total: results.length, succeeded, failed, skipped, newChanges, errors };
}

const DEFAULT_SINCE = '2026-01-01';
const FRONTMATTER_BLOCK_RE = /^---\r?\n([\s\S]*?)\r?\n---/;
const DISK_RELEASE_DATE_RE = /^(?:released_at|published_at):\s*"?(\d{4}-\d{2}-\d{2}(?:T[^"\r\n]+)?)"?\s*$/m;

/**
 * Scan `<productsRoot>/<product>/releases/*.md` for front-matter release dates.
 * Returns the lexicographical oldest and newest `YYYY-MM-DD` / ISO date strings
 * found on disk, or `{ oldest: null, newest: null }` when no dated files exist.
 */
export function scanDiskReleaseBounds(outDir: string): { oldest: string | null; newest: string | null } {
  if (!existsSync(outDir)) return { oldest: null, newest: null };
  let oldest: string | null = null;
  let newest: string | null = null;

  for (const entry of readdirSync(outDir)) {
    if (!entry.endsWith('.md')) continue;
    const raw = readFileSync(join(outDir, entry), 'utf-8');
    const fmMatch = raw.match(FRONTMATTER_BLOCK_RE);
    if (!fmMatch) continue;
    const dateMatch = fmMatch[1].match(DISK_RELEASE_DATE_RE);
    if (!dateMatch) continue;
    const date = dateMatch[1];
    if (!oldest || date < oldest) oldest = date;
    if (!newest || date > newest) newest = date;
  }

  return { oldest, newest };
}

/**
 * Resolve the effective `since` cursor for a fetch target.
 * File-backed strategies clamp `since` so it never exceeds `diskNewest` on disk
 * (falling back to DEFAULT_SINCE when no dated files exist on disk).
 * Catalog snapshot strategies remain marker-driven because they overwrite `CATALOG.md`.
 */
export function resolveEffectiveSince(
  strategy: FetchTarget['strategy'],
  existingMarker: string | null,
  diskNewest: string | null,
  sinceOverride?: string
): string {
  if (sinceOverride) return sinceOverride;
  if (strategy === 'catalog') return existingMarker ?? DEFAULT_SINCE;
  if (diskNewest === null) return DEFAULT_SINCE;
  return existingMarker && existingMarker < diskNewest ? existingMarker : diskNewest;
}

function resolveDiskOrDbReleaseBounds(
  db: Database.Database,
  product: string,
  outDir: string
): { oldest: string | null; newest: string | null } {
  if (!existsSync(outDir)) return { oldest: null, newest: null };
  let mdCount = 0;
  try {
    for (const entry of readdirSync(outDir)) {
      if (entry.endsWith('.md')) mdCount++;
    }
  } catch {
    return { oldest: null, newest: null };
  }
  if (mdCount === 0) return { oldest: null, newest: null };
  try {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS n, MIN(released_at) AS oldest, MAX(released_at) AS newest
         FROM releases
         WHERE product = ? AND released_at IS NOT NULL`
      )
      .get(product) as { n: number; oldest: string | null; newest: string | null } | undefined;
    if (row && row.n === mdCount && row.oldest && row.newest) {
      return { oldest: row.oldest, newest: row.newest };
    }
  } catch {
    // DB table may be absent in minimal unit tests; fall back to disk scan
  }
  return scanDiskReleaseBounds(outDir);
}

async function fetchOne(
  db: Database.Database,
  productsRoot: string,
  target: FetchTarget,
  sinceOverride?: string,
  signal?: AbortSignal,
  deadlineMs?: number
): Promise<FetchStats> {
  // F-004: validate product name shape before joining into a path. Defense-in-depth
  // against a malformed products.yaml entry or hardcoded fallback typo.
  assertProductShape(target.product);

  const existingMarker = readMarker(db, target.product);
  const outDir = resolve(productsRoot, target.product, 'releases');
  if (target.strategy !== 'catalog') {
    mkdirSync(outDir, { recursive: true });
  }
  const diskBounds = target.strategy === 'catalog'
    ? { oldest: null, newest: null }
    : resolveDiskOrDbReleaseBounds(db, target.product, outDir);
  const since = resolveEffectiveSince(target.strategy, existingMarker, diskBounds.newest, sinceOverride);
  const floorSince = sinceOverride ?? (diskBounds.oldest && diskBounds.oldest < since ? diskBounds.oldest : since);

  let stats: FetchStats;
  try {
    switch (target.strategy) {
      case 'gh-releases':
        stats = await fetchGhReleases(db, outDir, target, since, floorSince, signal, deadlineMs);
        break;
      case 'rss':
        stats = await fetchRss(db, outDir, target, since, signal);
        break;
      case 'raw-changelog':
        stats = await fetchRawChangelog(db, outDir, target, since, signal, deadlineMs);
        break;
      case 'html-scrape':
        stats = await fetchHtmlScrape(db, outDir, target, since, signal);
        break;
      case 'catalog':
        stats = await fetchCatalogStrategy(db, productsRoot, target, since, signal);
        break;
      case 'playwright':
        stats = await fetchPlaywrightStrategy(db, outDir, target, since, signal, deadlineMs);
        break;
    }
  } catch (e: any) {
    // Strategy threw before returning. Do NOT touch the marker — preserve
    // the previous last-known-good so the next attempt re-fetches the same
    // window. Surface the error in stats.errors instead.
    return {
      product: target.product,
      fetched: 0,
      newSince: since,
      latest: null,
      errors: [`fetch failed: ${e.message}`],
    };
  }

  // Centralized marker write — fires on EVERY successful fetch, including
  // ones that returned 0 dated items. Pre-v1.2.1 each strategy was responsible
  // for calling writeMarker, but did so only when it computed a non-null
  // `latest`. Strategies like raw-changelog/aider that return mostly undated
  // items therefore never updated the marker, and sync_status reported
  // "never" forever. Centralizing here also guarantees `updated_at` is
  // refreshed on every poll so callers can distinguish "stale corpus" from
  // "stale fetch attempt." Regression: test/regression/bugs.test.ts §8.21.
  const markerVersion = stats.latest ?? existingMarker ?? since;
  writeMarker(db, target.product, markerVersion, target.strategy);
  return stats;
}

// ─── Strategy: gh-releases ───────────────────────────────────────────────────

function resolveGhReleasePaths(
  outDir: string,
  target: FetchTarget,
  tagName: string
): { path: string; exists: boolean } {
  // F-002: both filename and vPath must derive from sanitized output, never from
  // a raw tag_name (which can contain `/`, `@`, `..`). The v-prefixed dual-form
  // existsSync check preserves idempotency against legacy v-prefixed files (see
  // regression test §8.10): if disk has `v1.0.29.md` we treat it as already-fetched.
  const baseName = filenameFor(target, tagName);
  const filename = sanitizeFilename(baseName);
  assertSafeFilename(filename, `gh-releases filename for tag ${JSON.stringify(tagName)}`);
  const vName = sanitizeFilename(`v${baseName}`);
  assertSafeFilename(vName, `gh-releases vName for tag ${JSON.stringify(tagName)}`);
  const path = join(outDir, `${filename}.md`);
  const vPath = join(outDir, `${vName}.md`);
  let legacyErtexExists = false;
  if (/^vertex-sdk-\d/i.test(filename)) {
    const ertexName = sanitizeFilename(filename.replace(/^vertex-sdk-/i, 'ertex-sdk-'));
    assertSafeFilename(ertexName, `gh-releases legacy ertexName for tag ${JSON.stringify(tagName)}`);
    legacyErtexExists = existsSync(join(outDir, `${ertexName}.md`));
  }
  return { path, exists: existsSync(path) || existsSync(vPath) || legacyErtexExists };
}

async function fetchGhReleases(
  db: Database.Database,
  outDir: string,
  target: FetchTarget,
  since: string,
  floorSince: string = since,
  signal?: AbortSignal,
  deadlineMs?: number
): Promise<FetchStats> {
  if (!target.repo) throw new Error(`${target.product}: gh-releases strategy requires repo`);

  const releases = await ghReleases(
    target.repo,
    since,
    floorSince,
    (tag) => resolveGhReleasePaths(outDir, target, tag).exists,
    { signal, deadlineMs }
  );
  let latest: string | null = null;
  let fetched = 0;
  const errors: string[] = [];

  for (const r of releases) {
    try {
      const { path, exists } = resolveGhReleasePaths(outDir, target, r.tag_name);
      if (exists) {
        if (!latest || r.published_at > latest) latest = r.published_at;
        continue;
      }
      writeFileSync(path, renderGhRelease(target.product, r), 'utf-8');
      fetched++;
      if (!latest || r.published_at > latest) latest = r.published_at;
    } catch (e: any) {
      errors.push(`${r.tag_name}: ${e.message}`);
    }
  }

  // Marker write is centralized in fetchOne (v1.2.1) — strategies just return stats.
  return { product: target.product, fetched, newSince: since, latest, errors };
}

async function ghReleases(
  repo: string,
  sinceIso: string,
  floorSince: string = sinceIso,
  isSavedOnDisk: (tag: string) => boolean = () => false,
  opts: { signal?: AbortSignal; deadlineMs?: number } = {}
): Promise<GhRelease[]> {
  // F-001: validate repo shape before passing to a subprocess. Belt-and-suspenders:
  // assertRepoShape() guards against command injection even though execFile's
  // argv path already prevents shell parsing of `repo`.
  assertRepoShape(repo);

  // F-007: paginate past the GitHub default 100/page cap. Repos with >100 releases
  // (continue-dev, anthropic-sdk-typescript with multi-package tagging, etc.) need
  // multiple pages. Hard ceiling at 50 pages = 5,000 releases as a sanity cap.
  //
  // FE-3 + Item 6: short-circuit pagination only when the current page had NO missing
  // in-window releases and the last release is older than `floorSince` (or older than
  // `sinceIso` and already saved on disk).
  const all: GhRelease[] = [];
  const MAX_PAGES = 50;
  for (let page = 1; page <= MAX_PAGES; page++) {
    let out: string;
    try {
      out = await runGhApi(['api', `repos/${repo}/releases?per_page=100&page=${page}`], opts);
    } catch (e: any) {
      // 404 (repo missing/private) or rate limit — surface as empty result, not crash.
      // First-page 404 = repo unreachable; later-page 404 should not normally happen,
      // but if it does we stop pagination and return what we have.
      const stderr = (e.stderr ?? '').toString();
      if (stderr.includes('404')) return page === 1 ? [] : filterAndShape(all, sinceIso, floorSince, isSavedOnDisk);
      // Enrich rate-limit errors with GITHUB_TOKEN guidance
      if (stderr.includes('403') || stderr.includes('429') || stderr.includes('rate limit')) {
        throw new Error(
          `GitHub API rate limit hit for ${repo}. ` +
          'Set GITHUB_TOKEN env var for 5000 req/hr (vs 60 unauthenticated). ' +
          `Original error: ${e.message}`
        );
      }
      throw e;
    }

    let batch: GhRelease[];
    try {
      batch = JSON.parse(out) as GhRelease[];
    } catch {
      // Malformed JSON on first page = bail entirely; later pages = stop pagination.
      return page === 1 ? [] : filterAndShape(all, sinceIso, floorSince, isSavedOnDisk);
    }
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);

    if (batch.length === 100) {
      const last = batch[batch.length - 1];
      const pageHadMissingInWindow = batch.some(
        (r) => Boolean(r.published_at) && r.published_at > floorSince && !isSavedOnDisk(r.tag_name)
      );
      const stopPastFloor = Boolean(last?.published_at && last.published_at <= floorSince);
      const stopSavedWindow =
        !pageHadMissingInWindow &&
        Boolean(last?.published_at && last.published_at <= sinceIso && isSavedOnDisk(last.tag_name));
      if (stopPastFloor || stopSavedWindow) {
        break;
      }
    }

    if (batch.length < 100) break; // last page (partial)
  }

  return filterAndShape(all, sinceIso, floorSince, isSavedOnDisk);
}

/**
 * Filter releases newer than sinceIso (or newer than floorSince when missing on disk)
 * and project to the minimal shape downstream consumers expect.
 */
function filterAndShape(
  all: GhRelease[],
  sinceIso: string,
  floorSince: string = sinceIso,
  isSavedOnDisk: (tag: string) => boolean = () => false
): GhRelease[] {
  return all
    .filter(
      (r) =>
        Boolean(r.published_at) &&
        (r.published_at > sinceIso || (r.published_at > floorSince && !isSavedOnDisk(r.tag_name)))
    )
    .map((r) => ({
      tag_name: r.tag_name,
      published_at: r.published_at,
      name: r.name,
      body: r.body,
      html_url: r.html_url,
    }));
}

function filenameFor(target: FetchTarget, tag: string): string {
  if (target.multiPackage) {
    // Handle multiple multi-package formats:
    //   "sdk-v0.98.0"                                → "sdk-0.98.0"                                 (Anthropic-style)
    //   "vertex-sdk-v0.17.0"                         → "vertex-sdk-0.17.0"                          (only strip v before digits)
    //   "@modelcontextprotocol/server@2.0.0-alpha.2" → "modelcontextprotocol-server-2.0.0-alpha.2"  (npm-scoped)
    //   "@continuedev/config-yaml@1.42.0"            → "continuedev-config-yaml-1.42.0"
    //   "v1.3.38-vscode"                             → "1.3.38-vscode"                              (Continue platform suffix)
    return tag
      .replace(/^@/, '')           // strip leading @ from scoped npm tags
      .replace(/\//g, '-')          // / → -
      .replace(/@/g, '-')           // @ between name and version → -
      .replace(/-v(\d)/g, '-$1')   // strip v before any version digit
      .replace(/^v(?=\d)/, '');    // strip leading v only before a version digit
  }
  return tag.replace(/^v(?=\d)/, '');
}

/**
 * F-006: escape a value before inlining into a `key: "..."` YAML frontmatter slot.
 * Strips control chars, escapes backslashes, then escapes embedded double quotes.
 * Prevents body content with stray `"` or `\` characters from breaking the
 * frontmatter parse and from sneaking extra keys into the YAML block.
 */
function yamlQuote(s: string | null | undefined): string {
  if (s == null) return '';
  return s
    .replace(/[\x00-\x1f]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

export function renderGhRelease(product: string, r: GhRelease): string {
  const version = (r.tag_name ?? '').replace(/^v(?=\d)/, '');
  const bodyText = r.body != null ? redactVendorPii(r.body).text : '(no body)';
  return [
    '---',
    `product: ${product}`,
    `version: "${yamlQuote(version)}"`,
    `released_at: "${r.published_at.split('T')[0]}"`,
    `source_url: "${yamlQuote(r.html_url)}"`,
    `fetched_at: "${new Date().toISOString().split('T')[0]}"`,
    '---',
    '',
    `# ${product} ${r.tag_name}`,
    '',
    bodyText,
    '',
  ].join('\n');
}

// ─── Strategy: rss ──────────────────────────────────────────────────────────

async function fetchRss(
  db: Database.Database,
  outDir: string,
  target: FetchTarget,
  since: string,
  signal?: AbortSignal
): Promise<FetchStats> {
  if (!target.rssUrl) throw new Error(`${target.product}: rss strategy requires rssUrl`);

  const items = await fetchRssReleases(target.rssUrl, since, target.rssTitleFilter, signal);
  let latest: string | null = null;
  let fetched = 0;
  const errors: string[] = [];

  for (const item of items) {
    try {
      // F-003: sanitize item.slug before joining into the filesystem path.
      const safeSlug = sanitizeFilename(item.slug);
      assertSafeFilename(safeSlug, `rss slug for ${JSON.stringify(item.slug)}`);
      const path = join(outDir, `${safeSlug}.md`);
      if (existsSync(path)) {
        if (!latest || item.pubDate > latest) latest = item.pubDate;
        continue;
      }
      // F-006: escape every untrusted string before inlining into a YAML quoted scalar.
      const safeTitle = redactVendorPii(item.title ?? '').text;
      const cleanBody = item.body ? redactVendorPii(sanitizeScrapedHtml(item.body)).text : '(no body)';
      const body = [
        '---',
        `product: ${target.product}`,
        `version: "${yamlQuote(safeSlug)}"`,
        `released_at: "${item.pubDate.split('T')[0]}"`,
        `source_url: "${yamlQuote(item.link)}"`,
        `fetched_at: "${new Date().toISOString().split('T')[0]}"`,
        `title: "${yamlQuote(safeTitle)}"`,
        '---',
        '',
        `# ${target.product} — ${safeTitle || safeSlug}`,
        '',
        cleanBody,
        '',
      ].join('\n');
      writeFileSync(path, body, 'utf-8');
      fetched++;
      if (!latest || item.pubDate > latest) latest = item.pubDate;
    } catch (e: any) {
      errors.push(`${item.slug}: ${e.message}`);
    }
  }

  // Marker write is centralized in fetchOne (v1.2.1).
  return { product: target.product, fetched, newSince: since, latest, errors };
}

// ─── Strategy: raw-changelog ────────────────────────────────────────────────

async function fetchRawChangelog(
  db: Database.Database,
  outDir: string,
  target: FetchTarget,
  since: string,
  signal?: AbortSignal,
  deadlineMs?: number
): Promise<FetchStats> {
  if (!target.rawChangelogUrl) throw new Error(`${target.product}: raw-changelog requires url`);

  // FE-2: dispatch on parser field instead of hardcoding aider-history. Each
  // parser implementation lives in fetch-changelog.ts; this switch is the only
  // place that grows when a new format is added.
  let items: ChangelogItem[];
  switch (target.rawChangelogParser) {
    case 'aider-history':
      items = await fetchAiderHistory(target.rawChangelogUrl, since, signal, deadlineMs);
      break;
    case 'keep-a-changelog':
      items = await fetchKeepAChangelog(target.rawChangelogUrl, since, signal);
      break;
    default:
      throw new Error(`${target.product}: unsupported parser ${target.rawChangelogParser}`);
  }
  let latest: string | null = null;
  let fetched = 0;
  const errors: string[] = [];

  for (const item of items) {
    try {
      // F-003: sanitize item.version before joining into the filesystem path.
      const safeVersion = sanitizeFilename(item.version);
      assertSafeFilename(safeVersion, `raw-changelog version for ${JSON.stringify(item.version)}`);
      const path = join(outDir, `${safeVersion}.md`);
      if (existsSync(path)) {
        if (item.releasedAt && (!latest || item.releasedAt > latest)) latest = item.releasedAt;
        continue;
      }
      const body = [
        '---',
        `product: ${target.product}`,
        `version: "${yamlQuote(safeVersion)}"`,
        `released_at: ${item.releasedAt ? `"${yamlQuote(item.releasedAt)}"` : 'null'}`,
        `source_url: "${yamlQuote(target.rawChangelogUrl ?? '')}"`,
        `fetched_at: "${new Date().toISOString().split('T')[0]}"`,
        '---',
        '',
        `# ${target.product} v${item.version}`,
        '',
        redactVendorPii(item.body).text,
        '',
      ].join('\n');
      writeFileSync(path, body, 'utf-8');
      fetched++;
      if (item.releasedAt && (!latest || item.releasedAt > latest)) latest = item.releasedAt;
    } catch (e: any) {
      errors.push(`${item.version}: ${e.message}`);
    }
  }

  // Marker write is centralized in fetchOne (v1.2.1) — critical for raw-changelog
  // parsers like aider-history whose items frequently have releasedAt=null (the
  // GH-API date map only catches versions whose tag matches exactly), so this
  // path historically never wrote a marker and re-pulled the entire HISTORY.md
  // on every sync.
  return { product: target.product, fetched, newSince: since, latest, errors };
}

// ─── Strategy: html-scrape ──────────────────────────────────────────────────

const DISK_SOURCE_URL_RE = /^source_url:\s*"?([^"\r\n]+)"?\s*$/m;

interface DiskReleaseIndex {
  dates: Set<string>;
  anchoredSourceUrls: Set<string>;
}

function collectDiskReleaseIndex(outDir: string): DiskReleaseIndex {
  const dates = new Set<string>();
  const anchoredSourceUrls = new Set<string>();
  if (!existsSync(outDir)) return { dates, anchoredSourceUrls };
  for (const entry of readdirSync(outDir)) {
    if (!entry.endsWith('.md')) continue;
    const prefix = entry.match(/^(\d{4}-\d{2}-\d{2})(?:-.+)?\.md$/);
    if (prefix) dates.add(prefix[1]);
    const raw = readFileSync(join(outDir, entry), 'utf-8');
    const fm = raw.match(FRONTMATTER_BLOCK_RE);
    if (fm) {
      const m = fm[1].match(DISK_RELEASE_DATE_RE);
      if (m) dates.add(m[1].slice(0, 10));
      const src = fm[1].match(DISK_SOURCE_URL_RE);
      if (src && src[1].includes('#')) {
        anchoredSourceUrls.add(src[1].trim());
      }
    }
  }
  return { dates, anchoredSourceUrls };
}

async function fetchHtmlScrape(
  db: Database.Database,
  outDir: string,
  target: FetchTarget,
  since: string,
  signal?: AbortSignal
): Promise<FetchStats> {
  if (!target.htmlParser) throw new Error(`${target.product}: html-scrape requires htmlParser`);

  const items = await fetchHtmlReleases(target.htmlParser, since, signal);
  const isAnthropicReleaseNotes =
    target.htmlParser === 'anthropic-apps-release-notes' ||
    target.htmlParser === 'claude-api-release-notes';
  const diskIndex = isAnthropicReleaseNotes ? collectDiskReleaseIndex(outDir) : null;
  let latest: string | null = null;
  let fetched = 0;
  const errors: string[] = [];

  for (const item of items) {
    try {
      // F-003: sanitize item.slug before joining into the filesystem path.
      const safeSlug = sanitizeFilename(item.slug);
      assertSafeFilename(safeSlug, `html-scrape slug for ${JSON.stringify(item.slug)}`);
      const path = join(outDir, `${safeSlug}.md`);
      const pubDay = item.pubDate.split('T')[0];
      // Only match by calendar date when the scraped slug is a bare YYYY-MM-DD
      // (single entry on that day matching a hand-seeded <date>-<subproduct>.md).
      // Multi-release same-day entries carry distinct slugs/anchors and must not
      // be suppressed by another release from the same calendar day.
      const matchedByBareDate = Boolean(
        diskIndex && safeSlug === pubDay && diskIndex.dates.has(pubDay)
      );
      const matchedByAnchor = Boolean(
        diskIndex && item.link.includes('#') && diskIndex.anchoredSourceUrls.has(item.link)
      );
      if (existsSync(path) || matchedByBareDate || matchedByAnchor) {
        if (!latest || item.pubDate > latest) latest = item.pubDate;
        continue;
      }
      const safeTitle = redactVendorPii(item.title ?? '').text;
      const cleanBody = item.body ? redactVendorPii(sanitizeScrapedHtml(item.body)).text : '(no body)';
      const body = [
        '---',
        `product: ${target.product}`,
        `version: "${yamlQuote(safeSlug)}"`,
        `released_at: "${pubDay}"`,
        `source_url: "${yamlQuote(item.link)}"`,
        `fetched_at: "${new Date().toISOString().split('T')[0]}"`,
        `title: "${yamlQuote(safeTitle)}"`,
        '---',
        '',
        `# ${target.product} — ${safeTitle || safeSlug}`,
        '',
        cleanBody,
        '',
      ].join('\n');
      writeFileSync(path, body, 'utf-8');
      fetched++;
      if (!latest || item.pubDate > latest) latest = item.pubDate;
    } catch (e: any) {
      errors.push(`${item.slug}: ${e.message}`);
    }
  }

  // Marker write is centralized in fetchOne (v1.2.1).
  return { product: target.product, fetched, newSince: since, latest, errors };
}

// ─── Strategy: playwright (CSR fetcher) ────────────────────────────────────

async function fetchPlaywrightStrategy(
  db: Database.Database,
  outDir: string,
  target: FetchTarget,
  since: string,
  signal?: AbortSignal,
  deadlineMs?: number
): Promise<FetchStats> {
  if (signal?.aborted) {
    throw new Error(
      `playwright fetch aborted: ${(signal.reason as any)?.message ?? 'global timeout exceeded'}`
    );
  }
  const remainingMs = deadlineMs !== undefined ? deadlineMs - Date.now() : undefined;
  if (remainingMs !== undefined && remainingMs <= 0) {
    throw new Error('playwright fetch timed out: global timeout exceeded');
  }

  // Lazy-load to keep playwright OPTIONAL — the import resolves only when this strategy fires
  const { fetchWindsurfWithPlaywright } = await import('./fetch-playwright.js');

  const playwrightOpts: { timeoutMs?: number; signal?: AbortSignal } = {};
  if (remainingMs !== undefined) {
    playwrightOpts.timeoutMs = Math.max(1, Math.min(30_000, remainingMs));
  }
  if (signal) {
    playwrightOpts.signal = signal;
  }

  const items: HtmlItem[] = await fetchWindsurfWithPlaywright(since, playwrightOpts);
  let latest: string | null = null;
  let fetched = 0;
  const errors: string[] = [];

  for (const item of items) {
    try {
      // F-003: sanitize item.slug (sourced from Playwright DOM ids) before joining.
      const safeSlug = sanitizeFilename(item.slug);
      assertSafeFilename(safeSlug, `playwright slug for ${JSON.stringify(item.slug)}`);
      const path = join(outDir, `${safeSlug}.md`);
      if (existsSync(path)) {
        if (!latest || item.pubDate > latest) latest = item.pubDate;
        continue;
      }
      const safeTitle = redactVendorPii(item.title ?? '').text;
      const cleanBody = item.body ? redactVendorPii(sanitizeScrapedHtml(item.body)).text : '(no body)';
      const body = [
        '---',
        `product: ${target.product}`,
        `version: "${yamlQuote(safeSlug)}"`,
        `released_at: "${item.pubDate.split('T')[0]}"`,
        `source_url: "${yamlQuote(item.link)}"`,
        `fetched_at: "${new Date().toISOString().split('T')[0]}"`,
        `title: "${yamlQuote(safeTitle)}"`,
        '---',
        '',
        `# ${target.product} — ${safeTitle || safeSlug}`,
        '',
        cleanBody,
        '',
      ].join('\n');
      writeFileSync(path, body, 'utf-8');
      fetched++;
      if (!latest || item.pubDate > latest) latest = item.pubDate;
    } catch (e: any) {
      errors.push(`${item.slug}: ${e.message}`);
    }
  }

  // Marker write is centralized in fetchOne (v1.2.1).
  return { product: target.product, fetched, newSince: since, latest, errors };
}

// ─── Strategy: catalog (MCP registries) ────────────────────────────────────

async function fetchCatalogStrategy(
  db: Database.Database,
  productsRoot: string,
  target: FetchTarget,
  since: string,
  signal?: AbortSignal
): Promise<FetchStats> {
  if (!target.catalogType) throw new Error(`${target.product}: catalog requires catalogType`);

  const entries = await fetchCatalog(target.catalogType, { maxEntries: target.catalogMaxEntries, signal });
  const productDir = resolve(productsRoot, target.product);
  writeCatalog(productDir, target.product, entries);

  // Catalog snapshots: marker is the date of this sync, not a release timestamp.
  // fetchOne (v1.2.1) writes the marker using stats.latest, so we set it here.
  const nowIso = new Date().toISOString();
  return {
    product: target.product,
    fetched: entries.length,
    newSince: since,
    latest: nowIso,
    errors: [],
  };
}

// ─── Markers ────────────────────────────────────────────────────────────────

function readMarker(db: Database.Database, product: string): string | null {
  const row = db
    .prepare(`SELECT version FROM markers WHERE product = ? AND name = 'last_fetched_release_at'`)
    .get(product) as { version: string } | undefined;
  return row?.version ?? null;
}

function writeMarker(
  db: Database.Database,
  product: string,
  isoTimestamp: string,
  // F-005: pass the actual fetch_strategy through instead of hardcoding 'gh-releases'.
  // Optional so existing callers without a strategy (e.g. legacy paths) still compile;
  // when omitted, we fall back to 'gh-releases' to preserve prior behavior.
  fetchStrategy: string = 'gh-releases'
): void {
  // F-004 + F-005: validate inputs at the boundary so an injected products.yaml row
  // cannot taint the lazy-insert path. (Strategy is bounded by the union type in
  // FetchTarget — runtime check kept lightweight.)
  assertProductShape(product);

  // markers.product is FK → products.name; lazy-insert the product row so first-fetch
  // can run before any `hk ingest`. ingest's INSERT OR REPLACE on products will fill in
  // proper metadata later.
  db.prepare(`
    INSERT OR IGNORE INTO products (name, display_name, source_tier, source_url, fetch_strategy, notes)
    VALUES (?, ?, 1, '', ?, NULL)
  `).run(product, product, fetchStrategy);

  db.prepare(`
    INSERT INTO markers (product, name, version, updated_at)
    VALUES (?, 'last_fetched_release_at', ?, ?)
    ON CONFLICT(product, name) DO UPDATE SET version = excluded.version, updated_at = excluded.updated_at
  `).run(product, isoTimestamp, new Date().toISOString());
}

export function listFetchTargets(): readonly FetchTarget[] {
  return TARGETS;
}

export function seedMarkersFromDb(db: Database.Database): Array<{ product: string; seededTo: string | null }> {
  const rows = db
    .prepare(
      `SELECT product, MAX(released_at) AS max_date FROM releases WHERE released_at IS NOT NULL GROUP BY product`
    )
    .all() as Array<{ product: string; max_date: string }>;
  const out: Array<{ product: string; seededTo: string | null }> = [];
  for (const t of TARGETS) {
    const r = rows.find((x) => x.product === t.product);
    if (r?.max_date) {
      const iso = r.max_date.includes('T') ? r.max_date : `${r.max_date}T23:59:59Z`;
      writeMarker(db, t.product, iso, t.strategy);
      out.push({ product: t.product, seededTo: iso });
    } else {
      out.push({ product: t.product, seededTo: null });
    }
  }
  return out;
}
