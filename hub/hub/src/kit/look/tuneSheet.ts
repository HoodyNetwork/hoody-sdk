// A person's own colors for the look Objects (kit/theme/tune.ts), kept per device like the look itself; without them the
// default's stand, from the look's stylesheet. Drawn as one constructed style sheet after every other (the Hub's content
// security policy allows no <style>). A browser without constructed sheets keeps the default's.
// The sheet names the look, so with another look on it changes nothing.
import { useSyncExternalStore } from 'react';
import { DEFAULTS, FIRST_TOKENS, isShadow, tuneCss, tuneFirst, tuneOf, tuneTokens, TUNE_KEYS, type Mode, type Tune } from '../theme/tune';

export const TUNE_KEY = 'hub_look_colors_v1';
export const GROUND_KEY = 'hub_look_ground_v1';

/** A person's own colors, or null: the default's. */
let now: Tune | null = null;
let sheet: CSSStyleSheet | null = null;
/** The frame that draws a change, 0 when none waits. */
let waiting = 0;
/** What a held slider shows, and the tokens it has set on <html>. */
let held: Tune = DEFAULTS.light;
let live: ReadonlyMap<string, string> = new Map();
const listeners = new Set<() => void>();

function draw(): void {
  if (typeof CSSStyleSheet === 'undefined' || !('adoptedStyleSheets' in document)) return;
  const css = now ? tuneCss(now) : '';
  if (!sheet) {
    if (!css) return;
    sheet = new CSSStyleSheet();
  }
  try {
    sheet.replaceSync(css);
  } catch {
    return; // this browser cannot: the look's own stylesheet stays
  }
  if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

function set(next: Tune | null): void {
  now = next;
  draw();
  for (const l of listeners) l();
}

function saved(): Tune | null {
  try {
    return tuneOf(JSON.parse(window.localStorage.getItem(TUNE_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

/** The numbers in the order of TUNE_KEYS with a dot between them, as an address carries them; an older one has only the first six. */
export const tuneText = (t: Tune): string => TUNE_KEYS.map((k) => t[k]).join('.');
export function tuneOfText(text: string | null): Tune | null {
  const parts = text?.split('.').map(Number) ?? [];
  return parts.length === TUNE_KEYS.length || parts.length === TUNE_KEYS.length - 1 ? tuneOf(Object.fromEntries(TUNE_KEYS.map((k, i) => [k, parts[i]]))) : null;
}

/** Draws the saved colors, before anything renders (app/main.tsx). `shown`: colors to draw without saving them, or
 *  'default' for the default's; what is saved stays. */
export function startTune(shown: Tune | 'default' | null = null): void {
  set(shown === 'default' ? null : (shown ?? saved()));
  if (!shown) keepGround(now);
  // The grounds that fouc.js drew before the first paint: the sheet has them from here on.
  for (const name of FIRST_TOKENS) document.documentElement.style.removeProperty(name);
}

/** Keeps the grounds of a person's own colors for fouc.js, which draws them before the Hub has loaded: FIRST_TOKENS for
 *  light, then for dark, a space between. The default's are in the stylesheet. */
function keepGround(own: Tune | null): void {
  try {
    if (!own) window.localStorage.removeItem(GROUND_KEY);
    else window.localStorage.setItem(GROUND_KEY, [...tuneFirst(own, 'light'), ...tuneFirst(own, 'dark')].join(' '));
  } catch {
    /* the first paint has the default's ground */
  }
}

/** Draws these colors at once and keeps them on this device; null leads back to the default and leaves nothing stored. */
export function setTune(next: Tune | null): void {
  try {
    if (!next) window.localStorage.removeItem(TUNE_KEY);
    else window.localStorage.setItem(TUNE_KEY, JSON.stringify(next));
  } catch {
    /* not remembered */
  }
  keepGround(next);
  if (waiting) cancelAnimationFrame(waiting);
  waiting = 0;
  set(next);
  const { style } = document.documentElement;
  for (const [name] of live) style.removeProperty(name);
  live = new Map();
}

/** Draws these colors while a slider is held: straight on <html>, at most once a frame. Nothing is stored and no part of
 *  the page draws again; setTune at the end of the drag does both. */
export function showTune(next: Tune, mode: Mode): void {
  held = next;
  waiting ||= requestAnimationFrame(() => {
    waiting = 0;
    const { style } = document.documentElement;
    const flat = document.documentElement.getAttribute('data-hx-perf') === 'on';
    const tokens = new Map([...tuneTokens(held, mode)].filter(([name]) => !flat || !isShadow(name)));
    for (const [name] of live) if (!tokens.has(name)) style.removeProperty(name);
    for (const [name, value] of tokens) if (live.get(name) !== value) style.setProperty(name, value);
    live = tokens;
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** A person's own colors, or null while the default's are drawn (kit/theme/tune.ts tuneIn has the values of a mode). */
export const useTune = (): Tune | null => useSyncExternalStore(subscribe, () => now, () => null);
