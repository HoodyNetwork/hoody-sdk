// Home's widget order, hidden list and flags: one per-account preference ('hub_home_v1', removed at
// sign-out, registered in core). The logic (parse, arrange, move) is in logic.ts. Each change is a function of the
// stored value (core usePrefUpdate): one another tab beat is applied again on top of that tab's layout, not lost.
//
// Under a theme (`theme`, parts/arrangement.ts themeCards) the person's Customize applies on top of the theme's
// arrangement: a show or hide is an explicit override; a move stores the full effective order after the move, so a
// later theme change does not reshuffle what the person arranged; Reset clears order, hidden and shown. With no theme a
// change stores only the order and the hidden list, never a show.
import { usePrefUpdate } from '@core';
import { useCallback } from 'react';
import { arrange, cardVisible, DEFAULT_PREFS, moveKey, parsePrefs, resetArrangement, setHidden, storedOrder, type Arrangeable, type HomeTool, type PrefFlag, type ThemeDefault, type WriteTo } from '../logic';
import { moveKeyTo } from '../widgets';
import { withStartHidden } from './start';

/** The program Home's middle shows, kept for the next visit. */
export function useHomeTool(): [HomeTool | undefined, (tool: HomeTool) => void] {
  const { value, update } = usePrefUpdate('hub_home_v1', parsePrefs);
  const keep = useCallback((tool: HomeTool) => update((p) => (p.tool === tool ? p : { ...p, tool })), [update]);
  return [value.tool, keep];
}

/** Who gets what is written on Home, kept for the next visit. */
export function useWriteTo(): { to: WriteTo | undefined; ready: boolean; keep: (to: WriteTo) => void } {
  const { value, update, status } = usePrefUpdate('hub_home_v1', parsePrefs);
  const keep = useCallback((to: WriteTo) => update((p) => (p.to?.id === to.id && p.to.name === to.name ? p : { ...p, to })), [update]);
  return { to: value.to, ready: status !== 'loading', keep };
}

export function useWidgetPrefs() {
  const { value: prefs, update, status } = usePrefUpdate('hub_home_v1', parsePrefs);
  const hide = useCallback((key: string, theme?: ThemeDefault) => update((p) => setHidden(p, key, true, cardVisible(DEFAULT_PREFS, key, theme))), [update]);
  const show = useCallback((key: string, theme?: ThemeDefault) => update((p) => setHidden(p, key, false, cardVisible(DEFAULT_PREFS, key, theme))), [update]);
  // The order is worked out from the stored value inside the change, so a move applied again on top of another tab's
  // layout moves the key within that tab's order, not this render's. A stored card this view does not have (another
  // realm's, or one that needs a computer) keeps its place (storedOrder).
  const move = useCallback(
    (widgets: readonly Arrangeable[], key: string, delta: -1 | 1, theme?: ThemeDefault) =>
      update((p) => ({ ...p, order: storedOrder(p.order, moveKey(arrange(widgets, p, theme).all.map((w) => w.key), key, delta)) })),
    [update],
  );
  // A drag drops a card at a place: the same order the buttons reach one place at a time.
  const moveTo = useCallback(
    (widgets: readonly Arrangeable[], key: string, to: number, theme?: ThemeDefault) => update((p) => ({ ...p, order: storedOrder(p.order, moveKeyTo(arrange(widgets, p, theme).all.map((w) => w.key), key, to)) })),
    [update],
  );
  const reset = useCallback(() => update(resetArrangement), [update]);
  const setFlag = useCallback((flag: PrefFlag) => update((p) => (p[flag] ? p : { ...p, [flag]: true })), [update]);
  /** Hides the Start here card, or brings it back (start.ts). */
  const setStartHidden = useCallback((hidden: boolean) => update((p) => withStartHidden(p, hidden)), [update]);
  /** Takes the button Look out of the head, or brings it back. */
  const setLooksHidden = useCallback((hidden: boolean) => update(({ looksHidden: _was, ...p }) => (hidden ? { ...p, looksHidden: true } : p)), [update]);
  return { prefs, status, hide, show, move, moveTo, reset, setFlag, setStartHidden, setLooksHidden, defaults: DEFAULT_PREFS };
}
