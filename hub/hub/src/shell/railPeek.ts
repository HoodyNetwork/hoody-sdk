// Folded, the menu of an area comes over the page while the pointer rests on its sign, and goes again 300 ms after the pointer left. It
// stays while somebody is at work in it: something opened from it stands (kit/overlays/openFrom.ts), a text field in it has the focus, or
// one of its rows is being dragged. When it goes, by whatever way, what was opened from it goes too.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { closeOpenedFrom, openedFrom, openingPlace } from '@kit/overlays/openFrom';
import type { AreaId } from './areas';

const AWAY_MS = 300;
const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export interface RailPeek {
  /** The area whose menu lies over the page. */
  peek: AreaId | null;
  /** The pointer rests on a sign: that area's menu comes, or none (null: it has no list). */
  reach: (id: AreaId | null) => void;
  /** At once. */
  show: (id: AreaId | null) => void;
}

/** Another panel, or none: what was opened from the one before goes with it. Also when the menu is not folded, where the panel of the area
 *  that was open is kept behind (keptPanels.tsx) and would come back with its menu still open. `shown`: the area whose panel stands. */
export function useClosedWithPanel(nav: RefObject<HTMLElement | null>, shown: AreaId | null): void {
  useLayoutEffect(() => {
    const el = nav.current;
    return () => { if (el) closeOpenedFrom(el); };
  }, [nav, shown]);
}

export function useRailPeek(nav: RefObject<HTMLElement | null>, rail: boolean, path: string): RailPeek {
  const [peek, setPeek] = useState<AreaId | null>(null);
  const coming = useRef<ReturnType<typeof setTimeout>>(undefined);
  const going = useRef<ReturnType<typeof setTimeout>>(undefined);
  const still = useCallback(() => { clearTimeout(coming.current); clearTimeout(going.current); }, []);
  /** The pointer left and has not come back. Somebody who came by the keyboard never had it here. */
  const left = useRef(false);
  /** One of its rows is being dragged: what ends the wait for it. */
  const dragged = useRef<(() => void) | null>(null);
  /** Somebody is at work in the panel. `cards`: a card of one of its rows counts too, the pointer may be on its way to it. */
  const held = useCallback((cards: boolean): boolean => {
    const el = nav.current, at = document.activeElement;
    return !!el && (dragged.current !== null || openedFrom(el).some((x) => cards || x.kind !== 'card') || (!!at?.matches(FIELD) && el.contains(at)));
  }, [nav]);
  const show = useCallback((id: AreaId | null) => {
    still();
    dragged.current?.();
    left.current = false;
    setPeek(id);
  }, [still]);
  const away = useCallback(() => {
    still();
    going.current = setTimeout(() => {
      if (!left.current || held(true)) return;
      const el = nav.current;
      // The focus does not fall out of the page with the row it is on.
      if (el?.querySelector('[data-column="panel"]')?.contains(document.activeElement)) el.querySelector<HTMLElement>('[data-column="strip"] [data-shown]')?.focus();
      show(null);
    }, AWAY_MS);
  }, [held, nav, show, still]);
  const reach = useCallback((id: AreaId | null) => {
    still();
    coming.current = setTimeout(() => { if (!held(false)) setPeek(id); }, peek ? 80 : 250);
  }, [held, peek, still]);

  useEffect(() => still, [still]);
  useEffect(() => { show(null); }, [path, rail, show]);

  const over = rail && peek !== null;
  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const closed = () => { if (left.current) away(); };
    const stop = openingPlace(el, closed);
    if (!rail) return stop;
    // The page's own events, not React's: a list that the page draws in the panel (Notes) is the page's for React, and an open menu makes
    // all behind it inert, which reads as leaving though the pointer lies still.
    const came = () => { left.current = false; clearTimeout(going.current); };
    const went = (e: PointerEvent) => { if (e.pointerType === 'touch') return; left.current = true; away(); };
    // A field that goes with its focus says nothing in Firefox: then the focus that comes to its button tells.
    const moved = () => { if (left.current) away(); };
    // The row may be gone before its drag ends, and WebKit tells no end when nothing took the drop (kit/data/drag.tsx). While something is
    // dragged the pointer tells nothing, so the first element it comes over again says that it is over.
    const drag = (e: DragEvent) => {
      if (e.defaultPrevented) return;
      dragged.current?.();
      const row = e.target;
      const done = () => { end(); if (left.current) away(); };
      // The button is still down in the last moves the browser sends as the drag begins.
      const free = (o: PointerEvent) => { if (!o.buttons) done(); };
      const end = () => {
        dragged.current = null;
        row?.removeEventListener('dragend', done);
        document.removeEventListener('drop', done, true);
        document.removeEventListener('pointerover', free, true);
        window.removeEventListener('pointerdown', done, true);
      };
      dragged.current = end;
      row?.addEventListener('dragend', done);
      document.addEventListener('drop', done, true);
      document.addEventListener('pointerover', free, true);
      window.addEventListener('pointerdown', done, true);
    };
    el.addEventListener('pointerenter', came);
    el.addEventListener('pointerleave', went);
    el.addEventListener('focusout', moved);
    el.addEventListener('focusin', moved);
    el.addEventListener('dragstart', drag);
    return () => {
      stop();
      dragged.current?.();
      el.removeEventListener('pointerenter', came);
      el.removeEventListener('pointerleave', went);
      el.removeEventListener('focusout', moved);
      el.removeEventListener('focusin', moved);
      el.removeEventListener('dragstart', drag);
    };
  }, [away, nav, rail]);

  // The panel lies over the page: a press outside or Escape puts it away. Both are judged before the open menu hears of
  // them: it closes on the same press or key, and nothing of it would be left to see.
  useEffect(() => {
    if (!over) return;
    const press = (e: PointerEvent) => {
      const el = nav.current;
      if (!el || (e.target instanceof Node && el.contains(e.target))) return;
      const mine = openedFrom(el);
      if (mine.some((x) => x.kind === 'window' || x.has(e.target))) return;
      // Behind an open menu everything is inert, the panel too: a press on it closes the menu and nothing else.
      const on = mine.length > 0 && [...el.querySelectorAll('[data-column]:not([data-kept])')].some((c) => {
        const r = c.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom;
      });
      if (!on) show(null);
    };
    // First whatever is open, or a field's own Escape; then the panel, at once: the name or card that the focus brought up is no layer here.
    // With the focus in something of the page, that one has the key first (a path being typed), and keeps the focus.
    const mayGo = (e: KeyboardEvent) => {
      const el = nav.current;
      if (e.key !== 'Escape' || e.isComposing || !el || el.closest('[inert]')) return false;
      // While a row is dragged the browser keeps Escape for itself: one that comes here says that the drag is over.
      dragged.current?.();
      return !held(false);
    };
    const mine = () => { const at = document.activeElement; return !at || at === document.body || nav.current?.contains(at) === true; };
    const escape = (e: KeyboardEvent) => {
      if (!mine() || !mayGo(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const back = nav.current?.querySelector<HTMLElement>('[data-column="strip"] [data-shown]');
      show(null);
      back?.focus();
    };
    // Used up here: the page's own Escape (keys.ts) does not answer the same press.
    const after = (e: KeyboardEvent) => { if (!e.defaultPrevented && !mine() && mayGo(e)) { e.preventDefault(); show(null); } };
    document.addEventListener('pointerdown', press, true);
    window.addEventListener('keydown', escape, true);
    document.addEventListener('keydown', after);
    return () => {
      document.removeEventListener('pointerdown', press, true);
      window.removeEventListener('keydown', escape, true);
      document.removeEventListener('keydown', after);
    };
  }, [held, nav, over, show]);

  return { peek, reach, show };
}
