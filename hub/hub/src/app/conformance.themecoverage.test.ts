// @vitest-environment node
// Theme coverage: the sizes, type and corners a look's tokens cannot reach (conformance/themeCoverage.ts), counted per
// file against conformance/themecoverage.allow.json. A file may not gain one and no new file may join: a new one is a
// token, or a reviewed row. A file wired to tokens lowers its row (HUB_RATCHET_LOWER=1 only lowers).
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { judge, lowerOnDisk, readTable, strict, type Table } from './conformance/ratchet';
import { COVERAGE_KINDS, coverageHits, coverageScanned, liveCoverageHits, SCRIPT_KINDS } from './conformance/themeCoverage';

const SRC = join(import.meta.dirname, '..');
const TABLE = join(import.meta.dirname, 'conformance', 'themecoverage.allow.json');
const KINDS = [...Object.keys(COVERAGE_KINDS), ...Object.keys(SCRIPT_KINDS)].sort();

describe('theme coverage ratchet', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((f) => f.split(sep).join('/')).filter(coverageScanned);
  const counts: Table = Object.fromEntries(KINDS.map((k) => [k, {}]));
  // The first reading on its own too (themeCoverage.ts liveCoverageHits): the table holds it exactly as it holds the
  // count, so a size the wider reading still counts never keeps a row the first reading no longer fills.
  const firstCounts: Table = Object.fromEntries(KINDS.map((k) => [k, {}]));
  for (const f of files) {
    const text = readFileSync(join(SRC, f), 'utf8');
    for (const [k, n] of Object.entries(coverageHits(f, text))) counts[k]![f] = n!;
    for (const [k, n] of Object.entries(liveCoverageHits(f, text))) firstCounts[k]![f] = n!;
  }
  const rows = readTable(TABLE);
  const verdict = judge(counts, rows);
  const firstVerdict = judge(firstCounts, rows);
  it('reads stylesheets and script', () => {
    expect(files.some((f) => f.endsWith('.ts'))).toBe(true);
    expect(files.some((f) => f.endsWith('.css'))).toBe(true);
  });
  it('no file gained a size, weight, line height or corner a theme cannot reach', () => {
    expect(verdict.grew, 'take the value from a token in kit/tokens.css; rows in app/conformance/themecoverage.allow.json never rise').toEqual([]);
    expect(firstVerdict.grew).toEqual([]);
  });
  it('the table holds every kind and no other', () => expect(Object.keys(rows).sort()).toEqual(KINDS));
  it.runIf(strict() || process.env.HUB_RATCHET_LOWER === '1')('no row is stale (integration gate)', () => {
    if (lowerOnDisk(TABLE, counts, rows)) return;
    expect(verdict.stale).toEqual([]);
    expect(firstVerdict.stale).toEqual([]);
  });
});

describe('what the gate counts', () => {
  const css = (code: string, file = 'pages/x/a.module.css') => coverageHits(file, code);
  it('a font size as a length, alone or in the font shorthand, not a token or a keyword', () => {
    expect(css('.a { font-size: 13px; } .b { font-size: calc(var(--fs-2) + 1px); } .c { font: 600 12px/1 var(--font-mono); }')['css.font-size']).toBe(3);
    expect(css('.a { font-size: var(--fs-2); } .b { font-size: inherit; } .c { font: inherit; } /* font-size: 12px */')['css.font-size']).toBeUndefined();
  });
  it('a raw weight or line height in a page stylesheet, never in the kit (stylelint holds those)', () => {
    expect(css('.a { font-weight: 600; } .b { line-height: 1.4; } .c { line-height: 18px; } .d { font-weight: bold; }')['css.page-type']).toBe(4);
    expect(css('.a { font-weight: var(--fw-bold); } .b { line-height: 1; } .c { line-height: var(--lh-body); }')['css.page-type']).toBeUndefined();
    expect(css('.a { font-weight: 600; }', 'kit/a.module.css')['css.page-type']).toBeUndefined();
    expect(css('.a { font-weight: 600; }', 'standalone/FirstRun.module.css')['css.page-type']).toBe(1);
  });
  it('a border or outline width as a length, alone or in the shorthand, not a token or a radius', () => {
    expect(css('.a { border: 1px solid var(--hx-line); } .b { border-block-end-width: 2px; } .c { outline: 2px solid red; } .d { border-inline-start: 0.5rem solid; }')['css.border-width']).toBe(4);
    expect(css('.a { border: var(--bw) solid var(--hx-line); } .b { border-radius: 4px; } .c { border-color: red; } .d { outline-offset: 2px; }')['css.border-width']).toBeUndefined();
  });
  it('a border or outline width in any unit, any case, or a width keyword', () => {
    expect(css('.a { border: 1pt solid; } .b { border-width: 1PX; } .c { border: thin solid; } .d { outline: medium solid; } .e { BORDER-TOP: 2Px solid; } .f { border-block-end: 0.5mm solid; } .g { outline-width: thick; }')['css.border-width']).toBe(7);
    expect(css('.a { border: var(--bw-thin) solid var(--fw-medium); } .b { border-style: solid; } .c { border-radius: 2PX; } .d { font-weight: medium; }')['css.border-width']).toBeUndefined();
    // Viewport, container and root-font units, and a number with an exponent.
    expect(css('.a { border: 1vw solid; } .b { border-width: 1cqw; } .c { border: 1rch solid; } .d { outline: 1e0px solid; } .e { border-top: 2DVH solid; } .f { outline-width: 1vmin; } .g { border: 1rem solid; } .h { border: 1ex solid; }')['css.border-width']).toBe(8);
  });
  it('a row the first reading no longer fills is stale, whatever the wider reading counts', () => {
    // A counted `1px` rewritten as `thin`: the wider reading still counts one, the first counts none, so the row of
    // one written for the `1px` is stale on the first reading (as the table held it before the wider reading).
    const file = 'pages/files/files.module.css';
    const text = '.a { border: thin solid var(--hx-line); }';
    expect(coverageHits(file, text)['css.border-width']).toBe(1);
    expect(liveCoverageHits(file, text)['css.border-width']).toBeUndefined();
    const rows: Table = { 'css.border-width': { [file]: 1 } };
    expect(judge({ 'css.border-width': { ...liveCoverageHits(file, text) } }, rows).stale).toEqual([`css.border-width  ${file}: row 1, counted 0`]);
    expect(judge({ 'css.border-width': { [file]: coverageHits(file, text)['css.border-width']! } }, rows).stale).toEqual([]);
  });
  it('the count is never under the first reading, in any kind', () => {
    const samples: Array<[string, string]> = [
      ['pages/a/a.module.css', '.a { border: 1px solid; font-size: 12px; border-radius: 0; stroke-width: 2; } .b { outline: 2PX solid; }'],
      ['pages/a/B.tsx', "const a = <div style={{ width: sizes[1] ?? 24, height: [12, 24][i], top: (a || 2) ? 40 : 24 }}><path strokeWidth={big ? 2 : 1} /></div>;"],
      ['kit/layouts/A.ts', "ctx.font = '600 12px Geist';"],
    ];
    for (const [file, text] of samples) {
      const all = coverageHits(file, text);
      for (const [kind, n] of Object.entries(liveCoverageHits(file, text))) expect(all[kind as keyof typeof all], `${file} ${kind}`).toBeGreaterThanOrEqual(n!);
    }
  });
  it('a square corner written as 0', () => {
    expect(css('.a { border-radius: 0; } .b { border-start-end-radius: 0px; } .c { border-radius: 0 !important; }')['css.radius-zero']).toBe(3);
    expect(css('.a { border-radius: var(--r-0); } .b { border-radius: 0 var(--r-1); }')['css.radius-zero']).toBeUndefined();
  });
  it('a polygon cut with a length, not one made of tokens and percentages', () => {
    expect(css('.a { clip-path: polygon(0 0, 100% 0, 100% calc(100% - 8px), 0 100%); }')['css.polygon']).toBe(1);
    expect(css('.a { clip-path: polygon(calc(100% - var(--c)) 0, 8px 100%); }')['css.polygon']).toBe(1);
    expect(css('.a { clip-path: polygon(0 0, 100% 0, 100% calc(100% - var(--cut)), 0 100%); }')['css.polygon']).toBeUndefined();
  });
  it('a stroke width as a number', () => {
    expect(css('.a { stroke-width: 1.5; }')['css.stroke-width']).toBe(1);
    expect(css('.a { stroke-width: var(--bw); }')['css.stroke-width']).toBeUndefined();
  });
  it('an SVG stroke width or font size in a component, quoted either way, with or without px', () => {
    const tsx = (code: string) => coverageHits('kit/a.tsx', code)['tsx.svg-size'];
    expect(tsx('const a = <g><path strokeWidth="2" /><text fontSize={10.5} /><path strokeWidth=\'1.5\' /><text fontSize="12px" /><text fontSize={\'11px\'} /></g>;')).toBe(5);
    expect(tsx('const a = <g><path strokeWidth={w} /><text fontSize="var(--fs-1)" /></g>; // strokeWidth="2"')).toBeUndefined();
    // Each literal the attribute can take counts, through a condition or a fallback.
    expect(tsx("const a = <g><text fontSize={big ? '14px' : '12px'} /><path strokeWidth={w ?? 2} /></g>;")).toBe(3);
  });
  it('a number in an inline style, not a unitless property, a zero, or arithmetic', () => {
    const tsx = (code: string) => coverageHits('pages/a/B.tsx', code)['tsx.style-number'];
    expect(tsx("const a = <div style={{ width: 12, fontWeight: 600, height: open ? 40 : 0, marginTop: -4 }} />;")).toBe(4);
    expect(tsx("const a = <div style={{ flex: 1, opacity: 0.5, zIndex: 2, width: 0, height: n * 2, '--q': 12 / count }} />;")).toBeUndefined();
  });
  it('a number in an inline style through a fallback, as through a condition', () => {
    const tsx = (code: string) => coverageHits('shell/a.tsx', code)['tsx.style-number'];
    expect(tsx('const a = <div style={{ width: option ?? 24 }} />;')).toBe(1);
    expect(tsx('const a = <div style={{ width: option || 24 }} />;')).toBe(1);
    expect(tsx('const a = <div style={{ width: (option ?? 24), height: big ? 40 : (h || 32) }} />;')).toBe(3);
    // keeps: the ternary, a zero fallback and a unitless property stay as before.
    expect(tsx('const a = <div style={{ width: option ? option : 24 }} />;')).toBe(1);
    // An index picks a value, it is not one: never counted, through a fallback or not.
    expect(tsx('const a = <div style={{ width: sizes[1] ?? 24 }} />;')).toBe(1);
    expect(tsx('const a = <div style={{ width: sizes[1] || fallback, height: sizes[2], top: big ? rows[3] : 0, left: arr[i ?? 1] }} />;')).toBeUndefined();
    // A condition's test picks a value, it is not one: never counted.
    expect(tsx("const a = <div style={{ width: (a || 2) ? '100%' : '50%', height: (n ?? 3) ? h : 0, top: 4 ? x : y }} />;")).toBeUndefined();
    // keeps: both branches of a condition are values.
    expect(tsx("const a = <div style={{ width: (a || 2) ? 40 : 24 }} />;")).toBe(2);
    // keeps: the numbers of a list read by index are each a value.
    expect(tsx('const a = <div style={{ width: [12, 24][i] }} />;')).toBe(2);
    expect(tsx('const a = <div style={{ width: option ?? 0, opacity: o ?? 0.5, height: h ?? n * 2 }} />;')).toBeUndefined();
  });
  it('a number in an inline style through a guard, a type assertion or a choice of objects', () => {
    const tsx = (code: string) => coverageHits('pages/a/B.tsx', code)['tsx.style-number'];
    expect(tsx('const a = <div style={{ width: w ?? 12, height: h || 40, top: open && 8 }} />;')).toBe(3);
    expect(tsx('const a = <div style={{ width: 12, fontWeight: 600 } as CSSProperties} />;')).toBe(2);
    expect(tsx('const a = <div style={({ width: 12 } satisfies CSSProperties)} />;')).toBe(1);
    expect(tsx('const a = <div style={open ? { width: 12 } : { width: 0, height: 4 }} />;')).toBe(2);
    expect(tsx('const a = <div style={s ?? { borderWidth: 2 }} />;')).toBe(1);
    expect(tsx('const a = <div style={s as CSSProperties} />;')).toBeUndefined();
  });
  it('a number in an object spread into an inline style', () => {
    const tsx = (code: string) => coverageHits('pages/a/B.tsx', code)['tsx.style-number'];
    expect(tsx('const a = <div style={{ ...(big && { borderWidth: 2 }) }} />;')).toBe(1);
    expect(tsx('const a = <div style={{ ...(open ? { width: 12 } : {}), height: 4 }} />;')).toBe(2);
    expect(tsx('const a = <div style={{ ...base, width: 12 }} />;')).toBe(1);
    expect(tsx("const a = <div style={{ width: widths[1] ?? 'auto', height: sizes.lg }} />;")).toBeUndefined();
    expect(tsx('const a = <div style={{ width: widths[1] ?? 12 }} />;')).toBe(1);
    // A size chosen from a list written in place.
    expect(tsx('const a = <div style={{ borderWidth: [1, 2][size] }} />;')).toBe(2);
  });
  it('an SVG size counts each value the attribute can take', () => {
    const tsx = (code: string) => coverageHits('kit/a.tsx', code)['tsx.svg-size'];
    expect(tsx('const a = <g><text fontSize={n > 1 ? 14 : 12} /><path strokeWidth={big && 3} /></g>;')).toBe(4);
    expect(tsx('const a = <g><text fontSize={(14 as number)} /></g>;')).toBe(1);
    expect(tsx('const a = <path strokeWidth={widths[2] ?? 1.5} />;')).toBe(2);
    expect(tsx('const a = <path strokeWidth={{ sm: 1, md: 2 }[size]} />;')).toBe(2);
  });
  it('a px length in a script string or template: a canvas font, an inline style', () => {
    const ts = (code: string) => coverageHits('kit/layouts/A.ts', code)['ts.px-string'];
    expect(ts("ctx.font = '600 12px Geist'; const w = `calc(${n}px + 12px)`; el.style.width = \"240px\";")).toBe(3);
    // A length computed at run time is not a literal: `${n}px` takes whatever n is.
    expect(ts("// '12px' in a comment\nconst a = 'var(--sp-2)'; const b = 12; const c = `${n}px`;")).toBeUndefined();
  });
  it('reads sources only: no tests, scenarios, declarations, gallery or token files', () => {
    expect(['kit/a.module.css', 'pages/b/C.tsx', 'kit/layouts/DataTableLayout.ts'].every(coverageScanned)).toBe(true);
    expect(['kit/a.test.tsx', 'kit/a.scenario.tsx', 'kit/a.d.ts', 'kit/gallery/kit2.tsx', 'kit/tokens.css', 'kit/themes/paper.css', 'kit/looks.after.css'].some(coverageScanned)).toBe(false);
  });
});
