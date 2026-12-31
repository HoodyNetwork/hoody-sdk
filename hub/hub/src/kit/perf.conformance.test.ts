// Performance mode: no CSS in the Hub escapes the switch. Under data-hx-perf="on", tokens.css empties every
// shadow and duration token and base.css ends every animation at once and stops every transition (and text glow). So every box-shadow in
// hub/src is a shadow token, a focus ring, or a blur-free line or ring (an outline, which stays); no other rule can
// outrank base.css with its own !important animation or transition; and nothing draws a drop-shadow filter or a
// shadow from a script. A new raw shadow, or a new token the switch does not empty, fails here.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import postcss, { type Declaration } from 'postcss';
import { describe, expect, it } from 'vitest';
import { DEFAULTS, isShadow, TEAL, tuneTokens } from './theme/tune';

// Read from disk: the test runner hands stylesheets to the CSS pipeline, never as text.
const SRC = join(import.meta.dirname, '..');
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(join(dir, e.name))) : [join(dir, e.name)]));
const read = (f: string) => readFileSync(f, 'utf8');
const tokens = read(join(SRC, 'kit/tokens.css'));
const base = read(join(SRC, 'kit/base.css'));
const css = Object.fromEntries(
  walk(SRC)
    .filter((f) => f.endsWith('.css'))
    .map((f) => [relative(SRC, f), read(f).replace(/\/\*[\s\S]*?\*\//g, '')]),
);
const rawCode = import.meta.glob(['../**/*.tsx', '../**/*.ts', '!../**/*.test.ts', '!../**/*.test.tsx', '!../**/*.spec.ts', '!../**/*.spec.tsx', '!../**/e2e-*.ts', '!../**/shots.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const PERF = ':root[data-hx-perf="on"]';
const SOFT_WINDOWS = ['kit/overlays/windowStyle.css']; // the menus and pickers take theirs from --menu-depth

/** Splits on commas outside parentheses. */
function topLevel(v: string, sep: RegExp): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of v) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && sep.test(ch)) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

const TOKEN = /^var\(--(sh-[\w-]+|focus-ring[\w-]*)\)$/;
const COLOR = /^(#|rgba?\(|hsla?\(|color-mix\(|currentcolor$|transparent$|var\(--(hx|rc|ring|nav-)[\w-]*\)$|[a-z]+$)/i;

/** A `--notch-*` token holds the lengths of one step: read as written out in tokens.css. */
const notches = new Map([...tokens.matchAll(/(--notch-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1] as string, m[2] as string]));
const spelled = (l: string) => l.replace(/var\((--notch-[\w-]+)\)/g, (whole, name: string) => notches.get(name) ?? whole);

/** Every value a stylesheet gives a custom property, in any rule. */
const values = new Map<string, string[]>();
for (const src of Object.values(css))
  for (const m of src.matchAll(/(?<![-\w])(--[\w-]+)\s*:\s*([^;{}]+)/g)) values.set(m[1] as string, [...(values.get(m[1] as string) ?? []), (m[2] as string).trim()]);

/** Why one box-shadow layer escapes the switch, or null: a token, none, or a layer with no blur (a line or ring). A
 *  variable that is no shadow token is judged by every value it is given anywhere (`seen`: those being read already). */
function layerProblem(layer: string, seen: readonly string[] = []): string | null {
  const l = spelled(layer.replace(/\s*!important$/, '').trim());
  if (/^(none|initial|inherit|unset|revert)$/.test(l) || TOKEN.test(l)) return null;
  // The shade of a list that goes on: its lengths are 0 under the switch (tokens.css, checked below).
  if (/^var\(--more-(?:below|above)\) var\(--[\w-]+\)$/.test(l)) return null;
  const name = /^var\((--[\w-]+)\)$/.exec(l)?.[1];
  if (name !== undefined) {
    const given = values.get(name);
    if (!given || seen.includes(name)) return `unknown shadow variable ${l}`;
    for (const v of given) for (const one of topLevel(v, /,/)) {
      const why = layerProblem(one, [...seen, name]);
      if (why) return `${name}: ${why}`;
    }
    return null;
  }
  if (/^var\(/.test(l) && !l.includes(' ')) return `unknown shadow variable ${l}`;
  // A line in a colour of any name (`0 -4px 0 1px var(--edge)`): the blur is written as 0, so nothing is soft.
  const parts = topLevel(l, /\s/).filter((p) => p !== 'inset');
  if (parts.length >= 4 && parts[2] === '0' && /^var\(--[\w-]+(?:,.*)?\)$/.test(parts.at(-1) ?? '')) return null;
  const lengths = topLevel(l, /\s/).filter((p) => p !== 'inset' && !COLOR.test(p));
  if (lengths.length < 2 || lengths.length > 4) return `unreadable layer "${l}"`;
  const blur = lengths[2];
  if (blur === undefined || /^0(px|rem|em)?$/.test(blur)) return null;
  return `blurred shadow "${l}"`;
}

/** Ids are not used here: classes, attributes and pseudo-classes of a selector, counted. */
const weight = (sel: string) => (sel.replace(/:{2}[\w-]+/g, '').match(/\.[\w-]+|\[[^\]]*\]|:(?!is\b|not\b|where\b)[\w-]+/g) ?? []).length;

/** The filters of a file that draw a shadow the switch leaves on. `--menu-depth` is a token it empties on html (checked
 *  below), so it passes on html alone; any other needs a rule of its own file under the switch, on the same class, in no
 *  at-rule, later and at least as strong, with no filter. A pseudo-element is not its class: nothing clears it here. */
function softFilters(file: string, src: string): string[] {
  const rules: { selector: string; always: boolean; decls: Declaration[] }[] = [];
  postcss.parse(src).walkRules((r) => {
    for (const selector of r.selectors) rules.push({ selector, always: r.parent?.type === 'root', decls: r.nodes.filter((n) => n.type === 'decl') });
  });
  const named = (sel: string) => (sel.includes('::') ? undefined : /(?:^|[\s>+~])\.([\w-]+)[^\s>+~]*$/.exec(sel.trim())?.[1]);
  const onHtml = (sel: string) => /^:root[^\s>+~]*$/.test(sel.trim());
  const clears = (sel: string, cls: string | undefined) => cls !== undefined && new RegExp(`^:root\\[data-hx-perf=["']?on["']?\\] \\.${cls}$`).test(sel);
  return rules.flatMap(({ selector, decls }, at) =>
    decls
      .filter((d) => d.value.includes('drop-shadow(') && !(d.prop === '--menu-depth' && onHtml(selector)))
      .filter((d) => d.prop.startsWith('--') || d.important || !rules.some((o, i) => i > at && o.always && clears(o.selector, named(selector)) && weight(o.selector) >= weight(selector) && o.decls.some((x) => x.prop === 'filter' && x.value === 'none')))
      .map((d) => `${file}: ${selector} ${d.prop}: ${d.value}`),
  );
}

describe('Performance mode: no CSS escapes the switch', () => {
  it('reads the Hub stylesheets', () => {
    expect(Object.keys(css).length).toBeGreaterThan(50);
    expect(css['kit/base.css']).toBeDefined();
  });

  // An empty shadow is a transparent one, never `none`: rules add a ring to a shadow token (`var(--sh-pop), var(--focus-ring)`),
  // and a list holding `none` is invalid, which drops the ring too.
  it('tokens.css empties every shadow and duration token, after the dark theme so it wins in both', () => {
    const at = tokens.indexOf(`${PERF} {`);
    expect(at).toBeGreaterThan(tokens.indexOf(':root[data-hx-theme="dark"] {'));
    const block = tokens.slice(at, tokens.indexOf('}', at));
    const defined = new Set([...tokens.matchAll(/(--(?:sh-[\w-]+|dur-[\w-]+))\s*:/g)].map((m) => m[1] as string));
    for (const name of ['--more-below', '--more-above']) expect(block, name).toMatch(new RegExp(`${name}:\\s*0 0 0 0;`));
    expect(block).toMatch(/--menu-depth:\s*none;/); // a filter: none is valid there
    // A button has no shadow and no duration of its own: its one transition is the focus ring's, on --dur-press.
    expect(tokens).not.toMatch(/--btn-(?:sh|dur)[\w-]*\s*:/);
    expect(defined.size).toBeGreaterThan(10);
    for (const name of defined) {
      const want = name.includes('dur') ? '0ms' : '0 0 #0000';
      expect(block, name).toMatch(new RegExp(`${name}:\\s*${want};`));
    }
  });

  // Ended, not cancelled: an overlay leaves when its exit animation finishes, and a state shown only through an
  // animation (the page-change bar) must still reach its end. `animation: none` would do neither.
  it('base.css ends every animation at once and stops every transition and text glow under the switch', () => {
    const flat = base.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
    expect(flat).toContain(`${PERF} *, ${PERF} *::before, ${PERF} *::after { animation-duration: 0.001ms !important; animation-iteration-count: 1 !important; transition: none !important; text-shadow: none !important; scroll-behavior: auto !important; }`);
    expect(flat).not.toMatch(/animation(-name)?\s*:\s*none\s*!important/);
  });

  it('every box-shadow is a shadow token, a focus ring or a blur-free line', () => {
    const bad: string[] = [];
    for (const [file, src] of Object.entries(css))
      for (const m of src.matchAll(/(?<![-\w])box-shadow\s*:\s*([^;}]+)/g))
        for (const layer of topLevel(m[1] as string, /,/)) {
          const why = layerProblem(layer);
          if (why) bad.push(`${file}: ${why}`);
        }
    expect(bad).toEqual([]);
  });

  it('no other rule outranks the switch with its own !important animation or transition, and no filter draws a shadow', () => {
    const bad: string[] = [];
    for (const [file, src] of Object.entries(css)) {
      for (const m of src.matchAll(/(?<![-\w])(animation|transition)[\w-]*\s*:[^;}]*!important/g))
        if (file !== 'kit/base.css') bad.push(`${file}: ${m[0]}`);
      if (!SOFT_WINDOWS.includes(file)) bad.push(...softFilters(file, src));
    }
    expect(bad).toEqual([]);
  });
  it('a filter with a shadow passes only where the switch takes it: the depth of a menu, and a class its own file clears', () => {
    const off = ':root[data-hx-perf="on"] .a { filter: none; }';
    expect(softFilters('x', '.a { filter: drop-shadow(0 1px 2px #000); }')).toHaveLength(1);
    expect(softFilters('x', `.a { filter: drop-shadow(0 1px 2px #000); } ${off}`)).toEqual([]);
    expect(softFilters('x', `.b { filter: drop-shadow(0 1px 2px #000); } ${off}`)).toHaveLength(1);
    // A later or stronger rule would win over the one that clears it.
    expect(softFilters('x', `${off} :root[data-hx-theme="dark"] .a { filter: drop-shadow(0 1px 2px #000); }`)).toHaveLength(1);
    expect(softFilters('x', `.c .a.a.a.a { filter: drop-shadow(0 1px 2px #000); } ${off}`)).toHaveLength(1);
    expect(softFilters('x', '.a { --glow: drop-shadow(0 1px 2px #000); }')).toHaveLength(1);
    expect(softFilters('x', ':root { --menu-depth: drop-shadow(0 1px 2px #000); }')).toEqual([]);
    // Below html the token is not emptied; a pseudo-element is not cleared with its class; a condition does not always hold.
    expect(softFilters('x', '.a { --menu-depth: drop-shadow(0 1px 2px #000); }')).toHaveLength(1);
    expect(softFilters('x', ':root[data-hx-look="t"] .a { --menu-depth: drop-shadow(0 1px 2px #000); }')).toHaveLength(1);
    expect(softFilters('x', `.a::before { filter: drop-shadow(0 1px 2px #000); } ${off}`)).toHaveLength(1);
    expect(softFilters('x', `.a { filter: drop-shadow(0 1px 2px #000); } @media (width < 600px) { ${off} }`)).toHaveLength(1);
  });

  // The cut corners of a window, a menu, a picker and the "/" list need a shadow that follows the shape, so theirs is a filter.
  // The switch takes it from every one of them.
  it('the windows, menus and pickers that draw their shadow as a filter lose it under the switch', () => {
    const rule = (css['kit/overlays/windowStyle.css'] ?? '').match(/:root\[data-hx-perf='on'\] :is\(([^{]*)\)\s*\{([^}]*)\}/);
    expect(rule?.[1]?.split(',').map((x) => x.trim())).toEqual(['[data-window-frame]', '[data-trigger][data-placement]', '[data-hub-tray]', '[data-slash-menu]', '[data-hover-card]']);
    expect(rule?.[2]).toMatch(/filter:\s*none !important;/);
  });

  it('no script draws a shadow (inline styles go through the CSS above)', () => {
    const bad = Object.entries(rawCode)
      .filter(([, src]) => /\bboxShadow\s*[:=]\s*['"`](?!none['"`])/.test(src) || /\.boxShadow\s*=/.test(src))
      .map(([f]) => f);
    expect(bad).toEqual([]);
  });

  it('the checker knows a shadow from a ring', () => {
    expect(layerProblem('var(--sh-pop)')).toBeNull();
    expect(layerProblem('var(--focus-ring)')).toBeNull();
    expect(layerProblem('0 0 0 2px var(--hx-bg)')).toBeNull();
    expect(layerProblem('inset 0 var(--bw-2) 0 var(--hx-focus)')).toBeNull();
    expect(layerProblem('0 -2px 0 var(--hx-acc)')).toBeNull();
    expect(layerProblem('0 4px 12px rgb(0 0 0 / 10%)')).toMatch(/blurred/);
    expect(layerProblem('inset 0 0 0 var(--bw) var(--nav-pick-line)')).toBeNull();
    expect(layerProblem('inset 0 0 4px var(--nav-pick-line)')).toBeTruthy();
    expect(layerProblem('var(--my-glow)')).toMatch(/unknown/);
    // A variable is as good as the worst value it is given: a line passes, a soft shadow and a loop do not.
    expect(values.get('--here-edge')?.length).toBeGreaterThan(2);
    expect(layerProblem('var(--here-row-edge)')).toBeNull();
    values.set('--soft-one', ['0 0 0 1px #000', '0 0 0 1px #000, 0 1px 3px #000']).set('--loop-one', ['var(--loop-one)']);
    expect(layerProblem('var(--soft-one)')).toMatch(/blurred/);
    expect(layerProblem('var(--loop-one)')).toMatch(/unknown/);
  });

  // A person's own colors set these names too (kit/theme/tune.ts): what the switch does not hold back there has no blur.
  it('own colors write a soft shadow only under a name the switch empties', () => {
    for (const mode of ['light', 'dark'] as const)
      for (const t of [TEAL, { ...TEAL, strength: TEAL.strength - 1 }, { ...DEFAULTS[mode], ground: 300 }])
        for (const [name, v] of tuneTokens(t, mode))
          if (!isShadow(name) && /^(?:inset )?-?\d+(?:px)? -?\d+(?:px)? /.test(v)) for (const one of topLevel(v, /,/)) expect(layerProblem(one), `${mode} ${name}: ${v}`).toBeNull();
    expect(tuneTokens(TEAL, 'light').get('--here-edge')).toContain('var(--sh-here)');
  });
});
