import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  clearProductsConfigCache,
  loadProductsConfig,
  resetWarnedFlag,
} from '../../src/products-config.js';
import { openDb, initSchema } from '../../src/db.js';
import { ingestAll } from '../../src/ingest.js';

describe('Wave G36 performance optimizations', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'cs-g36-'));
    clearProductsConfigCache();
    resetWarnedFlag();
  });

  afterEach(() => {
    clearProductsConfigCache();
    resetWarnedFlag();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('caches loadProductsConfig by path/mtime/size and invalidates on file change', () => {
    const yamlPath = join(tmpDir, 'products.yaml');
    writeFileSync(
      yamlPath,
      [
        'products:',
        '  - name: alpha-tool',
        '    display_name: Alpha Tool',
        '    tier: 1',
        '    source_url: https://example.invalid/alpha',
        '    fetch_strategy: gh-releases',
      ].join('\n'),
      'utf-8'
    );

    const first = loadProductsConfig(yamlPath);
    const second = loadProductsConfig(yamlPath);
    expect(first).not.toBeNull();
    // Same object identity proves the cached parse was reused without re-parsing YAML.
    expect(second).toBe(first);
    expect(first?.productMeta['alpha-tool']?.display_name).toBe('Alpha Tool');

    // Modify file content + advance mtime -> cache must invalidate and reload.
    writeFileSync(
      yamlPath,
      [
        'products:',
        '  - name: alpha-tool',
        '    display_name: Alpha Tool v2',
        '    tier: 1',
        '    source_url: https://example.invalid/alpha',
        '    fetch_strategy: gh-releases',
      ].join('\n'),
      'utf-8'
    );
    const future = new Date(Date.now() + 5000);
    utimesSync(yamlPath, future, future);

    const third = loadProductsConfig(yamlPath);
    expect(third).not.toBe(first);
    expect(third?.productMeta['alpha-tool']?.display_name).toBe('Alpha Tool v2');
  });

  it('scopes ingestAll to opts.products without scanning sibling product directories', () => {
    const productsRoot = join(tmpDir, 'products');
    mkdirSync(join(productsRoot, 'alpha-tool', 'releases'), { recursive: true });
    mkdirSync(join(productsRoot, 'beta-tool', 'releases'), { recursive: true });

    writeFileSync(
      join(productsRoot, 'alpha-tool', 'releases', 'v1.0.0.md'),
      '---\nproduct: alpha-tool\nversion: "1.0.0"\nreleased_at: "2027-01-01"\n---\n\n- Added alpha feature\n',
      'utf-8'
    );
    writeFileSync(
      join(productsRoot, 'beta-tool', 'releases', 'v1.0.0.md'),
      '---\nproduct: beta-tool\nversion: "1.0.0"\nreleased_at: "2027-01-01"\n---\n\n- Added beta feature\n',
      'utf-8'
    );

    const db = openDb(join(tmpDir, 'wave-g36.db'));
    initSchema(db);
    try {
      const stats = ingestAll(db, productsRoot, { products: ['alpha-tool'] });
      expect(stats.productsCount).toBe(1);
      expect(stats.releasesAdded).toBe(1);

      const rows = db.prepare('SELECT product, version FROM releases ORDER BY product').all() as Array<{
        product: string;
        version: string;
      }>;
      expect(rows).toEqual([{ product: 'alpha-tool', version: '1.0.0' }]);
    } finally {
      db.close();
    }
  });
});
