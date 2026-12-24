// Colour arithmetic over a token map: the one reader of a token's colour that the look tests and the theme rules share.
// Pure, with no imports: a token map is the name -> value table of one look, mode and highlight (the conformance
// reader app/conformance/lookTokens.ts builds it from the stylesheets; a custom theme's map comes from its seeds).

/** A colour as the browser composites it: red, green and blue in 0..255, alpha in 0..1. */
export type RGBA = [number, number, number, number];
/** One look's tokens in force: name -> declared value. */
export type TokenMap = ReadonlyMap<string, string>;

/** A value with its `var()` chain followed to the end (a plain value comes back trimmed). */
export function resolve(theme: TokenMap, value: string, depth = 0): string {
  if (depth > 20) throw new Error(`token loop at ${value}`);
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (!m) return value.trim();
  const v = theme.get(m[1]!);
  if (v === undefined) throw new Error(`unknown token ${m[1]}`);
  return resolve(theme, v, depth + 1);
}

/** A token's colour. */
export function colour(theme: TokenMap, name: string): RGBA {
  return colourOf(theme, `var(${name})`, name);
}

/** A value's colour: a hex, an rgb(), `transparent`, a var() chain, or a color-mix in srgb of two of those (the
 *  highlight rules mix their press and soft shades), mixed with premultiplied alpha as the browser does. */
export function colourOf(theme: TokenMap, value: string, name: string, depth = 0): RGBA {
  if (depth > 20) throw new Error(`token loop at ${value}`);
  const v = resolve(theme, value);
  if (v === 'transparent') return [0, 0, 0, 0];
  // a CSS number: digits with an optional fraction, or a bare fraction (`100.` and `255.` are not numbers in CSS)
  const mix = /^color-mix\(in srgb,\s*(.+?)(?:\s+(\d+(?:\.\d+)?|\.\d+)%)?,\s*(.+?)\)$/.exec(v);
  if (mix) {
    const a = colourOf(theme, mix[1]!, name, depth + 1);
    const b = colourOf(theme, mix[3]!, name, depth + 1);
    // a percentage the browser cannot read (1.2.3%) or outside 0..100% makes the whole value invalid
    const pc = mix[2] === undefined ? 50 : Number(mix[2]);
    if (!Number.isFinite(pc) || pc < 0 || pc > 100) throw new Error(`${name}: not a plain colour: ${v}`);
    const p = pc / 100;
    const alpha = a[3] * p + b[3] * (1 - p);
    if (alpha === 0) return [0, 0, 0, 0];
    const c = (i: number) => (a[i]! * a[3] * p + b[i]! * b[3] * (1 - p)) / alpha;
    return [c(0), c(1), c(2), alpha];
  }
  // A hex has 3, 4, 6 or 8 digits; the browser refuses 5 or 7.
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(v);
  if (m) {
    let h = m[1]!;
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = /^rgb\(\s*(\d+(?:\.\d+)?|\.\d+)\s+(\d+(?:\.\d+)?|\.\d+)\s+(\d+(?:\.\d+)?|\.\d+)\s*(?:\/\s*(\d+(?:\.\d+)?|\.\d+)(%?))?\s*\)$/.exec(v);
  if (m) {
    // The browser clamps each channel to 0..255 and the alpha to 0..1 (rgb(1000 0 0) paints as rgb(255 0 0)); a
    // number it cannot read (1.2.3) makes the whole value invalid.
    const num = (s: string) => {
      const x = Number(s);
      if (!Number.isFinite(x)) throw new Error(`${name}: not a plain colour: ${v}`);
      return x;
    };
    const clamp = (x: number, hi: number) => Math.min(hi, Math.max(0, x));
    const a = m[4] === undefined ? 1 : clamp(num(m[4]) / (m[5] ? 100 : 1), 1);
    return [clamp(num(m[1]!), 255), clamp(num(m[2]!), 255), clamp(num(m[3]!), 255), a];
  }
  throw new Error(`${name}: not a plain colour: ${v}`);
}

/** `c` laid over an opaque ground. */
export const over = ([r, g, b, a]: RGBA, [R, G, B]: RGBA): RGBA => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];

/** Red, green and blue first (an RGBA, or an opaque RGB triple). */
export type Channels = readonly [number, number, number, ...number[]];

/** Relative luminance (WCAG). */
export const lum = ([r, g, b]: Channels): number => {
  const f = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

/** WCAG contrast ratio of two opaque colours. */
export const ratio = (a: Channels, b: Channels): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

/** OKLCH lightness (0..1), chroma and hue in degrees. */
export function oklab([r, g, b]: Channels): [number, number, number] {
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** OKLCH lightness (0..1), chroma and hue in degrees. */
export function oklch(c: Channels): [number, number, number] {
  const [L, A, Bb] = oklab(c);
  return [L, Math.hypot(A, Bb), ((Math.atan2(Bb, A) * 180) / Math.PI + 360) % 360];
}

/** The OKLab distance of two opaque colours (0 for the same colour; about 1 from black to white). */
export const deltaE = (a: Channels, b: Channels): number => {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

/** OKLCH hue in degrees. */
export const hue = (c: Channels): number => oklch(c)[2];

/** The distance between two hues around the wheel, 0..180 degrees. */
export const hueGap = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** `#rrggbb`, or `#rrggbbaa` when not opaque. */
export const hex = (c: RGBA): string => `#${c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}${c[3] < 1 ? Math.round(c[3] * 255).toString(16).padStart(2, '0') : ''}`;
