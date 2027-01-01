import fs from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { citationLookup, resolveCitation } from './dataset-citations.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const db = new Database(path.join(root, 'data/claude-synergy.db'), { readonly: true });
const lookup = citationLookup(db);
const entriesDir = path.join(root, 'dataset/changelog-actions/v1/entries');
const files = fs.readdirSync(entriesDir).filter(f => f.endsWith('.json')).sort();

const sample = [];
const seenProduct = new Set();
for (const f of files) {
  const e = JSON.parse(fs.readFileSync(path.join(entriesDir, f), 'utf8'));
  if (seenProduct.has(e.input?.product)) continue;
  seenProduct.add(e.input?.product);
  sample.push(e);
}

let missingRelease = 0;
let probeMiss = 0;
let ok = 0;
const issues = [];

for (const e of sample) {
  const citation = resolveCitation(e.input, lookup);
  if (citation.rule) {
    issues.push({ id: e.id, kind: citation.rule, message: citation.message });
    continue;
  }
  if (citation.kind === 'external') {
    ok++;
    continue;
  }
  const releaseFile = path.join(root, 'products', citation.notesPath);
  if (!fs.existsSync(releaseFile)) {
    missingRelease++;
    issues.push({ id: e.id, kind: 'no-release-file', path: releaseFile });
    continue;
  }
  const body = fs.readFileSync(releaseFile, 'utf8');
  const probe = (e.input.change_text ?? '').slice(0, 25).replace(/[*_`\\]/g, '').trim().slice(0, 18);
  if (!probe || !body.includes(probe)) {
    probeMiss++;
    issues.push({ id: e.id, kind: 'probe-mismatch', probe });
  } else {
    ok++;
  }
}

console.log(`sampled: ${sample.length} entries (one per product)`);
console.log(`citation ok: ${ok}`);
console.log(`missing release file: ${missingRelease}`);
console.log(`probe mismatch: ${probeMiss}`);
if (issues.length) console.log('issues:', JSON.stringify(issues, null, 2));
db.close();
if (issues.length) process.exitCode = 1;
