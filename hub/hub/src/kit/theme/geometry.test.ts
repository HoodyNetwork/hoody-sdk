// @vitest-environment node
// The geometry split (kit/theme/geometry.ts) against the stylesheets: every tokens.css token that shell/*.css or
// kit/layouts/*.css reads in a declaration that sizes or places a box is in exactly one class, KEPT or SEED; every KEPT
// name is a tokens.css token; a new reader is caught until it is classed.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { TOKENS_CSS } from '../../app/conformance/lookTokens';
import { GEOMETRY_PROP, KEPT_GEOMETRY, SEED_GEOMETRY, seedMaySet } from './geometry';

const SRC = join(import.meta.dirname, '..', '..');
const DEFINED = new Set([...TOKENS_CSS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
/** Every stylesheet under shell/ and kit/layouts/, in folders too. */
const sheetsIn = (dir: string) =>
  readdirSync(join(SRC, dir), { recursive: true, encoding: 'utf8' })
    .map((f) => f.split(sep).join('/'))
    .filter((f) => f.endsWith('.css'))
    .map((f) => `${dir}/${f}`);
const SHEETS = [...sheetsIn('shell'), ...sheetsIn('kit/layouts')];
/** The tokens.css tokens the stylesheets read in a sizing or placing declaration, directly or through a custom property
 *  of their own (`--collapse-size: max(var(--ctl-h-xs), …)` then `inline-size: var(--collapse-size)`): every name a
 *  geometry value reads is followed through the sheets' own custom properties until no new name turns up. */
function geometryReads(...sheets: string[]): Set<string> {
  const local = new Map<string, string[]>();
  const names = new Set<string>();
  const refs = (v: string) => [...v.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]!);
  for (const css of sheets)
    postcss.parse(css).walkDecls((d) => {
      if (d.prop.startsWith('--')) local.set(d.prop, [...(local.get(d.prop) ?? []), d.value]);
      else if (GEOMETRY_PROP.test(d.prop)) for (const n of refs(d.value)) names.add(n);
    });
  const queue = [...names];
  while (queue.length) {
    const n = queue.pop()!;
    for (const v of local.get(n) ?? [])
      for (const r of refs(v))
        if (!names.has(r)) {
          names.add(r);
          queue.push(r);
        }
  }
  return new Set([...names].filter((n) => DEFINED.has(n)));
}
const isSeed = (name: string) => SEED_GEOMETRY.some((re) => re.test(name));
const unclassed = (reads: Iterable<string>) => [...reads].filter((n) => !KEPT_GEOMETRY.includes(n) && !isSeed(n)).sort();

describe('the geometry split', () => {
  const reads = geometryReads(...SHEETS.map((f) => readFileSync(join(SRC, f), 'utf8')));
  it('reads the shell and layout stylesheets', () => {
    expect(SHEETS.length).toBeGreaterThan(20);
    expect(reads.size).toBeGreaterThan(60);
  });
  it('every token the shell or a layout sizes or places with is classed KEPT or SEED', () => {
    expect(unclassed(reads), 'put each in KEPT_GEOMETRY or SEED_GEOMETRY (kit/theme/geometry.ts)').toEqual([]);
  });
  it('no token is in both classes, and every KEPT name is a tokens.css token', () => {
    expect(KEPT_GEOMETRY.filter(isSeed)).toEqual([]);
    expect(KEPT_GEOMETRY.filter((n) => !DEFINED.has(n))).toEqual([]);
    expect(new Set(KEPT_GEOMETRY).size).toBe(KEPT_GEOMETRY.length);
  });
  it('the shell frame is kept: the bar height, the sidebar and rail widths, the content width', () => {
    for (const n of ['--topbar-h', '--topbar-zone-pad', '--topbar-zone-inset', '--sidebar-w', '--rail-w', '--bottom-nav-h', '--content-max']) expect(seedMaySet(n), n).toBe(false);
    for (const n of ['--bw', '--pad-card', '--gap-actions', '--fs-xl', '--r-card']) expect(seedMaySet(n), n).toBe(true);
    expect(seedMaySet('--r-card-x')).toBe(false);
    expect(seedMaySet('--bw-notice')).toBe(false);
  });
  it('the page gutter, the drawer widths and foot, and the xs control height are kept', () => {
    for (const n of ['--pad-page', '--drawer-md', '--drawer-lg', '--drawer-foot-h', '--ctl-h-xs']) {
      expect(seedMaySet(n), n).toBe(false);
      expect(KEPT_GEOMETRY, n).toContain(n);
    }
  });
  it('a new sizing read of an unclassed token is caught, also through a custom property; a colour read is not geometry', () => {
    const name = [...DEFINED].find((n) => n.startsWith('--hx-') && !KEPT_GEOMETRY.includes(n))!;
    expect(unclassed(geometryReads(`.a { inline-size: calc(var(${name}) * 2); }`))).toEqual([name]);
    expect(unclassed(geometryReads(`.a { --side: max(var(${name}), 4px); --box: var(--side); block-size: var(--box); }`))).toEqual([name]);
    expect(unclassed(geometryReads(`.a { color: var(${name}); }`))).toEqual([]);
    expect(unclassed(geometryReads(`.a { --tint: var(${name}); color: var(--tint); }`))).toEqual([]);
  });
  it('a read with space inside var(), a flex or transform length, and a sheet in a folder are caught too', () => {
    const name = [...DEFINED].find((n) => n.startsWith('--hx-') && !KEPT_GEOMETRY.includes(n))!;
    expect(unclassed(geometryReads(`.a { inline-size: var( ${name} ); }`))).toEqual([name]);
    expect(unclassed(geometryReads(`.a { flex: 0 0 var(${name}); }`))).toEqual([name]);
    expect(unclassed(geometryReads(`.a { transform: translateX(var(${name})); }`))).toEqual([name]);
    expect(SHEETS).toContain('kit/layouts/anatomy/anatomy.module.css');
    expect(SHEETS).toContain('shell/install/InstallApp.module.css');
  });
});
