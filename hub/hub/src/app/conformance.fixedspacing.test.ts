// @vitest-environment node
// All spacing follows the theme: margin, padding and gap take a shared step (kit/tokens.css --sp-*) or a role (--pad-*,
// --gap-*), so that a look can change the room everywhere. The px numbers still written fixed stand in
// conformance/fixedSpacing.allow.json, a count per stylesheet that may only fall (conformance/ratchet.ts); a file without a
// row has none. Not counted: drawings (scripts/lint/spacing-scan.cjs DRAWN), 1 px and positions (inset, top ...).
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { judge, lowerOnDisk, readTable, strict } from './conformance/ratchet';

interface Hit { px: number; line: number; prop: string; value: string; math: boolean; fallback: boolean }
const S = createRequire(import.meta.url)('../../scripts/lint/spacing-scan.cjs') as {
  stepsOf: (css: string) => Map<number, string>;
  fixedSpacing: (file: string, css: string) => Hit[];
  tokenFor: (hit: { px: number }, steps: Map<number, string>) => string | null;
};
const SRC = path.resolve(import.meta.dirname, '..');
const ROWS = path.join(SRC, 'app', 'conformance', 'fixedSpacing.allow.json');
const found = (css: string, file = 'pages/x/x.module.css') => S.fixedSpacing(file, css).map((h) => h.px);
const TOKENS = ':root { --sp-0: 0; --sp-px: 1px; --sp-half: 2px; --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; }';

describe('fixed spacing numbers', () => {
  it('reads px in margin, padding and gap, in math, in a fallback and below zero', () => {
    expect(found('.a { padding: 8px var(--sp-2) 10px; margin-inline: -4px auto; row-gap: 6px; scroll-margin-block: 12px; }')).toEqual([8, 10, -4, 6, 12]);
    expect(found('.a { padding: calc(var(--sp-2) + 3px); gap: var(--g, 5px); }')).toEqual([3, 5]);
  });
  it('leaves 0, 1 px, steps, sizes, borders, positions, custom properties, comments and conditions alone', () => {
    expect(found('@media (width < 600px) { .a { /* gap: 8px */ gap: 0; padding: 1px var(--sp-2); inline-size: 20px; border: 2px solid; inset: 8px; --x: 8px; margin: 0 auto; } }')).toEqual([]);
  });
  it('leaves a drawing alone, by file and by the class a rule draws', () => {
    expect(found('.a { gap: 6px; }', 'kit/steps/AppSketch.module.css')).toEqual([]);
    const css = '.tile .monitor { padding: 6px; } .monitor .name { gap: 6px; } .monitor, .name { gap: 10px; }';
    expect(found(css, 'pages/computers/parts/wall/wall.module.css')).toEqual([6, 10]);
    const inside = '.monitor > b { gap: 5px; } .monitor { &:hover { gap: 7px; } } .card:not(.monitor) { gap: 9px; } .tile:has(.monitor) { gap: 11px; }';
    expect(found(inside, 'pages/computers/parts/wall/wall.module.css')).toEqual([9, 11]);
    const beside = '.monitor + p { gap: 3px; } .monitor > i + i { gap: 5px; } .monitor { .name { gap: 7px; } & + p { gap: 9px; } } :is(.name, .monitor) { gap: 11px; } :is(.monitor .name) { gap: 13px; } :is(.monitor, .glass) { gap: 15px; }';
    expect(found(beside, 'pages/computers/parts/wall/wall.module.css')).toEqual([3, 7, 9, 11, 13]);
    expect(found(':is(.monitor, .glass):is([data-on], [data-off]) { gap: 3px; } .tile:is(.monitor, .glass) { gap: 5px; } .monitor :is(.glass, button) { gap: 7px; } .tile :is(.glass, button) { gap: 9px; }', 'pages/computers/parts/wall/wall.module.css')).toEqual([9]);
    expect(found('.monitor .item:is([data-on], .glass) { gap: 3px; } .monitor :is(.name, .tile):is(.glass, [data-on]) { gap: 5px; } .monitor { .item:is([data-on], .glass) { gap: 7px; } } .monitor :global(:is(.glass, button)) { gap: 9px; } .monitor :is(.glass, button) { gap: 11px; }', 'pages/computers/parts/wall/wall.module.css')).toEqual([3, 5, 7]);
    expect(found('.dots { gap: 8px; margin-block-start: 16px; }', 'kit/states/OffScreen.module.css')).toEqual([16]);
  });
  it('knows the step of an exact number, and refuses a step that is set twice', () => {
    const steps = S.stepsOf(TOKENS);
    expect([8, -12, 2, 1, 6].map((px) => S.tokenFor({ px }, steps))).toEqual(['var(--sp-2)', 'calc(-1 * var(--sp-3))', 'var(--sp-half)', null, null]);
    expect(() => S.stepsOf(`${TOKENS} @media (width < 600px) { :root { --sp-2: 6px; } }`)).toThrow(/--sp-2/);
    expect(() => S.stepsOf(`${TOKENS} :root { --sp-2: 10px; }`)).toThrow(/--sp-2 is set twice/);
  });
});

it('no stylesheet has more fixed spacing numbers than its row', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css')).map((f) => f.split(path.sep).join('/'));
  expect(files.length).toBeGreaterThan(400);
  const steps = S.stepsOf(readFileSync(path.join(SRC, 'kit', 'tokens.css'), 'utf8'));
  const count: Record<string, number> = {};
  const lines: Record<string, string[]> = {};
  for (const f of files)
    for (const h of S.fixedSpacing(f, readFileSync(path.join(SRC, f), 'utf8'))) {
      count[f] = (count[f] ?? 0) + 1;
      const token = h.math || h.fallback ? null : S.tokenFor(h, steps); // there it is often an icon's size
      (lines[f] ??= []).push(`${h.line} ${h.prop} ${h.px}px${token ? ` = ${token}` : ''}`);
    }
  const rows = readTable(ROWS);
  const counts = { spacing: count };
  const { grew, stale } = judge(counts, rows, (_rule, file) => ` (line ${(lines[file] ?? []).join('; ')})`);
  expect(grew, 'use a step or a role of kit/tokens.css (var(--sp-2), var(--gap-block)), so that the room follows the theme; a row in fixedSpacing.allow.json never rises').toEqual([]);
  if (lowerOnDisk(ROWS, counts, rows)) return;
  if (strict()) expect(stale, 'lower these rows (HUB_RATCHET_LOWER=1)').toEqual([]);
});
