// A pane's remembered width (PaneSeparator.tsx and its terminal sibling): one key format, one clamp, one store (the
// host's local store: the browser's localStorage on the web, the session store in a terminal). Widths are web px in
// both, so a width means the same thing wherever it was set.
import { useCallback, useState } from 'react';
import { hostEnv } from '../../core/host-env';
import { themePreviewLive } from '../../core/themeApply';

export interface PaneRange {
  min: number;
  max: number;
  def: number;
}

/** The storage key of a pane width. */
export const paneWidthKey = (key: string, kind: string): string => `hub.v3.pane.${key}.${kind}`;

/** The stored width, or the default when there is none, it is outside the range, or the store refuses. */
export function readPaneWidth(key: string | undefined, kind: string, r: PaneRange): number {
  if (!key) return r.def;
  try {
    const raw = hostEnv().local?.getItem(paneWidthKey(key, kind));
    if (raw === null || raw === undefined) return r.def;
    const v = Number(raw);
    return Number.isFinite(v) && v >= r.min && v <= r.max ? v : r.def;
  } catch {
    return r.def;
  }
}

/** Stores a width (rounded); a refusing store just doesn't remember it. While a theme preview draws nothing is stored
 *  (core/themeApply: a preview writes no preference); the width set then stays in memory (useStoredPaneWidth). */
export function writePaneWidth(key: string | undefined, kind: string, w: number): void {
  if (!key || themePreviewLive()) return;
  try {
    hostEnv().local?.setItem(paneWidthKey(key, kind), String(Math.round(w)));
  } catch {
    /* storage refused: the width just isn't remembered */
  }
}

/** `fold`: the pane was left folded away (the grip, PaneGrip.tsx). `focus`: the page was left in Focus mode (FocusLine.tsx). */
export type PaneFlag = 'fold' | 'focus';
/** A folded pane stays folded in this browser; Focus mode is this tab's alone. */
const storeOf = (flag: PaneFlag) => (flag === 'focus' ? hostEnv().session : hostEnv().local);

/** Whether the page was left that way, stored under its panes' key, `<key>.<flag>`. */
export function readPaneFlag(key: string | undefined, flag: PaneFlag): boolean {
  if (!key) return false;
  try {
    return storeOf(flag)?.getItem(paneWidthKey(key, flag)) === '1';
  } catch {
    return false;
  }
}

/** Remembers it, or forgets it when it ends. Nothing is stored while a theme preview draws, as for a width. */
export function writePaneFlag(key: string | undefined, flag: PaneFlag, on: boolean): void {
  if (!key || themePreviewLive()) return;
  try {
    if (on) storeOf(flag)?.setItem(paneWidthKey(key, flag), '1');
    else storeOf(flag)?.removeItem(paneWidthKey(key, flag));
  } catch {
    /* storage refused: it just isn't remembered */
  }
}

/** The remembered flag and its setter; another key reads its own. */
export function useStoredPaneFlag(key: string | undefined, flag: PaneFlag): [boolean, (on: boolean) => void] {
  const [kept, setKept] = useState(() => ({ key, on: readPaneFlag(key, flag) }));
  const now = kept.key === key ? kept : { key, on: readPaneFlag(key, flag) };
  if (now !== kept) setKept(now);
  const set = useCallback((on: boolean) => {
    setKept({ key, on });
    writePaneFlag(key, flag, on);
  }, [key, flag]);
  return [now.on, set];
}

/** A width kept in its range. */
export const clampPane = (r: Pick<PaneRange, 'min' | 'max'>, w: number): number => Math.min(r.max, Math.max(r.min, w));

/** A pane's width, remembered under `hub.v3.pane.<key>.<kind>` (usePaneWidth on the web and in a terminal), stored only
 *  when the person sets it. The width belongs to its key and kind: when either changes, the new one's stored width is
 *  read (never the old width written under the new key). */
export function useStoredPaneWidth(key: string | undefined, kind: string, range: PaneRange): [number, (w: number) => void] {
  const id = `${key ?? ''}\n${kind}`;
  const [kept, setKept] = useState(() => ({ id, w: readPaneWidth(key, kind, range) }));
  const now = kept.id === id ? kept : { id, w: readPaneWidth(key, kind, range) };
  // Another key or kind: its own width replaces the state before anything is written.
  if (now !== kept) setKept(now);
  // Written only when the person changes the width (a drag or a key): a width nobody set stays unwritten, so a changed
  // default reaches a browser that already opened the page. A stored width still wins when there is one.
  const set = useCallback((w: number) => {
    setKept({ id, w });
    writePaneWidth(key, kind, w);
  }, [id, key, kind]);
  return [now.w, set];
}
