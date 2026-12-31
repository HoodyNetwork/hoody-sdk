// How derive() makes each derived token from the seeds (classes.ts DERIVED), by hand. The choices are here; the numbers
// that make Hoody's seeds give Hoody's tokens back are fitted by scripts/theme-gen.ts into tokens.gen.json.
//
// A colour is made from one role of its mode (`from`), optionally blended toward a second (`toward`): in OKLab the
// token is from + t * (toward - from) + an offset, with t and the offset fitted on Hoody for each mode. Its alpha is
// Hoody's (`alpha: 'hoody'`), or Hoody's scaled by how strongly the theme's line seed shows over its card
// (`alpha: 'line'`, for the hairlines), or 1. `same` copies a token derived before it; `clear` is transparent. A
// recipe may differ by mode. The layout seed `navPick` swaps a few rows for the solid mark.
// Every other derived token comes from a closed table of fixed values keyed by its seed. No seed text ever reaches a
// value: a colour seed becomes numbers, an enum picks a row. Pure data, no imports but the schema's types.
import type { Role } from './schema';

export type Alpha = 'hoody' | 'line';
export type ColourRecipe = { from: Role; toward?: Role; alpha?: Alpha } | { same: string } | { clear: true };
export type ModeRecipe = ColourRecipe | { light: ColourRecipe; dark: ColourRecipe };

/** Each derived colour, in the order derive() makes them (a `same` names an earlier one). */
export const COLOUR_RECIPES: ReadonlyArray<readonly [string, ModeRecipe]> = [
  // Grounds and plates.
  ['--hx-bg', { from: 'ground' }],
  ['--hx-sidebar', { from: 'sidebar' }],
  ['--hx-card', { from: 'card' }],
  ['--hx-raised', { from: 'raised' }],
  ['--hx-fill', { from: 'fill' }],
  ['--hx-input-bg', { from: 'card', toward: 'ground' }],
  ['--hx-table-head-bg', { from: 'card', toward: 'ground' }],
  ['--hx-ledger-head-bg', { light: { from: 'card', toward: 'ground' }, dark: { from: 'raised' } }],
  ['--hx-grey', { from: 'fill' }],
  ['--hx-bubble-plate', { from: 'fill' }],
  ['--hx-rail-tile-now-bg', { from: 'raised' }],
  ['--bottom-nav-bg', { from: 'sidebar', toward: 'ground' }],
  ['--hx-tog-track', { from: 'sidebar', toward: 'ground' }],
  ['--hx-tog-thumb', { from: 'raised', toward: 'ink' }],
  ['--hx-btn-plate', { from: 'raised', toward: 'ink' }],
  ['--hx-btn-plate-hover', { from: 'raised', toward: 'ink' }],
  ['--hx-btn-plate-press', { from: 'raised', toward: 'ink' }],
  ['--hx-btn-pager-hover', { from: 'card', toward: 'ink' }],
  ['--hx-switch-off', { from: 'fill', toward: 'ink' }],
  ['--hx-switch-thumb', { light: { from: 'card' }, dark: { from: 'ink' } }],
  ['--hx-tile-fill', { from: 'card', alpha: 'hoody' }],
  ['--hx-faq-well', { from: 'card', toward: 'ground' }],
  ['--hx-faq-bar-bg', { light: { from: 'card', toward: 'ground' }, dark: { from: 'ink', alpha: 'line' } }],
  ['--hx-meter-track', { from: 'fill', toward: 'ink' }],
  // Text and icons.
  ['--hx-ink', { from: 'ink' }],
  ['--hx-title', { same: '--hx-ink' }],
  ['--hx-muted-text', { from: 'muted' }],
  ['--hx-faint', { from: 'muted', toward: 'card' }],
  ['--hx-heading', { from: 'muted', toward: 'ink' }],
  ['--hx-btn-text', { from: 'ink', toward: 'muted' }],
  ['--hx-btn-icon', { from: 'ink', toward: 'muted' }],
  ['--hx-do-text', { from: 'ink' }],
  ['--hx-faq-answer', { from: 'ink', toward: 'muted' }],
  ['--hx-plate-pick-text', { from: 'ink' }],
  ['--hx-rail-tile-text', { from: 'muted', toward: 'ink' }],
  ['--hx-on-ink', { from: 'card' }],
  ['--hx-muted-fill', { from: 'muted', toward: 'card' }],
  // Lines, frames and washes.
  ['--hx-line', { from: 'ink', alpha: 'line' }],
  ['--hx-line-2', { from: 'ink', alpha: 'line' }],
  ['--hx-line-strong', { from: 'line', toward: 'ink' }],
  ['--hx-panel-line', { from: 'line', toward: 'ink' }],
  ['--hx-rule', { from: 'line', toward: 'ink' }],
  ['--hx-field-line', { from: 'card', toward: 'ink' }],
  ['--hx-btn-line', { from: 'card', toward: 'ink' }],
  ['--hx-btn-line-hover', { from: 'ink', toward: 'muted' }],
  ['--hx-do-line', { from: 'ink', alpha: 'line' }],
  ['--hx-frame', { from: 'ink', toward: 'card' }],
  ['--hx-nav-line', { light: { from: 'line', toward: 'ink' }, dark: { from: 'ink', alpha: 'line' } }],
  ['--hx-nav-line-item', { light: { from: 'line', toward: 'ink' }, dark: { from: 'ink', alpha: 'line' } }],
  ['--hx-notice-line', { from: 'ink', alpha: 'line' }],
  ['--hx-start-cell-line', { from: 'card', toward: 'ink' }],
  ['--hx-switch-line', { from: 'card', toward: 'ink' }],
  ['--hx-tog-on-line', { from: 'card', toward: 'ink' }],
  ['--hx-tag-edge-soft', { from: 'ink', alpha: 'line' }],
  ['--hx-faq-border', { light: { from: 'line', toward: 'ink' }, dark: { from: 'ink', alpha: 'line' } }],
  ['--hx-hover', { from: 'ink', alpha: 'hoody' }],
  ['--hx-press', { from: 'ink', alpha: 'hoody' }],
  ['--hx-selected', { from: 'ink', alpha: 'hoody' }],
  ['--hx-card-rail', { from: 'ink', alpha: 'line' }],
  ['--hx-scroll-thumb', { from: 'ink', alpha: 'hoody' }],
  ['--hx-scroll-thumb-hover', { from: 'ink', alpha: 'hoody' }],
  ['--skeleton-hi', { from: 'card', alpha: 'hoody' }],
  ['--dt-mark-wash-ink', { from: 'card', alpha: 'hoody' }],
  ['--hx-ticket-line', { light: { from: 'card', toward: 'ink' }, dark: { from: 'ink', alpha: 'hoody' } }],
  // The accent.
  ['--hx-acc', { from: 'accent' }],
  ['--hx-acc-edge', { from: 'accent' }],
  ['--hx-acc-hover', { from: 'accent' }],
  ['--hx-acc-press', { from: 'accent' }],
  ['--hx-acc-soft', { from: 'accent', toward: 'card' }],
  ['--hx-acc-soft-lt', { from: 'accent' }],
  ['--hx-acc-ink', { from: 'onAccent' }],
  ['--hx-acc-text-on', { from: 'onAccent' }],
  ['--hx-btn-primary-line', { from: 'accent', toward: 'onAccent' }],
  ['--hx-mark-needs-edge', { light: { from: 'onAccent' }, dark: { clear: true } }],
  // Links and focus.
  ['--hx-blue', { from: 'link' }],
  ['--hx-blue-hover', { from: 'link' }],
  ['--hx-blue-shade', { from: 'link' }],
  ['--hx-blue-t2', { from: 'link', alpha: 'hoody' }],
  ['--hx-blue-text', { from: 'link' }],
  ['--hx-focus', { from: 'link' }],
  // The ok role, and the neutral tags and notices.
  ['--hx-ok', { from: 'ok' }],
  ['--hx-ok-t', { light: { from: 'ok', toward: 'card' }, dark: { from: 'ok', alpha: 'hoody' } }],
  ['--hx-notice-ok', { from: 'ok', toward: 'card' }],
  ['--hx-notice-ok-bar', { from: 'ok' }],
  ['--hx-notice-ok-line', { from: 'ok', toward: 'card' }],
  ['--hx-tag-ok-bg', { from: 'ok', toward: 'card' }],
  ['--hx-tag-ok-dot', { from: 'ok' }],
  ['--hx-tag-ok-edge', { from: 'ok', toward: 'card' }],
  ['--hx-tag-ok-ink', { from: 'ok' }],
  ['--hx-tag-neutral-bg', { from: 'fill' }],
  ['--hx-tag-neutral-dot', { from: 'muted', toward: 'card' }],
  ['--hx-tag-neutral-edge', { from: 'line', toward: 'ink' }],
  ['--hx-tag-neutral-ink', { from: 'muted', toward: 'ink' }],
  ['--hx-notice-calm-bar', { from: 'muted', toward: 'card' }],
  // The navigation (navPick plate; the solid rows follow).
  ['--nav-count-bg', { from: 'sidebar', toward: 'ink' }],
  ['--nav-hover', { from: 'ink', alpha: 'hoody' }],
  ['--nav-ink', { from: 'ink' }],
  ['--nav-muted', { from: 'muted', toward: 'sidebar' }],
  ['--nav-pick', { from: 'card', toward: 'ink' }],
  ['--nav-pick-ink', { from: 'ink' }],
  ['--nav-pick-line', { light: { from: 'ink', alpha: 'hoody' }, dark: { clear: true } }],
  ['--nav-pick-count-bg', { light: { same: '--nav-count-bg' }, dark: { from: 'raised', toward: 'ink' } }],
  ['--nav-rule', { from: 'ink', alpha: 'line' }],
  ['--nav-text', { from: 'ink', toward: 'muted' }],
];

/** The solid current-row mark (navPick "solid", as Swiss draws it): an ink plate with the on-ink text. */
export const SOLID_PICK: ReadonlyArray<readonly [string, ColourRecipe]> = [
  ['--nav-pick', { same: '--hx-ink' }],
  ['--nav-pick-ink', { same: '--hx-on-ink' }],
  ['--nav-pick-line', { same: '--hx-ink' }],
  ['--nav-pick-count-bg', { same: '--hx-ink' }],
];

/** Corners. A cut corner is Hoody's; square has none; round is the seed's radius R (2 to 12 px) on the panels and
 *  controls, the swatch at most 4 px, and no cut. A number is a length in px (derive writes it with its unit, as
 *  tokens.css does); a string is written as it is (a unitless 0, a percentage, a clip keyword). */
export const SHAPE = {
  cut: {
    '--r-0': '0', '--r-1': 2, '--r-2': 2, '--r-swatch': 2, '--r-pill': 999, '--r-round': '50%', '--r-mark-square': '0',
    '--topbar-avatar-r': '0', '--card-cut': 16, '--table-cut': 18, '--hx-bubble-cut': 9, '--card-clip': 'visible',
  },
  square: {
    '--r-0': '0', '--r-1': '0', '--r-2': '0', '--r-swatch': '0', '--r-pill': 999, '--r-round': '50%', '--r-mark-square': '0',
    '--topbar-avatar-r': '0', '--card-cut': 0, '--table-cut': 0, '--hx-bubble-cut': 0, '--card-clip': 'visible',
  },
} as const satisfies Record<string, Readonly<Record<string, number | string>>>;
/** Round corners in px from the seed's radius R: the panel corner, the control corner, the large corner, the swatch. */
export const ROUND = { r0: 2, r1: 0, r2: 4, swatchMost: 4 } as const;
export const ROUND_FIXED = {
  '--r-pill': 999, '--r-round': '50%', '--r-mark-square': '0', '--topbar-avatar-r': '0', '--card-cut': 0, '--table-cut': 0,
  '--hx-bubble-cut': 0, '--card-clip': 'clip',
} as const satisfies Readonly<Record<string, number | string>>;

/** The font stacks of the three faces (flags second, as in tokens.css). */
export const FACE_STACKS = {
  geist: '"Geist", "Twemoji Country Flags", system-ui, -apple-system, "Segoe UI", roboto, sans-serif',
  'geist-mono': '"Geist Mono", "Twemoji Country Flags", ui-monospace, "SF Mono", menlo, consolas, monospace',
  oxanium: '"Oxanium", "Twemoji Country Flags", system-ui, sans-serif',
} as const;

/** Density: the roomy rows (Paper's spacing, a shipped proof); regular is Hoody's. */
export const DENSITY = {
  regular: {
    '--pad-card': 'var(--pad-surface)', '--pad-card-y': 'var(--sp-4)', '--pad-row-x': 'var(--sp-2)', '--pad-row-y': 'var(--sp-2)', '--gap-actions': 'var(--sp-2)',
    '--gap-between-sections': 'var(--sp-6)', '--gap-block': 'var(--sp-3)', '--gap-category': 'var(--sp-7)', '--gap-line': 'var(--sp-1)', '--gap-section': 'var(--sp-4)',
  },
  roomy: {
    '--pad-card': 'var(--sp-6)', '--pad-card-y': 'var(--sp-5)', '--pad-row-x': 'var(--sp-3)', '--pad-row-y': 'var(--sp-3)', '--gap-actions': 'var(--sp-3)',
    '--gap-between-sections': 'var(--sp-7)', '--gap-block': 'var(--sp-4)', '--gap-category': 'var(--sp-8)', '--gap-line': 'var(--sp-2)', '--gap-section': 'var(--sp-5)',
  },
} as const;

/** Motion: full is Hoody's; calm takes each move one step shorter; none stops them (as Console and Swiss do). */
export const MOTION = {
  full: { '--dur-enter': 'var(--dur-2)', '--dur-exit': 'var(--dur-0)', '--dur-hover': 'var(--dur-0)', '--dur-press': 'var(--dur-1)' },
  calm: { '--dur-enter': 'var(--dur-1)', '--dur-exit': 'var(--dur-0)', '--dur-hover': 'var(--dur-0)', '--dur-press': 'var(--dur-0)' },
  none: { '--dur-enter': '0ms', '--dur-exit': '0ms', '--dur-hover': '0ms', '--dur-press': '0ms' },
} as const;

/** Depth: soft is Hoody's shadows (per mode, tokens.gen.json `shadows`), flat has none: the empty shadow the flat looks
 *  Console and Paper write (tokens.gen.json `flatShadow`, read from their stylesheets by the generator, so this file
 *  holds no colour). */
export const DEPTH_NAMES = ['--sh-2', '--sh-control', '--sh-surface', '--sh-tog'] as const;

/** The type sizes and shorthands the scale multiplies (Hoody's px values, scaled and rounded to 0.01 px). */
export const TYPE_SIZES = ['--fs-2xl', '--fs-bubble', '--fs-lg', '--fs-md', '--fs-sm', '--fs-tag', '--fs-xl', '--fs-xs'] as const;
export const TYPE_SHORTHANDS = [
  '--t-body', '--t-body-strong', '--t-display', '--t-group', '--t-heading', '--t-hour', '--t-label', '--t-mono', '--t-price', '--t-readout', '--t-section',
  '--t-small', '--t-stat', '--t-title',
] as const;
