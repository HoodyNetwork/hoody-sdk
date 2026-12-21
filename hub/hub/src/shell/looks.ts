// The Hub's looks: "Style" in the account menu, beside Light / Dark / System. A look is a set of token values over
// kit/tokens.css (kit/themes/<name>.css, only `:root[data-hx-look="<name>"]` rules, in light and in dark), drawn as
// data-hx-look on <html>. The default, hoody, is the Hub as it always was: it sets no attribute and has no stylesheet.
// Stored per device like the theme (shell/prefs.ts: hub_look_v1; public/auth/fouc.js draws it before the first paint).
// Web only: the terminal Hub keeps its own palette (src/term/prim/tokens.ts) and has no Style rows.

/** Every look the Hub has a name and words for, the default first. */
export const LOOK_NAMES = ['hoody', 'console', 'paper', 'aurora', 'swiss', 'studio', 'fresh'] as const;
export type LookName = (typeof LOOK_NAMES)[number];

/** The default look: today's Hub, no attribute. */
export const DEFAULT_LOOK: LookName = 'hoody';

/**
 * The looks that ship, in menu order: the default, then each look whose stylesheet kit/themes/<name>.css ships (imported
 * by app/main.tsx and standalone/entry.tsx after tokens.css). A look joins this list in the change that adds its
 * stylesheet; app/conformance.looks.test.ts keeps the list, the files and the imports in step. What the menu offers is
 * OFFERED below.
 */
export const LOOKS: readonly LookName[] = ['hoody', 'console', 'paper', 'aurora', 'swiss', 'studio', 'fresh'];

/**
 * Looks that ship but are held back while they are redone: a built Hub neither lists them under Style nor draws one a
 * device saved (it reads as the default; the saved value stays as it is). A fixture build (the dev server, tests and
 * shots) still offers them, so a preview can show one. Never the default.
 */
export const HELD_LOOKS: readonly LookName[] = ['fresh'];

/**
 * The looks offered, in menu order: every look that ships in a fixture build, those not held back in a built Hub
 * (__HUB_FIXTURES__ is false there, so the held ones fold away). public/auth/fouc.js lists the same looks a built Hub
 * offers, the default left out (app/conformance.looks.test.ts), so the first paint and prefs.ts agree on every stored
 * value. With the default alone the account menu shows no Style row. Read outside a Vite build too (a Playwright spec
 * imports this file, where nothing defines the flag): there it is a built Hub's list. A build defines the flag, so
 * `typeof` folds to 'boolean' and the guard away.
 */
export const OFFERED: readonly LookName[] =
  typeof __HUB_FIXTURES__ !== 'undefined' && __HUB_FIXTURES__ ? LOOKS : LOOKS.filter((l) => !HELD_LOOKS.includes(l));

/** The look a stored value names: an offered look, else the default (nothing saved, an old, held or unknown value). */
export function lookOf(value: unknown): LookName {
  return typeof value === 'string' && (OFFERED as readonly string[]).includes(value) ? (value as LookName) : DEFAULT_LOOK;
}
