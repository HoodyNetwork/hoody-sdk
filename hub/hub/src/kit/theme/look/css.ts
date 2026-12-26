// A made look as CSS text, for the whole Hub or for one page alone (sheet.ts puts it on the page). Every value comes
// from derive() or from Hoody's own tokens, never from the document's text (derive.ts), so nothing else can get in.
//
// The whole Hub: the look is drawn like a shipped one, under the name "own…" on <html> (data-hx-look), so no shipped
// look applies and the conditions of kit/looks.after.css (touch, phone, less motion, performance) do. Only what differs
// from kit/tokens.css is written; what follows a written token moves with it, both being on <html>. The theme sits in
// :where(), so a rule weighs what a look's light rule weighs and the conditions outrank it.
//
// One page: a token that reads another one was already worked out on <html>, so the page's box names every token again
// (all but the frame's, geometry.ts KEPT_GEOMETRY, which the shell around it sets), and the conditions after them. The
// rules weigh nothing (:where), so what sets a token on purpose inside the page (:lang(), a dense table) still does.
// Around that page the Hub takes its colours, and only those, while it shows (frameCss).
import { DERIVED, FOLLOWS, KEPT } from '../classes';
import type { Mode } from '../derive';
import { FLAT_SHADOW } from '../derive';
import { KEPT_GEOMETRY } from '../geometry';
import type { ThemeSeeds } from '../schema';
import GEN from '../tokens.gen.json';
import { HOODY, madeHalf, type MadeHalf } from './made';

const HALVES: readonly Mode[] = ['light', 'dark'];
const FRAME: ReadonlySet<string> = new Set(KEPT_GEOMETRY);
const CONDITIONS = GEN.conditions as unknown as Readonly<Record<string, Readonly<Record<Mode, Readonly<Record<string, string>>>>>>;
/** Every token a highlight sets (tokens.css data-hx-hl): a made look has its own accent, so its value stands. */
const HIGHLIGHTED = [...new Set(Object.values(GEN.highlights).flatMap((h) => HALVES.flatMap((m) => Object.keys((h as Record<Mode, object>)[m]))))];

/** Every token that is a colour or drawn from colours alone (classes.ts); the shadows of depth and overlays are not. */
const COLOURS: ReadonlySet<string> = new Set([
  ...[DERIVED.grounds, DERIVED.inks, DERIVED.lines, DERIVED.accent, DERIVED.link, DERIVED.ok, DERIVED.layout].flat(),
  ...[FOLLOWS.status, FOLLOWS.colour, KEPT.status, KEPT.wallpaper, KEPT.fixedColour].flat(),
]);
const hoodyHalf = (half: Mode): MadeHalf => ({ ground: half, tokens: new Map(Object.entries(HOODY[half])) });

/** A rule. A picture (url(), Hoody's linings) is never written: its address is read from tokens.css's own place, and the
 *  value on <html> holds in the box too. */
const rule = (selector: string, all: readonly (readonly [string, string])[]) => {
  const decls = all.filter(([, v]) => !v.includes('url('));
  return decls.length ? `${selector} {\n${decls.map(([n, v]) => `  ${n}: ${v};\n`).join('')}}\n` : '';
};
const isHalf = (half: Mode) => (half === 'dark' ? '[data-hx-theme="dark"]' : ':not([data-hx-theme="dark"])');

/** What leads back out of a look (the preview bar's Keep and Discard, the Reset link): an element with this attribute
 *  keeps Hoody's own look, whatever is drawn around it. Colours are never refused, so a look may be unreadable; the way
 *  back never is. */
export const WAY_BACK = 'data-hx-way-back';

/** Every token again for the elements `box` under `root`, in both halves and under the kept conditions. */
function boxCss(root: string, box: string, made: (half: Mode) => MadeHalf): string {
  const inBox = (o: Iterable<readonly [string, string]>) => [...o].filter(([n]) => !FRAME.has(n));
  const halves = HALVES.map((half) => {
    const { ground, tokens } = made(half);
    const at = `:where(${root}${isHalf(half)} ${box})`;
    const conditions = Object.entries(CONDITIONS).map(([media, c]) => {
      // A condition changes only what it changes on Hoody; the type sizes it sets are Hoody's phone sizes.
      const css = rule(at, inBox(Object.entries(c[ground])));
      return css && `${media} {\n${css}}\n`;
    });
    return rule(at, [...inBox(tokens), ['color-scheme', ground]]) + conditions.join('');
  }).join('');
  const still = Object.keys(CONDITIONS['@media (prefers-reduced-motion: reduce)']!.light).map((n) => [n, '0ms'] as const);
  const flat = Object.keys(HOODY.light).filter((n) => n.startsWith('--sh-')).map((n) => [n, FLAT_SHADOW] as const);
  return halves + rule(`:where(${root}[data-hx-perf="on"] ${box})`, [...still, ...flat]);
}

/** The sheet for the whole Hub. */
export function hubLookCss(seeds: ThemeSeeds): string {
  const root = ':root[data-hx-look^="own"]';
  const hub = HALVES.map((half) => {
    const { ground, tokens } = madeHalf(seeds, half);
    const at = (more = '') => `${root}${more}:where(${isHalf(half)})`;
    const own = [...tokens].filter(([n, v]) => HOODY[half][n] !== v);
    return rule(at(), [...own, ['color-scheme', ground]]) + rule(at('[data-hx-hl]'), HIGHLIGHTED.flatMap((n) => (tokens.has(n) ? [[n, tokens.get(n)!] as const] : [])));
  }).join('');
  return hub + boxCss(root, `[${WAY_BACK}]`, hoodyHalf);
}

/** The sheet for one page alone: the box that carries data-hx-own-look="<id>" (a number, OwnLook.tsx). */
export function pageLookCss(seeds: ThemeSeeds, id: string): string {
  if (!/^\d+$/.test(id)) throw new Error('look: a page is named by a number');
  const box = `[data-hx-own-look="${id}"]`;
  const paint = rule(`:where(${box})`, [
    ['color', 'var(--hx-ink)'], ['background', 'var(--hx-bg)'], ['font-family', 'var(--font-text)'], ['font-size', 'var(--fs-md)'], ['line-height', 'var(--lh-normal)'],
  ]);
  return boxCss(':root', box, (half) => madeHalf(seeds, half)) + paint + frameCss(seeds, box);
}

/** The Hub around that page (menu, top bar, phone bar, the scroller's own strip, a menu or dialog opened over it): the
 *  page's colours on <html> while the page stands in the shell's #hub-main, or a dark page sits in a light frame like a
 *  second program. Colours only: letters, sizes, corners and shadows stay the person's, so nothing moves when the page
 *  opens or closes. The id in :has() outranks every Style and highlight, which no condition needs undone: none sets a
 *  colour. The sheet goes with the page (OwnLook.tsx, also when a page is only kept), and the frame is the person's again. */
function frameCss(seeds: ThemeSeeds, box: string): string {
  const colours = ({ ground, tokens }: MadeHalf) => [...[...tokens].filter(([n]) => COLOURS.has(n)), ['color-scheme', ground] as const];
  const root = (half: Mode) => `:root${isHalf(half)}:has(#hub-main ${box})`;
  return (
    HALVES.map((half) => rule(root(half), colours(madeHalf(seeds, half)))).join('') +
    HALVES.map((half) => rule(`:where(${root(half)} [${WAY_BACK}])`, colours(hoodyHalf(half)))).join('')
  );
}
