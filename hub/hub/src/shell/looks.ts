// The Hub's looks: "Style" in the account menu, beside Light / Dark / System. A look is a set of token values over
// kit/tokens.css (kit/themes/<name>.css, only `:root[data-hx-look="<name>"]` rules, in light and in dark), drawn as
// data-hx-look on <html>. Two of them are special, and they are not the same one:
//   - the base look, hoody (BASE_LOOK): kit/tokens.css itself. It sets no attribute and has no stylesheet.
//   - the default look, studio (DEFAULT_LOOK): what a device that has picked none draws. It is a look like the others,
//     with its attribute and its stylesheet.
// Stored per device like the theme (shell/prefs.ts: hub_look_v1; public/auth/fouc.js draws it before the first paint).
// Every pick is stored, hoody too: nothing stored means the default, so a missing value never means hoody.
// Web only: the terminal Hub keeps its own palette (src/term/prim/tokens.ts) and has no Style rows.

/** Every look the Hub has a name and words for, the default first. */
export const LOOK_NAMES = ['studio', 'hoody', 'console', 'paper', 'aurora', 'swiss', 'fresh'] as const;
export type LookName = (typeof LOOK_NAMES)[number];

/** The base look: kit/tokens.css alone, no attribute and no stylesheet. */
export const BASE_LOOK: LookName = 'hoody';

/** The default look: what draws when nothing is saved, when what is saved is no look on offer, and on a reset load. */
export const DEFAULT_LOOK: LookName = 'studio';

/**
 * The looks that ship, in menu order: the default, the base look, then each other look. Every one but the base look has
 * its stylesheet kit/themes/<name>.css (imported by app/main.tsx and standalone/entry.tsx after tokens.css). A look joins
 * this list in the change that adds its stylesheet; app/conformance.looks.test.ts keeps the list, the files and the
 * imports in step. What the menu offers is OFFERED below.
 */
export const LOOKS: readonly LookName[] = ['studio', 'hoody', 'console', 'paper', 'aurora', 'swiss', 'fresh'];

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
