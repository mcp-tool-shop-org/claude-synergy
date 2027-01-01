import { afterEach, beforeEach, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';

// Keep script-relative input and output paths inside a disposable fixture.
// A repository-local temp directory lets the copies resolve the locked driver.
let root: string;
let out: string;
let dbPath: string;
const outputs = ['training.jsonl', 'holdout.jsonl', 'manifest.json'];
const scoped = '@scope/client@2.0.0';

beforeEach(() => {
  root = mkdtempSync(join(process.cwd(), '.citation-test-'));
  out = join(root, 'dataset/changelog-actions/v1');
  dbPath = join(root, 'data/claude-synergy.db');
  for (const dir of ['scripts', 'data', 'products/demo/releases', 'dataset/changelog-actions/v1/entries']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  for (const name of ['sample-candidates', 'dataset-citations', 'build-dataset', 'validate-dataset', 'verify-citations-sample']) {
    const path = 'scripts/' + name + '.mjs';
    copyFileSync(path, join(root, path));
  }
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function run(name: string, ...args: string[]) {
  const p = spawnSync(process.execPath, ['scripts/' + name + '.mjs', ...args], {
    cwd: root, env: { ...process.env, CLAUDE_SYNERGY_DB: dbPath },
    stdio: ['ignore', 'pipe', 'pipe'], timeout: 8000, encoding: 'utf8',
  });
  if (p.error) throw p.error;
  return p;
}

function corpus(reverse = false) {
  const db = new Database(dbPath);
  try {
    db.exec(`
      CREATE TABLE releases(product TEXT, package TEXT, version TEXT, notes_path TEXT, released_at TEXT, source_url TEXT);
      CREATE TABLE changes(product TEXT, package TEXT, version TEXT, ordinal INTEGER, kind TEXT, text TEXT);
    `);
    const rows = [['alpha', '1', 1], ['beta', '1', 1], ['alpha', '1', 2],
      ['scope', scoped, 1], ['delta', '3', 1], ['epsilon', '4', 1]] as const;
    const releases = new Set();
    for (const [pkg, version, ordinal] of reverse ? [...rows].reverse() : rows) {
      const path = 'demo/releases/' + pkg + '.md';
      if (!releases.has(pkg)) {
        db.prepare("INSERT INTO releases VALUES ('demo',?,?,?,NULL,?)")
          .run(pkg, version, path, 'https://example.org/' + pkg);
        releases.add(pkg);
      }
      const text = 'Change in package ' + pkg;
      db.prepare("INSERT INTO changes VALUES ('demo',?,?,?,'fix',?)").run(pkg, version, ordinal, text);
      writeFileSync(join(root, 'products', path), text);
    }
  } finally { db.close(); }
}

function entry(id: string, changeId: unknown, version = scoped, review = 'approved', url = 'https://example.org/scope') {
  const row = {
    id: 'syn-' + id, schema_version: '1',
    input: { product: 'demo', version, change_id: changeId, kind_hint: 'fix',
      change_text: 'Change in package scope', source_url: url, released_at: null },
    output: { kind: 'fix', severity: 'low', subject: 'client', action_text: 'Update client', deadline: null, tags: [] },
    provenance: { review_action: review }, quality: { faithfulness: 'ok', schema_valid: true },
  };
  writeFileSync(join(out, 'entries', row.id + '.json'), JSON.stringify(row));
}

it('samples in stable full-key order without crossing packages or emitting ambiguous v1 IDs', () => {
  function sample() {
    const p = run('sample-candidates', '--seed', '42', '--count', '10');
    expect(p.status, p.stderr).toBe(0);
    expect(p.stderr).toContain('demo/1/1');
    return JSON.parse(p.stdout).candidates;
  }
  corpus();
  const a = sample();
  expect(a).toHaveLength(4);
  expect(a.find((c: any) => c.change_id === 'demo/1/2').source_url).toBe('https://example.org/alpha');
  expect(a.some((c: any) => c.change_id === 'demo/1/1')).toBe(false);
  rmSync(dbPath);
  corpus(true);
  expect(sample()).toEqual(a);
});

it('rejects malformed and mismatched IDs, missing changes, ambiguous packages and unsafe ordinals', () => {
  corpus();
  const invalid = ['demo', 'demo/1', 'other/1/2', 'demo/2/2', 'demo/1/0', 'demo/1/3',
    'demo/1/1', 'demo/1/9007199254740993', 7, 'external-other/id/1', 'demo//2'];
  invalid.forEach((id, i) => entry(String(i), id, '1'));
  entry('url', 'external-ghsa/id/1', '1', 'approved', 'https://?');
  entry('ok', 'demo/' + scoped + '/1');
  const p = run('validate-dataset', '--json');
  expect(p.status).toBe(1);
  const { errors, stats } = JSON.parse(p.stdout);
  expect(stats.failed).toBe(invalid.length + 1);
  expect(errors.map((e: any) => e.rule)).toEqual(expect.arrayContaining(['citation.ambiguous', 'citation.unresolved']));
});

it('keeps all previous files on eligible errors and respects rejected, edited and pending states', () => {
  corpus();
  entry('a', 'demo/' + scoped + '/1', scoped, 'edited');
  entry('b', 'external-cve/CVE-1234/1');
  entry('c', 'demo/1/1', '1', 'pending');
  entry('d', 'demo/1/999', '1', 'rejected');
  const build = (...args: string[]) => run('build-dataset', '--seed=42', ...args);
  const bytes = () => outputs.map(file => readFileSync(join(out, file), 'utf8'));
  const first = build();
  expect(first.status, first.stderr).toBe(0);
  const before = bytes();
  expect(JSON.parse(before[2]).totals.eligible_after_review_filter).toBe(2);
  const pending = build('--include-pending');
  expect(pending.status).toBe(1);
  expect(pending.stderr).toContain('syn-c.json');
  expect(bytes()).toEqual(before);
  entry('c', 'demo/1/3', '1');
  expect(build().status).toBe(1);
  expect(bytes()).toEqual(before);
  entry('c', 'demo/' + scoped + '/1');
  expect(build().stderr).toContain('duplicate citation');
  expect(bytes()).toEqual(before);
  entry('c', 'external-cve/example/1', '1', 'approved', 'https://?');
  expect(build().status).toBe(1);
  expect(bytes()).toEqual(before);
  entry('c', 'demo/1/2', '1', 'pending', 'https://example.org/alpha');
  rmSync(dbPath);
  corpus(true);
  expect(build().status).toBe(0);
  expect(bytes().slice(0, 2)).toEqual(before.slice(0, 2));
  expect(build('--include-pending').status).toBe(0);
  expect(JSON.parse(bytes()[2]).totals.eligible_after_review_filter).toBe(3);
});

it('keeps missing DB a warning unless strict and permits external URL citations', () => {
  entry('a', 'demo/' + scoped + '/1');
  entry('b', 'external-ghsa/GHSA-example/1');
  const p = run('validate-dataset', '--json');
  expect(p.status, p.stdout).toBe(0);
  expect(JSON.parse(p.stdout).errors.map((e: any) => e.rule)).toEqual(['db.missing']);
  expect(run('validate-dataset', '--json', '--strict').status).toBe(1);
  corpus();
  expect(run('validate-dataset', '--json', '--strict').status).toBe(0);
});

it('uses the resolved notes path for the first sorted sample and fails on a missing note', () => {
  corpus();
  entry('z', 'demo/1/1', '1');
  entry('a', 'demo/' + scoped + '/1');
  const p = run('verify-citations-sample');
  expect(p.status, p.stderr).toBe(0);
  expect(p.stdout).toContain('citation ok: 1');
  rmSync(join(root, 'products/demo/releases/scope.md'));
  expect(run('verify-citations-sample').status).toBe(1);
});

it('rejects partially parsed seed, count and holdout values before writing', () => {
  corpus();
  entry('a', 'demo/' + scoped + '/1');
  for (const arg of ['--seed=42junk', '--seed=1.5', '--holdout=0.3junk']) {
    expect(run('build-dataset', arg).status).toBe(2);
  }
  expect(run('sample-candidates', '--seed', '5x').status).toBe(2);
  expect(run('sample-candidates', '--count', '0').status).toBe(2);
  expect(existsSync(join(out, 'manifest.json'))).toBe(false);
});
