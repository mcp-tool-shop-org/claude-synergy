// HTML scrape fetchers for Tier 3 / Tier 4b products that publish changelogs as HTML.
// Each target picks an `htmlParser` and gets a dedicated parser function below.

import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';
import { AppError } from './errors.js';
import { fetchWithRetry } from './fetch-utils.js';

export interface HtmlItem {
  slug: string;
  title: string;
  pubDate: string; // ISO 8601
  link: string;
  body: string; // HTML or markdown
}

const UA = { 'user-agent': 'claude-synergy/0.1.0' };

// ─── github-copilot-blog ────────────────────────────────────────────────────
// Source: https://github.blog/changelog/label/copilot/
// Listing page links to /changelog/YYYY-MM-DD-slug/ permalinks.

export async function fetchGithubCopilotBlog(sinceIso: string, signal?: AbortSignal): Promise<HtmlItem[]> {
  const baseUrl = 'https://github.blog/changelog/label/copilot/';

  // Listing pages — fetch up to 3 (covers ~60-90 entries; plenty for daily sync)
  const entryUrls = new Set<string>();
  for (let page = 1; page <= 3; page++) {
    const url = page === 1 ? baseUrl : `${baseUrl}page/${page}/`;
    let html: string;
    try {
      const res = await fetchWithRetry(url, { headers: UA, signal });
      if (!res.ok) {
        if (page === 1) {
          throw new Error(`GitHub Copilot changelog returned HTTP ${res.status}`);
        }
        break;
      }
      html = await res.text();
    } catch (e) {
      if (page === 1) throw e;
      break;
    }

    const $ = cheerio.load(html);
    let pageLinks = 0;
    $('a[href*="/changelog/"]').each((_, el) => {
      const href = $(el).attr('href');
      if (!href) return;
      // Match /changelog/YYYY-MM-DD-... permalinks
      const m = href.match(/^(?:https:\/\/github\.blog)?(\/changelog\/20\d{2}-\d{2}-\d{2}-[^/?#]+\/?)$/);
      if (m) {
        pageLinks++;
        entryUrls.add(`https://github.blog${m[1].startsWith('/') ? m[1] : '/' + m[1]}`);
      }
    });

    if (page === 1 && pageLinks === 0) {
      throw new AppError({
        code: 'HTML_LAYOUT_CHANGED',
        message: `no changelog entry links found on page 1 at ${baseUrl}`,
        hint: 'Inspect the GitHub Copilot changelog listing markup and update link selectors in src/fetch-html.ts.',
      });
    }
  }

  const items: HtmlItem[] = [];
  for (const url of entryUrls) {
    const slugMatch = url.match(/\/changelog\/(20\d{2}-\d{2}-\d{2})-([^/]+)\/?$/);
    if (!slugMatch) continue;
    const dateStr = slugMatch[1];
    const pubDate = new Date(`${dateStr}T12:00:00Z`).toISOString();
    if (pubDate <= sinceIso) continue;

    try {
      const res = await fetchWithRetry(url, { headers: UA, signal });
      if (!res.ok) continue;
      const html = await res.text();
      const $ = cheerio.load(html);
      const title = ($('h1').first().text() || $('meta[property="og:title"]').attr('content') || '').trim();
      // Body is the article content; github.blog wraps in <article> or <main>
      const bodyEl = $('article').first();
      const body = (bodyEl.length ? bodyEl.html() : $('main').first().html()) ?? '';
      items.push({
        slug: `${dateStr}-${slugMatch[2]}`,
        title,
        pubDate,
        link: url,
        body: body.trim(),
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      continue;
    }
  }

  return items;
}

// ─── windsurf-changelog ─────────────────────────────────────────────────────
// Source: https://windsurf.com/changelog
// IMPORTANT: Windsurf's changelog is a Next.js client-rendered SPA — the static HTML
// from a plain fetch does NOT include entry content. Three paths:
//   1. Headless browser (Playwright) to render JS — see src/fetch-playwright.ts (v0.7+)
//   2. Mine the embedded Next.js __NEXT_DATA__ JSON if present. Best-effort below.
//   3. Return [] gracefully with a clear log message.
//
// This parser tries (2), and on failure logs a hint pointing at the playwright path.

export async function fetchWindsurfChangelog(sinceIso: string, signal?: AbortSignal): Promise<HtmlItem[]> {
  const url = 'https://windsurf.com/changelog';
  const res = await fetchWithRetry(url, { headers: UA, signal });
  if (!res.ok) throw new Error(`Windsurf ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  // Try to find __NEXT_DATA__ script with build-time props
  const nextDataScript = $('script#__NEXT_DATA__').html();
  if (!nextDataScript) {
    // No SSR data — Windsurf is fully CSR. Log and return empty.
    // Use `hk fetch --product windsurf --playwright` (or the playwright strategy in products.yaml) for full coverage.
    console.error('[fetch-html] windsurf: __NEXT_DATA__ not found; changelog is client-rendered. Use the playwright strategy (src/fetch-playwright.ts) for full coverage. 0 entries.');
    return [];
  }

  let data: unknown;
  try {
    data = JSON.parse(nextDataScript);
  } catch (e: any) {
    throw new AppError({
      code: 'HTML_LAYOUT_CHANGED',
      message: `windsurf __NEXT_DATA__ parse failed at ${url}: ${e.message}`,
      hint: 'Inspect Windsurf changelog page markup or use the playwright strategy in products.yaml.',
    });
  }

  // Recursively walk to find an array of changelog entries.
  // Common shapes: data.props.pageProps.entries[] or data.props.pageProps.changelog[]
  const entries = findChangelogEntries(data);
  if (!entries || entries.length === 0) {
    throw new AppError({
      code: 'HTML_LAYOUT_CHANGED',
      message: `windsurf __NEXT_DATA__ present at ${url} but contained no entry array`,
      hint: 'Inspect Windsurf __NEXT_DATA__ schema in src/fetch-html.ts or switch to playwright.',
    });
  }

  const items: HtmlItem[] = [];
  for (const e of entries) {
    const title = (e.title ?? e.heading ?? e.name ?? '').toString().trim();
    const dateRaw = (e.date ?? e.publishedAt ?? e.published_at ?? '').toString();
    if (!title || !dateRaw) continue;
    const d = new Date(dateRaw);
    if (Number.isNaN(d.getTime())) continue;
    const pubDate = d.toISOString();
    if (pubDate <= sinceIso) continue;

    const body = (e.body ?? e.content ?? e.description ?? '').toString();
    const titleSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    const slug = `${pubDate.split('T')[0]}-${titleSlug || 'entry'}`;
    items.push({ slug, title, pubDate, link: `${url}#${titleSlug}`, body });
  }
  return items;
}

function findChangelogEntries(obj: unknown, depth = 0): any[] | null {
  if (depth > 8 || !obj || typeof obj !== 'object') return null;
  // Heuristic: an array of objects with `title` AND (`date` or `publishedAt`) is likely entries.
  if (Array.isArray(obj)) {
    if (
      obj.length > 0 &&
      typeof obj[0] === 'object' &&
      obj[0] !== null &&
      (typeof (obj[0] as any).title === 'string' || typeof (obj[0] as any).heading === 'string') &&
      (typeof (obj[0] as any).date === 'string' ||
        typeof (obj[0] as any).publishedAt === 'string' ||
        typeof (obj[0] as any).published_at === 'string')
    ) {
      return obj as any[];
    }
    return null;
  }
  for (const v of Object.values(obj as Record<string, unknown>)) {
    const found = findChangelogEntries(v, depth + 1);
    if (found) return found;
  }
  return null;
}

// ─── vscode-updates ─────────────────────────────────────────────────────────
// Source: https://code.visualstudio.com/updates/v1_NNN (monthly pages)
// VS Code H1 is just "Visual Studio Code 1.115" — no date — so we map version→month.
// Cadence: v1_X ships roughly one minor version per month. v1_100 = April 2025,
// v1_110 = Feb 2026, v1_121 = Jan 2027, etc. Computing the month linearly from
// v1_100 avoids any hardcoded year-end ceiling.

const VSCODE_BASE_MINOR = 100;
const VSCODE_BASE_MONTH_INDEX = 2025 * 12 + 3; // April 2025 (0-indexed month)
const VSCODE_MIN_MAX_MINOR = 120; // Always probe at least through Dec 2026
const VSCODE_LOOKAHEAD_MONTHS = 2; // Cover early/Insiders monthly pages

/** Map a VS Code minor version (>= 100) to its approximate `[year, monthIdx]` (0-indexed). */
export function vscodeVersionToMonth(minor: number): [number, number] {
  const totalMonths = VSCODE_BASE_MONTH_INDEX + (minor - VSCODE_BASE_MINOR);
  const year = Math.floor(totalMonths / 12);
  const monthIdx = ((totalMonths % 12) + 12) % 12;
  return [year, monthIdx];
}

/**
 * Compute the highest VS Code minor version to probe for the given clock so
 * monthly updates continue seamlessly into 2027+ without a hardcoded table cap.
 */
export function resolveVscodeMaxMinor(now?: Date): number {
  let effectiveNow = now;
  if (!effectiveNow) {
    const envNow = process.env.CLAUDE_SYNERGY_NOW?.trim();
    if (envNow) {
      const parsed = Date.parse(envNow);
      if (!Number.isNaN(parsed)) effectiveNow = new Date(parsed);
    }
  }
  const dt = effectiveNow ?? new Date();
  const currentMonthIdx = dt.getUTCFullYear() * 12 + dt.getUTCMonth();
  const expectedMinor = VSCODE_BASE_MINOR + (currentMonthIdx - VSCODE_BASE_MONTH_INDEX);
  return Math.max(VSCODE_MIN_MAX_MINOR, expectedMinor + VSCODE_LOOKAHEAD_MONTHS);
}

/**
 * F-008: extract the actual Release-date from the VS Code updates page HTML.
 * The monthly page always carries a line like `<em>Release date: March 25, 2026</em>`
 * (verified across v1_109 → v1_113 in the on-disk corpus). Returns ISO date or null.
 * Also tries a `<time datetime="...">` tag and a generic "Welcome to the ... release"
 * paragraph as secondary signals before giving up.
 */
function parseVscodeReleaseDate(html: string, $: cheerio.CheerioAPI): string | null {
  // Primary signal: `<em>Release date: <Month> <Day>, <Year></em>`
  const releaseDateMatch = html.match(
    /Release\s+date[:\s]*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},\s*\d{4})/i
  );
  if (releaseDateMatch) {
    const d = new Date(releaseDateMatch[1]);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  // Secondary signal: `<time datetime="2026-03-25">` style
  const timeEl = $('time[datetime]').first();
  if (timeEl.length) {
    const iso = timeEl.attr('datetime');
    if (iso) {
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }

  // Tertiary signal: "Welcome to the <Month> <Year> release"
  const welcomeMatch = html.match(
    /Welcome to the\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})/i
  );
  if (welcomeMatch) {
    // No day → use mid-month; this is still better than the version→month table fallback
    // because at least the month is read from the page itself.
    const d = new Date(`${welcomeMatch[1]} 15`);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  return null;
}

export async function fetchVscodeUpdates(
  sinceIso: string,
  signal?: AbortSignal,
  opts: { now?: Date } = {}
): Promise<HtmlItem[]> {
  const items: HtmlItem[] = [];
  const maxMinor = resolveVscodeMaxMinor(opts.now);
  for (let v = VSCODE_BASE_MINOR; v <= maxMinor; v++) {
    if (signal?.aborted) {
      throw new Error(`fetch aborted: ${(signal.reason as any)?.message ?? 'signal aborted'}`);
    }
    const [year, monthIdx] = vscodeVersionToMonth(v);
    // F-008: keep the version→month formula as a FALLBACK only. Primary path reads
    // the actual `Release date:` line from the page below.
    const fallbackIsoDate = new Date(Date.UTC(year, monthIdx, 15, 12)).toISOString();

    const versionTag = `v1_${v}`;
    const url = `https://code.visualstudio.com/updates/${versionTag}`;

    // Fast-skip optimization: real release dates are within ±31 days of the mid-month
    // fallback (release moves around by a few weeks, never by a full month). If even
    // fallback+31d is still ≤ sinceIso, we can confidently skip without HTTP fetch.
    const fallbackPlus31d = new Date(Date.parse(fallbackIsoDate) + 31 * 24 * 3600 * 1000).toISOString();
    if (fallbackPlus31d <= sinceIso) continue;

    try {
      const res = await fetchWithRetry(url, { headers: UA, signal, maxRetries: 1 });
      if (res.status === 404) continue;
      if (!res.ok) continue;
      const html = await res.text();
      const $ = cheerio.load(html);

      // F-008: primary path — extract date from page content. If absent, warn + fall back.
      let isoDate = parseVscodeReleaseDate(html, $);
      if (!isoDate) {
        console.warn(
          `[fetch-html] vscode ${versionTag}: no Release-date line found; falling back to mid-month (${fallbackIsoDate.split('T')[0]})`
        );
        isoDate = fallbackIsoDate;
      }

      if (isoDate <= sinceIso) continue;

      const title = $('h1').first().text().trim() || `Visual Studio Code 1.${v}`;
      const body = ($('main').first().html() || $('article').first().html() || '').trim();

      // Skip pages with empty body (future versions that 200 but have no content)
      if (body.length < 200) continue;

      items.push({
        slug: versionTag,
        title,
        pubDate: isoDate,
        link: url,
        body,
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      continue;
    }
  }
  return items;
}

// ─── Anthropic release notes helpers (claude-api / anthropic-apps) ─────────

const MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const SAFE_URL_SCHEMES = new Set(['http', 'https', 'mailto']);

function sanitizeCheerioDom($: cheerio.CheerioAPI): void {
  $('script, style, iframe, object, embed, link, base, animate, set').remove();
  $('meta').each((_, el) => {
    const attribs = (el as any).attribs as Record<string, string> | undefined;
    if (attribs && Object.keys(attribs).some((k) => k.trim().toLowerCase() === 'http-equiv')) {
      $(el).remove();
    }
  });
  $('*').each((_, el) => {
    const attribs = (el as any).attribs as Record<string, string> | undefined;
    if (!attribs) return;
    const $el = $(el);
    for (const [name, val] of Object.entries(attribs)) {
      const trimmed = name.trim().toLowerCase();
      if (/^on[a-z]/i.test(trimmed) || trimmed === 'srcset') {
        $el.removeAttr(name);
      } else if (trimmed === 'style') {
        const rawStyle = String(val ?? '');
        const normStyle = rawStyle.replace(/[\x00-\x20]+/g, '').toLowerCase();
        if (normStyle.includes('url(') || /url\s*\(/i.test(rawStyle)) {
          $el.removeAttr(name);
        }
      } else if (/^(?:href|src|action|formaction|xlink:href)$/i.test(trimmed)) {
        const normalized = String(val ?? '').replace(/[\x00-\x20]+/g, '').toLowerCase();
        const schemeMatch = /^([a-z][a-z0-9+.-]*):/.exec(normalized);
        if (schemeMatch && !SAFE_URL_SCHEMES.has(schemeMatch[1])) {
          $el.removeAttr(name);
        }
      }
    }
  });
}

/**
 * Strip dangerous active/executable elements (`<script>`, `<style>`, `<iframe>`,
 * `<object>`, `<embed>`, `<meta http-equiv>`, `<link>`, `<base>`, SVG `<animate>`/`<set>`)
 * and attributes (`on*`, `srcset`, `style` containing `url(...)`, non-HTTP(S)/mailto URLs)
 * from scraped HTML bodies before storing them, serializing all nodes escaped.
 */
export function sanitizeScrapedHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.includes('<')) return rawHtml;
  const $ = cheerio.load(rawHtml, null, false);
  sanitizeCheerioDom($);
  return $.root()
    .contents()
    .toArray()
    .map((node) => $.html(node))
    .join('')
    .trim();
}

/**
 * Parse a date heading like "November 23, 2026", "2026-11-23", or
 * "April 17, 2026 — Claude Design" into UTC noon ISO + YYYY-MM-DD so dates
 * never shift by host timezone, plus any trailing title suffix for slug stability.
 */
function parseHeadingDateUtc(text: string): { dateStr: string; iso: string; extraTitle: string } | null {
  const clean = text.replace(/\s+/g, ' ').trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})(?:\s*(?:[-–—:]\s*|\s+)(.+))?$/.exec(clean);
  if (ymd) {
    const y = parseInt(ymd[1], 10);
    const m = parseInt(ymd[2], 10) - 1;
    const d = parseInt(ymd[3], 10);
    const dt = new Date(Date.UTC(y, m, d, 12, 0, 0));
    if (!Number.isNaN(dt.getTime())) {
      return {
        dateStr: dt.toISOString().slice(0, 10),
        iso: dt.toISOString(),
        extraTitle: (ymd[4] ?? '').trim(),
      };
    }
  }
  const mdy = /^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})(?:\s*(?:[-–—:]\s*|\s+)(.+))?$/i.exec(clean);
  if (mdy) {
    const monthIdx = MONTHS[mdy[1].toLowerCase()];
    const day = parseInt(mdy[2], 10);
    const year = parseInt(mdy[3], 10);
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      const dt = new Date(Date.UTC(year, monthIdx, day, 12, 0, 0));
      if (!Number.isNaN(dt.getTime()) && dt.getUTCMonth() === monthIdx && dt.getUTCDate() === day) {
        return {
          dateStr: dt.toISOString().slice(0, 10),
          iso: dt.toISOString(),
          extraTitle: (mdy[4] ?? '').trim(),
        };
      }
    }
  }
  return null;
}

function slugifyFragment(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function stableSectionSlug(
  parsed: { dateStr: string; extraTitle: string },
  dateCount: number,
  anchor: string | undefined,
  body: string,
  usedSlugs: Set<string>,
  $: cheerio.CheerioAPI
): string {
  let slug = parsed.dateStr;
  if (dateCount > 1 || parsed.extraTitle) {
    const firstBoldOrText = cheerio.load(body, null, false)('strong, b, h4, li, p')
      .first()
      .text()
      .replace(/\s+/g, ' ')
      .trim();
    const semanticAnchor = anchor && !/^h_[0-9a-f]+$/i.test(anchor) ? anchor : '';
    const candidatePart =
      slugifyFragment(parsed.extraTitle) ||
      slugifyFragment(semanticAnchor) ||
      slugifyFragment(firstBoldOrText) ||
      slugifyFragment(anchor ?? '');
    slug = candidatePart
      ? `${parsed.dateStr}-${candidatePart}`
      : `${parsed.dateStr}-${createHash('sha256').update(body).digest('hex').slice(0, 8)}`;
  }

  if (usedSlugs.has(slug)) {
    const shortHash = createHash('sha256').update(`${anchor ?? ''}\n${body}`).digest('hex').slice(0, 8);
    slug = `${slug}-${shortHash}`;
  }
  usedSlugs.add(slug);
  return slug;
}

/**
 * Collect sibling elements belonging to one dated `<h3>` section, handling
 * both direct sibling layouts (claude-api docs-prose) and wrapped block
 * layouts (Intercom Help Center `div.intercom-interblocks-subheading3 > h3`).
 */
function collectSectionNodes($: cheerio.CheerioAPI, h3El: any): any[] {
  const $h3 = $(h3El);
  const directNext = $h3.nextAll().toArray();
  const walk = directNext.length > 0 ? directNext : $h3.parent().nextAll().toArray();
  const out: any[] = [];
  for (const node of walk) {
    const $node = $(node);
    if ($node.is('h1, h2, h3') || $node.find('h1, h2, h3').length > 0) {
      break;
    }
    out.push(node);
  }
  return out;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Convert collected section HTML nodes into clean HTML `<ul><li>...</li></ul>`
 * or `<p>...</p>` blocks that ingestAll's turndown+parseBullets extracts cleanly.
 */
function renderSectionHtml($: cheerio.CheerioAPI, nodes: any[]): string {
  const parts: string[] = [];
  let pendingHeading: string | null = null;

  for (const node of nodes) {
    const $node = $(node);
    if ($node.is('ul, ol') || $node.find('ul, ol').length > 0) {
      if (pendingHeading) {
        parts.push(`<p>${escapeHtml(pendingHeading)}</p>`);
        pendingHeading = null;
      }
      const html = $.html(node);
      if (html) parts.push(html);
      continue;
    }

    const $p = $node.is('p') ? $node : $node.find('p').first();
    const rawText = ($p.length ? $p.text() : $node.text()).replace(/\s+/g, ' ').trim();
    if (!rawText) continue;

    // Intercom articles often use `<p><b>Feature title</b></p>` followed by
    // one or more description `<p>` blocks; combine into a list item so
    // `ingestAll` turns it into a searchable bullet row.
    const boldChild = $p.length ? $p.children('b, strong').first() : $node.children('b, strong').first();
    const isStandaloneBold =
      boldChild.length > 0 && boldChild.text().replace(/\s+/g, ' ').trim() === rawText;

    if (isStandaloneBold) {
      if (pendingHeading) {
        parts.push(`<li><strong>${escapeHtml(pendingHeading)}</strong></li>`);
      }
      pendingHeading = boldChild.text().replace(/\s+/g, ' ').trim();
    } else if (pendingHeading) {
      const inner = ($p.length ? $p.html() : $node.html()) ?? escapeHtml(rawText);
      parts.push(`<li><strong>${escapeHtml(pendingHeading)}:</strong> ${inner.trim()}</li>`);
      pendingHeading = null;
    } else {
      const inner = ($p.length ? $p.html() : $node.html()) ?? escapeHtml(rawText);
      parts.push(`<li>${inner.trim()}</li>`);
    }
  }

  if (pendingHeading) {
    parts.push(`<li><strong>${escapeHtml(pendingHeading)}</strong></li>`);
  }

  // If parts are bare `<li>` items, wrap in `<ul>` so turndown emits `- ` bullets.
  const hasBareLi = parts.some((p) => p.startsWith('<li>'));
  if (!hasBareLi) return parts.join('\n');
  const wrapped: string[] = [];
  let liBuffer: string[] = [];
  for (const p of parts) {
    if (p.startsWith('<li>')) {
      liBuffer.push(p);
    } else {
      if (liBuffer.length > 0) {
        wrapped.push(`<ul>${liBuffer.join('')}</ul>`);
        liBuffer = [];
      }
      wrapped.push(p);
    }
  }
  if (liBuffer.length > 0) wrapped.push(`<ul>${liBuffer.join('')}</ul>`);
  return wrapped.join('\n');
}

async function fetchDatedH3ReleaseNotes(
  url: string,
  sinceIso: string,
  signal?: AbortSignal
): Promise<HtmlItem[]> {
  const res = await fetchWithRetry(url, { headers: UA, signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const root = $('article').first();
  const h3Nodes = (
    root.length
      ? root.find('h3')
      : $('main').first().length
        ? $('main').first().find('h3')
        : $('h3')
  ).toArray();

  // Scan all headings BEFORE applying `sinceIso` so a layout change is detected even
  // when existing releases are all older than `sinceIso`, and so same-day counts stay stable.
  const datedSections: Array<{
    el: any;
    $h3: cheerio.Cheerio<any>;
    title: string;
    parsed: { dateStr: string; iso: string; extraTitle: string };
  }> = [];
  const dateCounts = new Map<string, number>();

  for (const el of h3Nodes) {
    const $h3 = $(el);
    const title = $h3.text().replace(/\s+/g, ' ').trim();
    const parsed = parseHeadingDateUtc(title);
    if (!parsed) continue;
    datedSections.push({ el, $h3, title, parsed });
    dateCounts.set(parsed.dateStr, (dateCounts.get(parsed.dateStr) ?? 0) + 1);
  }

  if (datedSections.length === 0) {
    throw new AppError({
      code: 'HTML_LAYOUT_CHANGED',
      message: `no dated release headings found at ${url} (scanned ${h3Nodes.length} <h3> elements)`,
      hint: 'Inspect the release notes page markup and update date heading selectors in src/fetch-html.ts.',
    });
  }

  const items: HtmlItem[] = [];
  const usedSlugs = new Set<string>();
  // Date-only headings carry a synthetic UTC noon timestamp; comparing by calendar
  // day keeps same-day releases eligible when `sinceIso` is already on that day
  // (e.g. `2026-04-17T12:00:00.000Z` from an earlier sync the same day).
  const sinceDay = /^\d{4}-\d{2}-\d{2}/.test(sinceIso) ? sinceIso.slice(0, 10) : null;

  for (const entry of datedSections) {
    if (sinceDay ? entry.parsed.dateStr < sinceDay : entry.parsed.iso <= sinceIso) continue;

    const sectionNodes = collectSectionNodes($, entry.el);
    const body = sanitizeScrapedHtml(renderSectionHtml($, sectionNodes)).trim();
    if (!body) continue;

    const anchor = entry.$h3.attr('id')?.trim();
    const link = anchor ? `${url}#${anchor}` : url;
    const dateCount = dateCounts.get(entry.parsed.dateStr) ?? 1;
    const slug = stableSectionSlug(entry.parsed, dateCount, anchor, body, usedSlugs, $);

    items.push({
      slug,
      title: entry.title,
      pubDate: entry.parsed.iso,
      link,
      body,
    });
  }

  return items;
}

/**
 * Fetch Claude API / Platform release notes from the server-rendered docs page.
 * Source: https://platform.claude.com/docs/en/release-notes/overview
 */
export async function fetchClaudeApiReleaseNotes(
  sinceIso: string,
  signal?: AbortSignal
): Promise<HtmlItem[]> {
  return fetchDatedH3ReleaseNotes(
    'https://platform.claude.com/docs/en/release-notes/overview',
    sinceIso,
    signal
  );
}

/**
 * Fetch Anthropic Apps release notes from the server-rendered Help Center page.
 * Source: https://support.claude.com/en/articles/12138966-release-notes
 */
export async function fetchAnthropicAppsReleaseNotes(
  sinceIso: string,
  signal?: AbortSignal
): Promise<HtmlItem[]> {
  return fetchDatedH3ReleaseNotes(
    'https://support.claude.com/en/articles/12138966-release-notes',
    sinceIso,
    signal
  );
}

// ─── Dispatcher ─────────────────────────────────────────────────────────────

export type HtmlParserName =
  | 'github-copilot-blog'
  | 'windsurf-changelog'
  | 'vscode-updates'
  | 'claude-api-release-notes'
  | 'anthropic-apps-release-notes';

export async function fetchHtmlReleases(parser: HtmlParserName, sinceIso: string, signal?: AbortSignal): Promise<HtmlItem[]> {
  let items: HtmlItem[];
  switch (parser) {
    case 'github-copilot-blog':
      items = await fetchGithubCopilotBlog(sinceIso, signal);
      break;
    case 'windsurf-changelog':
      items = await fetchWindsurfChangelog(sinceIso, signal);
      break;
    case 'vscode-updates':
      items = await fetchVscodeUpdates(sinceIso, signal);
      break;
    case 'claude-api-release-notes':
      items = await fetchClaudeApiReleaseNotes(sinceIso, signal);
      break;
    case 'anthropic-apps-release-notes':
      items = await fetchAnthropicAppsReleaseNotes(sinceIso, signal);
      break;
  }
  return items.map((item) => ({ ...item, body: sanitizeScrapedHtml(item.body) }));
}
