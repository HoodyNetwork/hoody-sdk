// Overlays: layers drawn above the page (dialogs, drawers, popovers, menus, tips, the toast stack).
//
// A layer is portalled into the renderer's root, so it is laid out against the whole screen and keeps the React context
// of the component that declared it (a drawer's form still sees its router, query client and DrawerContext). Layers
// stack in the order they open; each draws at a z above the one under it.
//
// Keys. Every layer that traps (modal, popover) has its own FocusRoot under its own key source: Tab and Shift-Tab cycle
// inside it, and the page under it gets no key at all (its FocusRoot, its shortcuts, its focused text field). This is
// done by one listener put in FRONT of every other on the renderer's key input (installed once per renderer, by
// OverlayHost or by the first layer): while a trapping layer is open it hands the key to the top one, gives the engine's
// focused field inside that layer its edit, and stops the key there. Esc closes the top layer only. A tip does not trap:
// keys go on to whatever is under it, except Esc, which closes the top tip first, and a key its onKeyFirst takes (an open
// option list: Enter picks there before a dialog under it presses its primary).
//
// Keys that come together. The engine hands all keys of one terminal read out in one loop, before React draws. So after a
// press (Enter, or Space outside a text field) the next key of the same read finds a page that does not show yet what the
// press did. That listener settles both cases for every control, menu, dialog and form: a second press right behind the
// first does nothing (togetherWith), and any other key waits until what the press did is drawn, so Down after the Enter
// that opened a menu moves in the menu, not on the page behind it. A press of a later read is a press of its own.
//
// Focus return needs no bookkeeping: the page's FocusRoot never sees a key while a layer is open, so its focused thing
// (the opener) is still focused when the layer closes. The engine's own focus (a text field's cursor) is put back too.
//
// Mouse. A modal draws a scrim over the whole screen and a popover an invisible catcher: a press outside the panel lands
// on them (never on the page) and closes per the layer's `onOutside`. A tip has neither: a press passes to the page.
//
// Placement is pure (placeLayer) and re-run on every render, so a resize re-clamps the panel.
//
// Paint. A layer's panel is opaque in every colour tier (opaqueRaw): no scrim cell and no page text ever shows inside
// it. The modal scrim dims what is beneath in colour tiers. In mono it cannot dim, so it HIDES everything beneath with a
// light shade, including a lower layer (a confirm over a drawer covers the drawer). It keeps hiding on purpose: a
// readable confirm matters more than seeing the drawer; the layer's title and Esc returning to the drawer carry
// the context. Pinned by Overlay.opaque.term.test.tsx ('mono scrim hides what is beneath').
//
// A trapping layer may also be entered from outside (the toast stack, which never takes focus by itself): useEnteredKeys.
import { createElement, Fragment, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode, type RefObject } from 'react';
import { createPortal, AppContext, flushSync, useAppContext } from '@opentui/react';
import { EditBufferRenderable, InputRenderable, KeyEvent, RGBA, type BoxRenderable, type CliRenderer, type Renderable } from '@opentui/core';
import { Box } from './Box';
import { ReversedRow } from './ReverseRow';
import { OneLine, Text } from './Text';
import { enterSends } from './Compose';
import { editorFocusedIn, FocusRoot, isPressKey, useFocusControl, useKeys, type FocusControl, type Key } from './focus';
import { colourHex, fill, colourTier, type Colour } from './tokens';
import { useTerminalDimensions } from './otui';
import type { Sem } from './semantics';

// ── Geometry ─────────────────────────────────────────────────────────────────────────

/** A rectangle on the screen, in cells. */
export interface Rect { x: number; y: number; width: number; height: number }

/** The screen rectangle a renderable was last drawn at (null before its first layout or once destroyed). */
export function rectOf(node: { x: number; y: number; width: number; height: number; isDestroyed?: boolean } | null | undefined): Rect | null {
  if (!node || node.isDestroyed) return null;
  try {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  } catch {
    return null;
  }
}

export type Place =
  /** Centred; `top` is how far down the screen the panel starts ('fifth' = 20 %, the web's 20vh; 'tenth' 7.5 %). */
  | { at: 'center'; width: number; top?: 'fifth' | 'tenth' }
  /** A side sheet on the right, full height; full screen when what it leaves of the page is under `minPage` columns.
   *  `keep` + `fullBelow` (the web's side sheet): never wider than the screen less `keep` columns, and the whole screen
   *  only when the screen is narrower than `fullBelow`. `keepFrom`: `keep` holds only from that many columns (where
   *  the shell draws the rail it keeps in view); narrower, nothing is kept and a page strip under `minPage` columns is
   *  not left either (the panel takes the whole width). Without `keepFrom`, `minPage` is not used beside `fullBelow`. */
  | { at: 'right'; width: number; minPage?: number; keep?: number; keepFrom?: number; fullBelow?: number;
      /** The sheet's area is the content pane (paneRect.ts usePaneRect), not the screen: the rows above `top` (the top
       *  bar) and under `top + height` (the status line) stay in view, and the columns before `left` (the sidebar) are
       *  never covered. In that area the sheet leaves a page strip only when the strip is at least `stripMin` columns;
       *  else it takes the whole area, and so it does when the screen is narrower than `fullBelow`. With `pane`, the
       *  `keep`, `keepFrom` and `minPage` rules are not used. */
      pane?: { left: number; top: number; width: number; height: number; stripMin: number } }
  /** The whole screen (a phone sheet). */
  | { at: 'full' }
  /** Against a rectangle: below it (flips above), above it (flips below), or beside it (end: right, start: left). */
  /** `anchor` may be a function: read at each render of the open layer (so a resize re-places it with nothing else
   *  listening). `fallback: 'bottom'`: a beside placement that does not fit after the anchor goes below it instead. */
  | { at: 'anchor'; anchor: Rect | null | (() => Rect | null); side?: 'bottom' | 'top' | 'start' | 'end'; align?: 'start' | 'end' | 'center'; width: number; gap?: number; fallback?: 'bottom' }
  /** A corner of the screen (the toast stack). */
  | { at: 'corner'; corner: 'bottom-end' | 'top-end'; width: number; margin?: number };

export interface Placed {
  left: number;
  top: number;
  width: number;
  /** A fixed height (side sheets, full screen) */
  height?: number;
  /** The most the panel may grow to. */
  maxHeight: number;
  /** The most the panel could get at this placement whatever its own height (an anchored panel: the larger side). A list
   *  that windows itself to this never makes the panel flip back and forth. */
  room: number;
  /** Where an anchored panel ended up. */
  side?: 'bottom' | 'top' | 'start' | 'end';
}

const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The width a centred panel is placed at: what it asks for, at most the terminal less 2 cells each side. A panel's
 *  contents that size themselves (a Modal's rule, the `?` sheet's columns) take this, not the terminal's width. */
export function centerWidth(width: number, cols: number): number {
  return Math.min(width, Math.max(1, cols - 4));
}

/**
 * Where a layer's panel goes on a `cols` x `rows` screen. `h` is the panel's drawn height when known (an anchored panel
 * flips with it); before the first layout it is taken as small, and the next render corrects it.
 */
export function placeLayer(place: Place, cols: number, rows: number, h: number | null = null): Placed {
  const W = Math.max(1, cols);
  const H = Math.max(1, rows);
  switch (place.at) {
    case 'full':
      return { left: 0, top: 0, width: W, height: H, maxHeight: H, room: H };
    case 'right': {
      if (place.pane) {
        const top = clampN(place.pane.top, 0, H - 1);
        const height = clampN(place.pane.height, 1, H - top);
        const from = clampN(place.pane.left, 0, W - 1);
        const area = clampN(place.pane.width, 1, W - from);
        const want = Math.min(place.width, area);
        const whole = (place.fullBelow !== undefined && W < place.fullBelow) || area - want < place.pane.stripMin;
        const width = whole ? area : want;
        return { left: from + area - width, top, width, height, maxHeight: height, room: height };
      }
      if (place.fullBelow !== undefined) {
        if (W < place.fullBelow) return { left: 0, top: 0, width: W, height: H, maxHeight: H, room: H };
        if (place.keepFrom !== undefined && W < place.keepFrom) {
          const width = Math.min(place.width, W);
          const drawn = W - width < (place.minPage ?? 0) ? W : width;
          return { left: W - drawn, top: 0, width: drawn, height: H, maxHeight: H, room: H };
        }
        const kept = Math.max(1, Math.min(place.width, W - (place.keep ?? 0)));
        return { left: W - kept, top: 0, width: kept, height: H, maxHeight: H, room: H };
      }
      const width = Math.min(place.width, W);
      if (W - width < (place.minPage ?? 20)) return { left: 0, top: 0, width: W, height: H, maxHeight: H, room: H };
      return { left: W - width, top: 0, width, height: H, maxHeight: H, room: H };
    }
    case 'center': {
      const width = centerWidth(place.width, W);
      const want = place.top === 'tenth' ? Math.floor(H * 0.075) : Math.floor(H * 0.2);
      const drawn = h ?? 0;
      // Pull the panel up when it would run off the bottom; never above row 0.
      const top = clampN(Math.min(want, H - drawn - 1), 0, Math.max(0, H - 1));
      return { left: Math.floor((W - width) / 2), top, width, maxHeight: Math.max(1, H - top - (top > 0 ? 1 : 0)), room: H };
    }
    case 'corner': {
      const m = place.margin ?? 1;
      const width = Math.min(place.width, Math.max(1, W - 2 * m));
      const drawn = h ?? 0;
      const left = Math.max(0, W - width - m);
      const top = place.corner === 'top-end' ? m : Math.max(0, H - drawn - m);
      return { left, top, width, maxHeight: Math.max(1, H - 2 * m), room: Math.max(1, H - 2 * m) };
    }
    case 'anchor': {
      const width = Math.min(place.width, W);
      const gap = place.gap ?? 0;
      // No rectangle (the anchor was never drawn): centred, a third down.
      const given = typeof place.anchor === 'function' ? place.anchor() : place.anchor;
      const a = given ?? { x: Math.floor((W - width) / 2), y: Math.floor(H / 3) - 1, width, height: 1 };
      let side = place.side ?? 'bottom';
      if (place.fallback === 'bottom' && (side === 'end' || side === 'start')) {
        const room = side === 'end' ? W - (a.x + a.width + gap + 1) : a.x - gap - 1;
        if (width > room) side = 'bottom';
      }
      const align = place.align ?? 'start';
      const drawn = h ?? 1;
      if (side === 'bottom' || side === 'top') {
        const below = H - (a.y + a.height + gap);
        const above = a.y - gap;
        let s: 'bottom' | 'top' = side;
        if (s === 'bottom' && drawn > below && above > below) s = 'top';
        else if (s === 'top' && drawn > above && below > above) s = 'bottom';
        const room = Math.max(1, s === 'bottom' ? below : above);
        const shown = Math.min(drawn, room);
        const top = s === 'bottom' ? a.y + a.height + gap : a.y - gap - shown;
        const x = align === 'start' ? a.x : align === 'end' ? a.x + a.width - width : a.x + Math.floor((a.width - width) / 2);
        return { left: clampN(x, 0, W - width), top: clampN(top, 0, Math.max(0, H - 1)), width, maxHeight: room, room: Math.max(1, below, above), side: s };
      }
      const after = W - (a.x + a.width + gap + 1);
      const before = a.x - gap - 1;
      let s: 'start' | 'end' = side;
      if (s === 'end' && width > after && before > after) s = 'start';
      else if (s === 'start' && width > before && after > before) s = 'end';
      const x = s === 'end' ? a.x + a.width + gap + 1 : a.x - gap - 1 - width;
      const top = clampN(a.y, 0, Math.max(0, H - Math.min(drawn, H)));
      return { left: clampN(x, 0, W - width), top, width, maxHeight: Math.max(1, H - top), room: H, side: s };
    }
  }
}

// ── The stack and the key gate ───────────────────────────────────────────────────────

/** A paste as the engine hands it out (usePaste's event). */
type PasteLike = { bytes: Uint8Array; defaultPrevented: boolean; preventDefault(): void; stopPropagation(): void };

/** A layer's own key source: what @opentui/react's useKeyboard (and so a FocusRoot) and usePaste (a field drawn outside
 *  the engine's editors: masked, secret, OTP) subscribe to inside the layer. */
class LayerKeys {
  private readonly l = new Set<(k: KeyEvent) => void>();
  private readonly p = new Set<(e: PasteLike) => void>();
  // The listener's argument is the event its name says (as the engine's emitter): a key for 'keypress', a paste for 'paste'.
  on(event: string, fn: (e: never) => void): this {
    if (event === 'keypress') this.l.add(fn as (k: KeyEvent) => void);
    else if (event === 'paste') this.p.add(fn as (e: PasteLike) => void);
    return this;
  }
  off(event: string, fn: (e: never) => void): this { this.l.delete(fn as (k: KeyEvent) => void); this.p.delete(fn as (e: PasteLike) => void); return this; }
  emit(k: KeyEvent): void { for (const fn of [...this.l]) fn(k); }
  paste(e: PasteLike): void { for (const fn of [...this.p]) fn(e); }
}

interface Entry {
  id: number;
  trap: boolean;
  /** Its place in the stack: 0 any layer, 1 the lock screen, 2 what may be answered over the lock screen (LayerProps.level). */
  level: number;
  /** An entered surface (useEnteredKeys), not a layer over the page: a click beside it goes on to what it hits. */
  surface?: boolean;
  keys: LayerKeys;
  panel: RefObject<BoxRenderable | null>;
  /** Esc reaching a tip (non-trapping) layer: the interceptor closes it. Trapping layers handle Esc inside. */
  escape: RefObject<(() => void) | undefined>;
  /** Sees each key first (`inField`: the focused thing is a one-line text field in this layer). True takes it. */
  pre: RefObject<((k: KeyEvent, inField: boolean) => boolean) | undefined>;
  /** The layer scope's arrival guard (arrival.ts): asked before `pre`, which would otherwise act on the Enter that
   *  opened the layer (a dialog's "Enter in a field presses the primary"). */
  held: RefObject<((k: KeyEvent) => boolean) | undefined>;
  /** What gets the engine's focus back on close: the renderable that had it when the layer opened, and those a closing layer
   *  under or over this one left to it. */
  saved: Renderable[];
}

interface Stack {
  renderer: CliRenderer;
  entries: Entry[];
  listeners: Set<() => void>;
  /** Keys that work whatever layer is open (F6 to the toasts). Return true to take the key. */
  globals: Set<RefObject<(k: KeyEvent) => boolean>>;
  /** Told of every key press before anything takes it (useKeySeen). */
  seen: Set<RefObject<(k: KeyEvent) => void>>;
  /** Draws now what the keys so far have changed (OverlayHost). */
  draw?: (() => void) | undefined;
}

const stacks = new WeakMap<CliRenderer, Stack>();
let nextEntry = 1;

const inside = (node: Renderable | null, root: Renderable | null): boolean => {
  for (let n: Renderable | null = node; n; n = n.parent as Renderable | null) if (n === root) return true;
  return false;
};

/** The keys of one read (the file's head, "Keys that come together"): asked of each key before anything acts on it. True: the key
 *  is the second press of two that came together, and does nothing. */
function togetherWith(stack: Stack): (k: KeyEvent) => boolean {
  /** 'press': the key before this one, in the same read, was a press; 'later': a press came earlier in it. */
  let before: 'press' | 'later' | null = null;
  return (k) => {
    const fr = stack.renderer.currentFocusedRenderable;
    const field = fr instanceof EditBufferRenderable && !fr.isDestroyed;
    // Enter in a field of several rows is text, as a space is in any field. Not in a chat's box, where it sends.
    const sends = field && enterSends(fr, k);
    const text = field && !(fr instanceof InputRenderable) && !sends;
    const press = (isPressKey(k) || sends) && !text && !(k.name === 'space' && (field || editorFocusedIn(topKeySource(stack.renderer) ?? stack.renderer.keyInput)));
    if (press && before === 'press') return true;
    if (before !== null) stack.draw?.();
    else if (press) queueMicrotask(() => { before = null; });
    if (press) before = 'press';
    else if (before !== null) before = 'later';
    return false;
  };
}

function stackOf(renderer: CliRenderer): Stack {
  let s = stacks.get(renderer);
  if (s) return s;
  const stack: Stack = { renderer, entries: [], listeners: new Set(), globals: new Set(), seen: new Set() };
  s = stack;
  stacks.set(renderer, stack);
  const second = togetherWith(stack);
  const onKey = (k: KeyEvent) => {
    if (k.eventType === 'release') return;
    for (const s of [...stack.seen]) s.current?.(k);
    if (second(k)) { k.preventDefault(); k.stopPropagation(); return; }
    for (const g of [...stack.globals]) if (g.current?.(k) === true) { k.stopPropagation(); return; }
    let top = -1;
    for (let i = stack.entries.length - 1; i >= 0; i--) if (stack.entries[i]!.trap) { top = i; break; }
    // Tips above the top trapping layer (or above the page): Esc closes the topmost of them, nothing else is taken.
    if (k.name === 'escape') {
      for (let i = stack.entries.length - 1; i > top; i--) {
        const e = stack.entries[i]!;
        if (e.escape.current) { e.escape.current(); k.stopPropagation(); return; }
      }
    }
    // Tips above it that ask for keys (a field's open option list) see each key before the layer under them.
    for (let i = stack.entries.length - 1; i > top; i--) {
      if (stack.entries[i]!.pre.current?.(k, false) === true) { k.stopPropagation(); return; }
    }
    if (top < 0) return;
    const e = stack.entries[top]!;
    const fr = renderer.currentFocusedRenderable;
    const inField = !!fr && !fr.isDestroyed && fr instanceof InputRenderable && inside(fr, e.panel.current);
    if (e.held.current?.(k) === true) { k.preventDefault(); k.stopPropagation(); return; }
    if (e.pre.current?.(k, inField) === true) { k.stopPropagation(); return; }
    e.keys.emit(k);
    // The engine's own field inside the layer still edits (its handler is a renderable one, which the stop below skips).
    if (fr && !fr.isDestroyed && inside(fr, e.panel.current) && !k.defaultPrevented) (fr as { handleKeyPress?: (k: KeyEvent) => boolean }).handleKeyPress?.(k);
    k.stopPropagation();
  };
  const input = renderer.keyInput as unknown as { prependListener(ev: 'keypress', fn: (k: KeyEvent) => void): void; prependListener(ev: 'paste', fn: (e: PasteLike) => void): void };
  input.prependListener('keypress', onKey);
  // A paste goes to the top trapping layer only (never to a page field behind it): first to the fields inside it that
  // read pastes themselves (usePaste on the layer's key source; each acts only while focused), then, untaken, to the
  // engine's focused editor inside it. A focus that the keys before it in the same read moved is rendered first, on the
  // page too: a paste right after a Tab belongs to what the Tab reached. (Only a moved focus: a dialog that such a key
  // opened is drawn after the paste.)
  input.prependListener('paste', (ev: PasteLike) => {
    flushSync();
    const top = [...stack.entries].reverse().find((e) => e.trap);
    if (!top) return;
    top.keys.paste(ev);
    const fr = renderer.currentFocusedRenderable;
    // The editor's own paste hook runs first, as the engine runs it (a field inserts the paste as editorText makes it).
    if (!ev.defaultPrevented && fr && !fr.isDestroyed && inside(fr, top.panel.current)) {
      const ed = fr as { onPaste?: (e: unknown) => void; handlePaste?: (e: unknown) => void; isDestroyed: boolean };
      ed.onPaste?.call(fr, ev);
      if (!ev.defaultPrevented && !ed.isDestroyed) ed.handlePaste?.(ev);
    }
    ev.stopPropagation();
  });
  return stack;
}

const emitChange = (s: Stack) => { for (const l of [...s.listeners]) l(); };

function useStack(): Stack | null {
  const { renderer } = useAppContext();
  return renderer ? stackOf(renderer) : null;
}

/** Registers a layer in the stack while `open`: on top of the others, but never above a higher level. Whatever opens while the
 *  Hub is locked (a dialog a timer opens, the Ask pane an approval enters, its sheet when the window gets narrower) is under
 *  the lock screen: not drawn over it, and without its keys. */
function useEntry(open: boolean, trap: boolean, onEscape: (() => void) | undefined, pre?: (k: KeyEvent, inField: boolean) => boolean, level = 0): Entry {
  const stack = useStack();
  const ref = useRef<Entry | null>(null);
  if (!ref.current) ref.current = { id: nextEntry++, trap, level, keys: new LayerKeys(), panel: { current: null }, escape: { current: undefined }, pre: { current: undefined }, held: { current: undefined }, saved: [] };
  const e = ref.current;
  e.trap = trap;
  e.escape.current = trap ? undefined : onEscape;
  e.pre.current = pre;
  useLayoutEffect(() => {
    if (!open || !stack) return;
    const had = stack.renderer.currentFocusedRenderable;
    e.saved = had ? [had] : [];
    // A tip (no focus of its own; the page's focus root stays active under it): who took the engine focus from the saved
    // renderable while it was open. A renderable in the tip: the engine already holds it when the saved one hears
    // "blurred". The page: its field lost the focus (Tab moved on, the field's `focused` went false), so the engine holds
    // nothing or a renderable outside the tip; then the close gives it no focus back (a button the focus moved to would
    // read Enter as typed in that field). A trapping layer is left as it was: the page field's blur there is its root
    // going inactive under the layer, and the close gives it back; so is a tip that was pinned meanwhile and takes the keys.
    let dropped = false;
    const onBlurred = (): void => {
      if (e.trap) return;
      const now = stack.renderer.currentFocusedRenderable;
      dropped = now === null || !inside(now, e.panel.current);
    };
    const watched = !e.trap && had?.focused ? had : null;
    watched?.once('blurred', onBlurred);
    let at = stack.entries.length;
    while (at > 0 && stack.entries[at - 1]!.level > e.level) at--;
    stack.entries.splice(at, 0, e);
    emitChange(stack);
    return () => {
      const i = stack.entries.indexOf(e);
      if (i >= 0) stack.entries.splice(i, 1);
      emitChange(stack);
      const saved = e.saved;
      e.saved = [];
      // After the layer's own renderables are gone (their blur leaves nothing focused), the field the page had focused
      // gets the engine's focus back, unless the page took it from that field while the layer was open. The blur can come
      // in the same commit as this close, after it: the listener stays until the timer, which removes it on every path.
      setTimeout(() => {
        watched?.off('blurred', onBlurred);
        // Another layer still takes the keys over a field (this one closed under the lock screen, the lock screen went from
        // over it, or it gave way to another dialog): the field stays without the focus, and the lowest such layer gives it
        // back when it closes, beside what it has to give back already (the lock screen: the page's field and a drawer's).
        // Asked before who has the focus now: a field of such a layer may have it already. Of two fields equally high, the one
        // that had the focus when this layer opened: the other can stand in a surface that was left meanwhile (the Ask pane).
        let free: { field: Renderable; own: number } | null = null;
        for (const field of saved) {
          if (field.isDestroyed || (dropped && field === had)) continue;
          const own = stack.entries.findLastIndex((x) => x.panel.current !== null && inside(field, x.panel.current));
          const over = stack.entries.slice(own + 1).find((x) => x.trap);
          if (over) {
            if (!over.saved.includes(field)) over.saved.push(field);
          } else if (!free || own > free.own) free = { field, own };
        }
        const now = stack.renderer.currentFocusedRenderable;
        if (!free || !(now === null || now.isDestroyed || inside(now, e.panel.current))) return;
        free.field.focus();
      }, 0);
    };
  }, [open, stack, e]);
  // An open tip that starts to take the keys (an InfoTip pinned by Enter), or stops: told as an opening is, or whatever
  // counts the trapping layers (the top bar's hint, the page's focus scope) goes on as if the page still had the keys.
  const told = useRef(trap);
  useLayoutEffect(() => {
    if (told.current === trap) return;
    told.current = trap;
    if (open && stack) emitChange(stack);
  }, [trap, open, stack]);
  return e;
}

/** Tells a trapping surface's own scope that a trapping layer opened over it, and that the last one closed (the command
 *  palette over the Ask pane, a confirm over a dialog). Its scope stays active under them, so without this the keys would
 *  land where the focus was left, a choice that allows included (focus.ts onlyByPerson). */
function useKeysBack(entry: Entry, open: boolean, ctl: RefObject<FocusControl | null>): void {
  const stack = useStack();
  useLayoutEffect(() => {
    if (!open || !stack) return;
    let covered = false;
    const l = (): void => {
      const at = stack.entries.indexOf(entry);
      if (at < 0) return;
      const now = stack.entries.some((e, i) => i > at && e.trap);
      if (covered !== now) ctl.current?.keysBack();
      covered = now;
    };
    l();
    stack.listeners.add(l);
    return () => void stack.listeners.delete(l);
  }, [open, stack, entry, ctl]);
}

/**
 * How many layers are open (the shell may dim its own chrome; tests read it). `trapping`: only those that take the keys
 * (modal, popover, an entered surface), not a tip: a tip leaves the page's keys and focus live, so a scope that goes
 * inactive under a layer must count only these (a tip shown on focus would otherwise take that focus away, hide, give it
 * back and show again: an update loop).
 */
export function useLayerCount(o: { trapping?: boolean } = {}): number {
  const stack = useStack();
  const [, bump] = useState(0);
  useEffect(() => {
    if (!stack) return;
    const l = () => bump((n) => n + 1);
    stack.listeners.add(l);
    return () => void stack.listeners.delete(l);
  }, [stack]);
  if (!stack) return 0;
  return o.trapping ? stack.entries.filter((e) => e.trap).length : stack.entries.length;
}

/** Asks at the moment of the call whether a layer that takes the keys stands over the page (an entered surface does not count).
 *  Not a value of the last render: a layer can open in the same commit as what asks. */
export function useCoveredNow(): () => boolean {
  const stack = useStack();
  return useCallback(() => stack?.entries.some((e) => e.trap && !e.surface) === true, [stack]);
}

/** Asks at the moment of the call whether this part of the drawing can be seen: no layer that takes the keys stands over the page, or
 *  the topmost one holds it. */
export function useInFrontNow(): (node: Renderable | null) => boolean {
  const stack = useStack();
  return useCallback((node) => {
    const top = stack?.entries.findLast((e) => e.trap && !e.surface);
    return !top || inside(node, top.panel.current);
  }, [stack]);
}

/** Whether the lock screen is open: what is drawn above every layer without being one (the notices) is not drawn then. */
export function useLockOpen(): boolean {
  const stack = useStack();
  // Read again after subscribing: a Hub that starts locked opens the lock screen in the same commit.
  return useSyncExternalStore(
    useCallback((l: () => void) => { stack?.listeners.add(l); return () => void stack?.listeners.delete(l); }, [stack]),
    () => stack?.entries.some((e) => e.level === 1) === true,
  );
}

/** No scope under the lock screen keeps its focus on a guarded action (focus.ts keysBack): the page's by the lock screen itself, a
 *  layer's and an entered surface's by this. Asked when it opens, and again when it closes: the focus can be given back under it
 *  (the window gets narrower and the Ask pane hands the page its own). */
function useNoGuardedUnderLock(ctl: RefObject<FocusControl | null>): void {
  const lock = useLockOpen();
  useLayoutEffect(() => {
    if (!lock) return;
    const drop = (): void => ctl.current?.keysBack();
    drop();
    return drop;
  }, [lock, ctl]);
}

/** Test probe: the key source of the top trapping layer (what gets the keys), or null when none is open. */
export function topKeySource(renderer: CliRenderer): unknown {
  const s = stacks.get(renderer);
  if (!s) return null;
  for (let i = s.entries.length - 1; i >= 0; i--) if (s.entries[i]!.trap) return s.entries[i]!.keys;
  return null;
}

/** The part of the screen the caller is drawn in: the page, a layer, or an entered surface (the Ask pane). `scope` is the same for
 *  everything in it. `hasKeys`: the keys go there now: no layer stands over it, and an entered surface is entered. A scope's own
 *  `active()` says so for the page only. */
export function useKeyScope(): { scope: unknown; hasKeys: () => boolean } {
  const { renderer, keyHandler } = useAppContext();
  return useMemo(() => ({
    scope: keyHandler as unknown,
    hasKeys: () => renderer !== null && (topKeySource(renderer) ?? renderer.keyInput) === (keyHandler as unknown),
  }), [renderer, keyHandler]);
}

/** A key handler that runs before any layer and the page (F6 into the toasts). Return true to take the key. */
export function useGlobalKey(handler: (k: Key) => boolean): void {
  const stack = useStack();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!stack) return;
    stack.globals.add(ref);
    return () => void stack.globals.delete(ref);
  }, [stack]);
}

/** Told of every key press before a layer, the shell's chords, the moves of the focus or a control takes it. It takes none: for
 *  something that waits and is called off by any other key (a letter on an approval's button). Not told of pastes. */
export function useKeySeen(handler: (k: Key) => void): void {
  const stack = useStack();
  const ref = useRef(handler);
  ref.current = handler;
  // A layout effect: a key right after the first draw is seen too.
  useLayoutEffect(() => {
    if (!stack) return;
    stack.seen.add(ref);
    return () => void stack.seen.delete(ref);
  }, [stack]);
}

// ── Layer ────────────────────────────────────────────────────────────────────────────

export type LayerKind = 'modal' | 'popover' | 'tip';

export interface LayerProps {
  open: boolean;
  /**
   * modal: scrim over the page, keys trapped, a press on the scrim calls onOutside.
   * popover: no scrim (an invisible catcher), keys trapped, a press outside calls onOutside.
   * tip: nothing over the page, keys go on to the page, only Esc (onEscape) is taken.
   */
  kind: LayerKind;
  place: Place;
  /** 'lock': the lock screen, above every plain layer whichever opens first. 'overLock': may be read and answered over it (the
   *  quit question, the too small screen). Left out: a plain layer. */
  level?: 'lock' | 'overLock';
  /** Esc while this is the top layer. Omit to make Esc do nothing (a busy dialog says why itself). */
  onEscape?: () => void;
  /** A press outside the panel (modal: on the scrim). */
  onOutside?: () => void;
  /** The panel's frame: a border style, or none. Default 'single' for every kind: one box style on a screen (cards,
   *  menus and dialogs alike). A modal reads as one without a second stroke: it stands on the scrim (a dimmed page, ░ in
   *  mono) and is centred. */
  frame?: 'single' | 'double' | 'rounded' | 'heavy' | 'none';
  /** A title set into the top border. */
  frameTitle?: string;
  frameColour?: Colour;
  bg?: Colour;
  /**
   * 'first': once laid out, focus goes to the first focusable in reading order (Tab from nothing), unless a child took
   * it with autoFocus. 'none': only children's autoFocus.
   */
  initialFocus?: 'first' | 'none' | 'held';
  /** Pad inside the frame. */
  padX?: number;
  /**
   * Sees every key before the layer's focus does; `inField` is true when a one-line text field in this layer has the
   * focus (a dialog's Enter-to-confirm). Return true to take the key. A tip's runs before the layers under it (a
   * Combobox's open list takes Enter before its dialog); its `inField` is always false.
   */
  onKeyFirst?: (k: Key, inField: boolean) => boolean;
  /** What the panel is in the semantics tree (role dialog / menu / tooltip, its name). */
  sem?: Sem;
  children?: ReactNode;
}

interface LayerApi {
  /** False until the layer's initial focus ran: controls that must never take it (a close ×) stay out until then. */
  settled: boolean;
  /** The panel's size as drawn. */
  width: number;
  height: number;
  /** Lines the content can ever be given at this placement (frame left out; Placed.room): a list longer than this
   *  windows itself around its highlighted row, so a row that is not drawn is never the one a key picks. */
  room: number;
  /** Move focus inside the layer as Tab / Shift-Tab would. */
  tab: (back?: boolean) => void;
  /** The layer's resting control (a drawer's Esc ×): where the focus opens when no tab stop of the layer is on screen
   *  (a drawer whose first control is below the fold). Set by the control itself. */
  rest: { current: { focus(): void } | null };
}
const LayerCtx = createContext<LayerApi | null>(null);
/** Inside a layer: its state and focus moves; null outside one. */
export const useLayer = (): LayerApi | null => useContext(LayerCtx);

const BASE_Z = 1000;

function syntheticTab(back: boolean): KeyEvent {
  return new KeyEvent({ name: 'tab', ctrl: false, meta: false, shift: back, option: false, sequence: '\t', number: false, raw: '\t', eventType: 'press', source: 'raw' } as ConstructorParameters<typeof KeyEvent>[0]);
}

/** Hands the enclosing FocusRoot's control out (the layer sits outside its own root). */
function ScopeCtl({ into }: { into: { current: FocusControl | null } }): null {
  into.current = useFocusControl();
  return null;
}

/**
 * The raw fill that makes a surface opaque in every tier. A colour tier paints the token. Mono has no colour, and a
 * transparent cell lets the scrim's shade (or the page's text) show through every blank, so mono paints the terminal's
 * own background (SGR 49, no colour emitted). Spread into a Box's `raw`.
 */
export function opaqueRaw(bg: Colour = 'card'): { backgroundColor: string | RGBA } {
  const c = fill(bg);
  return { backgroundColor: c ?? RGBA.defaultBackground() };
}

function EscKey({ onEscape }: { onEscape: (() => void) | undefined }): null {
  useKeys((k) => {
    if (k.name !== 'escape') return false;
    onEscape?.();
    return true;
  });
  return null;
}

/** The scrim's look: dimmed in colour; in mono (no dimming) a light shade that hides the page, so the modal reads. */
function scrimFill(cols: number, rows: number): ReactElement | null {
  if (colourTier() !== 'mono') return null;
  const line = '░'.repeat(Math.max(0, cols));
  return createElement(Text, { colour: 'faint' }, Array.from({ length: Math.max(0, rows) }, () => line).join('\n'));
}

/** Places overlay content in its terminal layer. */
export function Layer(p: LayerProps): ReactElement | null {
  // Nothing of a closed layer is mounted: no size listener, no stack entry (a page with many menus stays light).
  return p.open ? createElement(OpenLayer, p) : null;
}

function OpenLayer(p: LayerProps): ReactElement | null {
  const { renderer } = useAppContext();
  const trap = p.kind !== 'tip';
  const entry = useEntry(p.open, trap, p.onEscape, p.onKeyFirst, p.level === 'overLock' ? 2 : p.level === 'lock' ? 1 : 0);
  const { width: cols, height: rows } = useTerminalDimensions();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // The content's own height (never clipped by the panel's room): an anchored panel flips by what it would need.
  const [natural, setNatural] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);
  const depth = useLayerIndex(entry, p.open);
  const ctl = useRef<FocusControl | null>(null);
  useKeysBack(entry, p.open && trap, ctl);
  useNoGuardedUnderLock(ctl);
  entry.held.current = (k) => ctl.current?.heldBack(k) === true;
  const rest = useRef<{ focus(): void } | null>(null);
  // The layer's opening focus. A trapping layer never opens with nothing focused while it has a stop ('none' only lets
  // a child decide first: a menu's own row, a chooser's search): a popover that opened with no focus took no key. The
  // first stop is taken without scrolling the body (React Aria's focusWithoutScrolling): the panel opens at its top.
  // When that stop turns out to be below the fold once laid out, the layer's resting control takes the focus instead
  // (a drawer's Esc ×): Enter never acts on a control nobody can see. With no resting control the first stop keeps it.
  const openFocus = (c: FocusControl): void => {
    if (c.current() !== null) return;
    // 'held': a layer whose only control is an action that cannot be undone, with no Cancel and no × beside it (a danger
    // dialog). It opens with nothing focused, so no key confirms until the person moves to the action.
    if (p.initialFocus === 'held') return;
    c.focusFirst(null, 'auto');
    // The key that opened the layer must not also press what the layer opens on (arrival.ts): Enter held on Delete
    // would answer the dialog it opened. Also when the focus is given at a later layout pass.
    if (c.current() !== null) c.arrived();
    c.onceUnshown(() => {
      if (!rest.current) return;
      rest.current.focus();
      if (c.current() !== null) c.arrived();
    });
  };
  useEffect(() => {
    if (!p.open) { setSettled(false); setSize(null); setNatural(null); return; }
    // After the first layout (positions decide the reading order).
    const id = setTimeout(() => {
      // A control that took focus itself (autoFocus) keeps it, as React Aria's FocusScope autoFocus does.
      const c = ctl.current;
      if (c) {
        // A control that took the focus itself is guarded the same way (arrival.ts).
        if (trap && c.current() !== null) c.arrived();
        if (trap) openFocus(c);
      } else if (p.initialFocus === 'first') entry.keys.emit(syntheticTab(false));
      setSettled(true);
    }, 0);
    return () => clearTimeout(id);
  }, [p.open, p.initialFocus, entry, trap]);
  // A panel whose content is laid out in two steps (a scrolling body first measures its content: Popover's PopBody)
  // can lose that first focus: it is given before the layout, and the sweep drops an auto focus whose target stood
  // under a box with no size yet (computers' realm list opened with the focus nowhere, its search field unfocused).
  // Given again when the measured height changes while nothing in the layer has the focus; a focus a person moved
  // is never touched.
  useEffect(() => {
    if (!p.open || !trap || !settled || natural === null) return;
    if (ctl.current) openFocus(ctl.current);
  }, [natural]); // eslint-disable-line react-hooks/exhaustive-deps
  const keySource = useMemo(() => ({ keyHandler: entry.keys as unknown as never, renderer }), [entry, renderer]);
  // Anchored panels measure their content unclipped; other placements fill or centre and need no natural height.
  // A layer is drawn over the page, not in its flow: the OneLine of where it is declared (a table cell) ends at the
  // panel, so its words wrap at the panel's width.
  const own = (children: ReactNode): ReactNode => createElement(OneLine, { off: true }, children);
  const measured = (children: ReactNode): ReactNode => own(p.place.at !== 'anchor' ? children : createElement(Box, {
    shrink: 0, onSize: (_w: number, h: number) => setNatural((n) => (n === h ? n : h)),
  }, children));
  const frame = p.frame ?? 'single';
  const needed = natural === null ? (size?.h ?? null) : natural + (frame !== 'none' ? 2 : 0);
  const placed = placeLayer(p.place, cols, rows, needed);
  // An anchored panel follows its anchor: the place is worked out at each render, but the anchor can move with no
  // render of this layer (the card around a menu's trigger narrowed and its actions went to another row). Read before
  // each paint; a moved anchor renders the layer again, so the panel keeps its offset from its trigger.
  const anchorOf = (): string => {
    if (p.place.at !== 'anchor' || typeof p.place.anchor !== 'function') return '';
    const r = p.place.anchor();
    return r ? `${r.x},${r.y},${r.width},${r.height}` : '-';
  };
  const placedFor = useRef('');
  placedFor.current = anchorOf();
  const [, replace] = useState(0);
  const watch = useRef<(() => void) | null>(null);
  watch.current = () => { const now = anchorOf(); if (now !== placedFor.current) { placedFor.current = now; replace((n) => n + 1); } };
  const watchRef = useCallback((n: BoxRenderable | null) => {
    if (n) (n as unknown as { renderBefore?: () => void }).renderBefore = function () { watch.current?.(); };
  }, []);
  const room = Math.max(1, placed.room - (frame !== 'none' ? 2 : 0));
  const api = useMemo<LayerApi>(() => ({ settled, width: size?.w ?? 0, height: size?.h ?? 0, room, rest, tab: (back = false) => { if (ctl.current) ctl.current.moveFocus(back ? -1 : 1); else entry.keys.emit(syntheticTab(back)); } }), [settled, size, room, entry]);
  if (!p.open || !renderer) return null;
  const z = BASE_Z + depth * 10;
  const under: ReactElement[] = [];
  if (p.kind !== 'tip') {
    // The shade is a blend, so it takes the ground's reference value (an RGB value at every colour tier).
    const scrim = p.kind === 'modal' && colourTier() !== 'mono' ? colourHex('bg', 'fill') : undefined;
    under.push(createElement(Box, {
      key: 'under', absolute: { top: 0, left: 0 }, width: cols, height: rows, z,
      raw: scrim ? { backgroundColor: scrim + 'b3' } : { backgroundColor: 'transparent' },
      onPress: (e: { stopPropagation?: () => void }) => { e.stopPropagation?.(); p.onOutside?.(); },
      onWheel: (e: { stopPropagation?: () => void }) => { e.stopPropagation?.(); },
    }, p.kind === 'modal' ? scrimFill(cols, rows) : null));
  }
  // Inside a frame: the opaque body (the panel's colour, its padding).
  const body = (c: ReactNode): ReactNode => frame === 'none' ? c : createElement(Box, {
    grow: 1, shrink: 1, bg: p.bg ?? 'card', raw: opaqueRaw(p.bg ?? 'card'), ...(p.padX ? { padX: p.padX } : {}),
  }, c);
  // An anchored panel's first frame is laid out off screen: it flips by its measured height, so it never shows (or
  // covers its trigger, which would end a hover) at a guessed place.
  const panelTop = p.place.at === 'anchor' && natural === null ? rows + 1 : placed.top;
  // The frame title over the top edge, on the panel's colour. The engine draws a border title with the frame's
  // background, and a space on a transparent cell keeps the cell under it (the page's text showed between the words).
  const titleStrip = frame !== 'none' && p.frameTitle ? createElement(Box, {
    key: 'title', absolute: { top: panelTop, left: placed.left + 2 }, maxWidth: Math.max(1, placed.width - 4), z: z + 2, bg: p.bg ?? 'card', raw: opaqueRaw(p.bg ?? 'card'),
  }, createElement(Text, { colour: p.frameColour ?? 'lineStrong', truncate: true }, ` ${p.frameTitle} `)) : null;
  const panel = createElement(Box, {
    key: 'panel',
    absolute: { top: panelTop, left: placed.left },
    width: placed.width,
    ...(placed.height !== undefined ? { height: placed.height } : { maxHeight: placed.maxHeight }),
    z: z + 1,
    clip: true,
    // Opaque in every tier (raw beats the bg prop): no scrim cell or page text ever shows inside a layer. A framed
    // panel fills only INSIDE its frame (the body box below): the frame's cells keep the ground under them. A line
    // glyph sits mid-cell, so a filled frame cell showed a band of panel colour outside the line, which read as a
    // second frame around the first. The web's border is the edge.
    ...(frame !== 'none'
      ? { raw: { backgroundColor: 'transparent', borderStyle: frame }, border: true, borderColour: p.frameColour ?? 'lineStrong' }
      : { bg: p.bg ?? 'card', raw: opaqueRaw(p.bg ?? 'card'), ...(p.padX ? { padX: p.padX } : {}) }),
    ...(p.frameTitle && frame === 'none' ? { title: ` ${p.frameTitle} ` } : {}),
    boxRef: entry.panel,
    ...(p.sem ? { sem: { modal: p.kind === 'modal', ...p.sem } } : {}),
    onSize: (w: number, h: number) => setSize((s) => (s && s.w === w && s.h === h ? s : { w, h })),
    // A press on the panel never reaches the scrim or the page.
    onPress: (e: { stopPropagation?: () => void }) => e.stopPropagation?.(),
  }, body(createElement(AppContext.Provider, { value: keySource },
    createElement(LayerCtx.Provider, { value: api },
      trap
        ? createElement(FocusRoot, null, createElement(ScopeCtl, { into: ctl }), measured(p.children), createElement(EscKey, { onEscape: p.onEscape }))
        : measured(p.children)))));
  // A layer is its own surface: opened from the current row (a row menu), it is no part of the row's reversed band.
  const watcher = p.place.at === 'anchor' && typeof p.place.anchor === 'function'
    ? createElement(Box, { key: 'anchor-watch', width: 0, height: 0, boxRef: watchRef, raw: { position: 'absolute', top: 0, left: 0 } })
    : null;
  return portalInto(createElement(ReversedRow, { value: false }, ...under, panel, titleStrip, watcher), renderer.root);
}

/** A portal into a drawn node (the renderer's root, a popover's footer box), typed as the element it renders as.
 *  @opentui/react declares createPortal's result as react-reconciler's own ReactPortal (no `type` or `props`), which does
 *  not overlap React's ReactElement, so a direct cast is a type error; React draws the portal like any element. The one
 *  cast, here. */
export function portalInto(children: ReactNode, node: Renderable): ReactElement {
  return createPortal(children, node, null) as unknown as ReactElement;
}

/** The layer's place in the stack (its z). */
function useLayerIndex(entry: Entry, open: boolean): number {
  const stack = useStack();
  const [, bump] = useState(0);
  useEffect(() => {
    if (!stack || !open) return;
    const l = () => bump((n) => n + 1);
    stack.listeners.add(l);
    return () => void stack.listeners.delete(l);
  }, [stack, open]);
  const i = stack ? stack.entries.indexOf(entry) : -1;
  // Not in the stack yet: where it will go in (under a higher level), so its first frame is not drawn over the lock screen.
  return i < 0 ? (stack?.entries.filter((e) => e.level <= entry.level).length ?? 0) : i;
}

/**
 * The layer host the shell mounts once at the app root (inside the app's FocusRoot): it installs the key gate before
 * anything else listens, so even a page's own key listeners registered before the first overlay opens are behind it.
 * Layers work without it (the first one installs the gate), but then a listener prepended later could run first.
 */
export function OverlayHost({ children }: { children?: ReactNode }): ReactElement {
  const stack = useStack();
  // An update of its own, sent as urgent: React then draws every other update that waits with it.
  const [, draw] = useState(0);
  useLayoutEffect(() => {
    if (!stack) return;
    const now = (): void => flushSync(() => draw((n) => n + 1));
    stack.draw = now;
    return () => { if (stack.draw === now) stack.draw = undefined; };
  }, [stack]);
  return createElement(Fragment, null, children);
}

/**
 * Keys for a surface that is drawn all the time but takes keys only while entered (the toast stack): a trapping entry
 * pushed while `active`, with its own FocusRoot; entering puts the focus on its first control (as a layer's 'first').
 * `keep` true: entered because one of its controls took the focus (a click), so the focus stays where it is, on a field that
 * click opened too. Returns the provider to wrap the surface's controls in.
 */
export function useEnteredKeys(active: boolean, onEscape: () => void, onEdge?: (by: 1 | -1) => boolean, keep?: RefObject<boolean>): { wrap: (children: ReactNode) => ReactElement; panel: RefObject<BoxRenderable | null> } {
  const { renderer } = useAppContext();
  const entry = useEntry(active, true, undefined);
  entry.surface = true;
  const keySource = useMemo(() => ({ keyHandler: entry.keys as unknown as never, renderer }), [entry, renderer]);
  const esc = useRef(onEscape);
  esc.current = onEscape;
  const edge = useRef(onEdge);
  edge.current = onEdge;
  const ctl = useRef<FocusControl | null>(null);
  useKeysBack(entry, active, ctl);
  useNoGuardedUnderLock(ctl);
  useEffect(() => {
    if (!active) return;
    // Entering (F6) is asked for: it always lands on the first stop, whatever the scope held before (no autoFocus here).
    const id = setTimeout(() => {
      if (keep?.current && ctl.current && ctl.current.current() !== null) return;
      if (ctl.current) ctl.current.focusFirst(); else entry.keys.emit(syntheticTab(false));
    }, 0);
    return () => clearTimeout(id);
  }, [active, entry, keep]);
  return {
    panel: entry.panel,
    wrap: (children) => createElement(AppContext.Provider, { value: keySource }, createElement(FocusRoot, { onEdge: (by: 1 | -1) => edge.current?.(by) === true }, createElement(ScopeCtl, { into: ctl }), children, createElement(EscKey, { onEscape: () => esc.current() }))),
  };
}

/** Kept for a component that draws above the page without being a layer (a toast stack): a portal into the root. */
export function Above({ children }: { children?: ReactNode }): ReactElement | null {
  const { renderer } = useAppContext();
  if (!renderer) return null;
  return portalInto(createElement(Fragment, null, children), renderer.root);
}

/** The z of things above every layer (the toast stack). */
export const TOP_Z = 9000;

/** True when `node` is `box` or drawn inside it. */
export function isInside(node: Renderable | null | undefined, box: Renderable | null | undefined): boolean {
  if (!box) return false;
  for (let n: Renderable | null | undefined = node; n; n = n.parent as Renderable | null) if (n === box) return true;
  return false;
}

/** Focus-within is prim's (focus.ts); re-exported for the overlay siblings. */
export { useFocusWithin } from './focus';

/**
 * An anchor for a layer: wraps its child in a Box whose screen rectangle a popover is placed against. `rect()` reads it
 * at the time of the call (after layout).
 */
export function useAnchor(): { ref: RefObject<BoxRenderable | null>; rect: () => Rect | null } {
  const ref = useRef<BoxRenderable | null>(null);
  return { ref, rect: () => {
    const n = ref.current;
    // The wrapper may be stretched by its parent: the first child is the trigger as drawn.
    const child = n && !n.isDestroyed ? (n.getChildren?.()[0] as Renderable | undefined) : undefined;
    return rectOf(child ?? n);
  } };
}
