// The colour arithmetic derive() and the generator share: OKLab back to sRGB, a blend of two roles plus an offset, and
// how strongly a line seed shows over its card. Pure, no state; colour.ts holds the forward direction.
import { oklab, type RGBA } from './colour';
import { colourText } from './css-colour-text';

export type Lab = readonly [number, number, number];

const gamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const clamp255 = (v: number) => Math.min(255, Math.max(0, v * 255));

/** An OKLab colour as sRGB channels (0..255, not rounded), each channel clipped into the sRGB range. */
export function fromLab([L, a, b]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    clamp255(gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    clamp255(gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    clamp255(gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ];
}

/** Whether an OKLab colour is inside sRGB (before any clipping). */
export function inGamut([L, a, b]: Lab): boolean {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const e = 1e-4;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].every(
    (v) => v >= -e && v <= 1 + e,
  );
}

/** The OKLab colour of a lightness, chroma and hue (degrees), with the chroma lowered until it is inside sRGB (the
 *  lightness and hue kept). */
export function inGamutLch(L: number, C: number, H: number): Lab {
  const rad = (H * Math.PI) / 180;
  const at = (c: number): Lab => [L, c * Math.cos(rad), c * Math.sin(rad)];
  if (inGamut(at(C))) return at(C);
  let lo = 0;
  let hi = C;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(at(mid))) lo = mid;
    else hi = mid;
  }
  return at(lo);
}

/** from + t * (toward - from) + offset, in OKLab. */
export const blend = (from: Lab, toward: Lab, t: number, offset: Lab): Lab => [
  from[0] + t * (toward[0] - from[0]) + offset[0],
  from[1] + t * (toward[1] - from[1]) + offset[1],
  from[2] + t * (toward[2] - from[2]) + offset[2],
];

/** The t of a blend that comes nearest `x` (0 when the two ends are the same colour). */
export function blendT(from: Lab, toward: Lab, x: Lab): number {
  const d = [toward[0] - from[0], toward[1] - from[1], toward[2] - from[2]];
  const dd = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
  if (dd < 1e-8) return 0;
  return ((x[0] - from[0]) * d[0]! + (x[1] - from[1]) * d[1]! + (x[2] - from[2]) * d[2]!) / dd;
}

/** How strongly `line` shows over `card` as a wash of `ink`: the alpha a with ink at a over card nearest the line
 *  (least squares over the three channels), in 0..1; 0 when ink and card are the same colour. */
export function lineAlpha(ink: RGBA, card: RGBA, line: RGBA): number {
  let num = 0;
  let den = 0;
  for (let i = 0; i < 3; i++) {
    num += (line[i]! - card[i]!) * (ink[i]! - card[i]!);
    den += (ink[i]! - card[i]!) ** 2;
  }
  return den < 1 ? 0 : Math.min(1, Math.max(0, num / den));
}

/** `#rrggbb` of channels rounded to whole steps; lower case. Opaque only: see colourText for a see-through colour. */
export function hexOf(rgb: readonly [number, number, number]): string {
  return colourText(rgb);
}

/** The colour writer lives alone in css-colour-text.ts (the one file allowed to write colour text). */
export { alphaPercent, colourText } from './css-colour-text';

/** A `#rrggbb` seed as channels. */
export const rgbOf = (hex: string): RGBA => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 1];

/** A seed's OKLab. */
export const labOf = (hex: string): Lab => oklab(rgbOf(hex));
