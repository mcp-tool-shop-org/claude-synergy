import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { embedAll } from '../../src/embed.js';
import { createTempDb, type TempDb } from '../helpers/temp-db.js';

const embed = vi.hoisted(() => vi.fn<(texts: string[]) => Promise<Float32Array[]>>());
vi.mock('../../src/providers/embedding/ollama.js', () => ({
  OllamaEmbeddingProvider: class {
    name = 'stub';
    model = 'synthetic';
    dimension = 2;
    embed = embed;
  },
}));

const options = { contextProviderName: 'none', embeddingProviderName: 'ollama' } as const;
let temp: TempDb;

function snapshot() {
  return {
    chunks: temp.db.prepare('SELECT * FROM chunks ORDER BY id').all(),
    vectors: temp.db.prepare('SELECT rowid, hex(embedding) AS bytes FROM chunks_vec ORDER BY rowid').all(),
  };
}

function matches(token: string) {
  return temp.db.prepare('SELECT rowid FROM chunks_fts WHERE chunks_fts MATCH ?').pluck().all(token);
}

beforeEach(async () => {
  temp = createTempDb();
  temp.db.exec(`
    INSERT INTO products (name, display_name, source_tier, source_url, fetch_strategy)
      VALUES ('a', 'A', 1, '', 'fixture'), ('b', 'B', 1, '', 'fixture');
    INSERT INTO releases (product, version, notes_path, fetched_at, source_url)
      VALUES ('a', '1', '', '2026-01-01', ''), ('b', '1', '', '2026-01-01', '');
    INSERT INTO changes (id, product, version, ordinal, kind, text)
      VALUES (11, 'a', '1', 1, 'added', 'oldword'), (22, 'b', '1', 1, 'added', 'neighbor');
  `);
  embed.mockReset().mockImplementation(async texts =>
    texts.map(text => new Float32Array([text.length, 1]))
  );
  await embedAll(temp.db, { ...options, batchSize: 1 });
});

afterEach(() => temp.cleanup());

describe('vector replacement', () => {
  it('keeps vector and FTS row IDs aligned on repeated filtered replacements', async () => {
    const { db } = temp;
    const before = snapshot();
    db.exec("UPDATE changes SET text = 'replacement' WHERE id = 11");
    for (let pass = 0; pass < 2; pass++) {
      await embedAll(db, { ...options, force: true, product: 'a' });
      const after = snapshot();
      expect(after.vectors).toHaveLength(2);
      expect(after.chunks[0]).toMatchObject({ id: 1, change_id: 11, original_text: 'replacement' });
      expect(after.chunks[1]).toEqual(before.chunks[1]);
      expect(after.vectors[1]).toEqual(before.vectors[1]);
      expect(matches('oldword')).toEqual([]);
      expect(matches('replacement')).toEqual([1]);
      const nearest = db.prepare(`
        SELECT ch.id FROM chunks_vec JOIN chunks ch ON ch.id = chunks_vec.rowid
        WHERE chunks_vec.embedding MATCH ? AND k = 2 ORDER BY distance
      `).pluck().all(new Float32Array([11, 1]));
      expect(nearest).toEqual([1, 2]);
    }
    embed.mockClear();
    expect((await embedAll(db, options)).chunksCreated).toBe(0);
    expect(embed).not.toHaveBeenCalled();
  });

  it('refreshes multiple batches without sweeping unrelated vector rows', async () => {
    const { db } = temp;
    db.prepare('INSERT INTO chunks_vec(rowid, embedding) VALUES (?, ?)').run(99n, new Float32Array([9, 9]));
    const before = snapshot();
    embed.mockImplementation(async () => [new Float32Array([3, 4])]);
    const stats = await embedAll(db, { ...options, force: true, batchSize: 1 });
    expect(stats.chunksCreated).toBe(2);
    const after = snapshot();
    expect(after.vectors).toHaveLength(3);
    expect(after.vectors[2]).toEqual(before.vectors[2]);
    expect(after.vectors[0]).not.toEqual(before.vectors[0]);
    expect(after.vectors[1]).not.toEqual(before.vectors[1]);
    expect(db.prepare('SELECT id FROM chunks ORDER BY id').pluck().all()).toEqual([1, 2]);
    expect(db.prepare('SELECT rowid FROM chunks_vec ORDER BY rowid').pluck().all()).toEqual([1, 2, 99]);
  });

  it('rolls the whole batch back when the second vector has the wrong dimension', async () => {
    const before = snapshot();
    temp.db.exec("UPDATE changes SET text = 'replacement' WHERE id = 11");
    embed.mockResolvedValueOnce([new Float32Array([11, 1]), new Float32Array([1])]);
    await expect(embedAll(temp.db, { ...options, force: true })).rejects.toThrow(/dimension/i);
    expect(snapshot()).toEqual(before);
    expect(matches('oldword')).toEqual([1]);
    expect(matches('replacement')).toEqual([]);
  });
});
