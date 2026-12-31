// The Hub's look for a program shown in a frame (Notes): six colours and one corner size, worked out from the tokens that
// are drawn now. The program makes its other colours from them. All seven or none: a value that cannot be read as one
// solid colour gives none, and the program keeps its own colours.
import { useSyncExternalStore } from 'react';
import { colourOf, over, type RGBA } from '../theme/colour';

/** Colours as `#rrggbb`, the corner in whole pixels (0 to 24). */
export interface FrameLook {
  ground: string;
  card: string;
  text: string;
  line: string;
  accent: string;
  /** Text and signs on a plate of the accent. */
  onAccent: string;
  corner: number;
}

const NO_TOKENS = new Map<string, string>();
const hex = (c: RGBA): string => `#${[c[0], c[1], c[2]].map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`;

/** The look from the tokens in force. `token` gives a token's value with every var() in it already followed. */
export function frameLook(token: (name: string) => string, scheme: 'light' | 'dark'): FrameLook | null {
  // Some minifiers drop the space behind a var(). The browser then keeps the two apart with an empty comment: `var(…)12%`
  // reads `#e5e7ea/**/12%`.
  const read = (name: string) => token(name).replace(/\/\*.*?\*\//gs, ' ');
  try {
    const value = (name: string) => colourOf(NO_TOKENS, read(name).trim(), name);
    const ground = value('--hx-bg');
    const card = value('--hx-card');
    const text = value('--hx-ink');
    const accent = value('--hx-link');
    if ([ground, card, text, accent].some((c) => c[3] < 1)) return null;
    const px = /^(\d+(?:\.\d+)?|\.\d+)(?:px)?$/.exec(read('--r-1').trim());
    if (!px) return null;
    return {
      ground: hex(ground),
      card: hex(card),
      text: hex(text),
      // A hairline is see-through in most looks: as it is seen on a card.
      line: hex(over(value('--hx-line'), card)),
      accent: hex(accent),
      onAccent: hex(scheme === 'dark' ? ground : card),
      corner: Math.min(24, Math.round(Number(px[1]))),
    };
  } catch {
    return null;
  }
}

const COLOURS = ['ground', 'card', 'text', 'line', 'accent', 'onAccent'] as const;
/** The look as one word for an address: the six colours without `#`, then the corner, with dots between. */
export const frameLookWord = (look: FrameLook): string => [...COLOURS.map((name) => look[name].slice(1)), look.corner].join('.');

/** The address a frame is opened with, so its first picture has the look already; later changes go by message only. */
export const withFrameLook = (address: string, look: FrameLook | null, scheme: 'light' | 'dark'): string =>
  look ? `${address}${address.includes('?') ? '&' : '?'}colorScheme=${scheme}&look=${frameLookWord(look)}` : address;

const MARKS = ['data-hx-theme', 'data-hx-look', 'data-hx-skin', 'data-hx-hl'];
const root = () => (typeof document === 'undefined' ? null : document.documentElement);
let last: { marks: string; look: FrameLook | null } | null = null;

/** The look drawn now; the same object until the marks on <html> change. */
export function readFrameLook(): FrameLook | null {
  const el = root();
  // The base look sets no mark and is sent like the others: the program's own ground is not this one, and an edge would show.
  if (!el) return null;
  const marks = MARKS.map((name) => el.getAttribute(name) ?? '').join('|');
  if (last?.marks === marks) return last.look;
  const css = getComputedStyle(el);
  const look = frameLook((token) => css.getPropertyValue(token), el.getAttribute('data-hx-theme') === 'dark' ? 'dark' : 'light');
  // Nothing read (the look's stylesheet is not there yet): asked again next time.
  last = look ? { marks, look } : null;
  return look;
}

function subscribe(changed: () => void): () => void {
  const el = root();
  if (!el || typeof MutationObserver === 'undefined') return () => undefined;
  const eye = new MutationObserver(changed);
  eye.observe(el, { attributes: true, attributeFilter: MARKS });
  return () => eye.disconnect();
}

/** Follows the look for a program's frame. */
export const useFrameLook = (): FrameLook | null => useSyncExternalStore(subscribe, readFrameLook, () => null);
