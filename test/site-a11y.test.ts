import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SITE_ROOT = resolve(process.cwd(), 'site');

function relativeLuminance(hex: string): number {
  const clean = hex.replace(/^#/, '');
  const rgb = [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
}

function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('site WCAG 2.2 AA accessibility invariants (Wave G16)', () => {
  it('defines WCAG AA light-mode and dark-mode accent contrast in starlight-custom.css', () => {
    const css = readFileSync(resolve(SITE_ROOT, 'src/styles/starlight-custom.css'), 'utf-8');
    const lightMatch = css.match(/:root\[data-theme='light'\]\s*\{([^}]+)\}/);
    const darkMatch = css.match(/:root,\s*:root\[data-theme='dark'\]\s*\{([^}]+)\}/);
    expect(lightMatch).not.toBeNull();
    expect(darkMatch).not.toBeNull();

    const extract = (block: string) =>
      Object.fromEntries(
        Array.from(block.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)).map((m) => [
          m[1]!,
          m[2]!.toLowerCase(),
        ]),
      );

    const light = extract(lightMatch![1]!);
    const dark = extract(darkMatch![1]!);

    expect(contrastRatio(light['--sl-color-accent']!, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--sl-color-accent']!, '#f6f6f6')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--sl-color-accent-high']!, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark['--sl-color-accent']!, '#09090b')).toBeGreaterThanOrEqual(4.5);
  });

  it('prevents 320px horizontal overflow and provides >= 3:1 border contrast in global.css', () => {
    const css = readFileSync(resolve(SITE_ROOT, 'src/styles/global.css'), 'utf-8');
    expect(css).toContain('min-width: 0');
    const edgeMatch = css.match(/--color-edge:\s*(#[0-9a-fA-F]{6})/);
    expect(edgeMatch).not.toBeNull();
    expect(contrastRatio(edgeMatch![1]!, '#09090b')).toBeGreaterThanOrEqual(3.0);
  });

  it('sets decorative empty logo.alt and wires Starlight Search accessibility override', () => {
    const cfg = readFileSync(resolve(SITE_ROOT, 'astro.config.mjs'), 'utf-8');
    expect(cfg).toMatch(/alt:\s*''/);
    expect(cfg).toContain("Search: './src/components/Search.astro'");

    const search = readFileSync(resolve(SITE_ROOT, 'src/components/Search.astro'), 'utf-8');
    expect(search).toContain('button[data-open-modal] kbd');
    expect(search).toContain('aria-hidden');
    expect(search).toContain('.sl-markdown-content table');
  });

  it('makes landing-page scrollable containers keyboard focusable and fills cs-actions-v1 table headers', () => {
    const index = readFileSync(resolve(SITE_ROOT, 'src/pages/index.astro'), 'utf-8');
    expect(index).toContain("setAttribute('tabindex', '0')");

    const md = readFileSync(resolve(SITE_ROOT, 'src/content/docs/handbook/cs-actions-v1.md'), 'utf-8');
    expect(md).not.toMatch(/^\|\s*\|/m);
  });
});
