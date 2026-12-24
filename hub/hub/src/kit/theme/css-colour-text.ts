// A made theme's computed colour as CSS text: derive()'s one colour writer (through lab.ts). It holds no fixed colour and
// nothing is painted from it; css-colour-text.test.ts fails on any colour literal here but the two templates below.

/** Red, green and blue in 0..255, not rounded. */
export type Channels = readonly [number, number, number];

/** How far from a whole step an alpha may be and still be read as that step (far below one bit of a channel). */
const STEP_EPS = 1e-9;

const whole = (v: number) => Math.round(Math.min(255, Math.max(0, v)));
const two = (v: number) => whole(v).toString(16).padStart(2, '0');

/** The alpha of a see-through colour as a percent with at most two decimals (the steps colourText writes). */
export const alphaPercent = (alpha: number): number => Number((Math.min(1, Math.max(0, alpha)) * 100).toFixed(2));

/** A colour as derive() writes it, with whole channels: `#rrggbb` when opaque; `rgb(r g b / p%)` when the alpha is a
 *  percent with at most two decimals; `#rrggbbaa` when it is a whole step of 255 instead; otherwise `rgb(r g b / p%)`
 *  with the alpha rounded to two decimals of a percent. So an alpha Hoody writes either way comes back exactly: its
 *  percents (6%, 4.5%) would round to 1/255 steps in an eight-digit hex (6% to 15/255), and its eight-digit hexes
 *  (77/255) are no two-decimal percent. */
export function colourText(rgb: Channels, alpha = 1): string {
  const a = Math.min(1, Math.max(0, alpha));
  const p = alphaPercent(a);
  const step = a * 255;
  const hexStep = p < 100 && Math.abs(p / 100 - a) > STEP_EPS && Math.abs(step - Math.round(step)) <= STEP_EPS;
  if (p >= 100 || hexStep) return `#${two(rgb[0])}${two(rgb[1])}${two(rgb[2])}${hexStep ? two(step) : ''}`;
  return `rgb(${whole(rgb[0])} ${whole(rgb[1])} ${whole(rgb[2])} / ${p}%)`;
}
