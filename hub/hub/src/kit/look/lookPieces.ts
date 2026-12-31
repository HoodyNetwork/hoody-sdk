// What each look's small piece is drawn with, in light and in dark: values of its own tokens (--hx-bg, --strip-bg, --hx-card,
// --hx-ink, --hx-blue-text, --hx-acc) and its own card's corner, written down because a page holds the tokens of one look at
// a time. lookPieces.test.ts reads them against the stylesheets.
import type { LookName } from './looksOf';

export interface LookPiece {
  ground: string;
  strip: string;
  card: string;
  ink: string;
  link: string;
  action: string;
}

/** A card's corner in the look's own pixels: round, one corner cut off, or stepped. */
export interface LookCorner {
  kind: 'round' | 'cut' | 'step';
  size: number;
}

export const LOOK_CORNERS: Readonly<Record<LookName, LookCorner>> = {
  objects: { kind: 'round', size: 10 },
  precise: { kind: 'round', size: 8 },
  ink: { kind: 'cut', size: 14 },
  tonal: { kind: 'round', size: 16 },
  studio: { kind: 'step', size: 12 },
  hoody: { kind: 'round', size: 0 },
  console: { kind: 'round', size: 0 },
  paper: { kind: 'round', size: 12 },
  aurora: { kind: 'round', size: 18 },
  swiss: { kind: 'round', size: 0 },
  fresh: { kind: 'round', size: 20 },
};

export const LOOK_PIECES: Readonly<Record<LookName, Readonly<Record<'light' | 'dark', LookPiece>>>> = {
  objects: {
    light: { ground: '#f7f7f7', strip: '#ebebeb', card: '#ffffff', ink: '#141413', link: '#141414', action: '#eeff22' },
    dark: { ground: '#181818', strip: '#141414', card: '#202020', ink: '#e5e7ea', link: '#efdde1', action: '#e6f23c' },
  },
  precise: {
    light: { ground: '#f8f8f9', strip: '#f1f1f3', card: '#ffffff', ink: '#18191b', link: '#18191b', action: '#eeff22' },
    dark: { ground: '#24272c', strip: '#1e2125', card: '#2e3238', ink: '#e5e7ea', link: '#dfe2e8', action: '#e6f23c' },
  },
  ink: {
    light: { ground: '#f6f6f3', strip: '#e9e8e1', card: '#ffffff', ink: '#141413', link: '#141413', action: '#eeff22' },
    dark: { ground: '#24272c', strip: '#1e2125', card: '#2e3238', ink: '#e5e7ea', link: '#e5e7ea', action: '#e6f23c' },
  },
  tonal: {
    light: { ground: '#f3f5fa', strip: '#e8ebf2', card: '#ffffff', ink: '#181c22', link: '#1a4fa8', action: '#eeff22' },
    dark: { ground: '#22262d', strip: '#1b1f26', card: '#2d3139', ink: '#e3e5eb', link: '#afc6ff', action: '#e6f23c' },
  },
  studio: {
    light: { ground: '#f6f6f3', strip: '#eaeae4', card: '#ffffff', ink: '#141413', link: '#1c44e2', action: '#eeff22' },
    dark: { ground: '#24272c', strip: '#1e2125', card: '#2e3238', ink: '#e5e7ea', link: '#a9bcff', action: '#e6f23c' },
  },
  hoody: {
    light: { ground: '#f1f0f0', strip: '#dbdada', card: '#ffffff', ink: '#101010', link: '#0741ff', action: '#eeff22' },
    dark: { ground: '#242121', strip: '#171515', card: '#2d2a2a', ink: '#f1ecec', link: '#89b5ff', action: '#eeff22' },
  },
  console: {
    light: { ground: '#f6f4ea', strip: '#e2e0d6', card: '#fffef7', ink: '#101010', link: '#174cb4', action: '#86ff85' },
    dark: { ground: '#0a0d0c', strip: '#0a0d0c', card: '#111614', ink: '#edf5ef', link: '#91bdff', action: '#86ff85' },
  },
  paper: {
    light: { ground: '#f7f5ef', strip: '#e3e0d8', card: '#fffdf8', ink: '#292721', link: '#355d80', action: '#e3a080' },
    dark: { ground: '#24231f', strip: '#171714', card: '#2d2b26', ink: '#f4efdf', link: '#a2c5e4', action: '#e3a080' },
  },
  aurora: {
    light: { ground: '#f0edfc', strip: '#dcd9ec', card: '#fdfcff', ink: '#211938', link: '#074bbc', action: '#cf89ff' },
    dark: { ground: '#0e0d20', strip: '#100e20', card: '#1b1934', ink: '#f7f4ff', link: '#94c4ff', action: '#cf89ff' },
  },
  swiss: {
    light: { ground: '#ffffff', strip: '#f2f2f2', card: '#ffffff', ink: '#000000', link: '#0741ff', action: '#ff46d6' },
    dark: { ground: '#040404', strip: '#030303', card: '#080808', ink: '#ffffff', link: '#89b5ff', action: '#ff46d6' },
  },
  fresh: {
    light: { ground: '#f5f6f4', strip: '#f2f2f2', card: '#ffffff', ink: '#141514', link: '#154cc0', action: '#eeff22' },
    dark: { ground: '#101114', strip: '#111215', card: '#1b1c20', ink: '#f8faf7', link: '#94baff', action: '#eeff22' },
  },
};
