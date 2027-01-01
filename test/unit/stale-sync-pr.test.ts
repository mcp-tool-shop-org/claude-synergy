import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncCachePrefix } from '../../scripts/sync-cache-key.mjs';
import { parseDocument } from 'yaml';
import { evaluateSyncPrStaleness, STALE_SYNC_COMMENT_MARKER } from '../../scripts/check-stale-sync-pr.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const SCRIPT_PATH = resolve(REPO_ROOT, 'scripts/check-stale-sync-pr.mjs');
const SYNC_YML_PATH = resolve(REPO_ROOT, '.github/workflows/sync.yml');

describe('evaluateSyncPrStaleness (Part 6b)', () => {
  it('treats age 2 days and 3 days as not stale, and age 4 days as stale (threshold 3)', () => {
    const today = '2026-11-26';

    const twoDays = evaluateSyncPrStaleness({
      createdAt: '2026-11-24T12:05:00Z',
      today,
      maxDays: 3,
    });
    expect(twoDays).toEqual({
      stale: false,
      ageDays: 2,
      maxDays: 3,
      createdDate: '2026-11-24',
      todayDate: '2026-11-26',
      title: 'Daily sync 2026-11-26',
      commentMarker: STALE_SYNC_COMMENT_MARKER,
    });

    const threeDays = evaluateSyncPrStaleness({
      createdAt: '2026-11-23T12:05:00Z',
      today,
      maxDays: 3,
    });
    expect(threeDays).toEqual({
      stale: false,
      ageDays: 3,
      maxDays: 3,
      createdDate: '2026-11-23',
      todayDate: '2026-11-26',
      title: 'Daily sync 2026-11-26',
      commentMarker: STALE_SYNC_COMMENT_MARKER,
    });

    const fourDays = evaluateSyncPrStaleness({
      createdAt: '2026-11-22T12:05:00Z',
      today,
      maxDays: 3,
    });
    expect(fourDays).toEqual({
      stale: true,
      ageDays: 4,
      maxDays: 3,
      createdDate: '2026-11-22',
      todayDate: '2026-11-26',
      title: 'Daily sync (open since 2026-11-22, refreshed 2026-11-26)',
      commentMarker: STALE_SYNC_COMMENT_MARKER,
    });
  });

  it('CLI outputs staleness JSON at 2, 3, and 4 days', () => {
    for (const [createdAt, expectedStale, expectedAge] of [
      ['2026-11-24T00:00:00Z', false, 2],
      ['2026-11-23T00:00:00Z', false, 3],
      ['2026-11-22T00:00:00Z', true, 4],
    ] as const) {
      const stdout = execFileSync(
        process.execPath,
        [SCRIPT_PATH, '--created-at', createdAt, '--today', '2026-11-26', '--max-days', '3'],
        { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }
      );
      const parsed = JSON.parse(stdout);
      expect(parsed.stale).toBe(expectedStale);
      expect(parsed.ageDays).toBe(expectedAge);
    }
  });

  it('rejects invalid dates and negative thresholds', () => {
    expect(() => evaluateSyncPrStaleness({ createdAt: 'not-a-date', today: '2026-11-26' })).toThrow();
    expect(() => evaluateSyncPrStaleness({ createdAt: '2026-02-30', today: '2026-11-26' })).toThrow();
    expect(() =>
      evaluateSyncPrStaleness({ createdAt: '2026-11-24', today: '2026-11-26', maxDays: -1 })
    ).toThrow();
  });
});

describe('.github/workflows/sync.yml validation', () => {
  it('parses cleanly as YAML and preserves workflow invariants alongside STALE_SYNC_PR_DAYS', () => {
    const raw = readFileSync(SYNC_YML_PATH, 'utf-8');
    const doc = parseDocument(raw);
    expect(doc.errors).toEqual([]);
    expect(doc.warnings).toEqual([]);

    const data = doc.toJS() as Record<string, any>;
    expect(data.name).toBe('Daily sync');
    expect(data.permissions).toEqual({ contents: 'read' });
    expect(data.concurrency).toEqual({
      group: '${{ github.workflow }}-${{ github.ref }}',
      'cancel-in-progress': false,
    });
    expect(data.jobs.sync['timeout-minutes']).toBe(60);
    expect(data.jobs.sync.env).toEqual({
      CLAUDE_SYNERGY_DB: 'data/claude-synergy.db',
      CLAUDE_SYNERGY_NO_AUTO_SYNC: '1',
    });
    // GITHUB_TOKEN cannot create a PR under the org Actions policy, so the job
    // pushes the rolling branch and files a tracking issue instead: it needs
    // contents:write to push and issues:write to open/refresh the issue, and
    // nothing more (no pull-requests/actions write).
    expect(data.jobs.sync.permissions).toEqual({
      contents: 'write',
      issues: 'write',
    });

    const summaryStep = (data.jobs.sync.steps as Array<Record<string, any>>).find(
      (s) => s.name === 'Refresh top-level summaries'
    );
    expect(summaryStep?.run).toContain('--no-stamp products > PRODUCTS.txt');
    expect(summaryStep?.run).toContain('--no-stamp latest --limit 50 > LATEST.txt');

    const trackingStep = (data.jobs.sync.steps as Array<Record<string, any>>).find(
      (s) => s.name === 'Open or refresh the sync tracking issue'
    );
    expect(trackingStep).toBeDefined();
    expect(trackingStep?.env?.STALE_SYNC_PR_DAYS).toBe('3');
    // Pushes the rolling branch (after explicitly switching off the checked-out
    // default branch) and opens/refreshes an issue; never tries to open a PR
    // with the default token (the call the org policy rejects).
    expect(trackingStep?.run).toContain('git switch -c sync/daily');
    expect(trackingStep?.run).toContain('git push --force origin sync/daily');
    expect(trackingStep?.run).toContain('gh issue create');
    expect(trackingStep?.run).toContain('gh issue edit');
    expect(trackingStep?.run).not.toContain('gh pr create');
    expect(trackingStep?.run).not.toContain('gh pr merge');
    // The staleness decision still gates the alarm.
    expect(trackingStep?.run).toContain('check-stale-sync-pr.mjs');
    expect(trackingStep?.run).toContain('sync-stale');
    expect(trackingStep?.run).toContain('exit 1');
  });
});

describe('weekly sync database cache', () => {
  const steps: Record<string, any>[] = parseDocument(readFileSync(SYNC_YML_PATH, 'utf8')).toJS().jobs.sync.steps;
  const restore = steps.find(s => s.id === 'restore_db')!;
  const save = steps.find(s => s.name === 'Save sync database cache')!;
  const pin = '55cc8345863c7cc4c66a329aec7e433d2d1c52a9';

  it('saves a closed DB after successful sync and summaries, before the stale exit', () => {
    const order = [
      'Identify checkout sources', restore.name, 'Sync (fetch + ingest + embed)',
      'Refresh top-level summaries', 'Identify synced sources', save.name,
      'Open or refresh the sync tracking issue',
    ];
    expect(steps.slice(steps.indexOf(restore) - 1, steps.indexOf(save) + 2).map(s => s.name)).toEqual(order);
    expect(restore.uses).toBe(`actions/cache/restore@${pin}`);
    expect(save.uses).toBe(`actions/cache/save@${pin}`);
    expect(restore.with.path).toBe('data/claude-synergy.db');
    expect(save.with.path).toBe(restore.with.path);
    expect(steps[steps.indexOf(restore) - 1].id).toBe('checkout_sources');
    expect(steps[steps.indexOf(save) - 1].id).toBe('synced_sources');
    for (const id of ['checkout_sources', 'synced_sources']) {
      const step = steps.find(s => s.id === id)!;
      expect(step.run).toContain('prefix=$(node scripts/sync-cache-key.mjs)');
      expect(step.run).toContain('echo "prefix=$prefix" >> "$GITHUB_OUTPUT"');
    }
    const snapshot = steps.find(s => s.id === 'synced_sources')!;
    expect(snapshot.run).toContain('test -s "$CLAUDE_SYNERGY_DB"');
    expect(snapshot.run).toContain('test ! -s "$CLAUDE_SYNERGY_DB-wal"');
    expect(snapshot.run).toContain('test ! -s "$CLAUDE_SYNERGY_DB-journal"');
    // Failed sync, failed summaries and cancellation all make success() false.
    // A partial feed with successful ingest and embedding still reaches save.
    expect(save.if).toBe("${{ success() && steps.restore_db.outputs.cache-hit != 'true' }}");
    for (const step of steps.slice(steps.indexOf(restore), steps.indexOf(save))) {
      expect(step['continue-on-error']).toBeUndefined();
      expect(step.if).toBeUndefined();
    }
    expect(steps[steps.indexOf(restore) + 1].run).toContain('set -o pipefail');
  });

  it('saves B after syncing A, misses on A and matches merged B even on a new attempt', () => {
    const suffix = '${{ github.run_id }}-${{ github.run_attempt }}';
    expect(restore.with.key).toBe('${{ steps.checkout_sources.outputs.prefix }}' + suffix);
    expect(restore.with['restore-keys']).toBe('${{ steps.checkout_sources.outputs.prefix }}');
    expect(save.with.key).toBe('${{ steps.synced_sources.outputs.prefix }}' + suffix);
    expect(save.with['restore-keys']).toBeUndefined();

    // Resolve only the three placeholders used in the actual workflow keys.
    const key = (template: string, checkout: string, synced: string, attempt: number) =>
      template.replace('${{ steps.checkout_sources.outputs.prefix }}', checkout)
        .replace('${{ steps.synced_sources.outputs.prefix }}', synced)
        .replace('${{ github.run_id }}', '123')
        .replace('${{ github.run_attempt }}', String(attempt));
    const root = mkdtempSync(resolve(tmpdir(), 'sync-cache-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'ignore', timeout: 5000 });
    const prefix = () => syncCachePrefix(root);
    try {
      git('init', '-q');
      const notes = resolve(root, 'products/example/releases');
      mkdirSync(notes, { recursive: true });
      writeFileSync(resolve(root, '.gitignore'), '*.log\n');
      writeFileSync(resolve(notes, 'a.md'), 'first');
      git('add', '.');
      const a = prefix();
      const note = resolve(notes, 'b.md');
      writeFileSync(note, 'second');
      const b = prefix();
      expect(b).toMatch(/^sync-db-v2-[0-9a-f]{64}-$/);
      const script = resolve(REPO_ROOT, 'scripts/sync-cache-key.mjs');
      expect(execFileSync(process.execPath, [script], {
        cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000,
      }).trim()).toBe(b);
      const savedKey = key(save.with.key, a, b, 1);
      expect(savedKey).toBe(b + '123-1');
      const matches = () => savedKey.startsWith(key(restore.with['restore-keys'], prefix(), '', 2));
      // An unavailable feed on A cannot pull B's unmerged rows into summaries.
      rmSync(note);
      expect(prefix()).toBe(a);
      expect(matches()).toBe(false);
      writeFileSync(note, 'edited');
      expect(matches()).toBe(false);
      writeFileSync(note, 'second');
      renameSync(note, resolve(notes, 'renamed.md'));
      expect(matches()).toBe(false);
      renameSync(resolve(notes, 'renamed.md'), note);
      writeFileSync(resolve(notes, 'ignored.log'), 'ignored');
      writeFileSync(resolve(root, 'LATEST.txt'), 'generated');
      mkdirSync(resolve(root, 'data'));
      writeFileSync(resolve(root, 'data/claude-synergy.db'), 'synthetic output');
      git('add', '.');
      expect(prefix()).toBe(b);
      expect(matches()).toBe(true);
      expect(key(restore.with.key, prefix(), '', 2)).toBe(b + '123-2');
      writeFileSync(resolve(root, 'products.yaml'), 'changed config');
      expect(prefix()).not.toBe(b);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
