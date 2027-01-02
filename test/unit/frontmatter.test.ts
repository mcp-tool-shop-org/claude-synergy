import { describe, it, expect } from 'vitest';
import { parseFrontmatter } from '../../src/frontmatter.js';

describe('Wave G21 safe Markdown frontmatter parsing', () => {
  it('parses standard YAML frontmatter cleanly', () => {
    const md = [
      '---',
      'version: "1.2.3"',
      'product: claude-code',
      '---',
      '# Release Notes',
      '- Added feature',
    ].join('\n');
    const parsed = parseFrontmatter(md);
    expect(parsed.data).toEqual({ version: '1.2.3', product: 'claude-code' });
    expect(parsed.content).toContain('# Release Notes');
  });

  it('rejects ---js and ---javascript frontmatter without executing embedded code', () => {
    let sideEffect = false;
    (globalThis as Record<string, unknown>).__waveG21RceProbe = () => {
      sideEffect = true;
    };
    try {
      const jsPayload = [
        '---js',
        '{ version: (globalThis.__waveG21RceProbe(), "pwned") }',
        '---',
        'body',
      ].join('\n');
      expect(() => parseFrontmatter(jsPayload)).toThrow(/disabled/i);
      expect(sideEffect).toBe(false);

      const javascriptPayload = [
        '---javascript',
        '{ version: (globalThis.__waveG21RceProbe(), "pwned") }',
        '---',
        'body',
      ].join('\n');
      expect(() => parseFrontmatter(javascriptPayload)).toThrow(/disabled/i);
      expect(sideEffect).toBe(false);
    } finally {
      delete (globalThis as Record<string, unknown>).__waveG21RceProbe;
    }
  });
});
