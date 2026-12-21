// The key hint scope: what the status line says the keys do, published by whatever owns the keys at the time.
//
// A hint belongs to a KEY SOURCE: the one `useAppContext().keyHandler` returns where it is registered. Inside a layer
// (Overlay.ts) that is the layer's own key source; on the page it is the renderer's input. The status line asks
// for the hint of the source that gets the keys now: the top trapping layer's (Overlay's `topKeySource`) while one
// covers the page, else the page's. So a hint is never shown for a layer that is not on top, and a layer that
// registers nothing gets the neutral modal hint (shell/TermShell.tsx StatusLine), never the page's Ctrl+K, `?` or `q`.
// Callers: `useKeyHint` and `KeyHint` only, through `@term/kit` in kit files (kit.ts); the rest is the status line's.
//
// Per source the newest ACTIVE registration wins. A registration keeps its place when its words change (a re-render
// never moves it above a newer one); `active: false` takes it out until it is active again, and then it is the newest.
// docs: src/term/docs/shell.md "Key hints".
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useAppContext } from '@opentui/react';

/**
 * What a surface tells the status line. Each entry is one localized phrase naming a key and what it does
 * ("Enter save", "Esc close"); the line joins them with " · ".
 * - In a layer the phrases are the whole line (the layer owns every key but Ctrl+C and Ctrl+Z).
 * - On the page they replace only the local part ("Tab move · Enter open"); the shell's own keys stay after them.
 * `typing`: the phrases while a text field has the focus; absent, `keys` holds then too (on the page the shell's
 * typing line is kept instead).
 */
export interface KeyHint {
  keys: readonly string[];
  typing?: readonly string[];
}

interface Reg { hint: KeyHint; active: boolean; order: number }

const bySource = new Map<unknown, Set<Reg>>();
const subs = new Set<() => void>();
let version = 0;
let nextOrder = 1;
const tell = (): void => { version++; for (const f of [...subs]) f(); };
const subscribe = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
const read = (): number => version;

const same = (a: readonly string[] | undefined, b: readonly string[] | undefined): boolean =>
  a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]));

/** The key source the caller is drawn in (the status line's own: the page's). */
export const useKeySource = (): unknown => useAppContext().keyHandler as unknown;

/**
 * Publishes a hint for the key source this component is drawn in, while mounted and `active` (a table: while it has
 * the focus). `null` publishes nothing. Phrases may be a fresh array each render: only a change of words tells the line.
 */
export function useKeyHint(hint: KeyHint | null, active = true): void {
  const source = useKeySource();
  const reg = useRef<Reg | null>(null);
  // Mounted (or moved to another source): a registration of its own, removed on unmount.
  useLayoutEffect(() => {
    if (!source) return;
    const r: Reg = { hint: { keys: [] }, active: false, order: 0 };
    reg.current = r;
    let set = bySource.get(source);
    if (!set) { set = new Set(); bySource.set(source, set); }
    set.add(r);
    return () => {
      const s = bySource.get(source);
      s?.delete(r);
      if (s && s.size === 0) bySource.delete(source);
      if (reg.current === r) reg.current = null;
      if (r.active) tell();
    };
  }, [source]);
  // Each render: the words and the active state, told only when they changed.
  const on = active && hint !== null;
  useLayoutEffect(() => {
    const r = reg.current;
    if (!r) return;
    const words = hint ?? { keys: [] };
    const changed = r.active !== on || (on && (!same(r.hint.keys, words.keys) || !same(r.hint.typing, words.typing)));
    if (on && !r.active) r.order = nextOrder++;
    r.active = on;
    r.hint = { keys: [...words.keys], ...(words.typing ? { typing: [...words.typing] } : {}) };
    if (changed) tell();
  });
}

/** The newest active hint published for `source`, or null. */
export function hintFor(source: unknown): KeyHint | null {
  const set = source ? bySource.get(source) : undefined;
  if (!set) return null;
  let best: Reg | null = null;
  for (const r of set) if (r.active && (!best || r.order > best.order)) best = r;
  return best ? best.hint : null;
}

/** Re-renders the caller when any hint changes (the status line). Returns a counter that changes with them. */
export const useHintVersion = (): number => useSyncExternalStore(subscribe, read, read);

/** The phrases of a hint for the current typing state: `typing` while typing when it has them, else `keys`. */
export function hintWords(h: KeyHint, typing: boolean): readonly string[] {
  return typing && h.typing ? h.typing : h.keys;
}

/** Joins hint phrases as the status line draws them. */
export const joinHint = (parts: readonly string[]): string => parts.filter((p) => p !== '').join(' · ');
