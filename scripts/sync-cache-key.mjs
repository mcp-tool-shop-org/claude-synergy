import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// The DB includes fetch markers and release rows. Ingest updates files it
// finds but does not remove every absent note. Match paths as well as bytes.
export function syncCachePrefix(root) {
  const hash = createHash('sha256');
  // New notes are untracked until the later branch step. Use the same ignore
  // rules as git add, and sort across tracked and untracked paths together.
  const paths = execFileSync('git', [
    'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--',
    'products/', 'products.yaml', 'src/', 'pnpm-lock.yaml',
  ], {
    cwd: root, encoding: 'utf8', timeout: 30000,
    stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
  }).split('\0').filter(Boolean).sort();
  if (!paths.length) throw new Error('No sync inputs found');
  for (const path of paths) {
    const file = join(root, path);
    const stat = lstatSync(file);
    if (!stat.isFile()) throw new Error(`Unexpected sync input: ${path}`);
    hash.update(path).update('\0').update(String(stat.size)).update('\0').update(readFileSync(file));
  }
  return `sync-db-v2-${hash.digest('hex')}-`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(syncCachePrefix(process.cwd()));
}
