// @vitest-environment node
// The class table (kit/theme/classes.ts) against tokens.css: every token in exactly one class; FOLLOWS and KEPT split
// exactly as the references fall (a token follows when its value reads a derived token through any chain); no derived
// token in the shell's frame, and the frame reached only through the line weight; no status or fixed colour derived;
// the density, line and type sizes only from the seed-settable set. Planted tables show each check catches its fault.
import { describe, expect, it } from 'vitest';
import { TOKENS_CSS, tokenMap } from '../../app/conformance/lookTokens';
import { DERIVED, FOLLOWS, KEPT, classOf, type TokenClass } from './classes';
import { KEPT_GEOMETRY, seedMaySet } from './geometry';

type Table = Record<TokenClass, Record<string, readonly string[]>>;
const TABLE: Table = { derived: DERIVED, follows: FOLLOWS, kept: KEPT };

/** Every name tokens.css defines, in any rule or condition. */
const DEFINED = new Set([...TOKENS_CSS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
/** What each token's declarations read, over every declaration of it in tokens.css. */
const READS = new Map<string, Set<string>>();
for (const m of TOKENS_CSS.matchAll(/(--[\w-]+)\s*:([^;{}]*)/g)) {
  const set = READS.get(m[1]!) ?? new Set<string>();
  for (const r of m[2]!.matchAll(/var\(\s*(--[\w-]+)/g)) set.add(r[1]!);
  READS.set(m[1]!, set);
}
/** The derived tokens a token reaches through its references (not itself). */
function reachedDerived(name: string, derived: ReadonlySet<string>): Set<string> {
  const seen = new Set<string>();
  const found = new Set<string>();
  const queue = [...(READS.get(name) ?? [])];
  while (queue.length) {
    const n = queue.pop()!;
    if (seen.has(n)) continue;
    seen.add(n);
    if (derived.has(n)) found.add(n);
    else queue.push(...(READS.get(n) ?? []));
  }
  return found;
}

/** Status and fixed colour families: never derived. */
const STATUS =
  /^--(hx-r-|rc$|flag-|hx-brand-yellow$|hx-danger|hx-on-danger$|hx-tag-bad-|hx-cc-head-bad$|hx-notice-danger|hx-do-danger|hx-warn|hx-on-warn$|hx-tag-warn-|hx-notice-warn|hx-verdict-|hx-feature-|hx-app|auth-meter-|hx-blue-auth-meter$|hx-paper|hx-code-|hx-scrim$|nav-live$|nav-machine-)/;
/** The only seed token a kept frame size may move with: Hoody's own formulas put the line inside the box. */
const FRAME_MAY_READ = ['--bw'];

const flat = (t: Table, c: TokenClass) => Object.values(t[c]).flat();

/** Everything wrong with a table, as plain lines. */
function tableProblems(t: Table): string[] {
  const out: string[] = [];
  const seen = new Map<string, string[]>();
  for (const c of ['derived', 'follows', 'kept'] as const)
    for (const [group, list] of Object.entries(t[c])) for (const n of list) seen.set(n, [...(seen.get(n) ?? []), `${c}.${group}`]);
  for (const n of DEFINED) if (!seen.has(n)) out.push(`unclassed: ${n}`);
  for (const [n, where] of seen) {
    if (!DEFINED.has(n)) out.push(`not a tokens.css token: ${n}`);
    if (where.length > 1) out.push(`classed ${where.length} times: ${n} (${where.join(', ')})`);
  }
  const derived = new Set(flat(t, 'derived'));
  for (const n of flat(t, 'follows')) if (reachedDerived(n, derived).size === 0) out.push(`follows but reads no derived token: ${n}`);
  for (const n of flat(t, 'kept')) {
    const r = [...reachedDerived(n, derived)];
    if (r.length) out.push(`kept but reads derived ${r.join(', ')}: ${n}`);
  }
  for (const n of KEPT_GEOMETRY) {
    if (derived.has(n)) out.push(`shell frame token derived: ${n}`);
    const r = [...reachedDerived(n, derived)].filter((d) => !FRAME_MAY_READ.includes(d));
    if (r.length) out.push(`shell frame token moves with ${r.join(', ')}: ${n}`);
  }
  for (const n of derived) if (STATUS.test(n)) out.push(`status or fixed colour derived: ${n}`);
  for (const n of [...(t.derived.density ?? []), ...(t.derived.line ?? []), ...(t.derived.type ?? []).filter((x) => x.startsWith('--fs-'))])
    if (!seedMaySet(n)) out.push(`size derived outside the seed-settable set: ${n}`);
  return out;
}

/** A copy of the table with one change made to it. */
const planted = (edit: (t: { [C in TokenClass]: Record<string, string[]> }) => void): Table => {
  const t = Object.fromEntries((['derived', 'follows', 'kept'] as const).map((c) => [c, Object.fromEntries(Object.entries(TABLE[c]).map(([g, l]) => [g, [...l]]))])) as {
    [C in TokenClass]: Record<string, string[]>;
  };
  edit(t);
  return t;
};

describe('the token class table', () => {
  it('classes every tokens.css token exactly once, by the references', () => {
    expect(DEFINED.size).toBeGreaterThan(590);
    expect(tableProblems(TABLE)).toEqual([]);
  });
  it("covers every token of Hoody's light and dark maps", () => {
    const names = new Set([...tokenMap('hoody', 'light').keys(), ...tokenMap('hoody', 'dark').keys()]);
    expect(names.size).toBeGreaterThan(590);
    expect([...names].filter((n) => classOf(n) === undefined)).toEqual([]);
  });
  it('classOf answers each class and nothing for an unknown name', () => {
    expect(classOf('--hx-bg')).toBe('derived');
    expect(classOf('--hx-link')).toBe('follows');
    expect(classOf('--topbar-h')).toBe('kept');
    expect(classOf('--hx-danger-solid')).toBe('kept');
    expect(classOf('--no-such-token')).toBeUndefined();
  });
  it('the status colours that follow a role are exactly the listed ones', () => {
    const derived = new Set(flat(TABLE, 'derived'));
    const following = [...DEFINED].filter((n) => STATUS.test(n) && reachedDerived(n, derived).size > 0).sort();
    expect(following).toEqual([...FOLLOWS.status].sort());
  });
  it('the line weight is the only seed the shell frame moves with, and only these frame tokens do', () => {
    const derived = new Set(flat(TABLE, 'derived'));
    expect(KEPT_GEOMETRY.filter((n) => reachedDerived(n, derived).size > 0).sort()).toEqual(['--card-level-row', '--xs-press-out']);
  });
  it('a missing, doubled, unknown or misplaced token is caught', () => {
    expect(tableProblems(planted((t) => void t.kept.other!.splice(t.kept.other!.indexOf('--z-toast'), 1)))).toEqual(['unclassed: --z-toast']);
    expect(tableProblems(planted((t) => void t.kept.other!.push('--hx-bg')))[0]).toMatch(/^classed 2 times: --hx-bg/);
    expect(tableProblems(planted((t) => void t.kept.other!.push('--no-such-token')))).toContain('not a tokens.css token: --no-such-token');
    expect(tableProblems(planted((t) => void (t.follows.colour!.splice(t.follows.colour!.indexOf('--hx-link'), 1), t.kept.other!.push('--hx-link'))))).toContain(
      'kept but reads derived --hx-blue-text: --hx-link',
    );
    expect(
      tableProblems(planted((t) => void (t.kept.other!.splice(t.kept.other!.indexOf('--z-toast'), 1), t.follows.colour!.push('--z-toast')))),
    ).toContain('follows but reads no derived token: --z-toast');
  });
  it('a derived frame token, a frame moved by density, a derived status colour or an outside size is caught', () => {
    const frame = planted((t) => void (t.kept.geometry!.splice(t.kept.geometry!.indexOf('--topbar-zone-pad'), 1), t.derived.density!.push('--topbar-zone-pad')));
    expect(tableProblems(frame)).toContain('shell frame token derived: --topbar-zone-pad');
    expect(tableProblems(frame)).toContain('size derived outside the seed-settable set: --topbar-zone-pad');
    const inset = planted((t) => void (t.kept.other!.splice(t.kept.other!.indexOf('--pad-surface'), 1), t.derived.density!.push('--pad-surface')));
    expect(tableProblems(inset)).toContain('shell frame token moves with --pad-surface: --surface-inset');
    const danger = planted((t) => void (t.kept.status!.splice(t.kept.status!.indexOf('--hx-danger-solid'), 1), t.derived.accent!.push('--hx-danger-solid')));
    expect(tableProblems(danger)).toContain('status or fixed colour derived: --hx-danger-solid');
  });
});
