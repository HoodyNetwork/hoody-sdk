// The Hub's looks: "Style" in the account menu, beside Light / Dark / System. A look is a set of token values over
// kit/tokens.css (kit/themes/<name>.css, only `:root[data-hx-look="<name>"]` rules, in light and in dark), drawn as
// data-hx-look on <html>. Some of them are special, and they are not the same one:
//   - the base look, hoody (BASE_LOOK): kit/tokens.css itself. It sets no attribute and has no stylesheet.
//   - the default look, objects (DEFAULT_LOOK): what a device that has picked none draws.
//   - a skin (SKINS): a look that stands on Studio and changes a part of its values. <html> has Studio's name in
//     data-hx-look, so every rule written for Studio holds, and the skin's in data-hx-skin; its stylesheet has only
//     `:root[data-hx-skin="<name>"]` rules. Its signs: kit/pro; what no token can say: kit/skins.css.
// Stored per device like the theme (shell/prefs.ts: hub_look_v1; public/auth/fouc.js draws it before the first paint).
// Every pick is stored, hoody too: nothing stored means the default, so a missing value never means hoody.
// Web only: the terminal Hub keeps its own palette (src/term/prim/tokens.ts) and has no Style rows.

/** Every look the Hub has a name and words for, the default first. */
export const LOOK_NAMES = ['objects', 'precise', 'ink', 'tonal', 'studio', 'hoody', 'console', 'paper', 'aurora', 'swiss', 'fresh'] as const;
export type LookName = (typeof LOOK_NAMES)[number];

/** The base look: kit/tokens.css alone, no attribute and no stylesheet. */
export const BASE_LOOK: LookName = 'hoody';

/** The default look: what draws when nothing is saved, when what is saved is no look on offer, and on a reset load. */
export const DEFAULT_LOOK: LookName = 'objects';

/** The look a skin stands on, and the looks that are skins. */
export const SKIN_BASE: LookName = 'studio';
export const SKINS = ['objects', 'precise', 'ink', 'tonal'] as const satisfies readonly LookName[];
export type SkinName = (typeof SKINS)[number];

/** What <html> carries for a look: its name in data-hx-look (null: no attribute) and, for a skin, in data-hx-skin. */
export function lookMarks(look: string): { look: string | null; skin: string | null } {
  if ((SKINS as readonly string[]).includes(look)) return { look: SKIN_BASE, skin: look };
  return { look: look === BASE_LOOK ? null : look, skin: null };
}

/** A look in three plain colors, as [ground, card, accent] by day and at night: a small sample of a look that is not the
 *  one drawn, whose tokens the page cannot read. shell/looks.swatch.test.ts compares them with the stylesheets. */
export const LOOK_SWATCH: Readonly<Record<LookName, { light: readonly [string, string, string]; dark: readonly [string, string, string] }>> = {
  objects: { light: ['#f7f7f7', '#fff', '#141414'], dark: ['#181818', '#202020', '#efdde1'] },
  precise: { light: ['#f8f8f9', '#fff', '#18191b'], dark: ['#24272c', '#2e3238', '#dfe2e8'] },
  ink: { light: ['#f6f6f3', '#fff', '#141413'], dark: ['#24272c', '#2e3238', '#e5e7ea'] },
  tonal: { light: ['#f3f5fa', '#fff', '#235ab9'], dark: ['#22262d', '#2d3139', '#afc6ff'] },
  studio: { light: ['#f6f6f3', '#fff', '#2350ff'], dark: ['#24272c', '#2e3238', '#a9bcff'] },
  hoody: { light: ['#f1f0f0', '#fff', '#0741ff'], dark: ['#242121', '#2d2a2a', '#89b5ff'] },
  console: { light: ['#f6f4ea', '#fffef7', '#174cb4'], dark: ['#0a0d0c', '#111614', '#91bdff'] },
  paper: { light: ['#f7f5ef', '#fffdf8', '#355d80'], dark: ['#24231f', '#2d2b26', '#a2c5e4'] },
  aurora: { light: ['#f0edfc', '#fdfcff', '#1354c9'], dark: ['#0e0d20', '#1b1934', '#81b9ff'] },
  swiss: { light: ['#ffffff', '#ffffff', '#0741ff'], dark: ['#040404', '#080808', '#89b5ff'] },
  fresh: { light: ['#f5f6f4', '#fff', '#124bd9'], dark: ['#101114', '#1b1c20', '#87b0ff'] },
};

/**
 * The looks that ship, in menu order: the default, the other skins, the base look, then each other look. Every one but
 * the base look has its stylesheet kit/themes/<name>.css (imported by app/main.tsx and standalone/entry.tsx after
 * tokens.css). A look joins this list in the change that adds its stylesheet; app/conformance.looks.test.ts keeps the
 * list, the files and the imports in step. What the menu offers is OFFERED below.
 */
export const LOOKS: readonly LookName[] = ['objects', 'precise', 'ink', 'tonal', 'studio', 'hoody', 'console', 'paper', 'aurora', 'swiss', 'fresh'];

/**
 * Looks that ship but are held back while they are redone: a built Hub neither lists them under Style nor draws one a
 * device saved (it reads as the default; the saved value stays as it is). A fixture build (the dev server, tests and
 * shots) still offers them, so a preview can show one. Never the default, never the base look.
 */
export const HELD_LOOKS: readonly LookName[] = ['fresh'];

/**
 * The looks offered, in menu order: every look that ships in a fixture build, those not held back in a built Hub
 * (__HUB_FIXTURES__ is false there, so the held ones fold away). public/auth/fouc.js lists the same looks a built Hub
 * offers, the base look left out (app/conformance.looks.test.ts), so the first paint and prefs.ts agree on every stored
 * value. With one look alone the account menu shows no Style row. Read outside a Vite build too (a Playwright spec
 * imports this file, where nothing defines the flag): there it is a built Hub's list. A build defines the flag, so
 * `typeof` folds to 'boolean' and the guard away.
 */
export const OFFERED: readonly LookName[] =
  typeof __HUB_FIXTURES__ !== 'undefined' && __HUB_FIXTURES__ ? LOOKS : LOOKS.filter((l) => !HELD_LOOKS.includes(l));

/** The look a stored value names: an offered look, else the default (nothing saved, an old, held or unknown value). */
export function lookOf(value: unknown): LookName {
  return typeof value === 'string' && (OFFERED as readonly string[]).includes(value) ? (value as LookName) : DEFAULT_LOOK;
}
