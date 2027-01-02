#!/usr/bin/env node
// MCP server exposing claude-synergy queries to other Claude agents
// (Claude Code sessions, Agent SDK apps, Cowork plugins, etc).
//
// Run via stdio:
//   claude-synergy-mcp                              # resolves DB via env / arg / cwd-if-exists / ~/.claude-synergy
//   CLAUDE_SYNERGY_DB=path/to/file.db claude-synergy-mcp
//
// In Claude Code .mcp.json:
//   {
//     "mcpServers": {
//       "claude-synergy": {
//         "command": "claude-synergy-mcp"
//       }
//     }
//   }

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, basename, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseFrontmatter } from './frontmatter.js';
import { openDb, initSchema, isReadonlyDbError } from './db.js';
import { AppError, formatError } from './errors.js';
import { isMultiPackageProduct, loadProductsConfig } from './products-config.js';
import { isUncOrDevicePath, readWorkspace, type WorkspaceScanResult } from './workspace.js';
import { evaluateWorkspaceRelevance, formatRelevanceReport } from './relevance.js';
import {
  searchChanges,
  searchChangesByPackage,
  lookupEntity,
  recentReleases,
  recentReleasesByPackage,
  getRelease,
  listProducts,
  entityFrequency,
  getChangesSince,
  getChangesSinceByPackage,
  browseChanges,
  browseChangesByPackage,
  compareVersions,
  listProductPackageOrder,
  listSynergies,
  getSynergy,
  getSyncStatus,
  getCorpusFreshness,
  formatFreshnessStamp,
  formatManualFeedWarning,
  formatPackageName,
  formatReleaseLabel,
  VENDOR_TEXT_FRAME,
  formatFlagMarker,
  frameVendorText,
  type ChangesSinceResult,
  type QueryResult,
  type SyncStatusRow,
} from './query.js';
import { hybridSearch } from './hybrid.js';
import {
  FIRST_USE_SYNC_TIMEOUT_MS,
  FirstUseSyncCoordinator,
  formatFirstUseNotice,
  hasAnyReleases,
  isAutoSyncDisabled,
  needsAutoSync,
  printStoreResolutionOnce,
  reconcilePartialSyncState,
  resolveStorePaths,
} from './store.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Single-source-of-truth version from package.json (avoids hardcoded drift).
const _require = createRequire(import.meta.url);
const { version: PKG_VERSION } = _require('../package.json') as { version: string };

// Synergy names: lowercase + digits + dash/underscore (filenames on disk).
const SYNERGY_NAME_RE = /^[a-z0-9_-]+$/i;

const store = resolveStorePaths({
  explicitDb: process.argv[2],
});
printStoreResolutionOnce(store);

const DB_PATH = store.dbPath;
const PRODUCTS_ROOT = store.productsRoot;

const SYNERGIES_DIR =
  process.env.CLAUDE_SYNERGY_SYNERGIES_DIR ??
  resolveSynergiesDir();

function resolveSynergiesDir(): string {
  // Try repo-root/synergies relative to DB, then cwd, then package root
  const dbDir = dirname(DB_PATH);
  const candidates = [
    join(dbDir, '..', 'synergies'),
    join(process.cwd(), 'synergies'),
    join(__dirname, '..', 'synergies'),
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  return candidates[0];
}

let db: ReturnType<typeof openDb> | null = null;
if (existsSync(DB_PATH)) {
  try {
    db = openDb(DB_PATH);
    if (!db.readonly) {
      const hasProducts = db
        .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='products'`)
        .get();
      if (hasProducts) {
        try {
          initSchema(db);
        } catch (migErr) {
          if (isReadonlyDbError(migErr)) {
            try { db.close(); } catch { /* ignore */ }
            db = openDb(DB_PATH, { readonly: true });
          } else {
            throw migErr;
          }
        }
      }
    }
  } catch (e) {
    // A missing SQLite driver (SQLITE_BINDING_ERROR) prints its code and hint, not a raw stack.
    console.error(`claude-synergy-mcp: ${formatError(e)}`);
    process.exit(1);
  }
}

export const VENDOR_TEXT_MCP_TOOLS = [
  'search',
  'lookup_entity',
  'get_release',
  'get_changes_since',
  'search_breaking_changes',
  'compare_versions',
  'workspace_relevance',
] as const;

function getDbOrThrow(): ReturnType<typeof openDb> {
  if (!db) {
    throw new McpError(ErrorCode.InternalError, `database not initialized at ${DB_PATH}`);
  }
  return db;
}

function getHasChunks(database: ReturnType<typeof openDb> | null): boolean {
  if (!database) return false;
  try {
    return (
      database.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='chunks'`).get() !== undefined
    );
  } catch {
    return false;
  }
}

const syncCoordinator = new FirstUseSyncCoordinator();

const server = new Server(
  { name: 'claude-synergy', version: PKG_VERSION },
  { capabilities: { tools: {} } }
);

// ── MCP tool annotations (behavior-audited hints) ───────────────────────────
// All four boolean hints are declared explicitly on EVERY registered tool so
// `tools/list` always emits a complete annotation set. Classification is
// audited against each handler + its transitive helpers, not guessed:
//   • Every query tool below only READS: it runs SELECTs against the local
//     SQLite corpus (and list_synergies / read_synergy additionally read
//     synergy markdown off disk). None of them spawn a subprocess, write or
//     delete files, mutate corpus data, or reach the open internet — so
//     readOnly=true, non-destructive, idempotent, closed-world.
//   • sync_now is the sole mutator: it fetches changelogs from the open
//     internet (git via execFile + HTTP), overwrites release files on disk,
//     and re-ingests / re-embeds into the DB — so readOnly=false,
//     destructive-capable, non-idempotent (re-fetches advance markers and add
//     newly-published releases), open-world.
// The shared first-use auto-sync is orthogonal server lazy-init (gated on an
// empty corpus, disable-able via CLAUDE_SYNERGY_NO_AUTO_SYNC), not part of any
// individual read tool's declared contract.
interface ToolHints {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

const READ_ONLY_HINTS: ToolHints = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const SYNC_NOW_HINTS: ToolHints = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: true,
};

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'search',
      annotations: READ_ONLY_HINTS,
      description:
        'Search the Anthropic product changelog corpus. Use mode=hybrid (default, requires embeddings) for semantic/conceptual queries; mode=fts for exact keyword/phrase matching. Returns ranked changelog bullets with product+version+date metadata.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query. Natural language works for hybrid; FTS5 syntax for fts mode.' },
          mode: { type: 'string', enum: ['hybrid', 'fts'], description: 'hybrid = FTS5+vec via RRF (best for concepts); fts = BM25 only (best for exact terms)', default: 'hybrid' },
          product: { type: 'string', description: 'Limit to one product (e.g. claude-code, claude-agent-sdk-python, anthropic-cli)' },
          package: { type: 'string', description: 'Optional package filter within a multi-package product (e.g. @anthropic-ai/aws-sdk, composer, unassigned). When omitted on a multi-package product, results are grouped per package.' },
          since: { type: 'string', description: 'YYYY-MM-DD lower bound on release date' },
          until: { type: 'string', description: 'YYYY-MM-DD upper bound on release date' },
          kind: { type: 'string', description: 'Filter by change kind: added | fixed | breaking | deprecated | renamed | removed | improved | changed' },
          rerank: { type: 'string', enum: ['none', 'ollama-judge'], description: 'Rerank top-K candidates (hybrid mode only). Defaults to none for speed.', default: 'none' },
          limit: { type: 'number', description: 'Max results (default 10)', default: 10 },
        },
        required: ['query'],
      },
    },
    {
      name: 'lookup_entity',
      annotations: READ_ONLY_HINTS,
      description:
        'Find every release that mentions a specific entity: env var, slash command, CLI option, model ID, beta header, hook event, CVE, GHSA. Returns chronological history of mentions across products.',
      inputSchema: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['env_var', 'slash_command', 'cli_option', 'model_id', 'beta_header', 'hook_event', 'setting_key', 'cve', 'ghsa'],
            description: 'Entity type',
          },
          value: { type: 'string', description: 'Exact entity value (e.g. CLAUDE_CODE_WORKFLOWS, /code-review, claude-opus-4-7, CVE-2025-66414)' },
        },
        required: ['type', 'value'],
      },
    },
    {
      name: 'latest_releases',
      annotations: READ_ONLY_HINTS,
      description: 'Get recent releases across all products (or one). For multi-package products, pass package or omit package for per-package grouped output. Use this to orient on what shipped recently before recommending features.',
      inputSchema: {
        type: 'object',
        properties: {
          product: { type: 'string', description: 'Limit to one product' },
          package: { type: 'string', description: 'Optional package filter within a multi-package product (when omitted on a multi-package product, results are grouped per package)' },
          since: { type: 'string', description: 'YYYY-MM-DD lower bound on release date' },
          limit: { type: 'number', description: 'Max releases', default: 20 },
        },
      },
    },
    {
      name: 'get_release',
      annotations: READ_ONLY_HINTS,
      description: 'Full content of one specific release (all change bullets + metadata). For multi-package products, package is required.',
      inputSchema: {
        type: 'object',
        properties: {
          product: { type: 'string' },
          package: { type: 'string', description: 'Package name within a multi-package product (required for multi-package products)' },
          version: { type: 'string' },
        },
        required: ['product', 'version'],
      },
    },
    {
      name: 'list_products',
      annotations: READ_ONLY_HINTS,
      description: 'Enumerate products in the database with release counts and date of latest release. Use this for orientation.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'top_entities',
      annotations: READ_ONLY_HINTS,
      description: 'Most-mentioned entities of a given type (e.g. top env vars, top slash commands). Useful for "what env vars exist in Claude Code".',
      inputSchema: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['env_var', 'slash_command', 'cli_option', 'model_id', 'beta_header', 'hook_event', 'setting_key', 'cve', 'ghsa'],
          },
          limit: { type: 'number', default: 30 },
        },
        required: ['type'],
      },
    },
    {
      name: 'list_synergies',
      annotations: READ_ONLY_HINTS,
      description: 'List curated cross-product workflows (Claude Design ↔ Code bundle, MCP server portability, etc). Each synergy describes a composition pattern with evidence.',
      inputSchema: {
        type: 'object',
        properties: {
          product: { type: 'string', description: 'Filter to synergies that mention this product (e.g. claude-code)' },
        },
      },
    },
    {
      name: 'read_synergy',
      annotations: READ_ONLY_HINTS,
      description: 'Read one synergy file in full. Use after list_synergies to drill into a specific pattern.',
      inputSchema: {
        type: 'object',
        properties: { name: { type: 'string', description: 'Synergy name from list_synergies (e.g. skill-portability)' } },
        required: ['name'],
      },
    },
    {
      name: 'get_changes_since',
      annotations: READ_ONLY_HINTS,
      description:
        'Get all changes in a date window, grouped by product+version. The LLM-orientation tool: "what shipped in the last 7 days" without needing a search term. Use this before recommending features to know the current ground truth.',
      inputSchema: {
        type: 'object',
        properties: {
          since: { type: 'string', description: 'Lower bound — YYYY-MM-DD, full ISO, or relative (e.g. 7d, 2w, 1m, 1y)' },
          until: { type: 'string', description: 'Upper bound — YYYY-MM-DD, full ISO, or relative; defaults to now' },
          product: { type: 'string', description: 'Limit to one product' },
          package: { type: 'string', description: 'Optional package filter within a multi-package product' },
          kind: { type: 'string', description: 'Filter by change kind: added | fixed | breaking | deprecated | renamed | removed | improved | changed' },
          limit: { type: 'number', description: 'Max change rows returned (default 200)', default: 200 },
        },
        required: ['since'],
      },
    },
    {
      name: 'search_breaking_changes',
      annotations: READ_ONLY_HINTS,
      description:
        'Browse breaking changes in a date window. No search term required — returns all changes with kind=breaking, most recent first. Use this for upgrade-planning and migration workflows.',
      inputSchema: {
        type: 'object',
        properties: {
          product: { type: 'string', description: 'Limit to one product' },
          package: { type: 'string', description: 'Optional package filter within a multi-package product' },
          since: { type: 'string', description: 'Lower bound — YYYY-MM-DD, full ISO, or relative (e.g. 7d)' },
          until: { type: 'string', description: 'Upper bound — YYYY-MM-DD, full ISO, or relative; defaults to now' },
          limit: { type: 'number', description: 'Max results (default 50)', default: 50 },
        },
      },
    },
    {
      name: 'compare_versions',
      annotations: READ_ONLY_HINTS,
      description:
        'Cumulative diff between two versions of a product, grouped by intermediate release. Use for upgrade planning ("I am on python 0.88.0, what changed through 0.94.0?"). For multi-package products, package is required.',
      inputSchema: {
        type: 'object',
        properties: {
          product: { type: 'string', description: 'Product slug (e.g. anthropic-sdk-python)' },
          package: { type: 'string', description: 'Package name within a multi-package product (required for multi-package products)' },
          from_version: { type: 'string', description: 'Starting version, exclusive (you are already on this)' },
          to_version: { type: 'string', description: 'Target version, inclusive' },
        },
        required: ['product', 'from_version', 'to_version'],
      },
    },
    {
      name: 'sync_status',
      annotations: READ_ONLY_HINTS,
      description:
        'Per-product sync freshness. Returns one row per product with last-fetched timestamp, hours since last fetch, and ingested release count. Use BEFORE trusting latest_releases / search results to know if the corpus is stale, and BEFORE calling sync_now to know what needs refreshing.',
      inputSchema: {
        type: 'object',
        properties: {
          product: { type: 'string', description: 'Limit to one product' },
          stale_only: { type: 'boolean', description: 'Only return products older than stale_hours (or never fetched)', default: false },
          stale_hours: { type: 'number', description: 'Threshold for stale_only (default 24)', default: 24 },
        },
      },
    },
    {
      name: 'sync_now',
      annotations: SYNC_NOW_HINTS,
      description:
        'Refresh the corpus by running fetch → ingest → embed (mirrors `hk sync`). Pass dry_run=true to enumerate what would be fetched without writes. By default runs the full pipeline so new releases are immediately queryable via search/lookup_entity. Concurrency: rejected with InvalidParams if another sync_now is already in flight. Does NOT commit to git — caller decides.',
      inputSchema: {
        type: 'object',
        properties: {
          product: { type: 'string', description: 'Limit to one product' },
          dry_run: { type: 'boolean', description: 'Enumerate targets and report what would be fetched, no writes', default: false },
          include_ingest: { type: 'boolean', description: 'Run ingest step after fetch (default true)', default: true },
          include_embed: { type: 'boolean', description: 'Run embed step after ingest (requires Ollama; default true)', default: true },
          timeout_ms: { type: 'number', description: 'Hard timeout for the entire sync (default 300000 = 5 min, max 600000)', default: 300000 },
        },
      },
    },
    {
      name: 'workspace_relevance',
      annotations: READ_ONLY_HINTS,
      description:
        'Check which mirrored products matter to a local workspace directory by reading top-level lockfiles. Read-only and deterministic: returns "no action" when up to date or unused, and lists newer releases (breaking changes first) when behind.',
      inputSchema: {
        type: 'object',
        properties: {
          workspace_path: { type: 'string', description: 'Absolute path to the workspace directory' },
          include_all: { type: 'boolean', description: 'Include the list of unused product names in addition to the count (default false)', default: false },
        },
        required: ['workspace_path'],
      },
    },
  ],
}));

// ── argument guards ───────────────────────────────────────────────────────
// Per-handler validation. We treat `arguments` as `unknown` and narrow with
// shape checks before passing into typed handlers. This replaces the previous
// `args as any` casts which would have let malformed clients crash deep in
// query/hybrid layers.

const SEARCH_MODES = new Set(['hybrid', 'fts']);
const RERANK_MODES = new Set(['none', 'ollama-judge']);
const ENTITY_TYPES = new Set([
  'env_var',
  'slash_command',
  'cli_option',
  'model_id',
  'beta_header',
  'hook_event',
  'setting_key',
  'cve',
  'ghsa',
]);

function asRecord(args: unknown, tool: string): Record<string, unknown> {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new McpError(ErrorCode.InvalidParams, `${tool}: arguments must be an object`);
  }
  return args as Record<string, unknown>;
}

function requireString(rec: Record<string, unknown>, field: string, tool: string): string {
  const v = rec[field];
  if (typeof v !== 'string' || v.length === 0) {
    throw new McpError(ErrorCode.InvalidParams, `${tool}: ${field} must be a non-empty string`);
  }
  return v;
}

function optString(rec: Record<string, unknown>, field: string, tool: string): string | undefined {
  const v = rec[field];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') {
    throw new McpError(ErrorCode.InvalidParams, `${tool}: ${field} must be a string`);
  }
  return v;
}

function optInt(
  rec: Record<string, unknown>,
  field: string,
  tool: string,
  min = 1,
  max = 10_000
): number | undefined {
  const v = rec[field];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || !Number.isInteger(v) || v < min || v > max) {
    throw new McpError(
      ErrorCode.InvalidParams,
      `${tool}: ${field} must be an integer in [${min}, ${max}]`
    );
  }
  return v;
}

function optBool(rec: Record<string, unknown>, field: string, tool: string): boolean | undefined {
  const v = rec[field];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'boolean') {
    throw new McpError(ErrorCode.InvalidParams, `${tool}: ${field} must be a boolean`);
  }
  return v;
}

function optEnum<T extends string>(
  rec: Record<string, unknown>,
  field: string,
  allowed: Set<string>,
  tool: string
): T | undefined {
  const v = rec[field];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || !allowed.has(v)) {
    throw new McpError(
      ErrorCode.InvalidParams,
      `${tool}: ${field} must be one of ${[...allowed].join(', ')}`
    );
  }
  return v as T;
}

// ── Server-level timeout ─────────────────────────────────────────────────────
// Prevents a hung embedding provider from blocking the entire MCP server.
const SEARCH_TIMEOUT_MS = 30_000;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new McpError(ErrorCode.InternalError, message)), ms);
    promise.then(
      (val) => { clearTimeout(timer); resolve(val); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}

function extractScopedProduct(args: unknown): string | undefined {
  if (args && typeof args === 'object' && !Array.isArray(args)) {
    const p = (args as Record<string, unknown>).product;
    if (typeof p === 'string' && p.length > 0) return p;
  }
  return undefined;
}

function finalizeToolText(
  body: string,
  opts: { scopedProduct?: string; firstUseLine?: string } = {}
): string {
  const freshness = getCorpusFreshness(db, { product: opts.scopedProduct });
  const partialNote = db ? undefined : (syncCoordinator.getPartialNote() ?? undefined);
  const stamp = formatFreshnessStamp(freshness, { partialNote });
  const sections: string[] = [];
  if (opts.firstUseLine) sections.push(opts.firstUseLine);
  sections.push(body);
  if (freshness.product?.fetch_strategy === 'manual') {
    sections.push(formatManualFeedWarning(freshness.product.product, freshness.product.newest_release));
  }
  sections.push(stamp);
  return sections.join('\n\n');
}

async function ensureCorpusReady(scopedProduct?: string): Promise<string | undefined> {
  if (!needsAutoSync(db)) return undefined;
  if (isAutoSyncDisabled()) {
    return undefined;
  }
  const res = await syncCoordinator.ensureSynced({
    dbPath: DB_PATH,
    productsRoot: PRODUCTS_ROOT,
    db: db ?? undefined,
    getDb: () => db,
    timeoutMs: FIRST_USE_SYNC_TIMEOUT_MS,
  });
  if (res.db && res.db !== db) {
    db = res.db;
  }
  if (res.performedByThisCall && res.report) {
    return formatFirstUseNotice(res.report, db, { product: scopedProduct });
  }
  return undefined;
}

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const scopedProduct = extractScopedProduct(args);

  const runTool = async (): Promise<{ text: string; isError?: boolean; firstUseLine?: string }> => {
    if (name === 'sync_now') {
      const r = asRecord(args ?? {}, 'sync_now');
      const text = await handleSyncNow({
        product: optString(r, 'product', 'sync_now'),
        dryRun: optBool(r, 'dry_run', 'sync_now'),
        includeIngest: optBool(r, 'include_ingest', 'sync_now'),
        includeEmbed: optBool(r, 'include_embed', 'sync_now'),
        timeoutMs: optInt(r, 'timeout_ms', 'sync_now', 1_000, 600_000),
      });
      return { text };
    }

    if (name === 'sync_status') {
      const r = asRecord(args ?? {}, 'sync_status');
      const params = {
        product: optString(r, 'product', 'sync_status'),
        staleOnly: optBool(r, 'stale_only', 'sync_status'),
        staleHours: optInt(r, 'stale_hours', 'sync_status', 1, 100_000),
      };
      return { text: handleSyncStatus(params) };
    }

    // Validate parameters before triggering first-use sync so bad inputs reject fast.
    let parsedCall: () => Promise<{ text: string; isError?: boolean }>;
    switch (name) {
      case 'search': {
        const r = asRecord(args, 'search');
        const params = {
          query: requireString(r, 'query', 'search'),
          mode: optEnum<'hybrid' | 'fts'>(r, 'mode', SEARCH_MODES, 'search'),
          product: optString(r, 'product', 'search'),
          package: optString(r, 'package', 'search'),
          since: optString(r, 'since', 'search'),
          until: optString(r, 'until', 'search'),
          kind: optString(r, 'kind', 'search'),
          rerank: optEnum<'none' | 'ollama-judge'>(r, 'rerank', RERANK_MODES, 'search'),
          limit: optInt(r, 'limit', 'search'),
        };
        parsedCall = () =>
          withTimeout(
            handleSearch(params),
            SEARCH_TIMEOUT_MS,
            'search timed out (30s) — is the embedding provider (Ollama) running?',
          );
        break;
      }
      case 'lookup_entity': {
        const r = asRecord(args, 'lookup_entity');
        const type = requireString(r, 'type', 'lookup_entity');
        if (!ENTITY_TYPES.has(type)) {
          throw new McpError(
            ErrorCode.InvalidParams,
            `lookup_entity: type must be one of ${[...ENTITY_TYPES].join(', ')}`
          );
        }
        const value = requireString(r, 'value', 'lookup_entity');
        parsedCall = async () => ({ text: handleLookupEntity({ type, value }) });
        break;
      }
      case 'latest_releases': {
        const r = asRecord(args ?? {}, 'latest_releases');
        const params = {
          product: optString(r, 'product', 'latest_releases'),
          package: optString(r, 'package', 'latest_releases'),
          since: optString(r, 'since', 'latest_releases'),
          limit: optInt(r, 'limit', 'latest_releases'),
        };
        parsedCall = async () => ({ text: handleLatestReleases(params) });
        break;
      }
      case 'get_release': {
        const r = asRecord(args, 'get_release');
        const params = {
          product: requireString(r, 'product', 'get_release'),
          package: optString(r, 'package', 'get_release'),
          version: requireString(r, 'version', 'get_release'),
        };
        parsedCall = async () => ({ text: handleGetRelease(params) });
        break;
      }
      case 'list_products':
        parsedCall = async () => ({ text: handleListProducts() });
        break;
      case 'top_entities': {
        const r = asRecord(args, 'top_entities');
        const type = requireString(r, 'type', 'top_entities');
        if (!ENTITY_TYPES.has(type)) {
          throw new McpError(
            ErrorCode.InvalidParams,
            `top_entities: type must be one of ${[...ENTITY_TYPES].join(', ')}`
          );
        }
        const limit = optInt(r, 'limit', 'top_entities');
        parsedCall = async () => ({ text: handleTopEntities({ type, limit }) });
        break;
      }
      case 'list_synergies': {
        const r = asRecord(args ?? {}, 'list_synergies');
        const product = optString(r, 'product', 'list_synergies');
        parsedCall = async () => ({ text: handleListSynergies({ product }) });
        break;
      }
      case 'read_synergy': {
        const r = asRecord(args, 'read_synergy');
        const synName = requireString(r, 'name', 'read_synergy');
        if (!SYNERGY_NAME_RE.test(synName)) {
          throw new McpError(
            ErrorCode.InvalidParams,
            'read_synergy: name must match /^[a-z0-9_-]+$/i'
          );
        }
        parsedCall = async () => ({ text: handleReadSynergy({ name: synName }) });
        break;
      }
      case 'get_changes_since': {
        const r = asRecord(args, 'get_changes_since');
        const params = {
          since: requireString(r, 'since', 'get_changes_since'),
          until: optString(r, 'until', 'get_changes_since'),
          product: optString(r, 'product', 'get_changes_since'),
          package: optString(r, 'package', 'get_changes_since'),
          kind: optString(r, 'kind', 'get_changes_since'),
          limit: optInt(r, 'limit', 'get_changes_since'),
        };
        parsedCall = async () => ({ text: handleGetChangesSince(params) });
        break;
      }
      case 'search_breaking_changes': {
        const r = asRecord(args ?? {}, 'search_breaking_changes');
        const params = {
          product: optString(r, 'product', 'search_breaking_changes'),
          package: optString(r, 'package', 'search_breaking_changes'),
          since: optString(r, 'since', 'search_breaking_changes'),
          until: optString(r, 'until', 'search_breaking_changes'),
          limit: optInt(r, 'limit', 'search_breaking_changes'),
        };
        parsedCall = async () => ({ text: handleSearchBreakingChanges(params) });
        break;
      }
      case 'compare_versions': {
        const r = asRecord(args, 'compare_versions');
        const params = {
          product: requireString(r, 'product', 'compare_versions'),
          package: optString(r, 'package', 'compare_versions'),
          from_version: requireString(r, 'from_version', 'compare_versions'),
          to_version: requireString(r, 'to_version', 'compare_versions'),
        };
        parsedCall = async () => ({ text: handleCompareVersions(params) });
        break;
      }
      case 'workspace_relevance': {
        const r = asRecord(args, 'workspace_relevance');
        const workspacePath = requireString(r, 'workspace_path', 'workspace_relevance');
        if (!isAbsolute(workspacePath) || workspacePath.includes('\0') || isUncOrDevicePath(workspacePath)) {
          throw new McpError(
            ErrorCode.InvalidParams,
            'workspace_relevance: workspace_path must be an absolute path to a directory'
          );
        }
        const includeAll = optBool(r, 'include_all', 'workspace_relevance');
        let workspace: WorkspaceScanResult;
        try {
          workspace = readWorkspace(workspacePath);
        } catch (e: any) {
          throw new McpError(ErrorCode.InvalidParams, `workspace_relevance: ${e.message}`);
        }
        parsedCall = async () => ({
          text: handleWorkspaceRelevance(workspace, includeAll),
        });
        break;
      }
      default:
        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }

    if (!hasAnyReleases(db) && isAutoSyncDisabled()) {
      return {
        text: `Corpus is empty at ${DB_PATH} (auto-sync is disabled via CLAUDE_SYNERGY_NO_AUTO_SYNC=1). Run \`sync_now\` or \`hk sync\` to populate it.`,
        isError: true,
      };
    }

    const firstUseLine = await ensureCorpusReady(scopedProduct);
    if (!hasAnyReleases(db) && !syncCoordinator.isSyncInProgress()) {
      const reason = syncCoordinator.getEmptyCorpusReason(db);
      const detail =
        reason === 'failed'
          ? 'cooling down after a failed attempt (10m)'
          : 'the last attempt returned nothing (cooling down for 10m)';
      return {
        text: `Corpus is empty at ${DB_PATH} (${detail}). Run \`sync_now\` or \`hk sync\` to populate it.`,
        isError: true,
        firstUseLine,
      };
    }
    const out = await parsedCall();
    return { ...out, firstUseLine };
  };

  try {
    const result = await runTool();
    const stamped = finalizeToolText(result.text, {
      scopedProduct,
      firstUseLine: result.firstUseLine,
    });
    return {
      ...(result.isError ? { isError: true } : {}),
      content: [{ type: 'text', text: stamped }],
    };
  } catch (e: any) {
    if (e instanceof McpError) throw e;
    if (e instanceof AppError) {
      return {
        isError: true,
        content: [{ type: 'text', text: finalizeToolText(formatError(e), { scopedProduct }) }],
      };
    }
    throw new McpError(ErrorCode.InternalError, e.message);
  }
});

async function handleSearch(args: { query: string; mode?: 'hybrid' | 'fts'; product?: string; package?: string; since?: string; until?: string; kind?: string; rerank?: 'none' | 'ollama-judge'; limit?: number }): Promise<{ text: string; isError?: boolean }> {
  const activeDb = getDbOrThrow();
  const cfg = loadProductsConfig();
  const mode = args.mode ?? 'hybrid';
  const limit = args.limit ?? 10;

  if (mode === 'fts') {
    if (args.product && !args.package && isMultiPackageProduct(cfg?.productMeta[args.product])) {
      const groups = searchChangesByPackage(activeDb, args.query, {
        product: args.product,
        productsConfig: cfg,
        since: args.since,
        until: args.until,
        kind: args.kind,
        limit,
      });
      if (groups.length === 0) return { text: frameVendorText('(no results)') };
      const sections: string[] = [];
      for (const g of groups) {
        sections.push(`## ${g.package}\n\n${formatSearchResults(g.results.map((r) => ({
          product: r.product,
          package: r.package,
          version: r.version,
          released_at: r.released_at,
          kind: r.kind,
          text: r.text,
          flags: r.flags,
          mode: 'fts',
        })))}`);
      }
      return { text: frameVendorText(sections.join('\n\n')) };
    }
    const results = searchChanges(activeDb, args.query, {
      product: args.product,
      package: args.package,
      productsConfig: cfg,
      since: args.since,
      until: args.until,
      kind: args.kind,
      limit,
    });
    return {
      text: frameVendorText(formatSearchResults(results.map((r) => ({
        product: r.product,
        package: r.package,
        version: r.version,
        released_at: r.released_at,
        kind: r.kind,
        text: r.text,
        flags: r.flags,
        mode: 'fts',
      })))),
    };
  }

  // mode === 'hybrid'. Refuse to silently fall back to FTS — clients asking
  // for semantic search deserve a clear contract failure they can catch.
  if (!getHasChunks(activeDb)) {
    return {
      isError: true,
      text: 'hybrid mode requires embeddings — run `hk embed` first, or pass mode="fts"',
    };
  }

  const results = await hybridSearch(activeDb, args.query, {
    product: args.product,
    package: args.package,
    productsConfig: cfg,
    since: args.since,
    until: args.until,
    kind: args.kind,
    rerankProviderName: args.rerank ?? 'none',
    limit,
  });
  const formattedRows = results.map((r) => ({
    product: r.product,
    ...(isMultiPackageProduct(cfg?.productMeta[r.product]) ? { package: formatPackageName(r.package) } : {}),
    rawPackage: r.package,
    version: r.version,
    released_at: r.released_at,
    kind: r.kind,
    text: r.text,
    flags: r.flags,
    mode: 'hybrid',
    rrf_score: r.rrf_score,
    rerank_score: r.rerank_score,
  }));
  if (args.product && !args.package && isMultiPackageProduct(cfg?.productMeta[args.product])) {
    if (formattedRows.length === 0) return { text: frameVendorText('(no results)') };
    const pkgOrder = listProductPackageOrder(activeDb, args.product, cfg);
    const sections: string[] = [];
    for (const rawPkg of pkgOrder) {
      const sub = formattedRows.filter((r) => r.rawPackage === rawPkg);
      if (sub.length > 0) {
        sections.push(`## ${formatPackageName(rawPkg)}\n\n${formatSearchResults(sub)}`);
      }
    }
    return { text: frameVendorText(sections.join('\n\n')) };
  }
  return {
    text: frameVendorText(formatSearchResults(formattedRows)),
  };
}

function formatSearchResults(results: any[]): string {
  if (results.length === 0) return '(no results)';
  const lines: string[] = [];
  for (const r of results) {
    const flagMarker = formatFlagMarker(r.flags);
    const flagInfo = flagMarker ? ` ${flagMarker}` : '';
    const scoreInfo = r.rerank_score != null ? ` rerank=${r.rerank_score.toFixed(2)}` : r.rrf_score != null ? ` rrf=${r.rrf_score.toFixed(4)}` : '';
    const label = formatReleaseLabel(r.product, r.package, r.version);
    lines.push(`${r.released_at ?? '????-??-??'}  ${label}  [${r.kind}]${flagInfo}${scoreInfo}`);
    lines.push(`  ${r.text}`);
    lines.push('');
  }
  lines.push(`${results.length} result${results.length === 1 ? '' : 's'}`);
  return lines.join('\n');
}

function handleLookupEntity(args: { type: string; value: string }): string {
  const results = lookupEntity(getDbOrThrow(), args.type, args.value);
  if (results.length === 0) return frameVendorText(`(no mentions of ${args.type}: ${args.value})`);
  const lines = [`${args.type} ${args.value} — ${results.length} mention${results.length === 1 ? '' : 's'}:\n`];
  for (const r of results) {
    const flagMarker = formatFlagMarker(r.flags);
    const flagInfo = flagMarker ? ` ${flagMarker}` : '';
    const label = formatReleaseLabel(r.product, r.package, r.version);
    lines.push(`${r.released_at ?? '????-??-??'}  ${label}  [${r.kind}]${flagInfo}`);
    lines.push(`  ${r.text}`);
    lines.push('');
  }
  return frameVendorText(lines.join('\n'));
}

function handleLatestReleases(args: { product?: string; package?: string; since?: string; limit?: number }): string {
  const activeDb = getDbOrThrow();
  const cfg = loadProductsConfig();
  const limit = args.limit ?? 20;
  if (args.product && !args.package && isMultiPackageProduct(cfg?.productMeta[args.product])) {
    const groups = recentReleasesByPackage(activeDb, args.product, limit, args.since, cfg);
    if (groups.length === 0) return '(no releases)';
    const sections: string[] = [];
    for (const g of groups) {
      const lines = [`### ${g.package}`];
      for (const r of g.releases) {
        const label = formatReleaseLabel(r.product, r.package, r.version, cfg);
        lines.push(`${r.released_at}  ${label}  (${r.change_count} change${r.change_count === 1 ? '' : 's'})`);
      }
      sections.push(lines.join('\n'));
    }
    return sections.join('\n\n');
  }
  const releases = recentReleases(activeDb, args.product, limit, args.since, args.package, cfg);
  if (releases.length === 0) return '(no releases)';
  return releases
    .map((r) => {
      const label = formatReleaseLabel(r.product, r.package, r.version, cfg);
      return `${r.released_at}  ${label}  (${r.change_count} change${r.change_count === 1 ? '' : 's'})`;
    })
    .join('\n');
}

function handleGetRelease(args: { product: string; package?: string; version: string }): string {
  const cfg = loadProductsConfig();
  const release = getRelease(getDbOrThrow(), {
    product: args.product,
    package: args.package,
    version: args.version,
    productsConfig: cfg,
  });
  if (!release) {
    const target = formatReleaseLabel(args.product, args.package, args.version, cfg);
    return frameVendorText(`(no such release: ${target})`);
  }
  const header = release.package
    ? `# ${release.product} (${release.package}) ${release.version}`
    : `# ${release.product} ${release.version}`;
  const lines = [
    header,
    `Released: ${release.released_at}`,
    `Source: ${release.source_url}`,
    `Notes file: ${release.notes_path}`,
    ``,
    `## Changes (${release.changes.length})`,
    ``,
  ];
  for (const c of release.changes) {
    const flagMarker = formatFlagMarker(c.flags);
    const flagInfo = flagMarker ? ` ${flagMarker}` : '';
    lines.push(`- [${c.kind}]${flagInfo} ${c.text}`);
  }
  return frameVendorText(lines.join('\n'));
}

function handleListProducts(): string {
  const products = listProducts(getDbOrThrow());
  if (products.length === 0) return '(no products)';
  const lines = [
    'Product                              Releases  Latest',
    '───────────────────────────────────  ────────  ──────────────────',
  ];
  for (const p of products) {
    const latest = p.latest_version ? `${p.latest_version} (${p.latest_date})` : '—';
    lines.push(`${p.name.padEnd(36)} ${String(p.release_count).padStart(8)}  ${latest}`);
  }
  return lines.join('\n');
}

function handleTopEntities(args: { type: string; limit?: number }): string {
  const results = entityFrequency(getDbOrThrow(), args.type, args.limit ?? 30);
  if (results.length === 0) return `(no entities of type ${args.type})`;
  return results
    .map((r) => `${String(r.count).padStart(4)}  ${r.first_seen ?? '????-??-??'}  ${r.value}`)
    .join('\n');
}

// ── Synergy handlers ───────────────────────────────────────────────────────
// Prefer DB-backed reads (populated by `ingestSynergies()` in CORE). Fall
// back to filesystem when the DB tables are empty — "lazy migration": existing
// installs that haven't re-ingested still get an answer.

function dbSynergiesEmpty(): boolean {
  if (!db) return true;
  try {
    const row = db
      .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='synergies'`)
      .get();
    if (!row) return true;
    const count = db.prepare(`SELECT COUNT(*) AS n FROM synergies`).get() as { n: number } | undefined;
    return !count || count.n === 0;
  } catch {
    return true;
  }
}

function handleListSynergies(args: { product?: string } = {}): string {
  // Try DB first
  if (!dbSynergiesEmpty() && db) {
    try {
      const rows = listSynergies(db, args.product ? { product: args.product } : undefined);
      if (rows.length === 0) {
        return args.product
          ? `(no synergies mention product "${args.product}")`
          : '(no synergies)';
      }
      const lines = [`Synergies (${rows.length}):\n`];
      for (const s of rows as any[]) {
        const name = s.name ?? '';
        const title = s.title ?? name;
        const products = Array.isArray(s.products)
          ? s.products.join(', ')
          : (s.products as string | undefined) ?? 'unknown';
        const trigger = (s.trigger as string | undefined) ?? '';
        lines.push(`- ${name}: ${title}`);
        lines.push(`    products: ${products}`);
        if (trigger) lines.push(`    trigger:  ${trigger}`);
        lines.push('');
      }
      return lines.join('\n');
    } catch {
      // fall through to filesystem
    }
  }
  // Filesystem fallback
  return listSynergiesFromDisk(args.product);
}

function listSynergiesFromDisk(productFilter?: string): string {
  if (!existsSync(SYNERGIES_DIR)) return '(synergies dir not found)';
  const files = readdirSync(SYNERGIES_DIR).filter((f) => f.endsWith('.md') && f !== 'INDEX.md');
  if (files.length === 0) return '(no synergies)';
  const lines: string[] = [];
  let count = 0;
  for (const f of files) {
    try {
      const raw = readFileSync(join(SYNERGIES_DIR, f), 'utf-8');
      const { data } = parseFrontmatter(raw);
      const products = Array.isArray(data.products) ? (data.products as string[]) : [];
      if (productFilter && !products.includes(productFilter)) continue;
      const name = (data.name as string) ?? f.replace(/\.md$/, '');
      const title = (data.title as string) ?? name;
      const trigger = (data.trigger as string) ?? '';
      lines.push(`- ${name}: ${title}`);
      lines.push(`    products: ${products.length > 0 ? products.join(', ') : 'unknown'}`);
      if (trigger) lines.push(`    trigger:  ${trigger}`);
      lines.push('');
      count += 1;
    } catch {}
  }
  if (count === 0) {
    return productFilter
      ? `(no synergies mention product "${productFilter}")`
      : '(no synergies)';
  }
  return [`Synergies (${count}):\n`, ...lines].join('\n');
}

function handleReadSynergy(args: { name: string }): string {
  // Defense-in-depth recheck (upstream also validates)
  if (!SYNERGY_NAME_RE.test(args.name)) {
    return `(synergy not found: ${args.name})`;
  }
  // Try DB first
  if (!dbSynergiesEmpty() && db) {
    try {
      const synergy = getSynergy(db, args.name) as any;
      if (synergy && synergy.body) {
        return synergy.body as string;
      }
    } catch {
      // fall through to filesystem
    }
  }
  // Filesystem fallback
  if (!existsSync(SYNERGIES_DIR)) return `(synergy not found: ${args.name})`;
  const files = readdirSync(SYNERGIES_DIR).filter((f) => f.endsWith('.md'));
  const targetFile = files.find((f) => basename(f, '.md') === args.name);
  if (targetFile) {
    return readFileSync(join(SYNERGIES_DIR, targetFile), 'utf-8');
  }
  for (const f of files) {
    try {
      const raw = readFileSync(join(SYNERGIES_DIR, f), 'utf-8');
      const { data } = parseFrontmatter(raw);
      if (data.name === args.name) return raw;
    } catch {}
  }
  return `(synergy not found: ${args.name})`;
}

// ── New tool handlers (Wave 1: get_changes_since / search_breaking_changes / compare_versions) ──

function formatChangesSinceResults(results: ChangesSinceResult[]): string {
  if (results.length === 0) {
    return '(no changes in window — try widening --since)';
  }
  const lines: string[] = [];
  let total = 0;
  for (const rel of results) {
    const date = rel.released_at ?? '????-??-??';
    const label = formatReleaseLabel(rel.product, rel.package, rel.version);
    lines.push(`${date}  ${label}  (${rel.changes.length} change${rel.changes.length === 1 ? '' : 's'})`);
    for (const c of rel.changes) {
      const flagMarker = formatFlagMarker(c.flags);
      const flagInfo = flagMarker ? ` ${flagMarker}` : '';
      lines.push(`  - [${c.kind}]${flagInfo} ${c.text}`);
    }
    lines.push('');
    total += rel.changes.length;
  }
  lines.push(`${total} change${total === 1 ? '' : 's'} across ${results.length} release${results.length === 1 ? '' : 's'}`);
  return lines.join('\n');
}

function handleGetChangesSince(args: { since: string; until?: string; product?: string; package?: string; kind?: string; limit?: number }): string {
  const activeDb = getDbOrThrow();
  const cfg = loadProductsConfig();
  if (args.product && !args.package && isMultiPackageProduct(cfg?.productMeta[args.product])) {
    let groups: Array<{ package: string; releases: ChangesSinceResult[] }>;
    try {
      groups = getChangesSinceByPackage(activeDb, {
        since: args.since,
        until: args.until,
        product: args.product,
        productsConfig: cfg,
        kind: args.kind,
        limit: args.limit ?? 200,
      });
    } catch (e: any) {
      if (e instanceof AppError && e.code === 'UNKNOWN_PACKAGE') throw e;
      throw new McpError(ErrorCode.InvalidParams, `get_changes_since: ${e.message}`);
    }
    if (groups.length === 0) {
      return frameVendorText('(no changes in window — try widening --since)');
    }
    const sections = groups.map((g) => `## ${g.package}\n\n${formatChangesSinceResults(g.releases)}`);
    return frameVendorText(sections.join('\n\n'));
  }
  let results: ChangesSinceResult[];
  try {
    results = getChangesSince(activeDb, {
      since: args.since,
      until: args.until,
      product: args.product,
      package: args.package,
      productsConfig: cfg,
      kind: args.kind,
      limit: args.limit ?? 200,
    });
  } catch (e: any) {
    if (e instanceof AppError && e.code === 'UNKNOWN_PACKAGE') throw e;
    throw new McpError(ErrorCode.InvalidParams, `get_changes_since: ${e.message}`);
  }
  return frameVendorText(formatChangesSinceResults(results));
}

function formatBreakingResults(results: QueryResult[]): string {
  const lines: string[] = [];
  for (const r of results) {
    const flagMarker = formatFlagMarker(r.flags);
    const flagInfo = flagMarker ? ` ${flagMarker}` : '';
    const label = formatReleaseLabel(r.product, r.package, r.version);
    lines.push(`${r.released_at ?? '????-??-??'}  ${label}  [${r.kind}]${flagInfo}`);
    lines.push(`  ${r.text}`);
    lines.push('');
  }
  lines.push(`${results.length} breaking change${results.length === 1 ? '' : 's'}`);
  return lines.join('\n');
}

function handleSearchBreakingChanges(args: { product?: string; package?: string; since?: string; until?: string; limit?: number }): string {
  const activeDb = getDbOrThrow();
  const cfg = loadProductsConfig();
  if (args.product && !args.package && isMultiPackageProduct(cfg?.productMeta[args.product])) {
    let groups: Array<{ package: string; results: QueryResult[] }>;
    try {
      groups = browseChangesByPackage(activeDb, {
        product: args.product,
        productsConfig: cfg,
        since: args.since,
        until: args.until,
        kind: 'breaking',
        limit: args.limit ?? 50,
      });
    } catch (e: any) {
      if (e instanceof AppError && e.code === 'UNKNOWN_PACKAGE') throw e;
      throw new McpError(ErrorCode.InvalidParams, `search_breaking_changes: ${e.message}`);
    }
    if (groups.length === 0) {
      return frameVendorText('(no breaking changes — note: ingest may not have classified any changes as breaking yet)');
    }
    const sections = groups.map((g) => `## ${g.package}\n\n${formatBreakingResults(g.results)}`);
    return frameVendorText(sections.join('\n\n'));
  }
  let results: QueryResult[];
  try {
    results = browseChanges(activeDb, {
      product: args.product,
      package: args.package,
      productsConfig: cfg,
      since: args.since,
      until: args.until,
      kind: 'breaking',
      limit: args.limit ?? 50,
    });
  } catch (e: any) {
    if (e instanceof AppError && e.code === 'UNKNOWN_PACKAGE') throw e;
    throw new McpError(ErrorCode.InvalidParams, `search_breaking_changes: ${e.message}`);
  }
  if (results.length === 0) {
    return frameVendorText('(no breaking changes — note: ingest may not have classified any changes as breaking yet)');
  }
  return frameVendorText(formatBreakingResults(results));
}

// ── Sync handlers ──────────────────────────────────────────────────────────
// sync_status is pure SQL → fast, no I/O beyond DB.
// sync_now mutates: writes release files to PRODUCTS_ROOT, ingests into DB,
// optionally generates embeddings. Guarded by an in-process lock so two
// concurrent MCP calls cannot race on the same SQLite WAL.

function formatHours(h: number | null): string {
  if (h == null) return 'never';
  if (h < 1) return `${Math.round(h * 60)}m`;
  if (h < 48) return `${h.toFixed(1)}h`;
  return `${Math.round(h / 24)}d`;
}

function handleSyncStatus(args: { product?: string; staleOnly?: boolean; staleHours?: number }): string {
  if (!db && existsSync(DB_PATH)) {
    db = openDb(DB_PATH);
  }
  if (!db) {
    return '(no products in DB — run `sync_now` or `hk sync` first)';
  }
  let rows: SyncStatusRow[];
  try {
    rows = getSyncStatus(db, {
      product: args.product,
      staleOnly: args.staleOnly,
      staleHours: args.staleHours,
    });
  } catch {
    return '(no products in DB — run `sync_now` or `hk sync` first)';
  }
  if (rows.length === 0) {
    return args.staleOnly
      ? `(no stale products — threshold ${args.staleHours ?? 24}h)`
      : '(no products in DB — run `hk ingest` first)';
  }
  const lines = [
    'Product                              Strategy        Last fetch   Hours  Ingested  Latest release',
    '───────────────────────────────────  ──────────────  ──────────  ──────  ────────  ──────────────',
  ];
  const manualWarnings: string[] = [];
  const nowDate = new Date();
  for (const r of rows) {
    const isManual = r.fetch_strategy === 'manual';
    const product = (r.product ?? '').padEnd(36);
    const strategy = (r.fetch_strategy ?? '—').padEnd(14);
    const lastFetch = r.last_fetch_attempt
      ? r.last_fetch_attempt.split('T')[0]
      : (isManual ? 'manual    ' : 'never     ');
    const hours = (isManual && r.hours_since_fetch == null ? 'manual' : formatHours(r.hours_since_fetch)).padStart(6);
    const ingested = String(r.releases_ingested).padStart(8);
    const latest = r.last_release_at ? r.last_release_at.split('T')[0] : '—';
    lines.push(`${product} ${strategy} ${lastFetch}  ${hours}  ${ingested}  ${latest}`);
    if (isManual) {
      manualWarnings.push(formatManualFeedWarning(r.product, r.last_release_at, nowDate));
    }
  }
  lines.push('');
  lines.push(`${rows.length} product${rows.length === 1 ? '' : 's'}`);
  if (manualWarnings.length > 0) {
    lines.push(...manualWarnings);
  }
  return lines.join('\n');
}

interface SyncNowArgs {
  product?: string;
  dryRun?: boolean;
  includeIngest?: boolean;
  includeEmbed?: boolean;
  timeoutMs?: number;
}

async function handleSyncNow(args: SyncNowArgs): Promise<string> {
  if (syncCoordinator.isSyncInProgress()) {
    throw new McpError(
      ErrorCode.InvalidParams,
      'sync_now: another sync is already in progress — retry after it completes (or call sync_status to see progress)',
    );
  }

  const dryRun = args.dryRun ?? false;
  const includeIngest = args.includeIngest ?? true;
  const includeEmbed = args.includeEmbed ?? true;
  const timeoutMs = args.timeoutMs ?? 300_000;

  // dry_run: just enumerate targets + their current markers, no writes.
  if (dryRun) {
    const { listFetchTargets } = await import('./fetch.js');
    const targets = args.product
      ? listFetchTargets().filter((t) => t.product === args.product)
      : listFetchTargets();
    if (targets.length === 0) {
      throw new McpError(ErrorCode.InvalidParams, `sync_now: unknown product: ${args.product}`);
    }
    const lines = [`(dry_run — would fetch ${targets.length} product${targets.length === 1 ? '' : 's'})`, ''];
    for (const t of targets) {
      let since = '2026-01-01 (no marker)';
      if (db) {
        try {
          const marker = db
            .prepare(`SELECT version FROM markers WHERE product = ? AND name = 'last_fetched_release_at'`)
            .get(t.product) as { version: string } | undefined;
          if (marker?.version) since = marker.version;
        } catch {
          // uninitialized DB
        }
      }
      lines.push(`  ${t.product.padEnd(36)} ${t.strategy.padEnd(14)} since ${since}`);
    }
    return lines.join('\n');
  }

  // Acquire the in-progress lock synchronously BEFORE the first `await` so
  // concurrent `sync_now` calls cannot race past the guard during module import.
  return await syncCoordinator.runManualSync(async () => {
    const { fetchAll } = await import('./fetch.js');
    const t0 = Date.now();
    const deadlineMs = t0 + timeoutMs;
    const syncController = new AbortController();
    const syncTimer = setTimeout(() => {
      syncController.abort(new Error(`sync_now timeout exceeded (${timeoutMs}ms)`));
    }, timeoutMs);
    if (typeof syncTimer === 'object' && 'unref' in syncTimer) {
      (syncTimer as NodeJS.Timeout).unref();
    }

    try {
      if (!db) {
        db = openDb(DB_PATH);
      }
      initSchema(db);

      // === fetch ===
      const fetchStats = await fetchAll(db, PRODUCTS_ROOT, {
        product: args.product,
        timeoutMs,
        signal: syncController.signal,
      });
      const fetched = fetchStats.summary;
      const remainingPartial = reconcilePartialSyncState(db, fetchStats, {
        scopedProduct: args.product,
      });
      if (remainingPartial === null) {
        syncCoordinator.clearPartialNote();
        syncCoordinator.resetCooldown();
      }

      // === ingest ===
      let ingestSummary = '';
      if (includeIngest) {
        const { ingestAll } = await import('./ingest.js');
        const ingestStats = ingestAll(
          db,
          PRODUCTS_ROOT,
          args.product ? { products: [args.product] } : {}
        );
        ingestSummary = `ingested: +${ingestStats.releasesAdded} releases, +${ingestStats.changesAdded} changes, +${ingestStats.entitiesAdded} entities`;
      }

      // === embed === (best-effort — Ollama may be unreachable; bounded by remaining sync_now budget)
      let embedSummary = '';
      let embedError = '';
      if (includeEmbed) {
        const remainingEmbedMs = deadlineMs - Date.now();
        if (syncController.signal.aborted || remainingEmbedMs <= 0) {
          embedError = `embed skipped: sync_now timeout exceeded (${timeoutMs}ms)`;
        } else {
          try {
            const { embedAll } = await import('./embed.js');
            const embedPromise = embedAll(db, {
              contextProviderName: 'structured',
              embeddingProviderName: 'ollama',
              signal: syncController.signal,
            });
            embedPromise.catch(() => {});
            const embedStats = await withTimeout(
              embedPromise,
              remainingEmbedMs,
              `sync_now embed timed out (${timeoutMs}ms budget exhausted)`
            );
            embedSummary = `embedded: +${embedStats.chunksCreated} chunks via ${embedStats.contextProvider} + ${embedStats.embeddingProvider}`;
            if (embedStats.stoppedEarly && embedStats.stopReason === 'cancelled') {
              embedError = `embed stopped early: sync_now timeout exceeded (${timeoutMs}ms)`;
            }
          } catch (e: any) {
            embedError = `embed skipped: ${e.message ?? String(e)}`;
          }
        }
      }

      const elapsedMs = Date.now() - t0;
      const lines = [
        `sync_now complete in ${(elapsedMs / 1000).toFixed(1)}s`,
        '',
        `fetched: ${fetched.succeeded}/${fetched.total} products ok, ${fetched.failed} failed, ${fetched.skipped} skipped, +${fetched.newChanges} new releases`,
      ];
      if (fetched.errors.length > 0) {
        lines.push('');
        lines.push('fetch errors:');
        for (const e of fetched.errors.slice(0, 10)) {
          lines.push(`  ${e.product}: ${e.error}`);
        }
        if (fetched.errors.length > 10) lines.push(`  … ${fetched.errors.length - 10} more`);
      }
      if (ingestSummary) lines.push(ingestSummary);
      if (embedSummary) lines.push(embedSummary);
      if (embedError) lines.push(embedError);
      return lines.join('\n');
    } finally {
      clearTimeout(syncTimer);
      syncController.abort();
    }
  }, () => db);
}

function handleCompareVersions(args: { product: string; package?: string; from_version: string; to_version: string }): string {
  const cfg = loadProductsConfig();
  let results: ChangesSinceResult[];
  try {
    results = compareVersions(getDbOrThrow(), {
      product: args.product,
      package: args.package,
      productsConfig: cfg,
      fromVersion: args.from_version,
      toVersion: args.to_version,
    });
  } catch (e: any) {
    if (e instanceof AppError) throw e;
    throw new McpError(ErrorCode.InvalidParams, `compare_versions: ${e.message}`);
  }
  if (results.length === 0) {
    const fromLbl = formatReleaseLabel(args.product, args.package, args.from_version, cfg);
    const toLbl = formatReleaseLabel(args.product, args.package, args.to_version, cfg);
    return frameVendorText(`(no intermediate releases between ${fromLbl} and ${toLbl})`);
  }
  return frameVendorText(formatChangesSinceResults(results));
}

function handleWorkspaceRelevance(workspace: WorkspaceScanResult, includeAll?: boolean): string {
  const report = evaluateWorkspaceRelevance(getDbOrThrow(), workspace, { includeAll });
  return frameVendorText(formatRelevanceReport(report));
}

// ── Graceful shutdown ────────────────────────────────────────────────────────
// Close DB and exit cleanly on signals or MCP transport disconnect.
function shutdownMcp(): void {
  if (db) {
    try { db.close(); } catch { /* best-effort */ }
    db = null;
  }
  process.exit(0);
}

server.onclose = shutdownMcp;
process.on('SIGINT', shutdownMcp);
process.on('SIGTERM', shutdownMcp);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`claude-synergy-mcp ready (db: ${DB_PATH}, vec: ${getHasChunks(db) ? 'on' : 'off'})`);
