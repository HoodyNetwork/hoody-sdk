// Which waiting tiles drawn on the Board are still out of view: what waits in them (the tile's waiting line, pages/bots
// tile.tsx, `[data-gate-wrap]`: its control, Open in Bots; before it draws, the line, else the tile) shows too little of
// itself to the person, after every scroller around it, the
// visual viewport (the phone keyboard) and an Ask dock drawn over the page cut them. A Board in Scroll mode can leave a
// tile below the fold, a Bot tile can scroll its own card out of view, and the Ask dock (768-1279) can cover a tile;
// none of these is hidden or inert, so paging.ts offScreen misses them. The Waiting control names these too.
//
// Contract, in plain words:
//   - Measured, never guessed: an element with no layout (no box at all, as in a test without layout) counts as in view,
//     so a missing measure never adds a control on its own.
//   - In view: at least MIN_SHOWN px of its height and of its width (or all of a smaller side) inside the visual viewport
//     and inside every scrolling or clipping ancestor, outside the Ask dock drawn over the page. The phone's Ask sheet
//     (a dock as wide as the window) is the person's own screen while open and cuts nothing.
//   - What is measured: the line's first control (gateTarget: Open in Bots) when it has a box, else the line, else the
//     tile: a line whose Open in Bots is under the dock is out of reach though its words show. A control counts only
//     whole (its label readable) and pressable (the topmost thing at its centre: not under the dock, a raised row or
//     anything else); an edge of a button is not something the person can read and press.
//   - Read with useLayoutWatch (scroll, resize, the keyboard, transitions, tile, card and dock sizes, the content of the
//     tiles; the caller pokes it on a dock change, DockWatch); the answer changes the view only when the set changes.
import { useEffect, useMemo, useState } from 'react';
import { useLayoutWatch } from './layoutWatch';

const MIN_SHOWN = 32;

/** The controls of what waits in a tile (the Board never imports the Bots page). */
export const GATE_CONTROLS = 'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])';

/** The control measured in what waits in a drawn tile (`[data-gate-wrap]`): its first enabled control outside a figure
 *  (Open in Bots), else null (the line itself is measured). */
export function gateTarget(wrap: Element): HTMLElement | null {
  const card = wrap.querySelector<HTMLElement>('[data-ask-gate]') ?? wrap;
  return Array.from(card.querySelectorAll<HTMLElement>(GATE_CONTROLS)).find((el) => !el.closest('figure')) ?? null;
}

interface Rect { top: number; bottom: number; left: number; right: number }

const cut = (a: Rect, b: Rect): Rect => ({ top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom), left: Math.max(a.left, b.left), right: Math.min(a.right, b.right) });

/** What is left of `a` around `d` (the parts beside, above and below it; `a` itself when they do not meet). */
function around(a: Rect, d: Rect): Rect[] {
  if (d.right <= a.left || d.left >= a.right || d.bottom <= a.top || d.top >= a.bottom) return [a];
  const out: Rect[] = [];
  if (d.left > a.left) out.push({ ...a, right: d.left });
  if (d.right < a.right) out.push({ ...a, left: d.right });
  if (d.top > a.top) out.push({ ...a, bottom: d.top });
  if (d.bottom < a.bottom) out.push({ ...a, top: d.bottom });
  return out;
}

/** The part of the layout viewport the person sees: the visual viewport (smaller while the phone keyboard is open). */
function seenWindow(): Rect {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const top = n(vv?.offsetTop, 0);
  const left = n(vv?.offsetLeft, 0);
  const h = n(vv?.height, 0) > 0 ? n(vv?.height, 0) : window.innerHeight;
  const w = n(vv?.width, 0) > 0 ? n(vv?.width, 0) : window.innerWidth;
  return { top, left, bottom: top + Math.min(h, window.innerHeight), right: left + Math.min(w, window.innerWidth) };
}

/** The Ask dock drawn over the page, when one is (not the phone's sheet over the whole window, not around `el`). */
export function dockOver(el?: Element): Rect | null {
  const dock = document.querySelector('[data-hub-dock]');
  if (!dock || (el && dock.contains(el))) return null;
  const d = dock.getBoundingClientRect();
  if (d.width === 0 || d.height === 0 || d.width >= window.innerWidth - 1) return null;
  return { top: d.top, bottom: d.bottom, left: d.left, right: d.right };
}

/** The element shows enough of itself to the person (see the contract). `whole` (a control): all of it, and the
 *  person can press it there (the topmost thing at its centre is the control: no raised row, sheet or overlay on it). */
export function shownEnough(el: Element, o: { whole?: boolean } = {}): boolean {
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return true;
  let seen: Rect = cut(r, seenWindow());
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll|hidden|clip)/.test(cs.overflowX + ' ' + cs.overflowY)) {
      const pr = p.getBoundingClientRect();
      if (pr.width === 0 && pr.height === 0) continue;
      seen = cut(seen, pr);
    }
  }
  const dock = dockOver(el);
  const parts = dock ? around(seen, dock) : [seen];
  if (o.whole) {
    // One pixel of rounding is allowed on each side.
    const part = parts.find((p) => p.right - p.left >= r.width - 1 && p.bottom - p.top >= r.height - 1);
    return !!part && pressable(el, part);
  }
  const minH = Math.min(MIN_SHOWN, r.height);
  const minW = Math.min(MIN_SHOWN, r.width);
  return parts.some((p) => p.right - p.left >= minW && p.bottom - p.top >= minH && p.right - p.left > 0);
}

/** The topmost thing at the centre of `p` is `el` or inside it. Without a hit test (no layout) it counts as pressable. */
function pressable(el: Element, p: Rect): boolean {
  if (typeof document.elementFromPoint !== 'function') return true;
  const at = document.elementFromPoint((p.left + p.right) / 2, (p.top + p.bottom) / 2);
  return at === null || at === el || el.contains(at);
}

/** Moves `el` (what waits in a tile Show brought on screen) into what the person sees, when it is not there: above the bottom of the
 *  visual viewport (the phone keyboard) and above the Board's chips row where that row is raised over the tiles. The
 *  nearest scroller that can move takes it, else the page. scrollIntoView alone aligns to the layout viewport, which an
 *  open keyboard does not shrink. */
export function revealInSeen(el: Element): void {
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return;
  const w = seenWindow();
  let bottom = w.bottom;
  const row = document.querySelector('[data-board-row]');
  if (row && !row.contains(el)) {
    const b = row.getBoundingClientRect();
    // Only a row along the bottom of what is seen (raised over the keyboard, or at the Board's foot) limits it.
    if (b.height > 0 && b.top < bottom && b.top > (w.top + bottom) / 2) bottom = b.top;
  }
  const over = r.bottom - bottom;
  const under = w.top - r.top;
  if (over <= 0 && under <= 0) return;
  // Up by what is below (never past the top of what is seen), or down by what is above.
  const delta = over > 0 ? Math.min(over, Math.max(0, r.top - w.top)) : -under;
  // Each scroller out from the control takes what it can and the next one, then the page, the rest. A scroller takes no
  // more than keeps the control inside its own box (moving it past that edge would hide it in there), and no more than it
  // has left to scroll; what it moved is measured again (the control's box after the move), never assumed.
  let left = delta;
  for (let p = el.parentElement; p && p !== document.body && left !== 0; p = p.parentElement) {
    if (!/(auto|scroll)/.test(getComputedStyle(p).overflowY) || p.scrollHeight <= p.clientHeight) continue;
    const box = p.getBoundingClientRect();
    const at = el.getBoundingClientRect();
    // Up (left > 0) moves the control up: its top stays at or below the scroller's top; down, its bottom above its bottom.
    const room = left > 0 ? Math.max(0, at.top - box.top) : Math.max(0, box.bottom - at.bottom);
    const step = left > 0 ? Math.min(left, room) : -Math.min(-left, room);
    if (step === 0) continue;
    const was = p.scrollTop;
    p.scrollTop = was + step;
    const moved = p.scrollTop - was;
    // Never past what was asked (a scroller that rounds), never back.
    left = left > 0 ? Math.max(0, left - Math.max(0, moved)) : Math.min(0, left - Math.min(0, moved));
  }
  if (left !== 0) window.scrollBy?.(0, left);
}

/** What useOutOfView measures in one drawn tile (see the contract). */
export function measuredIn(tile: Element): Element {
  const wrap = tile.querySelector('[data-gate-wrap]');
  if (!wrap) return tile;
  // A control with no box of its own (not drawn yet, or no layout at all) leaves the card to be measured.
  const target = gateTarget(wrap);
  const box = target?.getBoundingClientRect();
  return target && box && (box.width > 0 || box.height > 0) ? target : wrap;
}

/** The tiles among `ids` (element ids of drawn tiles) whose waiting line's control, else line, else the tile
 *  itself, are out of view (`unseen`); `poke` measures again on the next frame (the caller's DockWatch calls it). */
export function useOutOfView(ids: readonly string[]): { unseen: ReadonlySet<string>; poke: () => void } {
  const key = ids.join('\n');
  const [out, setOut] = useState('');
  const tiles = () => (key ? key.split('\n') : []).map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
  // Nothing waiting drawn: nothing to watch, nothing out of view.
  useEffect(() => { if (!key) setOut(''); }, [key]);
  const poke = useLayoutWatch(key !== '', key, () => {
    const now = key.split('\n').filter((id) => {
      const tile = document.getElementById(id);
      if (!tile) return false;
      const el = measuredIn(tile);
      // A control must show whole and pressable; a line or a tile (no control drawn yet) enough of itself.
      return !shownEnough(el, { whole: el.matches(GATE_CONTROLS) });
    }).join('\n');
    setOut((was) => (was === now ? was : now));
  }, {
    sized: () => {
      const dock = document.querySelector('[data-hub-dock]');
      return [...tiles().flatMap((t) => [t, ...t.querySelectorAll('[data-gate-wrap]')]), ...(dock ? [dock] : [])];
    },
    content: tiles,
  });
  const unseen = useMemo(() => new Set(out ? out.split('\n') : []), [out]);
  return { unseen, poke };
}
