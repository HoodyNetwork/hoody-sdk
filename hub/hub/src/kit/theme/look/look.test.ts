// A document's own look: what it is (made.ts), the CSS it becomes (css.ts), and the one contrast check (contrast.ts).
// - a look with its own colours is drawn, and Hoody by name; "account" and none leave the person's Style alone;
// - Hoody's own seeds change nothing (whole Hub) and give no contrast note;
// - each half is made over the ground it really has: dark colours in the light half take Hoody's dark status colours;
// - the whole-Hub sheet carries only what differs, under rules the kept conditions (looks.after.css) still outrank;
// - the one-page sheet names every token of that page but the frame's, and nothing outside its own page;
// - no seed text reaches the CSS: a look that is not exactly the contract's throws;
// - contrast: Hoody has none; each fault is one note per kind and half, with the number; it never refuses.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FOLLOWS } from '../classes';
import { colour, hex, ratio } from '../colour';
import { HOODY_SEEDS } from '../derive';
import { KEPT_GEOMETRY } from '../geometry';
import { pairRatio } from '../rules';
import GEN from '../tokens.gen.json';
import { dashboardExamples } from '../v3/examples';
import { lookFromV1 } from '../v3/seeds';
import type { Json } from '../v3/walk';
import panel from '../designer/panel.strings.en.json';
import { LOOK_NOTE_CODES, lookNoteLine, lookNotes, READS_WELL } from './contrast';
import { hubLookCss, pageLookCss, WAY_BACK } from './css';
import { madeHalf, madeSeeds } from './made';

type Look = { colours: Record<'light' | 'dark', Record<string, string>>; shape: Record<string, unknown>; [k: string]: unknown };
const hoody = (): Look => structuredClone(lookFromV1(HOODY_SEEDS)) as unknown as Look;
const J = (l: Look) => l as unknown as Json;
/** A look that is dark in both halves (a wall display). */
const dark = (): Look => {
  const l = hoody();
  l.colours.light = { ...l.colours.dark };
  return l;
};

describe('what is a look of its own', () => {
  it('one with colours, or Hoody by name; "account" is the person\'s own Style', () => {
    expect(madeSeeds('account')).toBeNull();
    expect(madeSeeds(null)).toBeNull();
    expect(madeSeeds(undefined)).toBeNull();
    expect(madeSeeds({ builtin: 'hoody' })).toEqual(HOODY_SEEDS);
    expect(madeSeeds(J(hoody()))).toEqual(HOODY_SEEDS);
  });
  it('a half follows the ground it has, not its name', () => {
    const s = madeSeeds(J(dark()))!;
    expect(madeHalf(s, 'light').ground).toBe('dark');
    expect(madeHalf(s, 'light').tokens.get('--hx-danger-text')).toBe(GEN.hoody.dark['--hx-danger-text']);
    expect(madeHalf(madeSeeds(J(hoody()))!, 'light').ground).toBe('light');
  });
  it("a menu colour that was left out turns with the ground; one the design names, and one beside a ground of the half's own kind, stay", () => {
    const menu = (half: 'light' | 'dark', over: Record<string, string>) => {
      const l = hoody();
      Object.assign(l.colours[half], over);
      const { tokens } = madeHalf(madeSeeds(J(l))!, half);
      return { ground: colour(tokens, '--hx-bg'), side: colour(tokens, '--hx-sidebar'), text: Math.min(ratio(colour(tokens, '--hx-ink'), colour(tokens, '--hx-sidebar')), ratio(colour(tokens, '--nav-muted'), colour(tokens, '--hx-sidebar'))) };
    };
    const night = { ground: '#10131f', card: '#1a1f30', raised: '#232a40', fill: '#1f2538', ink: '#eef1fb', muted: '#a9b1cc', line: '#39415c' };
    const day = { ground: '#fdf6e8', card: '#fffdf7', raised: '#fff8ea', fill: '#f6ecd8', ink: '#2b2416', muted: '#6a5f48', line: '#e0d3b8' };
    for (const [half, own] of [['light', night], ['dark', day]] as const) {
      const m = menu(half, own);
      expect(ratio(m.side, m.ground), `${half}: beside the page like a second program`).toBeLessThan(1.25);
      expect(m.text, `${half}: its words`).toBeGreaterThanOrEqual(READS_WELL);
      expect(hex(menu(half, { ...own, sidebar: '#7a1f3d' }).side)).toBe('#7a1f3d');
    }
    expect(hex(menu('light', day).side)).toBe(HOODY_SEEDS.colours.light.sidebar);
    expect(hex(menu('dark', night).side)).toBe(HOODY_SEEDS.colours.dark.sidebar);
  });
});

/** The whole-Hub sheet without its last part, Hoody's own look on the way back. */
const hubPart = (look: Look) => hubLookCss(madeSeeds(J(look))!).split(':where(:root[data-hx-look^="own"]')[0]!;

describe('the whole Hub', () => {
  it("Hoody's own seeds draw Hoody: what is written is the same colour in another spelling", () => {
    const halves = hubPart(hoody()).split(/(?=:root\[data-hx-look\^="own"\]:where)/);
    expect(halves).toHaveLength(2);
    for (const [i, mode] of (['light', 'dark'] as const).entries()) {
      const base = new Map(Object.entries(GEN.hoody[mode]));
      const written = [...halves[i]!.matchAll(/^ {2}(--[\w-]+): (.+);$/gm)].map((m) => [m[1]!, m[2]!] as const);
      const drawn = new Map([...base, ...written]);
      for (const [n] of written) expect(colour(drawn, n), `${mode} ${n}`).toEqual(colour(base, n));
    }
  });
  it('another ground: that token and no kept one', () => {
    const l = hoody();
    l.colours.light.ground = '#e8f0ff';
    const css = hubPart(l);
    expect(css).toContain('--hx-bg: #e8f0ff;');
    expect(css).not.toContain('--topbar-h:');
    expect(css).not.toContain('--hx-danger-text:');
  });
  it('dark in the light half brings the dark status colours and scheme', () => {
    const light = hubLookCss(madeSeeds(J(dark()))!).split('}')[0]!;
    expect(light).toContain(`--hx-danger-text: ${GEN.hoody.dark['--hx-danger-text']};`);
    expect(GEN.hoody.dark['--hx-danger-text']).not.toBe(GEN.hoody.light['--hx-danger-text']);
    expect(light).toContain('color-scheme: dark;');
  });
  it('its rules stay under the kept conditions: one attribute beside :root, the theme in :where', () => {
    for (const sel of [...hubPart(dark()).matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim()))
      expect(sel).toMatch(/^:root\[data-hx-look\^="own"\](?:\[data-hx-hl\])?:where\(/);
  });
  it('a look nobody can read leaves the way back readable: Hoody\'s own colours there, light and dark', () => {
    const l = hoody();
    for (const h of ['light', 'dark'] as const) Object.assign(l.colours[h], { ground: '#ffe600', card: '#ffe600', ink: '#ffe600' });
    const css = hubLookCss(madeSeeds(J(l))!);
    for (const h of ['light', 'dark'] as const) {
      const at = `:where(:root[data-hx-look^="own"]${h === 'dark' ? '[data-hx-theme="dark"]' : ':not([data-hx-theme="dark"])'} [${WAY_BACK}])`;
      const box = css.split(`${at} {`)[1]!.split('}')[0]!;
      for (const n of ['--hx-ink', '--hx-bg', '--hx-raised', '--hx-acc', '--hx-acc-ink', '--hx-line-strong']) expect(box, `${h} ${n}`).toContain(`  ${n}: ${GEN.hoody[h][n as keyof (typeof GEN.hoody)['light']]};`);
      expect(box).toContain(`color-scheme: ${h};`);
    }
    // The bar with Keep and Discard, and the Reset link beside a preview, are such places.
    const here = (f: string) => new URL(f, import.meta.url);
    const text = (f: string) => readFileSync(here(f), 'utf8');
    const designer = readdirSync(here('../designer/')).filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).map((f) => text(`../designer/${f}`));
    expect(designer.filter((x) => x.includes('data-designer-bar')).map((x) => x.includes(WAY_BACK))).toEqual([true]);
    expect(text('../../../shell/AppShell.tsx')).toContain(WAY_BACK);
  });
});

describe('one page', () => {
  const css = pageLookCss(madeSeeds(J(dark()))!, '7');
  const HAS = ':has(#hub-main [data-hx-own-look="7"])';
  const rulesOf = (text: string) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), tokens: new Map([...m[2]!.matchAll(/^ *([\w-]+): (.+);$/gm)].map((d) => [d[1]!, d[2]!] as const)) }));
  /** The rules for the Hub around the page: on <html>, light and dark, then the way back out in the same two halves. */
  const around = rulesOf(css).filter((r) => r.sel.includes(HAS));
  it('names only its own page, and weighs nothing, so a language or a dense table still sets its tokens', () => {
    const sels = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim()).filter((x) => !x.startsWith('@media') && !x.includes(HAS));
    expect(sels.length).toBeGreaterThan(4);
    for (const sel of sels) expect(sel).toMatch(/^:where\(.*\[data-hx-own-look="7"\]\)$/);
  });
  it('while it shows, the menu, the bars and what opens over them take its colours; the way back out keeps Hoody\'s', () => {
    const [light, night] = [':not([data-hx-theme="dark"])', '[data-hx-theme="dark"]'];
    expect(around.map((r) => r.sel)).toEqual([`:root${light}${HAS}`, `:root${night}${HAS}`, `:where(:root${light}${HAS} [${WAY_BACK}])`, `:where(:root${night}${HAS} [${WAY_BACK}])`]);
    for (const [i, half] of (['light', 'dark'] as const).entries()) {
      const { ground, tokens } = madeHalf(madeSeeds(J(dark()))!, half);
      const frame = around[i]!.tokens;
      for (const n of ['--hx-bg', '--hx-sidebar', '--hx-card', '--hx-ink', '--nav-text', '--nav-pick', '--bottom-nav-bg', '--pop-bg', '--hx-danger-text', '--page-wallpaper']) expect(frame.get(n), `${half} ${n}`).toBe(tokens.get(n));
      expect(frame.get('color-scheme')).toBe(ground);
      for (const n of ['--hx-bg', '--hx-ink', '--hx-raised', '--hx-acc', '--hx-line-strong']) expect(around[i + 2]!.tokens.get(n), `${half} ${n}`).toBe(GEN.hoody[half][n as '--hx-bg']);
      expect(around[i + 2]!.tokens.get('color-scheme')).toBe(half);
    }
  });
  it('and colours alone: no letter, size, corner, line, shadow or speed of the frame moves', () => {
    const l = dark();
    Object.assign(l.shape, { corner: 'round', radius: 12, lineWeight: 2 });
    const frame = rulesOf(pageLookCss(madeSeeds(J(l))!, '7')).filter((r) => r.sel.includes(HAS));
    expect(frame).toHaveLength(4);
    for (const { tokens } of frame)
      for (const [n, v] of tokens) {
        expect(n).toMatch(/^(--(hx|nav|page|flag|auth-meter|dt-mark|ctl-line|field|card|bar|col|pop|window-list-bg$|ring|focus|skeleton|rc|bottom-nav-bg|sh-feature|list-(?:frame-fill|frame-line|head-fill|group-fill|ring-gap|bar-line)$|cards-(?:ground|group-fill|foot-fill|foot-line|frame-fill|frame-line|ring-gap|bar-line)$|form-(?:line|fill)$)|color-scheme$)/);
        expect(v, n).not.toMatch(/^-?[\d.]+(px|rem|em|ms|s|%)?$/);
      }
  });
  it('the menu and the bars read well in the colours of the shipped examples, light and dark', () => {
    const own = dashboardExamples().flatMap((x) => madeSeeds((x.doc as { look?: Json }).look) ?? []);
    expect(own.length).toBeGreaterThan(1);
    for (const seeds of own)
      for (const half of ['light', 'dark'] as const) {
        const { tokens } = madeHalf(seeds, half);
        const pairs = [
          ...['--nav-text', '--nav-ink', '--nav-muted'].flatMap((t) => ['--hx-sidebar', '--bottom-nav-bg'].map((g) => [t, g] as const)),
          ['--nav-pick-ink', '--nav-pick'],
          ...['--hx-ink', '--hx-muted'].flatMap((t) => ['--hx-card', '--hx-topbar-search-bg', '--hx-topbar-pick-bg', '--pop-bg'].map((g) => [t, g] as const)),
        ] as const;
        for (const [t, g] of pairs) expect(pairRatio(tokens, t, g, ['--hx-sidebar']), `${half} ${t} on ${g}`).toBeGreaterThanOrEqual(READS_WELL);
      }
  });
  it('a look for the whole Hub asks for no page', () => {
    for (const l of [hoody(), dark()]) expect(hubLookCss(madeSeeds(J(l))!)).not.toContain('#hub-main');
  });
  it('sets every token that follows another one, and none of the frame', () => {
    for (const n of Object.values(FOLLOWS).flat()) if (!KEPT_GEOMETRY.includes(n)) expect(css, n).toContain(`${n}:`);
    for (const n of KEPT_GEOMETRY) expect(css.includes(`  ${n}:`), n).toBe(false);
  });
  it('keeps the conditions: touch, phone, less motion, performance', () => {
    for (const c of Object.keys(GEN.conditions)) expect(css).toContain(c);
    expect(css).toContain('data-hx-perf="on"');
  });
  it('paints its own ground, ink and face', () => {
    expect(css).toMatch(/color: var\(--hx-ink\);\s+background: var\(--hx-bg\);/);
  });
});

describe('nothing but the contract reaches the CSS', () => {
  it('no address in either sheet', () => {
    expect(hubLookCss(madeSeeds(J(dark()))!) + pageLookCss(madeSeeds(J(dark()))!, '1')).not.toMatch(/url\(|@import|https?:/);
  });
  it.each([
    ['a colour that is no colour', (l: Look) => (l.colours.light.ground = 'red;} body{display:none')],
    ['a corner that is not in the list', (l: Look) => (l.shape.corner = 'url(x)')],
  ])('%s throws', (_n, spoil) => {
    const l = hoody();
    spoil(l);
    expect(() => hubLookCss(madeSeeds(J(l))!)).toThrow();
    expect(() => pageLookCss(madeSeeds(J(l))!, '1')).toThrow();
  });
});

describe('contrast is said, never forbidden', () => {
  it('nothing to say about Hoody, about a dark look in both halves, or without colours', () => {
    expect(lookNotes(J(hoody()))).toEqual([]);
    expect(lookNotes(J(dark()))).toEqual([]);
    expect(lookNotes('account')).toEqual([]);
    expect(lookNotes({ builtin: 'hoody' })).toEqual([]);
  });
  it('light grey text: one note for that half, with the number and the place', () => {
    const l = hoody();
    l.colours.light.ink = '#c8c8c8';
    const n = lookNotes(J(l)).filter((x) => x.code === 'contrast-text');
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ path: '/look/colours/light/ink', half: 'light' });
    expect(n[0]!.ratio).toBeLessThan(4.5);
  });
  it('the same colours in both halves are said once', () => {
    const l = dark();
    for (const h of ['light', 'dark'] as const) l.colours[h].onAccent = l.colours[h].accent!;
    expect(lookNotes(J(l)).filter((x) => x.code === 'contrast-accent').map((x) => x.half)).toEqual(['both']);
  });
  it('a loud ground hides the warnings of the Hub itself', () => {
    const l = hoody();
    l.colours.light.ground = '#d00000';
    expect(lookNotes(J(l)).map((x) => x.code)).toContain('contrast-status');
  });
  it('the program says each note in the words of the card', () => {
    const words = panel as Record<string, string>;
    for (const code of LOOK_NOTE_CODES) {
      const line = words[`note.${code}`]!.replace('{{where}}', words['note.where.light']!).replace('{{ratio}}', '2.1');
      expect(lookNoteLine({ code, path: '/x', half: 'light', ratio: 2.1 })).toBe(line);
    }
  });
});
