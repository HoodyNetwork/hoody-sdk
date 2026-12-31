// Focus and keys. One FocusRoot per terminal app: focusable things register with it; Tab and Shift-Tab move the focus
// region by region (FocusRegion, in the regions' `order`: the web's DOM order of sidebar, top bar, page) and, inside a
// region, in reading order (top to bottom, then left to right, by where each thing is drawn); F6 and Shift-F6 jump to
// the next and the previous region (the web's skip link); a key goes to the focused thing first and, when it does not
// take it, to the shortcut handlers (useKeys), newest first.
import { createContext, createElement, useContext, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ReactElement, type ReactNode, type RefObject } from 'react';
import { ScrollBoxClass, useKeyboard, useRenderer, type BoxRenderable, type KeyEvent } from './otui';
import { useAppContext } from '@opentui/react';
import { ClipboardHost } from './clipboard';
import { ARRIVAL } from './arrival';

/** How long a focus a closing layer gave back is followed through the layout's moves (setActive, sweep). */
const GIVEN_BACK_MS = 1500;
/** The scroll a node is drawn in (the nearest ancestor with a content and a scrollTop), or null. */
type ScrollLike = { scrollTop: number; content: { y: number } };
function scrollOf(n: unknown): ScrollLike | null {
  for (let p = (n as { parent?: unknown }).parent as (Partial<ScrollLike> & { parent?: unknown }) | null | undefined; p; p = p.parent as typeof p) {
    if (typeof p.scrollTop === 'number' && p.content && typeof p.content.y === 'number') return p as ScrollLike;
  }
  return null;
}
/** A node's row in its scroll's content (unchanged by scrolling), or its screen row outside a scroll. */
const offIn = (n: { y: number }, box: ScrollLike | null): number => (box ? n.y - box.content.y : n.y);

export type Key = KeyEvent;
/** Returns true when it took the key. */
export type KeyHandler = (k: Key) => boolean | void;
/** The typing guard of a scope (the app's: shell/keymap.ts): printable keys that reach no control while nothing takes
 *  typing are held back from the shortcuts for a moment, so a word typed into nothing never quits or navigates. */
export interface KeyGuard {
  /** Before the shortcut handlers: true holds the key back (it reaches none). */
  block(k: Key): boolean;
  /** No handler took the key. */
  declined(k: Key): void;
  /** The person moved the focus or clicked: whatever they type next is meant. */
  clear(): void;
}

interface Item {
  id: number;
  node: RefObject<BoxRenderable | null>;
  onKey: RefObject<KeyHandler | undefined>;
  disabled: RefObject<boolean>;
  /** The id the web element carries (a kit Button's `id`): focusDomId finds the control by it. */
  domId?: RefObject<string | undefined>;
  /** false: focusable by a click or focus(), skipped by Tab (the DOM's tabIndex -1). */
  tabStop: RefObject<boolean>;
  /** A text editor (field, compose): "focus is in a field". */
  editor?: boolean;
  /** The order of the FocusRegion it is in; NO_REGION outside any (sorted after every region). */
  region: number;
  /** A handle (a pane's resize rule): reached by Tab or a click, never given a focus the store hands on. */
  handle?: boolean;
  /** A guarded action (it answers a request that waits for the person, or needs a confirm): never given a focus the
   *  store hands on, and while one is on screen in the region nothing there is given one (successor). */
  guarded?: boolean;
  /** Where the focus is inside the node (a list's cursor row), in rows from the node's top; absent: the whole node. */
  rect?: RefObject<(() => FocusRect | null) | undefined>;
}
/** The part of a focusable that holds the focus (a list's cursor row), in rows from its node's top. */
export interface FocusRect { y: number; height: number }
const NO_REGION = Number.POSITIVE_INFINITY;

interface FocusStore {
  /** False under a modal layer (FocusRoot active={false}): no key, and nothing in it is drawn focused. */
  active(): boolean;
  /** How many times the focused thing was asked for again while this root was inactive. */
  reasks(): number;
  setActive(on: boolean): void;
  /** The keys leave this scope or come back to it: a layer opened over it or the last one closed, or the lock screen opened or
   *  closed over it. The focus stays, but not on a guarded action, nor on its way to one. */
  keysBack(): void;
  /** Esc in a text field: nothing has the focus, and the next Tab goes back to the field. False when none had it. */
  leaveField(): boolean;
  /** True when the focused item is a text editor. */
  inField(): boolean;
  /** `inField`, and the field is drawn here, with no engine editor of its own (masked, read-only). */
  inDrawnField(): boolean;
  register(item: Item): () => void;
  /** `auto`: an autoFocus nobody asked for (it never scrolls a following Scroll); default: Tab, a click, focus(). */
  /** `quiet`: the focus moves and nothing scrolls to it (the web's `focus({ preventScroll: true })`: a page that opens
   *  with a field focused opens at its top). The first key the control takes brings it into view. */
  focus(id: number | null, how?: 'auto' | 'asked', quiet?: boolean): void;
  /** A control's own `focus()`, called by code (a click is `pointer`): nothing moves for a guarded action (onlyByPerson). */
  ask(id: number, quiet: boolean): void;
  /** The focus given back to a thing that had it: never to a guarded action (the store's rule, onlyByPerson). */
  restore(id: number): void;
  focused(): number | null;
  /** How the current focus arrived. */
  how(): 'auto' | 'asked';
  subscribe(l: () => void): () => void;
  addKeys(h: RefObject<KeyHandler>): () => void;
  dispatch(k: Key): void;
  /** The drawn node of a registered item (null when it is gone). */
  nodeOf(id: number): BoxRenderable | null;
  /** One Tab / Shift-Tab step (region order, then reading order; enabled tab stops, clipped ones skipped). */
  moveFocus(by: 1 | -1): void;
  /** F6 / Shift-F6: the first tab stop of the next / previous region; false when the scope has fewer than two. */
  moveRegion(by: 1 | -1): boolean;
  /** Focus the first enabled tab stop in reading order; false when there is none. `how` 'auto': an opening layer's
   *  initial focus, which never scrolls a following Scroll (React Aria focuses without scrolling). */
  focusFirst(within?: BoxRenderable | null, how?: 'auto' | 'asked'): boolean;
  /** For a Tab of the person's that leads straight to a place: the first stop inside `within`, a guarded action too, as if they had
   *  gone there step by step. False when there is none. */
  tabInto(within: BoxRenderable | null): boolean;
  /** Focus the registered, enabled, not hidden thing that carries this DOM id; false when there is none. */
  focusDomId(domId: string, how?: 'auto' | 'asked'): boolean;
  /** The web's sequential-focus starting point after a fragment navigation to a target that takes no focus: after the
   *  next frame the focus is dropped (never a control left off screen) and the next Tab goes to the first stop inside or
   *  after `node`, Shift-Tab to the last one before it, in the region the focus was in (a page link keeps Tab in the
   *  page). Anything focused meanwhile cancels it. */
  focusFrom(node: BoxRenderable): void;
  /** The focused thing `id` turned disabled: nothing has the focus afterwards, and the next Tab / Shift-Tab goes on from
   *  its place in the Tab order, to the stop after it / before it, as from the control itself (a browser keeps a focused
   *  element that becomes disabled as the sequential-focus starting point). Nothing happens when `id` is not the
   *  focused thing. */
  dropDisabled(id: number): void;
  /** After a frame (layout final): a focused thing under a hidden ancestor gives the focus to the nearest visible one. */
  sweep(): void;
  /** A focusable that took the focus by its explicit autoFocus prop (`explicit`) or as a page's own list (implicit). */
  autoFocus(id: number, explicit: boolean): void;
  /** A person acted in this scope (a key, a click): from now on an explicit autoFocus is a reveal, not an opening. */
  input(): void;
  /** A control turned on: a focus() that asked for it while it was off takes effect. */
  enabled(id: number): void;
  /** How the focus last moved: 1 Tab (and F6), -1 Shift-Tab, 0 anything else. */
  lastMove(): 1 | -1 | 0;
  /** A click on the control `id`: the person acted, and the focus goes there. */
  click(id: number): void;
  /** True while the focus is where the person's click put it (nothing moved it since). */
  clicked(): boolean;
  /** True while the focus is on a control the scope gave it to after the focused one was removed, and the person has
   *  done nothing since (a control that shows a note when focused keeps it closed for this arrival). */
  handed(): boolean;
  /** The page was scrolled somewhere else on purpose after the focus moved (the press that focused a button also jumped
   *  to a section): the scrolls are not told that focus again once it is laid out, which pulled the page back to it. */
  unfollow(): void;
  /** The focused thing moved inside itself (a list cursor): the scrolls follow it again. */
  reveal(id: number): void;
  /** The inner rectangle of the focused thing (FocusRect), when it reports one. */
  rectOf(id: number): FocusRect | null;
  /** The first enabled tab stop in reading order that has a cell on screen; false when none is shown. */
  focusFirstShown(within?: BoxRenderable | null, how?: 'auto' | 'asked'): boolean;
  /** Forget a focus lost to an unmount (a route change: the new page decides its own first focus). */
  forget(): void;
  /** A tab strip picked a view drawn by another layout: the strip drawn next with the same tabs, in this scope, takes the
   *  focus (Tabs.term.tsx). `null` drops it. Ended by forget() (a new page). */
  carry(key: string | null): void;
  /** The carry for `key`, taken once: when it was set (performance.now()), or null. */
  takeCarry(key: string): number | null;
  /** Once, after the next frame that lays the focused thing out: `cb` runs when that thing was focused without being
   *  asked for (a layer's first stop at its opening) and has no cell on screen. Dropped when the focus moves first. */
  onceUnshown(cb: () => void): void;
  /** The Hub, not the person, put the focus where it is now (a layer's opening, a wizard's new step): the arrival guard
   *  (arrival.ts) holds Enter and Space back from it for a moment (`ms`: for so long, instead of the guard's own time). */
  arrived(ms?: number): void;
  /** Gives the focus back to `id`; when that is gone, to the text field used last, else to the first stop inside `within`,
   *  else to nothing: never to a button that merely stands near, and to nothing where a guarded action stands in `within`.
   *  As an arrival (Enter and Space held back a moment). */
  giveBack(id: number | null, within: BoxRenderable | null): void;
  /** The arrival guard's answer for a key that something sees before the scope does (a layer's own Enter rule): true
   *  when the key is held back. */
  heldBack(k: Key): boolean;
  /** True inside a listener call that tells again about a focus that did not move. */
  retelling(): false | 'laid' | 'off';
  /** Test probe (read only): the focused thing as the store sees it. */
  probe(): { focused: number | null; how: 'auto' | 'asked'; node: BoxRenderable | null; editor: boolean; region: number; disabled: boolean };
}

type NodeLike = { x: number; y: number; width: number; height: number; /** The styled sizes (engine fields). */ _width?: unknown; _height?: unknown; parent?: NodeLike | null; visible?: boolean; hxFollowFocus?: boolean; /** A sticky box and its paint-only offset (jsx/sticky.ts). */ __hxSticky?: boolean; translateY?: number };
/** The row a node has in the Tab order: where it is drawn, except inside a sticky box (jsx/sticky.ts), which is drawn
 *  inside the viewport while its place in the page is above or below it: there, the row it would be drawn on unstuck
 *  (the box's paint offset taken off). Tab order is the page's, as the DOM's is. By the drawn row, a pinned header's
 *  controls (rows 4 to 7) came after a thread scrolled above the viewport (negative rows), which Tab entered first and
 *  scrolled to: a forward Tab never reached the header (Bots, a Bot open at the end of its thread: [Details] was not
 *  reachable). Nothing else is offset: a row with no sticky box above it keeps its drawn place. */
function flowY(node: NodeLike): number {
  let y = node.y;
  for (let a: NodeLike | null | undefined = node; a; a = a.parent) if (a.__hxSticky === true) y -= a.translateY ?? 0;
  return y;
}
/** The row a tab stop takes in the Tab order, before its own row (flowY) decides. A stop scrolled out of a scroll that
 *  follows focus is still laid out past the scroll's edge, on rows where whatever stands under the scroll is drawn (a
 *  drawer's Cancel and Save): by its own row it came after them, so Tab went Name, Command, Cancel, Add program and only
 *  then "Run as" (New program, 80x24). It takes its scroll's last row when it is below the fold and the first when
 *  above; among stops on that row their own row then decides, so the hidden ones follow the visible ones in their own
 *  order, before anything under the scroll. */
function orderY(node: NodeLike): number {
  let y = flowY(node);
  for (let a = node.parent ?? null; a; a = a.parent ?? null) {
    if (!((a as unknown) instanceof ScrollBoxClass) || a.hxFollowFocus !== true) continue;
    if (y >= a.y + a.height) y = a.y + a.height - 1;
    else if (y < a.y) y = a.y;
  }
  return y;
}
/** True when an ancestor scroll that does NOT follow focus shows none of the node (Tab would land somewhere unseen). */
function clippedAway(node: NodeLike): boolean {
  for (let a = node.parent ?? null; a; a = a.parent ?? null) {
    if (a.visible === false) return true;
    // instanceof, never `constructor.name`: the shipped bundle is minified and renames the class (Tab moved nothing).
    if (!((a as unknown) instanceof ScrollBoxClass) || a.hxFollowFocus === true) continue;
    const out = node.y + node.height <= a.y || node.y >= a.y + a.height || node.x + node.width <= a.x || node.x >= a.x + a.width;
    if (out) return true;
  }
  return false;
}

/** True when at least one cell of the node (or of its rows `rect`) is on screen: inside every scroll box around it and
 *  inside the root (the screen). A 0-size node counts as its one cell (an anchor). */
export function shownNow(node: NodeLike, rect?: FocusRect | null): boolean {
  let y0 = node.y + (rect ? rect.y : 0);
  let y1 = rect ? y0 + Math.max(1, rect.height) : node.y + Math.max(1, node.height);
  let x0 = node.x, x1 = node.x + Math.max(1, node.width);
  let root: NodeLike = node;
  for (let a = node.parent ?? null; a; a = a.parent ?? null) {
    root = a;
    if (a.visible === false) return false;
    if (!((a as unknown) instanceof ScrollBoxClass)) continue;
    x0 = Math.max(x0, a.x); y0 = Math.max(y0, a.y); x1 = Math.min(x1, a.x + a.width); y1 = Math.min(y1, a.y + a.height);
  }
  if (root !== node) { x0 = Math.max(x0, root.x); y0 = Math.max(y0, root.y); x1 = Math.min(x1, root.x + root.width); y1 = Math.min(y1, root.y + root.height); }
  return x1 > x0 && y1 > y0;
}

/**
 * True when the node cannot be seen because of an ancestor (or itself): `visible: false` (display none, visibility
 * hidden, a Box `hidden`), or, once laid out, an ancestor with no width or no height (a collapsed container). A thing
 * there never takes the focus (Tab, autoFocus, focus()) and gives it up when it gets there (the web: an element in a
 * display: none subtree is not focusable).
 */
function hiddenAt(node: NodeLike, laidOut: boolean): boolean {
  for (let a: NodeLike | null = node; a; a = a.parent ?? null) {
    if (a.visible === false) return true;
    if (a === node || !a.parent) continue;
    // A size styled 0 (the web's collapsed `height: 0; overflow: hidden`). Read from the style, not the layout: the
    // engine reports a box laid out at 0 as 1 cell (its next sibling still starts on that cell).
    if (a._width === 0 || a._height === 0) return true;
    if (laidOut && (a.width <= 0 || a.height <= 0)) return true;
  }
  return false;
}

function createFocusStore(guardRef: { current: KeyGuard | undefined } = { current: undefined }, edgeRef: { current: ((by: 1 | -1) => boolean) | undefined } = { current: undefined }): FocusStore {
  const items = new Map<number, Item>();
  const listeners = new Set<() => void>();
  const keys: RefObject<KeyHandler>[] = [];
  let current: number | null = null;
  let on = true;
  let how: 'auto' | 'asked' = 'asked';
  /** Counts the asks for the already focused thing made while inactive (focus() below). */
  let reasks = 0;
  /** Items the last frame laid out under a zero-size ancestor. Judged only at the sweep, after layout: a node mounted
   *  since then has no size yet and is NOT counted collapsed (a focusFirst right after a reveal finds it). */
  let collapsed = new Set<number>();
  /** Where each item was last seen drawn: the place a lost focus is given back near. */
  const lastAt = new Map<number, { x: number; y: number }>();
  /** A person has pressed a key or clicked in this scope. Before that, an autoFocus only fills an empty focus (the
   *  first wins: a page or layer opening); after it, an explicit autoFocus is a reveal and takes the focus (React's). */
  let inputSeen = false;
  /** A person has pressed a key or clicked in this scope since the page was opened (forget() ends it): only then is a
   *  removed focus handed on. A focus the page itself set on arrival and then removed (a view shown while the data
   *  loads) is dropped, as before: handing it on marked whatever stood nearest. */
  let acted = false;
  /** The focused thing was removed (unmounted) and nothing took its place yet: the next frame hands the focus on
   *  (successor) when the person had put it there. */
  let lost: { at: { x: number; y: number } | undefined; region: number; how: 'auto' | 'asked' } | null = null;
  /** The focus moved before its node was laid out: once laid out, the scrolls are told again (they follow it). */
  let revealDue = false;
  /** Frames the focused thing has waited for its first layout (a two-step layout gives it no size at first). */
  let waited = 0;
  /** focus() asked for a control while it was off: given when it turns on (enabled), dropped on the person's next move. */
  let offAsk: { id: number; how: 'auto' | 'asked' } | null = null;
  /** How the focus last moved: Tab (1), Shift-Tab (-1), anything else (0). A stop that stands for a scope beside this one
   *  (the Ask pane's door) enters it at its first or last stop accordingly. */
  let lastBy: 1 | -1 | 0 = 0;
  /** The control the person's last click focused, until the focus is moved or asked for in any other way. */
  let clickedOn: number | null = null;
  /** The control the Hub itself focused, and when (arrival.ts): Enter and Space on it are ignored for ARRIVAL.ms, and a
   *  key held down stays ignored until it is let go. Ended by any other key, a focus move or a click. */
  let placed: { id: number; at: number; held: number; ms?: number } | null = null;
  let unshown: { id: number; cb: () => void } | null = null;
  /** True while the listeners are told again about a focus that did not move (its layout is final now, or it turned
   *  off): a scroll follows it again, but nobody moved the focus. */
  let retold: false | 'laid' | 'off' = false;
  /** `laid`: the focused thing has its place now (a scroll follows it). `off`: it turned off under the focus (nothing
   *  moved and no scroll follows: the watchers only read its state again). */
  const retell = (why: 'laid' | 'off'): void => { retold = why; try { emit(); } finally { retold = false; } };
  /** The control the scope itself gave the focus to after the focused one was removed (the successor), until the
   *  person does anything: a control that shows a note when focused does not show it for this arrival. */
  let handed: number | null = null;
  /** The focus a closing layer gave back to this scope, and where it was then in its scroll's content: a layout that
   *  moves it there before the person acts (a band drawn above it as the layer goes) is followed by the scrolls (sweep),
   *  so it never ends below the fold. It ends with the person's first key, a click, a scroll they make (the wheel: the
   *  scroll moved and the control did not move in its content), a new focus, forget(), or after GIVEN_BACK_MS. */
  let uncovered: { id: number; off: number; box: ScrollLike | null; top: number; at: number } | null = null;
  /** A control asked for while off that turned on while this scope was not the active one: given when it is. */
  let enabledLater: number | null = null;
  /** The control focused quietly (no scroll): its first key brings it into view. */
  let quietOn: number | null = null;
  /** A tab strip's pick carried to the strip the next layout draws (carry, takeCarry). */
  let carried: { key: string; at: number } | null = null;
  const place = (id: number | null, ms?: number): void => { placed = id === null ? null : { id, at: ARRIVAL.now(), held: Number.NEGATIVE_INFINITY, ms }; };
  /** The arrival guard's answer for one key: true when it is Enter or Space on the control the Hub just focused, inside
   *  the guard's moment or still held since. */
  const heldBack = (k: Key): boolean => {
    if (!placed || placed.id !== current || ARRIVAL.ms <= 0 || k.ctrl || k.meta) return false;
    const editor = items.get(placed.id)?.editor === true;
    if (!(k.name === 'return' || k.name === 'linefeed' || (k.name === 'space' && !editor))) return false;
    const t = ARRIVAL.now();
    if (!(t - placed.at < (placed.ms ?? ARRIVAL.ms) || t - placed.held < ARRIVAL.repeatMs || (k as { repeated?: boolean }).repeated === true)) return false;
    placed.held = t;
    return true;
  };
  const shownItem = (i: Item): boolean => { const n = i.node.current as unknown as NodeLike | null; return !!n && shownNow(n, i.rect?.current?.() ?? null); };
  /** The caret's row inside an engine editor of several rows; null for any other field. */
  const caretRow = (i: Item): FocusRect | null => {
    const n = i.node.current as unknown as (NodeLike & { visualCursor?: { visualRow?: number } }) | null;
    const row = n && n.height > 1 ? n.visualCursor?.visualRow : undefined;
    return typeof row === 'number' ? { y: Math.min(n!.height - 1, Math.max(0, row)), height: 1 } : null;
  };
  /** False when a text editor's caret is out of view: its caret's row for an engine editor of several rows (a tall one may
   *  show its top while the caret is under the fold), the whole field for any other. */
  const caretShown = (i: Item): boolean => {
    const n = i.node.current as unknown as NodeLike | null;
    const row = caretRow(i);
    return !n || (row ? shownNow(n, row) : shownItem(i));
  };
  /** The editor that took the last key: whether its caret is in view is asked after the next frame, when the key has done
   *  its work (an Enter on the last row shown puts the caret on the row under it). */
  let typedOn: number | null = null;
  /** True while the scrolls are told of a caret out of view: a field taller than its scroll's view brings the caret's
   *  row (rectOf), any other comes in whole. */
  let toCaret = false;
  const tallCaret = (i: Item): FocusRect | null => {
    const n = i.node.current;
    const view = n ? (scrollOf(n) as { viewport?: { height?: number } } | null)?.viewport?.height : undefined;
    return n && view !== undefined && n.height > view ? caretRow(i) : null;
  };
  /** The text field that had the focus last (giveBack). */
  let lastField: number | null = null;
  const emit = () => { if (current !== null && items.get(current)?.editor === true) lastField = current; for (const l of listeners) l(); };
  /** `sized` false: only `visible: false` and styled zero sizes count, not the last frame's layout. */
  const hidden = (i: Item, sized = true): boolean => i.node.current !== null && ((sized && collapsed.has(i.id)) || hiddenAt(i.node.current as unknown as NodeLike, false));
  /** THE RULE: the focus never lands by itself on a choice that allows (a guarded action). Only the person puts it there, by
   *  Tab, F6 or a click. Every other way to a focus in this store asks here: a focus given back, a first stop, an id, an
   *  autoFocus, a control that turns on, a scope that gets the keys again, a removed or hidden neighbour. A new way asks too
   *  (term/test/focus-guarded.term.test.tsx goes through them all). */
  const onlyByPerson = (id: number | null): boolean => id !== null && items.get(id)?.guarded === true;
  /** Instead of landing on it: nothing has the focus, and the next Tab goes to it from its place. */
  const standBefore = (id: number): void => {
    const it = items.get(id), n = it?.node.current;
    lost = null; offAsk = null; placed = null; handed = null; unshown = null;
    start = n ? { at: { x: n.x, y: n.y }, region: it!.region, item: id } : null;
    if (current !== null) { current = null; how = 'asked'; emit(); }
  };
  /** The visible tab stop nearest to a place, in reading order: the first at or after it, else the last before it.
   *  One of the lost thing's own region when it has any (a page control never hands the focus to the sidebar). Null while a
   *  guarded action is on screen there, and never a guarded action (as successor). */
  const survivor = (at: { x: number; y: number } | undefined, except: number): number | null => {
    const all = ordered().filter((i) => i.id !== except && i.tabStop.current);
    const own = all.filter((i) => i.region === items.get(except)?.region);
    const pool = own.length > 0 ? own : all;
    // A stop the person can see first: handing the focus to one below the fold would scroll the page under them.
    const seen = pool.filter(shownItem);
    if (seen.some((i) => i.guarded)) return null;
    const list = (seen.length > 0 ? seen : pool).filter((i) => !i.guarded);
    if (list.length === 0) return null;
    if (!at) return list[0]!.id;
    const after = list.find((i) => i.node.current!.y > at.y || (i.node.current!.y === at.y && i.node.current!.x >= at.x));
    return (after ?? list[list.length - 1]!).id;
  };
  /** Where a removed focused thing's focus goes: the shown tab stop of its region at or after its place, else the last
   *  before it; any stop of the region when none is shown; null when the region has none. */
  const successor = (at: { x: number; y: number } | undefined, region: number): number | null => {
    const stops = ordered().filter((i) => i.tabStop.current && !i.disabled.current && !i.handle);
    const own = stops.filter((i) => i.region === region);
    if (own.length === 0) return null;
    const seen = own.filter(shownItem);
    // A guarded action is on screen (a card that waits for the person's answer): the view was drawn again around it,
    // and nothing there takes the keyboard by itself. The focus goes to nothing; the person moves to what they want.
    if (seen.some((i) => i.guarded)) return null;
    const list = (seen.length > 0 ? seen : own).filter((i) => !i.guarded);
    if (list.length === 0) return null;
    if (!at) return list[0]!.id;
    const after = list.find((i) => i.node.current!.y > at.y || (i.node.current!.y === at.y && i.node.current!.x >= at.x));
    return (after ?? list[list.length - 1]!).id;
  };
  const ordered = (): Item[] =>
    [...items.values()].filter((i) => (i.id === current || !i.disabled.current) && i.node.current && !hidden(i) && (i.id === current || (i.tabStop.current && !clippedAway(i.node.current as unknown as NodeLike))))
      // Region first (never NaN: equal regions, Infinity included, compare by place), then its row in the order (orderY: a
      // stop scrolled out of a following scroll counts on the scroll's edge), then its own row (flowY: a sticky box's own place).
      .sort((a, b) => (a.region === b.region ? 0 : a.region < b.region ? -1 : 1) || (orderY(a.node.current as unknown as NodeLike) - orderY(b.node.current as unknown as NodeLike)) || (flowY(a.node.current as unknown as NodeLike) - flowY(b.node.current as unknown as NodeLike)) || (a.node.current!.x - b.node.current!.x) || a.id - b.id);
  const inside = (n: unknown, within: BoxRenderable): boolean => { for (let x = n as { parent?: unknown } | null; x; x = (x.parent as { parent?: unknown } | null | undefined) ?? null) if (x === (within as unknown)) return true; return false; };
  /** The tab stops inside a box, in reading order; without one, every stop of the scope. */
  const stopsIn = (within?: BoxRenderable | null): Item[] =>
    ordered().filter((i) => i.tabStop.current && !i.disabled.current && (!within || inside(i.node.current, within)));
  /** Whether a guarded action stands inside a box. One that is off counts: a card's Allow is off for its first moment only. */
  const guardedIn = (within: BoxRenderable): boolean =>
    [...items.values()].some((i) => i.guarded === true && i.node.current !== null && !hidden(i) && inside(i.node.current, within));
  /** The focus goes to this stop by the scope's own choice (focusFirst, focusDomId): the same bookkeeping as focus(). An
   *  asked one is told again once it is laid out, so a scroll follows a control focused before its layout. */
  const take = (id: number, by: 'auto' | 'asked'): void => {
    start = null; lost = null; offAsk = null;
    if (current === id) return;
    current = id; how = by; waited = 0; placed = null; unshown = null; handed = null; quietOn = null; clickedOn = null;
    if (by === 'asked') revealDue = true;
    emit();
  };
  const move = (by: 1 | -1) => {
    inputSeen = true;
    acted = true;
    lost = null;
    offAsk = null;
    carried = null;
    placed = null;
    unshown = null;
    handed = null;
    clickedOn = null;
    lastBy = by;
    const from = fromStart(by);
    if (from) { current = from.id; how = 'asked'; emit(); return; }
    const list = ordered();
    if (list.length === 0) return;
    const at = list.findIndex((i) => i.id === current);
    // A scope that is one stop of a bigger cycle (the Ask pane beside the page): Tab past its last stop leaves it.
    if (at >= 0 && ((by === 1 && at === list.length - 1) || (by === -1 && at === 0)) && edgeRef.current?.(by) === true) return;
    current = list[at < 0 ? (by === 1 ? 0 : list.length - 1) : (at + by + list.length) % list.length]!.id;
    how = 'asked';
    emit();
  };
  const moveRegion = (by: 1 | -1): boolean => {
    const stops = ordered().filter((i) => i.tabStop.current && !i.disabled.current);
    const regions = [...new Set(stops.map((i) => i.region))];
    if (regions.length < 2) return false;
    inputSeen = true;
    acted = true;
    lost = null;
    placed = null;
    handed = null;
    clickedOn = null;
    lastBy = 1;
    // Nothing focused: F6 enters the last region (in the shell the page, as the web's skip link), Shift-F6 the first.
    const at = current === null ? (by === 1 ? regions.length - 2 : 1) : regions.indexOf(items.get(current)?.region ?? NO_REGION);
    const to = regions[(at + by + regions.length) % regions.length]!;
    start = null;
    current = stops.find((i) => i.region === to)!.id;
    how = 'asked';
    emit();
    return true;
  };
  /** focusFrom's node, applied after the next frame (the scroll that brought it into view laid out). */
  let pendingFrom: NodeLike | null = null;
  /** The web's sequential-focus starting point: set by focusFrom (focus dropped), used by the next Tab / Shift-Tab while
   *  nothing took the focus since, in the region the dropped focus was in (a page link keeps Tab in the page). `at`
   *  instead of a node: the place where the focused thing was drawn when it was removed (a browser keeps the starting
   *  point where a removed focused element was, so Tab goes on from there, not from the top of the document). */
  let start: { node: NodeLike; region: number | undefined; self?: number } | { at: { x: number; y: number }; region: number | undefined; item?: number } | null = null;
  const applyFrom = (n: NodeLike): void => {
    start = { node: n, region: current !== null ? items.get(current)?.region : undefined };
    if (current !== null) { current = null; how = 'asked'; emit(); }
  };
  /** Tab from the starting point: the first stop inside it or after it; Shift-Tab: the last one before it. */
  const fromStart = (by: 1 | -1): Item | undefined => {
    const s0 = start;
    start = null;
    if (!s0 || current !== null) return undefined;
    const stops = ordered().filter((i) => i.tabStop.current);
    if ('at' in s0) {
      // Before a stop that is still there (standBefore): Tab goes to it wherever the layout put it since, Shift-Tab to the one before.
      const was = s0.item === undefined ? -1 : stops.findIndex((i) => i.id === s0.item);
      if (was >= 0) return stops[by === 1 ? was : was - 1];
      // A removed focused thing: the first stop of its region at or after its place, Shift-Tab the last one before it.
      const own = stops.filter((i) => i.region === s0.region);
      const list = own.length > 0 ? own : stops;
      const at = s0.at;
      const after = (i: Item): boolean => i.node.current!.y > at.y || (i.node.current!.y === at.y && i.node.current!.x >= at.x);
      return by === 1 ? list.find(after) : list.filter((i) => !after(i)).pop();
    }
    if ((s0.node as { isDestroyed?: boolean }).isDestroyed) return undefined;
    const n = s0.node;
    if (s0.self !== undefined) {
      // A control that turned disabled (dropDisabled) keeps its place in the Tab order: Tab goes to the first stop after
      // that place and Shift-Tab to the last one before it, by the order Tab itself uses (region, then where it is
      // drawn), wrapping as Tab does, as if the control still had the focus. Never to the control itself: on again before
      // the Tab, the browser's search starts after it. Only stop on the screen: nothing here (move's own order decides).
      const self = s0.self;
      const r = s0.region ?? NO_REGION;
      const list = stops.filter((i) => i.id !== self);
      if (list.length === 0) return undefined;
      const place = (i: Item): number => (i.region === r ? 0 : i.region < r ? -1 : 1) || (i.node.current!.y - n.y) || (i.node.current!.x - n.x) || (i.id - self);
      return by === 1 ? (list.find((i) => place(i) > 0) ?? list[0]) : (list.filter((i) => place(i) < 0).pop() ?? list[list.length - 1]);
    }
    const inside = (x0: unknown): boolean => { for (let x = x0 as NodeLike | null; x; x = x.parent ?? null) if (x === n) return true; return false; };
    // The region: the dropped focus's, else the one holding the target's own stops (a deep link with nothing focused).
    const region = s0.region ?? stops.find((i) => inside(i.node.current))?.region;
    const own = region === undefined ? stops : stops.filter((i) => i.region === region);
    const list = own.length > 0 ? own : stops;
    const after = (i: Item): boolean => inside(i.node.current) || i.node.current!.y > n.y || (i.node.current!.y === n.y && i.node.current!.x >= n.x);
    return by === 1 ? (list.find((i) => inside(i.node.current)) ?? list.find(after)) : list.filter((i) => !after(i)).pop();
  };

  return {
    register(item) {
      items.set(item.id, item);
      return () => {
        const at = lastAt.get(item.id);
        items.delete(item.id);
        lastAt.delete(item.id);
        // Unmounted while focused: nothing has the focus (as the web's activeElement falls back to the body), so the
        // next autoFocus or a layer's restore takes it. Only a thing that is HIDDEN in place hands it on (sweep). The
        // next Tab starts where it was drawn, in its region (the web's starting point): a row removed by its own confirm
        // or a band that resolved sent Tab to the first stop of the screen, the sidebar.
        if (current === item.id) {
          current = null;
          start = at ? { at, region: item.region } : null;
          // Handed on at the next frame (sweep) unless something takes it first (an autoFocus mounted in its place).
          lost = { at, region: item.region, how };
          emit();
        }
      };
    },
    focus(id, by = 'asked', quiet = false) {
      lastBy = 0;
      clickedOn = null;
      // A disabled thing (or one gone) never takes the focus, by Tab, click or focus().
      // Nor one under a hidden ancestor (known before layout only by `visible: false`; the sweep catches collapsed
      // sizes). One that draws no box yet (a table still loading) may take it: it shows the focus once drawn.
      if (id !== null) {
        const it = items.get(id);
        // Asked for while off (an approval card's Deny during its arming moment): kept, and given when it turns on, unless
        // the person moved the focus meanwhile (enabled below).
        if (it && it.disabled.current && !hidden(it, false)) { offAsk = { id, how: by }; return; }
        if (!it || it.disabled.current || hidden(it, false)) return;
        start = null; lost = null; offAsk = null;
      }
      if (current !== id) {
        current = id; how = by; waited = 0; placed = null; handed = null;
        quietOn = quiet && id !== null ? id : null;
        if (quietOn !== null) { revealDue = false; retell('off'); }
        else { if (by === 'asked') revealDue = true; emit(); }
      }
      // Asked again for the thing that already has it, while this root is inactive (a click on the page's focused row
      // under an entered pane): nothing moves, but the person asked for this root, and its watchers hear it.
      else if (!on && by === 'asked' && id !== null) { how = by; reasks++; emit(); }
    },
    reasks: () => reasks,
    how: () => how,
    focused: () => current,
    active: () => on,
    setActive(v) {
      if (on === v) return;
      on = v;
      if (v) this.keysBack();
      const n = v && current !== null ? items.get(current)?.node.current : null;
      const box = n ? scrollOf(n) : null;
      uncovered = n && current !== null ? { id: current, off: offIn(n, box), box, top: box?.scrollTop ?? 0, at: ARRIVAL.now() } : null;
      emit();
      if (v && enabledLater !== null) { const e = enabledLater; enabledLater = null; this.enabled(e); }
    },
    // Maybe in the middle of a word typed in the layer or the Ask pane. The page's scope hears it from setActive; a layer and
    // the pane stay active under a layer over them, and hear it from Overlay.ts (useKeysBack).
    // The lock screen asks too, when it opens and when it closes.
    keysBack() {
      // Asked for while it was off: it must not get the focus when it turns on.
      if (onlyByPerson(offAsk?.id ?? null)) offAsk = null;
      if (onlyByPerson(enabledLater)) enabledLater = null;
      if (onlyByPerson(current)) standBefore(current!);
    },
    leaveField() { if (!this.inField()) return false; standBefore(current!); return true; },
    // A field that is off takes no typing: it is not "in a field" (the shell's shortcuts work, nothing reads as typing).
    inField: () => { const it = current === null ? undefined : items.get(current); return it?.editor === true && it.disabled.current !== true; },
    inDrawnField() { return this.inField() && typeof (items.get(current!)?.node.current as { insertText?: unknown } | null)?.insertText !== 'function'; },
    moveFocus: (by) => move(by),
    moveRegion,
    focusFirst(within, by = 'asked') {
      const stops = stopsIn(within).filter((i) => !onlyByPerson(i.id));
      // Nobody asked for this stop (a window opening): an info mark or a pane's handle takes it only when nothing else is
      // there. New computer opened with "About Name" over its own Name field.
      const first = (by === 'auto' ? stops.find((i) => !i.handle) : undefined) ?? stops[0];
      if (!first) return false;
      take(first.id, by);
      return true;
    },
    tabInto(within) {
      const first = within ? stopsIn(within)[0] : undefined;
      if (!first) return false;
      inputSeen = true;
      acted = true;
      carried = null;
      lastBy = 1;
      take(first.id, 'asked');
      return true;
    },
    focusDomId(domId, by = 'asked') {
      let it: Item | undefined;
      for (const i of items.values()) if (i.domId?.current === domId && !i.disabled.current && !hidden(i, false)) { it = i; break; }
      if (!it || onlyByPerson(it.id)) return false;
      take(it.id, by);
      return true;
    },
    ask(id, quiet) { if (!onlyByPerson(id)) this.focus(id, 'asked', quiet); },
    restore(id) { if (onlyByPerson(id)) standBefore(id); else this.focus(id); },
    focusFrom(node) { pendingFrom = node as unknown as NodeLike; },
    dropDisabled(id) {
      // Inert focus: a control that turns off under the focus KEEPS it (drawn focused, takes no key, no press), so the
      // person sees where they are and Tab goes on from there; it acts again once it is on (a switch whose change is
      // held, a Send while it sends). The focus never goes to nothing, where every typed key would run a page shortcut.
      if (current !== id) return;
      retell('off');
    },
    sweep() {
      const next0 = new Set<number>();
      for (const i of items.values()) if (i.node.current && hiddenAt(i.node.current as unknown as NodeLike, true)) next0.add(i.id);
      collapsed = next0;
      for (const i of items.values()) {
        const n = i.node.current;
        if (n && !hidden(i)) lastAt.set(i.id, { x: n.x, y: n.y });
      }
      if (pendingFrom) { const n = pendingFrom; pendingFrom = null; if (!(n as { isDestroyed?: boolean }).isDestroyed) applyFrom(n); lost = null; }
      // A focus the person put somewhere and that was removed: handed to the nearest shown stop of its region at or
      // after its place (Confirm swapped for Done, a wizard step swapped for the next), never dropped to nothing.
      // Not while another scope has the keys (the Ask pane beside the page, a layer over it): the hand-off waits for this
      // scope to be active again, so a page that redraws behind the pane never takes the keyboard from it.
      if (current === null && lost && !on) return;
      if (current === null && lost) {
        const l = lost;
        lost = null;
        if (l.how === 'asked' && acted) {
          const next = successor(l.at, l.region);
          // Shown already: nothing scrolls for it (a page that just scrolled to its own error note is left there).
          if (next !== null) {
            const shown = shownItem(items.get(next)!);
            current = next; how = 'asked'; start = null; revealDue = !shown; waited = 0; handed = next; place(next);
            // On screen: told as a focus that scrolls nothing. Else told now and again once it has its place.
            if (shown) retell('off'); else emit();
            return;
          }
        }
      }
      if (current === null) return;
      const it = items.get(current);
      if (!it) return;
      if (!hidden(it)) {
        waited = 0;
        if (unshown) {
          const u = unshown;
          unshown = null;
          if (u.id === current && how === 'auto' && !shownItem(it)) { u.cb(); return; }
        }
        // The person typed into it: a caret that is out of view now is brought back (a browser does the same). `asked`:
        // the person's own focus from now on, which the scrolls follow.
        if (typedOn !== null) {
          const mine = typedOn === current;
          typedOn = null;
          if (mine && !caretShown(it)) { revealDue = true; how = 'asked'; toCaret = true; }
        }
        // Focused before its layout (a reveal): the scrolls are told again once it has its place.
        // Not under a layer: a scope that is not the active one tells its scrolls when it is active again (setActive),
        // and a page moved under an open menu is a page the person did not move.
        if (revealDue) { revealDue = false; try { if (on) retell('laid'); } finally { toCaret = false; } return; }
        // Given back by a closing layer and moved since by the layout: the scrolls follow it (once per move).
        if (uncovered !== null) {
          const u = uncovered;
          if (u.id !== current || ARRIVAL.now() - u.at > GIVEN_BACK_MS || (u.box !== null && u.box.scrollTop !== u.top)) uncovered = null;
          else {
            const off = offIn(it.node.current!, u.box);
            if (off !== u.off) { u.off = off; if (on && how === 'asked') retell('laid'); if (u.box) u.top = u.box.scrollTop; }
          }
        }
        return;
      }
      // An auto focus nobody asked for (a list's first row under a detail that replaced it), or one never drawn where a
      // person could see it, is dropped, as the web's autoFocus on a display:none element focuses nothing. Handing it on
      // put the focus in the top bar or the sidebar, and which one depended on frame timing.
      const at = lastAt.get(current);
      // Never drawn yet: a content laid out in two steps (a scroll measuring its content) has no size on its first frame.
      // It is given three frames before it is judged hidden (the approval card's Deny lost its arrival focus here).
      if (!at && !it.node.current?.isDestroyed && waited < 3 && !hiddenAt(it.node.current as unknown as NodeLike, false)) { waited++; return; }
      waited = 0;
      if (how === 'auto' || !at) { current = null; emit(); return; }
      // Hidden in place while another scope has the keys: handed on once this scope is active again.
      if (!on) return;
      const next = survivor(at, current);
      // Nothing takes it (a card waits for an answer there): Tab goes on from its place, as after a removed thing.
      if (next === null) start = { at, region: it.region };
      if (next !== current) { current = next; emit(); }
    },
    nodeOf: (id) => items.get(id)?.node.current ?? null,
    autoFocus(id, explicit) {
      if (onlyByPerson(id)) return;
      const cur = current === null ? undefined : items.get(current);
      // Free: nothing focused, or an inert (disabled) thing holds it.
      const free = current === null || cur?.disabled.current === true;
      // A reveal after the person acted (Show swapped for Hide, a password row opened): an explicit autoFocus takes the
      // focus as React's does on the web, except from a text field the person is typing in.
      const steal = explicit && inputSeen && !(cur?.editor === true && cur.disabled.current !== true);
      if (!free && !steal) return;
      // Not the active scope (the Ask pane has the keys): never a move told as the person's. It only fills a free focus.
      if (!on) { if (free) this.focus(id, 'auto'); return; }
      // It inherits how the focus it replaces was put there: a person's focus is followed into view, an opening's is not.
      const by: 'auto' | 'asked' = ((acted && lost?.how === 'asked') || cur !== undefined || (explicit && inputSeen)) ? 'asked' : 'auto';
      this.focus(id, by);
      // Revealed under the person's press (not a page's or layer's opening): that press must not also press it.
      if (inputSeen && current === id) place(id);
    },
    input() { uncovered = null; carried = null; enabledLater = null; inputSeen = true; acted = true; offAsk = null; placed = null; unshown = null; handed = null; guardRef.current?.clear(); },
    lastMove: () => lastBy,
    click(id) { this.input(); this.focus(id); if (current === id) clickedOn = id; },
    clicked: () => clickedOn !== null && clickedOn === current,
    enabled(id) {
      if (offAsk?.id !== id) return;
      if (onlyByPerson(id)) { offAsk = null; return; }
      // Not the active scope: the ask waits for it (setActive), so the page never takes the keys from the Ask pane.
      if (!on) { enabledLater = id; return; }
      const ask = offAsk;
      offAsk = null;
      const cur = current === null ? undefined : items.get(current);
      // Also over an opening focus nobody can see (a layer's first stop below the fold, while its resting control was
      // still off): the control asked for takes it once it is on.
      if (current === null || cur?.disabled.current === true || (how === 'auto' && cur !== undefined && !shownItem(cur))) { this.focus(id, ask.how); if (current === id) place(id); }
    },
    // Told after the next frame (sweep), when the moved cursor is laid out: a scroll told now would read the old rows.
    // A cursor the person moved (a key in a list that took the focus on its own at opening) is the person's focus from
    // then on: the scroll follows it, as after a Tab.
    reveal(id) { if (current === id) { revealDue = true; if (acted) how = 'asked'; } },
    rectOf: (id) => { const i = items.get(id); return (toCaret && i ? tallCaret(i) : null) ?? i?.rect?.current?.() ?? null; },
    focusFirstShown(within, by = 'asked') {
      const inside = (n: unknown): boolean => { for (let x = n as { parent?: unknown } | null; x; x = (x.parent as { parent?: unknown } | null | undefined) ?? null) if (x === (within as unknown)) return true; return false; };
      // The first stop in reading order, and only when it is on screen: a later stop that happens to be shown (a footer's
      // Cancel under a body whose first field is below the fold) would put Tab past the whole body.
      const first = ordered().filter((i) => i.tabStop.current && !i.disabled.current && !onlyByPerson(i.id) && (!within || inside(i.node.current)))[0];
      if (!first || !shownItem(first)) return false;
      take(first.id, by);
      return true;
    },
    // A new page: nothing the person did on the old one counts here. Its autoFocus is an opening again (it fills an
    // empty focus, takes none and scrolls nothing), and no pending ask, reveal, hand-off or Tab starting point crosses over.
    carry(key) { carried = key === null ? null : { key, at: performance.now() }; },
    takeCarry(key) { if (!on) return null; const c = carried; if (c === null || c.key !== key) return null; carried = null; return c.at; },
    forget() { lastBy = 0; clickedOn = null; uncovered = null; enabledLater = null; lost = null; start = null; pendingFrom = null; acted = false; inputSeen = false; offAsk = null; unshown = null; revealDue = false; typedOn = null; placed = null; handed = null; },
    retelling: () => retold,
    handed: () => current !== null && handed === current,
    unfollow() { revealDue = false; },
    arrived(ms) { place(current, ms); },
    giveBack(id, within) {
      const back = [id, lastField].find((x) => { const i = x === null ? undefined : items.get(x); return i !== undefined && !i.disabled.current && !hidden(i, false); });
      if (back !== undefined && back !== null) this.restore(back);
      else {
        // As successor: where a guarded action stands, nothing takes the keyboard by itself. Nor later: a focus still to be
        // handed on (sweep), or kept for a control that is off (enabled), is forgotten.
        const first = within && !guardedIn(within) ? stopsIn(within)[0] : undefined;
        if (first) take(first.id, 'asked');
        else { lost = null; offAsk = null; this.focus(null); }
      }
      place(current);
    },
    heldBack,
    onceUnshown(cb) { unshown = current === null ? null : { id: current, cb }; },
    probe() { const it = current === null ? undefined : items.get(current); return { focused: current, how, node: it?.node.current ?? null, editor: it?.editor === true, region: it?.region ?? NO_REGION, disabled: it?.disabled.current === true }; },
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
    addKeys(h) { keys.push(h); return () => { const i = keys.indexOf(h); if (i >= 0) keys.splice(i, 1); }; },
    dispatch(k) {
      // Only the last key counts: a letter and a PageDown that arrive in one read scroll, and are not pulled back.
      typedOn = null;
      // Any key is the person acting: a focus given back is no longer followed (PageDown is theirs to keep).
      uncovered = null;
      const guard = guardRef.current;
      if (k.name === 'tab') { guard?.clear(); move(k.shift ? -1 : 1); k.preventDefault?.(); return; }
      if (k.name === 'f6' && !k.ctrl && !k.meta && moveRegion(k.shift ? -1 : 1)) { guard?.clear(); k.preventDefault?.(); return; }
      inputSeen = true;
      acted = true;
      offAsk = null;
      handed = null;
      // A strip's carry is for the layout its own pick draws: any later key of the person's ends it.
      carried = null;
      const item = current === null ? undefined : items.get(current);
      // The arrival guard: Enter and Space on a control the Hub just focused are ignored (in a text field only Enter:
      // a space there is text), and a held key keeps being ignored until it is let go.
      if (placed) {
        if (heldBack(k)) { k.preventDefault?.(); return; }
        placed = null;
      }
      // An inert (disabled) focused thing takes no key; the shortcuts still run.
      if (item?.disabled.current) { /* inert: no key of its own */ }
      // An item decides itself (a field returns true AND lets its engine editor act); a taken shortcut is
      // preventDefault'ed so an engine field still holding engine focus never also edits or submits.
      else if (item && item.onKey.current?.(k) === true) {
        // The first key of a control focused without a scroll brings it into view.
        if (quietOn === item.id) { quietOn = null; revealDue = true; how = 'asked'; }
        // Typed into a field: its caret is looked for after the frame this key draws (sweep). Always a frame: a key that
        // changes nothing must not leave the question open for a later one, which a turn of the wheel draws.
        if (item.editor) { guard?.clear(); typedOn = item.id; item.node.current?.requestRender(); }
        return;
      }
      // Typing into nothing: held back from every shortcut (q, the g jumps, a page's letters) while the guard is up.
      if (guard?.block(k)) { k.preventDefault?.(); return; }
      for (let i = keys.length - 1; i >= 0; i--) if (keys[i]!.current(k) === true) { k.preventDefault?.(); return; }
      guard?.declined(k);
    },
  };
}

const Ctx = createContext<FocusStore | null>(null);
/** Every mounted FocusRoot with the screen it is drawn on and the key source it listens to. */
const liveScopes = new Set<{ store: FocusStore; screen: unknown; source: unknown }>();
/** True when a scope that takes keys now, on the same screen, has a text field focused. */
const fieldInUse = (screen: unknown): boolean => [...liveScopes].some((e) => e.screen === screen && e.store.active() && e.store.inField());
/** Test probe: each mounted scope, its key source, whether it is active, and what it has focused. */
export function focusScopes(): { source: unknown; active: boolean; focused: number | null; how: 'auto' | 'asked'; node: BoxRenderable | null; editor: boolean; region: number; disabled: boolean }[] {
  return [...liveScopes].map((e) => ({ source: e.source, active: e.store.active(), ...e.store.probe() }));
}
/** Told when the focus of any scope may have moved, a scope came or went, or a field turned on or off under the focus. */
const anyFocus = new Set<() => void>();
const tellAnyFocus = (): void => { for (const l of [...anyFocus]) l(); };
/** Calls `cb` on every such change; returns the function that stops it. */
export function onAnyFocus(cb: () => void): () => void {
  anyFocus.add(cb);
  return () => { anyFocus.delete(cb); };
}
/** True when a text field drawn here with no engine editor of its own (a masked field, a read-only one) has the focus in
 *  the active scope that listens to this key source: the engine's focus says nothing about it. For any other field the
 *  engine's focus is the answer: one that lost it takes no keys, whatever the scope still holds. */
export function editorFocusedIn(source: unknown): boolean {
  for (const e of liveScopes) if (e.source === source && e.store.active() && e.store.inDrawnField()) return true;
  return false;
}
const RegionCtx = createContext<number>(NO_REGION);
let nextId = 1;

/**
 * A Tab region of the scope around it: Tab goes through the regions in `order` (lowest first) and by drawn position
 * only inside one; F6 jumps between them. Draws nothing and lays nothing out. The shell marks the sidebar, the top bar
 * and the page in the web's DOM order (shell/AppShell.tsx). A FocusRoot inside starts with no region.
 */
export function FocusRegion({ order, children }: { order: number; children?: ReactNode }): ReactElement {
  return createElement(RegionCtx.Provider, { value: order }, children);
}

const NoTabStopsCtx = createContext(false);

/**
 * While `on`, nothing inside is a Tab stop (each control as with `tabStop={false}`): a click still reaches it. For a
 * note that shows only while something else has the focus (InfoTip's glance): a Tab onto the link in it took the focus
 * off that thing, so the note closed under the Tab and the focus was handed back up the page, round and round. Draws
 * nothing and lays nothing out. A FocusRoot inside starts with it off (a pinned note's own scope).
 */
export function NoTabStops({ on = true, children }: { on?: boolean; children?: ReactNode }): ReactElement {
  return createElement(NoTabStopsCtx.Provider, { value: on }, children);
}

function Keys({ store }: { store: FocusStore }): null {
  useKeyboard((k) => { if (store.active()) store.dispatch(k); });
  // After every frame, when layout is final: the hidden-ancestor guard (sweep).
  const renderer = useRenderer();
  useEffect(() => {
    const fn = (): void => store.sweep();
    renderer.addPostProcessFn(fn);
    return () => renderer.removePostProcessFn(fn);
  }, [renderer, store]);
  return null;
}

/**
 * The focus scope. `active={false}`: this root takes no key at all (Tab, the focused thing's keys, its shortcuts), as a
 * page under an open modal; its focused thing stays focused for when it is active again (capture/restore for free).
 */
export function FocusRoot({ children, active = true, guard, onEdge }: { children?: ReactNode; active?: boolean; /** The typing guard (the app's page scope only). */ guard?: KeyGuard; /** Tab past the last (1) or first (-1) stop: true when the scope's owner moved the focus out (no wrap). */ onEdge?: (by: 1 | -1) => boolean }): ReactElement {
  const guardRef = useRef<KeyGuard | undefined>(guard);
  guardRef.current = guard;
  const edgeRef = useRef(onEdge);
  edgeRef.current = onEdge;
  const store = useMemo(() => createFocusStore(guardRef, edgeRef), []);
  const app = useAppContext();
  useEffect(() => {
    const e = { store, screen: app.renderer as unknown, source: app.keyHandler as unknown };
    liveScopes.add(e);
    const off = store.subscribe(tellAnyFocus);
    // An autoFocus inside ran before this effect (children first).
    tellAnyFocus();
    return () => { off(); liveScopes.delete(e); tellAnyFocus(); };
  }, [store, app.renderer, app.keyHandler]);
  // Before paint, so a frame never shows the page's focus mark under a layer that just opened.
  useLayoutEffect(() => store.setActive(active), [store, active]);
  return createElement(Ctx.Provider, { value: store }, createElement(RegionCtx.Provider, { value: NO_REGION }, createElement(Keys, { store }), createElement(ClipboardHost), createElement(NoTabStopsCtx.Provider, { value: false }, children)));
}

export interface Focusable {
  focused: boolean;
  /** Give this to the Box that draws the thing (its place decides the Tab order). */
  ref: RefObject<BoxRenderable | null>;
  /** `quiet`: without scrolling to it (the web's `preventScroll`); its first key brings it into view. */
  focus(o?: { quiet?: boolean }): void;
  /** Gives the focus up when this thing has it (nothing has it afterwards). */
  blur(): void;
  /** The focus moved inside this thing (a list cursor): scrolls bring its FocusRect into view again. */
  reveal?(): void;
  /** A click on it: the person acted (focus, and the scope counts it as input). */
  pointer?(): void;
}

/** Registers a focus target for the mounted control. */
export function useFocusable(o: { onKey?: KeyHandler; disabled?: boolean; /** true: a page's own list (fills an empty focus at opening only); 'explicit': a control's autoFocus prop (also a reveal after the person acted). */ auto?: boolean | 'explicit'; tabStop?: boolean; /** A text editor (inField). */ editor?: boolean; /** The web element's id, for FocusControl.focusDomId. */ domId?: string; /** The rows inside the node that hold the focus (a list's cursor row). */ rect?: () => FocusRect | null; /** A handle (a pane's resize rule): never given a focus the store hands on from a removed control. */ handle?: boolean; /** A guarded action: never given a handed-on focus, and none is handed on in its region while it is on screen. */ guarded?: boolean } = {}): Focusable {
  const store = useContext(Ctx);
  const region = useContext(RegionCtx);
  const id = useRef(0);
  if (id.current === 0) id.current = nextId++;
  const node = useRef<BoxRenderable | null>(null);
  const onKey = useRef(o.onKey);
  onKey.current = o.onKey;
  const disabled = useRef(o.disabled === true);
  disabled.current = o.disabled === true;
  const parked = useContext(NoTabStopsCtx);
  const tabStop = useRef(o.tabStop !== false && !parked);
  tabStop.current = o.tabStop !== false && !parked;
  const domId = useRef(o.domId);
  domId.current = o.domId;
  const rect = useRef(o.rect);
  rect.current = o.rect;
  useEffect(() => {
    if (!store) return;
    const off = store.register({ id: id.current, node, onKey, disabled, tabStop, domId, region, rect, ...(o.editor ? { editor: true } : {}), ...(o.handle ? { handle: true } : {}), ...(o.guarded ? { guarded: true } : {}) });
    if (o.auto) store.autoFocus(id.current, o.auto === 'explicit');
    return off;
  }, [store, o.auto, region]);
  // Becoming disabled while focused gives the focus up (an inert control never keeps editing or pressing); the next Tab
  // goes on from where it is (a Send that turns off after its send: Tab reaches the control after it, not the top bar).
  useEffect(() => {
    if (!store) return;
    if (o.disabled === true) { if (store.focused() === id.current) store.dropDisabled(id.current); }
    else {
      store.enabled(id.current);
      // A field that turns on under the focus takes typing again: nothing moved, so the store tells nobody.
      if (o.editor && store.focused() === id.current) tellAnyFocus();
    }
  }, [store, o.disabled, o.editor]);
  const focused = useSyncExternalStore(
    store ? store.subscribe : noSub,
    // Drawn focused only while its root is active: under a menu or dialog the page shows no focus (it comes back).
    () => (store ? store.active() && store.focused() === id.current : false),
  );
  return { focused, ref: node, focus: (o?: { quiet?: boolean }) => store?.ask(id.current, (o as { quiet?: unknown } | undefined)?.quiet === true), blur: () => { if (store?.focused() === id.current) store.focus(null); }, reveal: () => store?.reveal(id.current), pointer: () => store?.click(id.current) };
}
const noSub = () => () => {};

/** Shortcuts: called for a key the focused thing did not take. Return true to stop it there. */
export function useKeys(handler: KeyHandler): void {
  const store = useContext(Ctx);
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => store?.addKeys(ref), [store]);
}

/** Calls `cb` when `focused` flips (not on the first render while unfocused). */
export function useFocusChange(focused: boolean, cb: ((focused: boolean) => void) | undefined): void {
  const was = useRef(false);
  const live = useRef(cb);
  live.current = cb;
  useEffect(() => {
    if (focused === was.current) return;
    was.current = focused;
    live.current?.(focused);
  }, [focused]);
}

/** An opaque name of a focusable thing, for giving the focus back later. */
export type FocusId = number;

/**
 * Read and give back the focus: `current()` before opening something (a detail pane, a dialog), `restore(id)` after it
 * closes, as the web's focus restore does. restore does nothing when that thing is gone or disabled. A choice that allows
 * (a guarded action) is never given it back: nothing has the focus then, and the next Tab goes to it.
 */
export interface FocusControl {
  current(): FocusId | null;
  restore(id: FocusId | null): void;
  /** One Tab (1) or Shift-Tab (-1) step in this scope. */
  moveFocus(by: 1 | -1): void;
  /** F6 (1) or Shift-F6 (-1): the first tab stop of the next or previous FocusRegion; false with fewer than two. */
  moveRegion(by: 1 | -1): boolean;
  /** Focus the first tab stop in reading order, inside `within` when given (the web's focusInto); false when none.
   *  `how` 'auto' never scrolls a following Scroll (a layer's initial focus). */
  focusFirst(within?: BoxRenderable | null, how?: 'auto' | 'asked'): boolean;
  /** For a Tab of the person's only: to the first stop inside `within`, a guarded action too (store.tabInto). */
  tabInto(within: BoxRenderable | null): boolean;
  /** Focus the control that carries this DOM id (the web's `document.getElementById(id)?.focus()` for a kit control
   *  that passes its `id` on); false when no enabled, shown control has it. Two mounted controls with one id: the
   *  first registered takes it. A control registers after its commit: ask again a tick later for one just mounted. */
  focusDomId(domId: string, how?: 'auto' | 'asked'): boolean;
  /** After a #hash navigation to a target that takes no focus: the next Tab starts from `box` (store.focusFrom). */
  focusFrom(box: BoxRenderable): void;
  /** True when the focused thing is drawn inside `box` (any descendant renderable). */
  containsFocus(box: BoxRenderable | null): boolean;
  /** Nothing focused afterwards (the web's activeElement.blur()). */
  blur(): void;
  /** True when the focused thing is a text editor (a field, the compose box). */
  inField(): boolean;
  /** True when the person is in a text field anywhere on this screen: in this scope, or in another one that takes the keys
   *  now (a page's field while the Ask pane beside it stands open). What only arrives leaves the focus there. */
  fieldInUse(): boolean;
  /** A layer opened over this scope or the last one closed, or the lock screen opened over it (Overlay.ts, Prompts.tsx): the
   *  focus stays, but not on a guarded action. */
  keysBack(): void;
  /** For an Esc that closes what a text field stands in: the first Esc only leaves the field (true), the next one closes. */
  leaveField(): boolean;
  /** As focusFirst, but only a stop with a cell on screen; false when none is shown. */
  focusFirstShown(within?: BoxRenderable | null, how?: 'auto' | 'asked'): boolean;
  /** A route change: a focus lost with the old page is not handed on into the new one. */
  forget(): void;
  /** A tab strip picked a view drawn by another layout: the strip drawn next with the same tabs, in this scope, takes the
   *  focus (Tabs.term.tsx). `null` drops it. Ended by forget() (a new page). */
  carry(key: string | null): void;
  /** The carry for `key`, taken once: when it was set (performance.now()), or null. */
  takeCarry(key: string): number | null;
  /** How the focus last moved in this scope: 1 Tab or F6, -1 Shift-Tab, 0 anything else (a click, focus()). */
  lastMove(): 1 | -1 | 0;
  /** True while the focus is where the person's click put it (nothing moved it since). */
  clicked(): boolean;
  /** False while something else has the keys: a layer over this scope, or the Ask pane beside the page. */
  active(): boolean;
  /** True while the focus is on a control the scope gave it to after the focused one was removed, and the person has
   *  done nothing since (a control that shows a note when focused keeps it closed for this arrival). */
  handed(): boolean;
  /** The page was scrolled somewhere else on purpose since the focus last moved (a press that jumps to a section): the
   *  scrolls do not follow that focus again when it is laid out. The next move of the focus is followed as always. */
  unfollow(): void;
  /** The Hub put the focus where it is now (not the person): Enter and Space are held back from it for a moment (`ms`: for so long). */
  arrived(ms?: number): void;
  /** Gives the focus back to `id` (from `current()`); when that is gone, to the text field used last, else to the first
   *  stop inside `within`, else to nothing. For something that took the focus for a question and is answered: never the
   *  button that happens to stand there next. Enter and Space are held back a moment, as after `arrived()`. */
  giveBack(id: FocusId | null, within: BoxRenderable | null): void;
  /** True when the arrival guard holds this key back (asked by something that sees keys before the scope does). */
  heldBack(k: Key): boolean;
  /** Once, after the focused thing is laid out: `cb` runs when it was focused without being asked for and has no cell on
   *  screen (a layer's first stop below the fold). Dropped when the focus moves first. */
  onceUnshown(cb: () => void): void;
}
/** Exposes actions for moving terminal focus. */
export function useFocusControl(): FocusControl {
  const store = useContext(Ctx);
  const { renderer } = useAppContext();
  return useMemo(() => ({
    current: () => store?.focused() ?? null,
    restore: (id: FocusId | null) => { if (store && id !== null && store.nodeOf(id)) store.restore(id); },
    moveFocus: (by: 1 | -1) => store?.moveFocus(by),
    moveRegion: (by: 1 | -1) => store?.moveRegion(by) ?? false,
    focusFirst: (within?: BoxRenderable | null, how?: 'auto' | 'asked') => store?.focusFirst(within, how) ?? false,
    tabInto: (within: BoxRenderable | null) => store?.tabInto(within) ?? false,
    focusDomId: (domId: string, how?: 'auto' | 'asked') => store?.focusDomId(domId, how) ?? false,
    focusFrom: (box: BoxRenderable) => store?.focusFrom(box),
    containsFocus: (box: BoxRenderable | null) => containsFocusIn(store, box),
    blur: () => store?.focus(null),
    inField: () => store?.inField() ?? false,
    // This scope asked by itself too: in the commit that mounts it, it is not among the live scopes yet.
    fieldInUse: () => store?.inField() === true || fieldInUse(renderer),
    keysBack: () => store?.keysBack(),
    leaveField: () => store?.leaveField() ?? false,
    focusFirstShown: (within?: BoxRenderable | null, how?: 'auto' | 'asked') => store?.focusFirstShown(within, how) ?? false,
    forget: () => store?.forget(),
    carry: (key: string | null) => store?.carry(key),
    takeCarry: (key: string) => store?.takeCarry(key) ?? null,
    lastMove: () => store?.lastMove() ?? 0,
    clicked: () => store?.clicked() ?? false,
    active: () => store?.active() ?? true,
    handed: () => store?.handed() ?? false,
    unfollow: () => store?.unfollow(),
    arrived: (ms?: number) => store?.arrived(ms),
    giveBack: (id: FocusId | null, within: BoxRenderable | null) => store?.giveBack(id, within),
    heldBack: (k: Key) => store?.heldBack(k) ?? false,
    onceUnshown: (cb: () => void) => store?.onceUnshown(cb),
  }), [store, renderer]);
}

function containsFocusIn(store: FocusStore | null, box: BoxRenderable | null): boolean {
  if (!store || !box) return false;
  const id = store.focused();
  for (let n = (id === null ? null : store.nodeOf(id)) as { parent?: unknown } | null; n; n = (n.parent as { parent?: unknown } | null | undefined) ?? null) if (n === (box as unknown)) return true;
  return false;
}

/** Calls `cb(inside)` when the focus enters or leaves the box (a move between two inside things does not fire). */
export function useFocusWithin(ref: RefObject<BoxRenderable | null>, cb: (inside: boolean) => void): void {
  const store = useContext(Ctx);
  const live = useRef(cb);
  live.current = cb;
  const was = useRef(false);
  useEffect(() => {
    if (!store) return;
    return store.subscribe(() => {
      const now = containsFocusIn(store, ref.current);
      if (now !== was.current) { was.current = now; live.current(now); }
    });
  }, [store, ref]);
}

/** Calls `cb` with the drawn node of whatever gets the focus (null when nothing has it), and how it got it. */
export function useFocusedNode(cb: (node: BoxRenderable | null, how: 'auto' | 'asked', reasks: number, rect: FocusRect | null, /** `'laid'`: told again about a focus that did not move and has its place (scrolls follow it). `'off'`: nothing follows (it turned off under the focus, or it was focused quietly). */ again: false | 'laid' | 'off') => void): void {
  const store = useContext(Ctx);
  const live = useRef(cb);
  live.current = cb;
  useEffect(() => {
    if (!store) return;
    return store.subscribe(() => { const id = store.focused(); live.current(id === null ? null : store.nodeOf(id), store.how(), store.reasks(), id === null ? null : store.rectOf(id), store.retelling()); });
  }, [store]);
}

/** True for the keys that press a button. */
export const isPressKey = (k: Key): boolean => k.name === 'return' || k.name === 'linefeed' || k.name === 'space';
