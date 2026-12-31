// The looks (shell/looks.ts, "Style" in the account menu): each is kit/themes/<name>.css, token values over
// kit/tokens.css and nothing else. This keeps the parts of a look in step and each stylesheet in its allowed shape:
//   - the shipped list (LOOKS), the stylesheets in kit/themes/ and their imports (app/main.tsx and standalone/entry.tsx,
//     after tokens.css) name the same looks, and the looks public/auth/fouc.js draws before the first paint are those a
//     built Hub offers (LOOKS but the held ones, HELD_LOOKS);
//   - a look's stylesheet holds only `:root[data-hx-look="<name>"]` rules (light), with `[data-hx-theme="dark"]` (dark)
//     and optionally `[data-hx-hl="<highlight>"]` after it; no at-rule, no other selector, no !important, no url();
//     a skin (SKINS, a look that stands on Studio) holds the same rules on `data-hx-skin`;
//   - it sets only custom properties tokens.css defines, never a control size below the default, never a font a Hub
//     page cannot load, never a dashed line outside the five kit line tokens, and every var() it reads is a token;
//   - the conditions: a look rule outranks tokens.css's :root under a coarse pointer, a phone window, reduced motion and
//     performance mode, so kit/looks.after.css sets each of those blocks again over every look, loaded after the looks,
//     and is kept equal to tokens.css here; a look's highlight rules (which would outrank the copies) set none of them;
//   - it is complete in dark: a colour it sets in light that tokens.css gives a dark value is set in its dark rule too
//     (otherwise its light value, the later rule of the same specificity, would win over the default dark one).
// The colours themselves are judged per look by the colour tests (kit/theme.tokens-contrast.test.ts and its siblings),
// through app/conformance/lookTokens.ts, whose reading of the default this file pins to the tests' own.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as Looks from '../shell/looks';
import postcss from 'postcss';
import {
  CONDITIONAL,
  conditionalBlocks,
  conditionCopies,
  conditionCopiesHold,
  copySelector,
  DEFAULT,
  HIGHLIGHTS,
  LOOK_NAMES,
  normSelector,
  sheetShape,
  stripComments,
  THEME_FILES,
  TOKEN_CONDITIONS,
  tokenMap,
  TOKENS_CSS,
  topRules,
} from './conformance/lookTokens';
import { SIZE_NAME } from '../kit/theme/rules';

const SRC = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');
// The look a new visitor gets (DEFAULT_LOOK) and the base look every other one is laid over (BASE_LOOK, here DEFAULT).
const { LOOK_NAMES: NAMED, LOOKS, BASE_LOOK, DEFAULT_LOOK } = Looks;
/** The looks held back while they are redone (shell/looks.ts HELD_LOOKS): read so a list without it is none held. */
const HELD_LOOKS: readonly string[] = (Looks as { HELD_LOOKS?: readonly string[] }).HELD_LOOKS ?? [];

// ── What tokens.css allows a look to set ─────────────────────────────────────────────────────────────────────────
/** Every custom property tokens.css declares. */
const DEFINED = new Set([...TOKENS_CSS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));

// The conditional blocks of tokens.css (TOKEN_CONDITIONS) and the tokens they set (CONDITIONAL): lookTokens.ts. A look's
// highlight rules may not set those tokens (they would outrank the copies in kit/looks.after.css).

/** The five tokens that may draw a dashed line (stylelint NAV_ITEM_LINE). */
const DASHED_OK = new Set(['--hx-nav-line-item', '--hx-section-rail', '--hx-card-rail-line', '--hx-ledger-line', '--hx-ledger-head-line']);
/** Every height, hit-area and touch token tokens.css defines (a name with an `-h` or `hit` part, the touch floor and gap,
 *  the toggle box), read from tokens.css rather than listed, so a new one is judged too. */
const SIZE_TOKENS: ReadonlySet<string> = new Set([...DEFINED].filter((t) => SIZE_NAME.test(t)));
const SIZE = { test: (k: string) => SIZE_TOKENS.has(k) };
/** The font families a Hub page can draw: those tokens.css names (the shipped faces and the system stacks) and the
 *  faces the Hub's stylesheets declare. */
const FAMILIES = new Set(
  [TOKENS_CSS, read('kit/base.css'), readFileSync(join(SRC, '..', '..', 'public', 'auth', 'hub-fonts.css'), 'utf8')].flatMap((t) =>
    [...stripComments(t).matchAll(/"([^"]+)"/g)].map((m) => m[1]!).filter((f) => !/[/.]/.test(f)),
  ),
);
const FLAG_FACE = 'Twemoji Country Flags';
/** A colour written out (hex, a colour function, a named colour the token files use). */
const RAW_COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|\b(?:white|black)\b/i;

const px = (v: string | undefined) => {
  const m = /^(\d+(?:\.\d+)?)px$/.exec(v ?? '');
  return m ? Number(m[1]) : null;
};
/** A token's value with var() chains followed (one plain value), or undefined. */
function resolved(map: Map<string, string>, name: string, depth = 0): string | undefined {
  const v = map.get(name);
  if (v === undefined || depth > 20) return undefined;
  const m = /^var\((--[\w-]+)\)$/.exec(v.trim());
  return m ? resolved(map, m[1]!, depth + 1) : v.trim();
}

/** `value` with every var() it reads replaced by that token's own value in `map`, all the way down; null when a token
 *  it reaches is on a var() loop (`seen`: the tokens already being expanded, the one that holds `value` first). */
export function expandVars(map: Map<string, string>, value: string, seen: readonly string[] = []): string | null {
  let loop = false;
  const out = value.replace(/var\(\s*(--[\w-]+)\s*\)/g, (whole, t: string) => {
    if (seen.includes(t)) {
      loop = true;
      return whole;
    }
    const v = map.get(t);
    if (v === undefined) return whole;
    const e = expandVars(map, v, [...seen, t]);
    if (e === null) loop = true;
    return e ?? whole;
  });
  return loop ? null : out;
}

/** The var() loop `start` reaches in `map` (the tokens on it, the first one again at the end), or null. A token on a
 *  loop, or reading one, is invalid when computed: the browser draws its initial value, whatever the look meant. */
export function varLoop(map: Map<string, string>, start: string): string[] | null {
  const path: string[] = [];
  const done = new Set<string>();
  const walk = (t: string): string[] | null => {
    const at = path.indexOf(t);
    if (at >= 0) return [...path.slice(at), t];
    if (done.has(t)) return null;
    const v = map.get(t);
    if (v === undefined) return null;
    path.push(t);
    for (const m of v.matchAll(/var\(\s*(--[\w-]+)/g)) {
      const found = walk(m[1]!);
      if (found) return found;
    }
    path.pop();
    done.add(t);
    return null;
  };
  return walk(start);
}

/** What is wrong with one look's stylesheet (comments stripped), each problem in words. */
export function themeProblems(name: string, css: string): string[] {
  const bad: string[] = [];
  // The shape, as the browser parses it: top-level rules holding declarations only.
  let sheet: postcss.Root;
  try {
    sheet = postcss.parse(css);
  } catch (e) {
    return [`does not parse: ${String(e)}`];
  }
  sheet.walk((n) => {
    if (n.type === 'atrule') bad.push(`an at-rule @${n.name} (a look is token values only: no @media, @import, @font-face)`);
    else if (n.type === 'rule' && n.parent?.type !== 'root') bad.push(`a nested rule ${n.selector} (a look's rules hold declarations only)`);
    else if (n.type === 'decl' && n.important) bad.push(`${n.prop}: !important`);
  });
  const rules = topRules(css);
  const esc = name.replace(/[^\w-]/g, '');
  const { look: stands, skin } = Looks.lookMarks(name);
  const light = `:root[${skin === null ? 'data-hx-look' : 'data-hx-skin'}="${esc}"]`;
  const dark = `${light}[data-hx-theme="dark"]`;
  const shapes = new Set([light, dark, ...HIGHLIGHTS.flatMap((h) => [`${light}[data-hx-hl="${h}"]`, `${dark}[data-hx-hl="${h}"]`])]);
  const seen = new Set<string>();
  for (const r of rules) {
    const sel = r.selector;
    if (!shapes.has(sel)) bad.push(`selector ${r.selector}: only ${light}, ${dark} and those with [data-hx-hl="<highlight>"]`);
    if (seen.has(sel)) bad.push(`selector ${r.selector} twice (one rule each)`);
    seen.add(sel);
    for (const [prop, value] of r.decls) {
      const at = `${r.selector} ${prop}`;
      if (!prop.startsWith('--')) { bad.push(`${at}: not a token (a look sets token values only)`); continue; }
      if (!DEFINED.has(prop)) bad.push(`${at}: no such token in kit/tokens.css`);
      if (CONDITIONAL.has(prop) && /data-hx-hl/.test(r.selector)) bad.push(`${at}: tokens.css sets it under a condition (pointer, window, motion or performance mode), which a highlight rule would undo over kit/looks.after.css`);
      if (/url\(|expression\(/i.test(value)) bad.push(`${at}: url() or expression()`);
      if (/\bdashed\b/i.test(value) && !DASHED_OK.has(prop)) bad.push(`${at}: a dashed line (only the five kit line tokens may draw one)`);
      for (const m of value.matchAll(/var\(\s*(--[\w-]+)/g)) if (!DEFINED.has(m[1]!)) bad.push(`${at}: reads ${m[1]}, which is no token`);
      if (prop.startsWith('--font')) {
        for (const m of value.matchAll(/"([^"]+)"/g)) if (!FAMILIES.has(m[1]!)) bad.push(`${at}: the font "${m[1]}" does not ship (font-src 'self': only the Hub's own faces and system ones)`);
        // The stack as drawn in this rule's own state: every token it reads stands for that token's stack as THIS look
        // leaves it (the look's values over the defaults), so a look that also changes a token it reads is judged on
        // the stack that results. A stack on a var() loop draws nothing the look meant: refused below.
        const mode = /data-hx-theme=/.test(r.selector) ? 'dark' : 'light';
        const hl = /data-hx-hl="([^"]+)"/.exec(r.selector)?.[1] ?? '';
        const base = expandVars(tokenMap(DEFAULT, mode, hl), `var(${prop})`) ?? '';
        const drawn = expandVars(tokenMap(name, mode, hl, css), value, [prop]);
        if (drawn !== null && base.includes(FLAG_FACE) && !drawn.includes(FLAG_FACE)) bad.push(`${at}: drops "${FLAG_FACE}" (country flags draw from it on every system)`);
      }
    }
  }
  if (!seen.has(light)) bad.push(`no light rule ${light}`);
  if (!seen.has(dark)) bad.push(`no dark rule ${dark}`);
  // Complete in dark: a colour written out in light, on a token tokens.css changes in dark, is set in dark as well. (A
  // value made only of other tokens, such as var(--hx-sec-bg), may stand for both: it resolves against the dark values.)
  const darkDefaults = new Set(topRules(TOKENS_CSS).filter((r) => r.selector === ':root[data-hx-theme="dark"]').flatMap((r) => r.decls.map(([k]) => k)));
  const lightSet = rules.filter((r) => r.selector === light).flatMap((r) => r.decls);
  // Under a skin the dark rule of the look it stands on outranks the skin's light one, so what that rule sets is set.
  const beneath = skin === null ? [] : topRules(THEME_FILES.get(stands!)!).filter((r) => r.selector === `:root[data-hx-look="${stands}"][data-hx-theme="dark"]`);
  const darkSet = new Set([...beneath, ...rules.filter((r) => r.selector === dark)].flatMap((r) => r.decls.map(([k]) => k)));
  for (const [k, v] of lightSet)
    if (darkDefaults.has(k) && !darkSet.has(k) && RAW_COLOUR.test(v)) bad.push(`${k}: a colour set in light, not in dark (its light value would win over the default dark one)`);
  // Sizes only go up, in both themes and under every highlight.
  for (const mode of ['light', 'dark'] as const)
    for (const hl of ['', ...HIGHLIGHTS]) {
      const mine = tokenMap(name, mode, hl, css);
      const base = tokenMap(DEFAULT, mode, hl);
      const where = hl ? `${mode} ${hl}` : mode;
      for (const r of rules) for (const [k] of r.decls) {
        if (!SIZE.test(k)) continue;
        const [a, b] = [px(resolved(mine, k)), px(resolved(base, k))];
        if (a === null || b === null) bad.push(`${where} ${k}: a size that cannot be judged (${resolved(mine, k)})`);
        else if (a < b) bad.push(`${where} ${k}: ${a}px is below the default ${b}px (sizes only go up)`);
      }
      // No token the look sets sits on, or reads, a var() loop in the look as drawn (its values over the defaults).
      for (const r of rules) for (const [k] of r.decls) {
        if (!k.startsWith('--')) continue;
        const loop = varLoop(mine, k);
        if (loop) bad.push(`${where} ${k}: reads a var() loop (${loop.join(' -> ')}), which the browser draws as nothing`);
      }
    }
  return [...new Set(bad)];
}

describe('the looks are named the same everywhere', () => {
  const offered = LOOKS.filter((l) => l !== DEFAULT);

  it('a skin stands on a shipped look and is drawn with both names; every other look with its own', () => {
    expect(THEME_FILES.has(Looks.SKIN_BASE)).toBe(true);
    for (const l of LOOKS) {
      const skin = (Looks.SKINS as readonly string[]).includes(l);
      expect(Looks.lookMarks(l), l).toEqual(skin ? { look: 'studio', skin: l } : { look: l === DEFAULT ? null : l, skin: null });
    }
    // Loaded after the look it stands on, whose values it changes.
    for (const file of ['app/main.tsx', 'standalone/entry.tsx']) {
      const src = read(file);
      for (const skin of Looks.SKINS) expect(src.indexOf(`themes/${skin}.css`), `${file} ${skin}`).toBeGreaterThan(src.indexOf(`themes/${Looks.SKIN_BASE}.css`));
    }
  });

  it('the default (Objects) is the first look, offered and named, with its stylesheet', () => {
    expect(DEFAULT_LOOK).toBe('objects');
    expect(LOOKS[0]).toBe(DEFAULT_LOOK);
    expect(NAMED[0]).toBe(DEFAULT_LOOK);
    expect(THEME_FILES.has(DEFAULT_LOOK)).toBe(true);
  });

  it('the base look (tokens.css alone) is offered and named, with no stylesheet', () => {
    expect(BASE_LOOK).toBe(DEFAULT);
    expect(LOOKS).toContain(DEFAULT);
    expect(NAMED).toContain(DEFAULT);
    expect(HELD_LOOKS).not.toContain(DEFAULT);
    expect(THEME_FILES.has(DEFAULT)).toBe(false);
  });

  it('every offered look has its stylesheet, and every stylesheet is an offered look', () => {
    expect([...THEME_FILES.keys()].sort()).toEqual([...offered].sort());
    expect(LOOK_NAMES).toEqual([DEFAULT, ...THEME_FILES.keys()]);
    for (const l of LOOKS) expect(NAMED, l).toContain(l);
  });

  it.each(['app/main.tsx', 'standalone/entry.tsx'])('%s imports each look after tokens.css, once, and the conditions after them', (file) => {
    const src = read(file);
    const imports = [...src.matchAll(/^import '@kit\/themes\/([\w-]+)\.css';$/gm)];
    expect(imports.map((m) => m[1]).sort()).toEqual([...offered].sort());
    const tokens = src.indexOf("import '@kit/tokens.css';");
    const after = src.indexOf("import '@kit/looks.after.css';");
    expect(tokens).toBeGreaterThanOrEqual(0);
    expect(after).toBeGreaterThan(tokens);
    expect(src.split("import '@kit/looks.after.css';").length).toBe(2);
    for (const m of imports) {
      expect(m.index, m[0]).toBeGreaterThan(tokens);
      expect(m.index, m[0]).toBeLessThan(after);
    }
  });

  it('Fresh is held back while it is redone: a shipped look (its stylesheet kept), never the default', () => {
    expect(HELD_LOOKS).toContain('fresh');
    for (const l of HELD_LOOKS) expect(LOOKS, l).toContain(l);
    expect(HELD_LOOKS).not.toContain(DEFAULT_LOOK);
  });

  it('fouc.js draws exactly the looks a built Hub offers but the base look, the default first, from hub_look_v1, before the first paint', () => {
    const fouc = readFileSync(join(SRC, '..', '..', 'public', 'auth', 'fouc.js'), 'utf8');
    const list = /^ {2}var looks = (\[[^\]\n]*\]);$/m.exec(fouc);
    expect(list, 'the list of looks in fouc.js').not.toBeNull();
    // A built Hub offers the shipped looks but the held ones (shell/looks.ts OFFERED with __HUB_FIXTURES__ false): a
    // saved Fresh is not drawn at the first paint, as prefs.ts does not draw it after.
    const drawn: string[] = JSON.parse(list![1]!.replace(/'/g, '"'));
    expect(drawn).not.toContain('fresh');
    expect(drawn).toEqual(offered.filter((l) => !HELD_LOOKS.includes(l)));
    // The first of the list is what nothing saved, or anything it cannot draw, gives; only a saved base look draws none.
    expect(drawn[0]).toBe(DEFAULT_LOOK);
    expect(fouc).toContain(`  if (lk !== '${DEFAULT}') {\n    if (!lk || looks.indexOf(lk) < 0) lk = looks[0];\n`);
    // A skin is drawn with the name of the look it stands on and its own.
    const skins = /^ {2}var skins = (\[[^\]\n]*\]);$/m.exec(fouc);
    expect(skins, 'the list of skins in fouc.js').not.toBeNull();
    expect(JSON.parse(skins![1]!.replace(/'/g, '"'))).toEqual([...Looks.SKINS]);
    expect(fouc).toContain(`    d.setAttribute('data-hx-look', skins.indexOf(lk) >= 0 ? '${Looks.SKIN_BASE}' : lk);\n    if (skins.indexOf(lk) >= 0) d.setAttribute('data-hx-skin', lk);\n`);
    expect(fouc).toContain("lk = localStorage.getItem('hub_look_v1')");
    for (const l of offered) expect(NAMED, l).toContain(l);
  });
});

describe('the conditions hold over every look (kit/looks.after.css)', () => {
  const after = read('kit/looks.after.css');
  it('tokens.css has the conditions this file copies', () => {
    expect(TOKEN_CONDITIONS.map((b) => [...b.chain, b.selector].join(' / '))).toEqual([
      '@media (pointer: coarse) / :root',
      '@media (pointer: coarse) / :root',
      '@media (width < 600px) / :root',
      '@media (prefers-reduced-motion: reduce) / :root',
      ':root[data-hx-perf="on"]',
    ]);
  });
  it('sets every condition of tokens.css again, in its order, with the same declarations and at-rules, on html carrying a look', () => {
    expect(conditionalBlocks(after)).toEqual(TOKEN_CONDITIONS.map((b) => ({ ...b, selector: copySelector(b.selector) })));
  });
  it('holds nothing else: every node, its at-rules, nesting and !important as in the copies', () => {
    expect(sheetShape(after)).toEqual(sheetShape(conditionCopies()));
    expect(conditionCopiesHold(after)).toBe(true);
  });
  it('outranks every look rule that may set those tokens (light and dark: two attributes and :root) and comes after them', () => {
    // :root + two attributes; a look's light rule is :root + one, its dark rule :root + two (earlier, so it loses).
    for (const b of conditionalBlocks(after)) expect((b.selector.match(/\[/g) ?? []).length, b.selector).toBe(2);
  });
  // The check held to what it exists for: each change below passed the first form of this check (blocks found by braces,
  // the at-rule kept but not what wraps it) and must fail now.
  it.each([
    ['an outer condition around a copy', after.replace('@media (prefers-reduced-motion: reduce) {', '@supports (display: grid) { @media (prefers-reduced-motion: reduce) {') + ' }'],
    ['a rule nested in a copy', after.replace('--dur-0: 0ms;', '--dur-0: 0ms; &[data-hx-hl="mint"] { --dur-1: 400ms; }')],
    ['!important on a copy', after.replace('--touch-min: 44px;', '--touch-min: 44px !important;')],
    ['! important, spaced', after.replace('--touch-min: 44px;', '--touch-min: 44px ! important;')],
    ['a hack prefix on a copied property', after.replace('--dur-1: 0ms;', '_--dur-1: 0ms;')],
    ['a star hack on a copied property', after.replace('--touch-min: 44px;', '*--touch-min: 44px;')],
    ['an extra rule after the copies', `${after}\n:root[data-hx-look] { --touch-min: 0px; }`],
    ['a copy set on another selector', after.replace(':root[data-hx-look][data-hx-perf="on"]', ':root[data-hx-look][data-hx-perf="on"] body')],
  ])('refuses %s', (_name, css) => {
    expect(css).not.toBe(after);
    expect(conditionCopiesHold(css)).toBe(false);
  });
  it('accepts the copies however they are spaced or quoted', () => {
    expect(conditionCopiesHold(conditionCopies())).toBe(true);
    expect(conditionCopiesHold(after.replace(':root[data-hx-look][data-hx-perf="on"]', ":root[data-hx-look][data-hx-perf='on']"))).toBe(true);
  });
});

describe('normSelector reads an attribute test as the browser does', () => {
  it.each([`:root[data-hx-look='t']`, ':root[data-hx-look=t]', ':root[ data-hx-look = "t" ]', ':root[data-hx-look="t"]'])('%s', (sel) => {
    expect(normSelector(sel)).toBe(':root[data-hx-look="t"]');
  });
});

describe('each look stylesheet is token values only', () => {
  it.each([...THEME_FILES])('%s', (name, css) => {
    expect(themeProblems(name, css)).toEqual([]);
  });

  it('there is a stylesheet to judge, or none is offered yet', () => {
    expect(THEME_FILES.size).toBe(LOOKS.length - 1);
  });
});

// The reading of a look's tokens is the colour tests' own reading for the default, so a look's numbers are as trustworthy.
describe('lookTokens reads the default as the colour tests do', () => {
  const block = (selector: string) => {
    const at = TOKENS_CSS.indexOf(`${selector} {`);
    const body = TOKENS_CSS.slice(TOKENS_CSS.indexOf('{', at) + 1, TOKENS_CSS.indexOf('}', at));
    return new Map([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()] as const));
  };
  // The night palettes (kit/night.css, read after tokens.css): the names of the one in use, and what every look but Studio
  // gives them. Both hold by day and by night, under no name of tokens.css.
  const night = new Map([...block(':root,\n:root[data-hx-night="slate"]'), ...block(':root:not([data-hx-look="studio"])')]);
  const own = block(':root');
  const light = new Map([...own, ...night]);
  const dark = new Map([...light, ...block(':root[data-hx-theme="dark"]')]);
  it('the night palettes are read, and set no name of tokens.css', () => {
    expect(night.size).toBeGreaterThan(30);
    expect([...night.keys()].filter((k) => own.has(k) || !k.startsWith('--night-'))).toEqual([]);
    // In every look but Studio and its skins a night name gives that look's own color.
    for (const look of LOOK_NAMES) expect(tokenMap(look, 'dark').get('--night-card') === 'var(--hx-card)', look).toBe(Looks.lookMarks(look).look !== Looks.SKIN_BASE);
  });
  it('light and dark', () => {
    expect(tokenMap(DEFAULT, 'light')).toEqual(light);
    expect(tokenMap(DEFAULT, 'dark')).toEqual(dark);
  });
  it.each(HIGHLIGHTS)('highlight %s, in light and dark', (hl) => {
    const all = block(':root:is([data-hx-hl="mint"], [data-hx-hl="sky"], [data-hx-hl="coral"], [data-hx-hl="lilac"], [data-hx-hl="chalk"])');
    expect(tokenMap(DEFAULT, 'light', hl)).toEqual(new Map([...light, ...block(`:root[data-hx-hl="${hl}"]`), ...all]));
    expect(tokenMap(DEFAULT, 'dark', hl)).toEqual(new Map([...dark, ...block(`:root[data-hx-hl="${hl}"]`), ...all, ...block(`:root[data-hx-theme="dark"][data-hx-hl="${hl}"]`)]));
  });
  it('a look rule outranks the dark and highlight rules of tokens.css, its dark rule outranks its light one', () => {
    const css = ':root[data-hx-look="x"] { --hx-ink: #010101; --hx-acc: #020202; } :root[data-hx-look="x"][data-hx-theme="dark"] { --hx-ink: #030303; }';
    expect(tokenMap('x', 'light', '', css).get('--hx-ink')).toBe('#010101');
    expect(tokenMap('x', 'dark', '', css).get('--hx-ink')).toBe('#030303');
    expect(tokenMap('x', 'light', 'mint', css).get('--hx-acc')).toBe('#020202');
    // The default never matches a look rule (it sets no attribute).
    expect(tokenMap(DEFAULT, 'light', '', css).get('--hx-ink')).toBe(light.get('--hx-ink'));
  });
});

// The judge held to the cases it exists for: a check that stops refusing any of them is weaker.
describe('themeProblems refuses what a look may not do', () => {
  const ok = ':root[data-hx-look="t"] { --hx-ink: #111111; } :root[data-hx-look="t"][data-hx-theme="dark"] { --hx-ink: #eeeeee; }';
  const has = (css: string, words: string) => expect(themeProblems('t', css).join('\n')).toContain(words);
  it('passes a well-formed look', () => expect(themeProblems('t', ok)).toEqual([]));
  it('refuses another selector, an at-rule, !important and a property that is no token', () => {
    has(`${ok} .button { --hx-ink: #000; }`, 'selector .button');
    has(`${ok} :root[data-hx-look="u"] { --hx-ink: #000; }`, 'selector :root[data-hx-look="u"]');
    has(`${ok} :root[data-hx-theme="dark"] { --hx-ink: #000; }`, 'selector :root[data-hx-theme="dark"]');
    has(`${ok} @media (width < 600px) { :root[data-hx-look="t"] { --hx-ink: #000; } }`, 'an at-rule');
    has(ok.replace('#111111', '#111111 !important'), '!important');
    has(ok.replace('--hx-ink: #111111', 'color: #111111'), 'not a token');
    has(`${ok} :root[data-hx-look="t"] { --hx-bg: #fff; }`, 'twice');
  });
  it('refuses an unknown token, a conditional one, a url(), a dashed line and an unknown var()', () => {
    has(ok.replace('--hx-ink: #111111', '--hx-made-up: #111111'), 'no such token');
    has(`${ok} :root[data-hx-look="t"][data-hx-hl="mint"] { --dur-1: 400ms; }`, 'under a condition');
    has(`${ok} :root[data-hx-look="t"][data-hx-theme="dark"][data-hx-hl="mint"] { --sh-pop: 0 0 2px #000; }`, 'under a condition');
    has(ok.replace('--hx-ink: #111111', '--hx-ink: url(x.png)'), 'url()');
    has(ok.replace('--hx-ink: #111111', '--hx-panel-line: dashed'), 'a dashed line');
    has(ok.replace('--hx-ink: #111111', '--hx-ink: var(--nope)'), 'reads --nope');
  });
  it('refuses a missing dark rule, a light colour without its dark value, a smaller control and a font that does not ship', () => {
    has(':root[data-hx-look="t"] { --hx-card: #fff; }', 'no dark rule');
    has(`${ok} :root[data-hx-look="t"][data-hx-theme="dark"] { --hx-ink: #eee; }`, 'twice');
    has(':root[data-hx-look="t"] { --hx-card: #fff; } :root[data-hx-look="t"][data-hx-theme="dark"] { --hx-ink: #eee; }', '--hx-card: a colour set in light, not in dark');
    // A light value made of tokens only stands for both themes.
    expect(themeProblems('t', ':root[data-hx-look="t"] { --hx-card: var(--hx-raised); } :root[data-hx-look="t"][data-hx-theme="dark"] { --hx-ink: #eee; }')).toEqual([]);
    has(ok.replace('--hx-ink: #111111', '--ctl-h-compact: 20px'), 'below the default');
    has(ok.replace('--hx-ink: #111111', '--font-text: "Comic Sans MS", sans-serif'), 'does not ship');
    has(ok.replace('--hx-ink: #111111', '--font-text: "Geist", sans-serif'), 'drops "Twemoji Country Flags"');
    // A stack read from another token is judged as drawn: --font-mono carries the flag face, a token without it does not.
    expect(themeProblems('t', ok.replace('--hx-ink: #111111', '--font-head: var(--font-mono)'))).toEqual([]);
    has(ok.replace('--hx-ink: #111111', '--font-head: var(--fw-head)'), 'drops "Twemoji Country Flags"');
    has(ok.replace('--hx-ink: #111111', '--font-head: "Geist Mono", var(--fw-head), monospace'), 'drops "Twemoji Country Flags"');
  });
  // Each passed the font check while it read the stacks of the default look, not of the look as drawn.
  it('judges a font stack in the look as drawn and refuses a var() loop', () => {
    // --font-head and --font-mono read each other: neither draws anything.
    const loop = ok.replace('--hx-ink: #111111', '--font-head: var(--font-mono); --font-mono: var(--font-head)');
    has(loop, 'light --font-head: reads a var() loop (--font-head -> --font-mono -> --font-head)');
    has(loop, 'light --font-mono: reads a var() loop (--font-mono -> --font-head -> --font-mono)');
    // A token that reads a loop of other tokens draws nothing either.
    has(ok.replace('--hx-ink: #111111', '--hx-ink: var(--hx-heading); --hx-heading: var(--hx-muted-text); --hx-muted-text: var(--hx-heading)'), 'light --hx-ink: reads a var() loop');
    // A loop only under a highlight in dark.
    has(`${ok} :root[data-hx-look="t"][data-hx-theme="dark"][data-hx-hl="sky"] { --font-head: var(--font-mono); --font-mono: var(--font-head); }`, 'dark sky --font-head: reads a var() loop');
    // A head stack read from a mono stack the same look strips of the flag face drops it too.
    has(ok.replace('--hx-ink: #111111', '--font-mono: "Geist Mono", monospace; --font-head: var(--font-mono)'), '--font-head: drops "Twemoji Country Flags"');
    // Reading a token is no loop: the shipped looks' form passes.
    expect(themeProblems('t', ok.replace('--hx-ink: #111111', '--font-head: var(--font-mono); --hx-sec-bg: var(--hx-fill)'))).toEqual([]);
  });
  // Each passed the first form of this check (braces and regular expressions, not the browser's parse) and fails now.
  it('refuses a nested rule, a spaced ! important, and a quoting the cascade reader once skipped', () => {
    has(`${ok} :root[data-hx-look="t"][data-hx-hl="mint"] { --hx-acc: #3dffb0; &[data-hx-perf="on"] { --dur-1: 400ms; } }`, 'a nested rule');
    has(ok.replace('--hx-ink: #111111', '--hx-ink: #111111 ! important'), '!important');
    has(ok.replace('--hx-ink: #111111', '--hx-ink: #111111 !IMPORTANT'), '!important');
    // A hack prefix is another property to the browser (PostCSS hides it in raws.before)
    has(ok.replace('--hx-ink: #111111', '_--hx-ink: #111111'), 'not a token');
    // Single quotes or none: the same selector to the browser, so the same rule to the judge (a 1px control is caught).
    has(`:root[data-hx-look='t'] { --ctl-h-compact: 1px; } :root[data-hx-look='t'][data-hx-theme='dark'] { --hx-ink: #eee; }`, 'below the default');
    has(`:root[data-hx-look=t] { --ctl-h-compact: 1px; } :root[data-hx-look=t][data-hx-theme=dark] { --hx-ink: #eee; }`, 'below the default');
  });
  it('judges every height and hit token of tokens.css, not a list (the second form missed these)', () => {
    for (const t of ['--fab-h', '--field-otp-h', '--table-row-h', '--th-h', '--xs-press-h', '--card-head-h', '--hit-narrow', '--icon-hit', '--touch-min', '--toggle-box', '--ctl-h-compact', '--tb-ctl-h-default'])
      expect(SIZE_TOKENS.has(t), t).toBe(true);
    for (const t of ['--hx-ink', '--sh-pop', '--pad-card-y', '--dur-1', '--font-head']) expect(SIZE_TOKENS.has(t), t).toBe(false);
    has(ok.replace('--hx-ink: #111111', '--fab-h: 1px'), '--fab-h: 1px is below the default 48px');
    has(ok.replace('--hx-ink: #111111', '--field-otp-h: 1px'), '--field-otp-h: 1px is below the default 44px');
    // A default the judge cannot read as one px value (max(44px, var(--row-h))) is not changed by a look at all.
    has(ok.replace('--hx-ink: #111111', '--table-row-h: 1px'), '--table-row-h: a size that cannot be judged');
  });
  it('keeps the narrow-viewport thumb target and the other row and box sizes (the first form missed them)', () => {
    has(ok.replace('--hx-ink: #111111', '--hit-narrow: 1px'), '--hit-narrow: 1px is below the default 44px');
    has(ok.replace('--hx-ink: #111111', '--section-row-h: 20px'), '--section-row-h: 20px is below the default');
    has(ok.replace('--hx-ink: #111111', '--toggle-box: 10px'), '--toggle-box: 10px is below the default');
  });
  it('judges sizes under every highlight', () => {
    has(`${ok} :root[data-hx-look="t"][data-hx-hl="mint"] { --ctl-h-compact: 1px; }`, 'light mint --ctl-h-compact: 1px is below the default');
    has(`${ok} :root[data-hx-look="t"][data-hx-theme="dark"][data-hx-hl="sky"] { --ctl-h-compact: 1px; }`, 'dark sky --ctl-h-compact: 1px is below the default');
  });
  it('lets a raised size, a shipped font with the flag face and a highlight rule through', () => {
    // Conditional tokens in the light and dark rules are fine: kit/looks.after.css sets the conditions again over them.
    const fine = ok.replace('--hx-ink: #111111', '--ctl-h-compact: 36px; --dur-1: 300ms; --sh-pop: none; --font-text: "Oxanium", "Twemoji Country Flags", system-ui, sans-serif') + ' :root[data-hx-look="t"][data-hx-hl="mint"] { --hx-acc: #3dffb0; }';
    expect(themeProblems('t', fine)).toEqual([]);
  });
});
