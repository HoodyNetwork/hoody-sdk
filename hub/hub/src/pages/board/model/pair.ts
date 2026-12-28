// The pair: a chat with working windows beside it. Pure functions, no React, no I/O. In memory only: nothing here is a Board, and
// nothing here writes one (Keep does, keepPair.ts, once, by the person's own press).
//
// Contract, in plain words:
//   - The chat always has its place, at the inline start; it is no window and can't be closed or replaced. Its width is the one the
//     person gave it (sizeChat), else the place's own (chatWidth): never the windows', so no press, close or undo moves it. Without
//     the person's own width it has at least its reading width.
//   - The line between the chat and the windows, and each line between two windows, can be moved (chatRange, bars, sizeSplit) as far as
//     every window on screen keeps MIN_TILE; back to what it would be by itself with sizeChat(p, null) and evenSplit.
//   - A window shows one address (`key`). Two windows never show the same one: a press on an address that is open brings its window to
//     the front and does nothing else (nothing loads again).
//   - A window is 'loose' until the person keeps it ('kept') or uses it ('used': they were in it, and so may have work there; in doubt it
//     is used). There is at most ONE loose window. A press on another address takes the loose window's place; with none, it takes the
//     free room (no window yet), else it splits the biggest window once. A used or kept window is never replaced or closed by a press.
//   - A path nobody looked at yet (`ask`) has its window at once; what it is there comes after (settle), in the same window. When a
//     window shows that very thing already, the asking one goes and that one comes to the front.
//   - A press that finds no room says why ('full': MAX_WINDOWS stand; 'room': half of any window would be under MIN_TILE) and changes
//     nothing: the caller offers a new tab, never another window's place.
//   - Undo takes back what the last press did, and nothing older (`last`): a window it opened goes, and the one it replaced is back; a
//     window it brought to the front gives the front back. A press that changed nothing is none. Once the window it opened is used,
//     kept or closed there is nothing to take back (it would take the person's work). `moved`: the press came from another place and
//     brought the chat here too, so Undo goes back there as well (pairStore.ts).
//   - place(): where everything stands in w x h px, from the inline start (the view mirrors it in a right-to-left page). 'side': the
//     chat and every window (`free`: the room beside the chat while there is none); 'stack': the chat and the front window, where the
//     others do not fit; 'one': one at a time (a phone). A window that is not shown keeps the box it would have, so its page is not
//     resized for nothing.
//   - `big`: one window alone in the whole place, by the person's press (enlarge); the chat to the front, a press in it or a second
//     press on that button makes it small again. The other windows keep their boxes, and nothing loads again.
//   - How wide the chat reads and how narrow it can be made is the chat's own (`size`): an AI chat's, or a Bot's page.
import { MAX_SLOTS, isPortTile, isProgramTile, portPageOf, type Tile } from './boards';
import { dividers, GAP, PAD, tileBoxes, type Box, type Divider } from './geom';
import { dragRatio, equalise, isSlot, MIN_TILE, nodeAt, rects, removeSlot, setRatio, slotNode, slots, splitSlot, type Node, type Path } from './tree';

export const CHAT = 'chat';
/** The windows beside the chat: together they are a Board's most tiles. */
export const MAX_WINDOWS = MAX_SLOTS - 1;
/** The chat's reading width in px: the longest line of a reply (kit --reading-measure, 54ch) and the space around it. */
export const CHAT_READ = 500;
/** The narrowest a person can make the chat. */
export const CHAT_LEAST = 360;
/** How wide a chat reads, and the narrowest a person can make it, in px. */
export interface ChatSize { readonly read: number; readonly least: number }
export const CHAT_SIZE: ChatSize = { read: CHAT_READ, least: CHAT_LEAST };
/** A Bot's page keeps the form it has beside its list (kit ListDetailPage: under 600 px it takes a phone's), its edge included. */
export const BOT_SIZE: ChatSize = { read: 608, least: 608 };
/** The narrowest place a first window gets beside the chat. */
export const WINDOW_BESIDE = 320;
/** The chat's part of a wide place. */
const CHAT_PART = 0.45;

export type WindowState = 'loose' | 'used' | 'kept';
/** What a press opens: the tile, its identity, and the address a new tab opens. `ask`: a path of the chat's computer nobody looked at
 *  yet; until settle() the tile only stands for it, and `href` leads to no more than the Files program. */
export interface PairTarget { readonly key: string; readonly tile: Tile; readonly href: string; readonly ask?: string; /** What was asked for, once it is settled: the same press finds this window again. */ readonly asked?: string }
export interface PairWindow extends PairTarget { readonly id: string; readonly state: WindowState }
/** What the last press did: the window it opened or (`opened` false) only brought to the front, the one whose place it took (null: it took
 *  free room, split or opened none), what had the front, and whether it brought the chat here from another place. */
interface Step { readonly id: string; readonly opened: boolean; readonly replaced: PairWindow | null; readonly front: string; readonly moved: boolean }
export interface Pair {
  /** The windows' split tree (model/tree.ts), its slots named by window id; null: no window. */
  readonly tree: Node | null;
  readonly wins: Readonly<Record<string, PairWindow>>;
  /** What has the front: CHAT or a window. */
  readonly front: string;
  /** What Undo takes back, or null. */
  readonly last: Step | null;
  /** Windows opened so far: ids are never given twice. */
  readonly n: number;
  /** The chat's width in px as the person set it; null: by itself. */
  readonly chatW: number | null;
  readonly size: ChatSize;
  /** The window shown alone in the whole place, or null. */
  readonly big: string | null;
}
export interface Area { readonly w: number; readonly h: number }

export const emptyPair: Pair = { tree: null, wins: {}, front: CHAT, last: null, n: 0, chatW: null, size: CHAT_SIZE, big: null };

/** The identity of an address: the computer, the program and its number, or the port and its whole page. */
export function keyOf(tile: Tile): string {
  if (isPortTile(tile)) return ['port', tile.project, tile.computer, tile.protocol, tile.port, portPageOf(tile)].join('|');
  if (isProgramTile(tile)) return ['program', tile.project, tile.computer, tile.program, tile.session, tile.view ?? '', JSON.stringify(Object.entries(tile.params ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)))].join('|');
  return JSON.stringify(tile);
}
export const target = (tile: Tile, href: string): PairTarget => ({ key: keyOf(tile), tile, href });
/** The target of a path nobody looked at yet, on the tile's computer. */
export const askTarget = (tile: Tile, href: string, ask: string): PairTarget => ({ key: `ask|${ask}`, tile, href, ask });

/** Window ids in reading order. */
export const order = (p: Pair): string[] => (p.tree ? slots(p.tree) : []);
const looseOf = (p: Pair): string | undefined => order(p).find((id) => p.wins[id]?.state === 'loose');

/** Whether a window has room beside the chat here; else one shows at a time. */
export const isSide = (a: Area, size: ChatSize = CHAT_SIZE): boolean => a.w >= size.read + WINDOW_BESIDE;
/** The chat's width beside windows, from the place's width alone. */
export const chatWidth = (w: number, size: ChatSize = CHAT_SIZE): number => Math.min(w - WINDOW_BESIDE, Math.max(size.read, Math.round(w * CHAT_PART)));
/** The chat's width here: the person's own as far as the place has it, else chatWidth. */
const chatIn = (p: Pick<Pair, 'chatW' | 'size'>, w: number): number => (p.chatW === null ? chatWidth(w, p.size) : Math.min(w - WINDOW_BESIDE, Math.max(p.size.least, p.chatW)));

export type Pressed =
  | { readonly k: 'front'; readonly pair: Pair; readonly id: string }
  | { readonly k: 'opened'; readonly pair: Pair; readonly id: string; readonly how: 'first' | 'replaced' | 'split' }
  | { readonly k: 'refused'; readonly why: 'full' | 'room' };

/** The windows' own area beside the chat. */
const windowArea = (p: Pick<Pair, 'chatW' | 'size'>, a: Area): Area => (isSide(a, p.size) ? { w: a.w - chatIn(p, a.w), h: a.h } : a);
/** Every window has MIN_TILE in an area this big. */
const roomFor = (tree: Node, area: Area): boolean => Object.values(tileBoxes(tree, area.w, area.h)).every((b) => b.width >= MIN_TILE.w && b.height >= MIN_TILE.h);

/** The tree with `id` beside the biggest window that can give half of its room, or null when none can. Where one window shows at a
 *  time nothing is halved on screen, so the biggest is split however small. */
function splitBiggest(p: Pair, tree: Node, id: string, a: Area): Node | null {
  const area = windowArea(p, a);
  const unit = rects(tree);
  const byRoom = slots(tree).sort((x, y) => { const p = unit[x]!, q = unit[y]!; return q.w * q.h - p.w * p.h; });
  for (const slot of byRoom) {
    const r = unit[slot]!;
    const wide = r.w * area.w >= r.h * area.h;
    for (const side of wide ? (['right', 'down'] as const) : (['down', 'right'] as const)) {
      const next = splitSlot(tree, slot, id, side);
      if (!isSide(a, p.size)) return next;
      const boxes = tileBoxes(next, area.w, area.h);
      if ([slot, id].every((x) => boxes[x]!.width >= MIN_TILE.w && boxes[x]!.height >= MIN_TILE.h)) return next;
    }
  }
  return null;
}

/** The same tree with one window's name changed. */
function rename(n: Node, from: string, to: string): Node {
  if ('slot' in n) return n.slot === from ? slotNode(to) : n;
  const a = rename(n.a, from, to), b = rename(n.b, from, to);
  return a === n.a && b === n.b ? n : { ...n, a, b };
}

/** A press on an address in the chat, in a place this big. `moved`: the chat comes here from another place by it. */
export function press(was: Pair, t: PairTarget, a: Area, moved = false): Pressed {
  // Whoever presses in the chat sees it, and goes on seeing it beside the window.
  const p = enlarge(was, null);
  const same = order(p).find((id) => p.wins[id]?.key === t.key || p.wins[id]?.asked === t.key);
  if (same) {
    if (p.front === same && !moved) return { k: 'front', pair: p, id: same };
    return { k: 'front', pair: { ...p, front: same, last: { id: same, opened: false, replaced: null, front: p.front, moved } }, id: same };
  }
  const n = p.n + 1, id = `w${n}`;
  const fresh: PairWindow = { ...t, id, state: 'loose' };
  const loose = looseOf(p);
  const last: Step = { id, opened: true, replaced: loose ? (p.wins[loose] as PairWindow) : null, front: p.front, moved };
  if (loose && p.tree) {
    const { [loose]: _gone, ...rest } = p.wins;
    return { k: 'opened', id, how: 'replaced', pair: { ...p, tree: rename(p.tree, loose, id), wins: { ...rest, [id]: fresh }, front: id, last, n } };
  }
  if (!p.tree) return { k: 'opened', id, how: 'first', pair: { ...p, tree: slotNode(id), wins: { [id]: fresh }, front: id, last, n } };
  if (order(p).length >= MAX_WINDOWS) return { k: 'refused', why: 'full' };
  const tree = splitBiggest(p, p.tree, id, a);
  if (!tree) return { k: 'refused', why: 'room' };
  return { k: 'opened', id, how: 'split', pair: { ...p, tree, wins: { ...p.wins, [id]: fresh }, front: id, last, n } };
}

function setState(p: Pair, id: string, state: WindowState): Pair {
  const w = p.wins[id];
  if (!w || w.state === state || (state === 'used' && w.state === 'kept')) return p;
  // Undo would take it away: from now on it does not.
  return { ...p, wins: { ...p.wins, [id]: { ...w, state } }, last: p.last?.opened && p.last.id === id ? null : p.last };
}
/** The person was in a window. */
export const use = (p: Pair, id: string): Pair => setState(p, id, 'used');
/** Keep: a window as any other from now on. */
export const keep = (p: Pair, id: string): Pair => setState(p, id, 'kept');
/** Whether any window here is one the person used or kept. */
export const inUse = (p: Pair): boolean => order(p).some((id) => p.wins[id]?.state !== 'loose');

/** Closes a window; the others take its room. */
export function close(p: Pair, id: string): Pair {
  if (!p.tree || !p.wins[id]) return p;
  const ids = order(p), i = ids.indexOf(id);
  const { [id]: _gone, ...wins } = p.wins;
  const heir = ids[i - 1] ?? ids[i + 1] ?? CHAT;
  // The front the last press took has nobody to go back to: with nothing else to take back, it is over.
  const over = p.last?.id === id || (p.last && !p.last.opened && !p.last.moved && p.last.front === id);
  return { ...p, tree: removeSlot(p.tree, id), wins, front: p.front === id ? heir : p.front, last: over ? null : p.last, big: p.big === id ? null : p.big };
}

/** One window alone in the whole place; null: each at its own place again, the chat with them. */
export const enlarge = (p: Pair, id: string | null): Pair =>
  (id === p.big || (id !== null && !p.wins[id]) ? p : { ...p, big: id, front: id ?? p.front });

/** The windows without `id`; `back` stands in its place where it is given. */
function withoutWindow(p: Pair, tree: Node, id: string, back: PairWindow | null): Pair {
  const { [id]: _gone, ...rest } = p.wins;
  return { ...p, wins: back ? { ...rest, [back.id]: back } : rest, tree: back ? rename(tree, id, back.id) : removeSlot(tree, id) };
}

/** What an asking window shows from now on: the thing its path names, or another path to ask for (the folder of a file that is not
 *  there). A window that does not ask any more, or one that is gone, changes nothing. */
export function settle(p: Pair, id: string, t: PairTarget): Pair {
  const w = p.wins[id];
  if (!w || w.ask === undefined) return p;
  const twin = order(p).find((x) => x !== id && p.wins[x]?.key === t.key);
  if (twin) {
    // The asking window was never needed: what it took the place of is back, and all the press did is bring the twin to the front.
    const by = p.last?.id === id && p.last.opened ? p.last : null;
    const rest = by && p.tree ? withoutWindow(p, p.tree, id, by.replaced) : close(p, id);
    const last = by ? (by.front !== twin || by.moved ? { id: twin, opened: false, replaced: null, front: by.front, moved: by.moved } : null) : p.last;
    return { ...rest, front: p.front === id ? twin : p.front, last, big: p.big === id ? twin : p.big };
  }
  const { ask: _ask, asked: _asked, ...rest } = w;
  return { ...p, wins: { ...p.wins, [id]: { ...rest, ...t, ...(t.ask === undefined ? { asked: w.key } : {}) } } };
}

// ---- the lines a person moves ----

export interface ChatRange { readonly min: number; readonly max: number; readonly def: number }
/** How far the line between the chat and its windows goes here, and where it goes back to: where it stands by itself (chatWidth), or as
 *  near to it as the windows opened since leave room for. */
export function chatRange(p: Pair, a: Area): ChatRange {
  const def = chatWidth(a.w, p.size), most = a.w - WINDOW_BESIDE, min = p.size.least;
  if (!p.tree || !roomFor(p.tree, windowArea(p, a))) return { min, max: most, def };
  // Each window keeps its part of the width, so the narrowest one says how far the others may shrink with it.
  const need = Math.max(...Object.values(rects(p.tree)).map((r) => (MIN_TILE.w + GAP) / r.w)) + 2 * PAD;
  const max = Math.max(chatIn(p, a.w), Math.min(most, Math.floor(a.w - need)));
  return { min, max, def: Math.min(def, max) };
}
/** The chat this wide from now on; null: as wide as it is by itself. */
export const sizeChat = (p: Pair, w: number | null): Pair => {
  const chatW = w === null || !Number.isFinite(w) ? null : Math.max(p.size.least, Math.round(w));
  return chatW === p.chatW ? p : { ...p, chatW };
};

/** The lines between windows, where they all stand beside the chat; from the inline start. */
export function bars(p: Pair, a: Area): readonly Divider[] {
  if (!p.tree || p.big !== null || !isSide(a, p.size)) return [];
  const area = windowArea(p, a), left = a.w - area.w;
  return roomFor(p.tree, area) ? dividers(p.tree, area.w, area.h).map((d) => ({ ...d, start: d.dir === 'row' ? d.start + left : d.start, box: { ...d.box, left: d.box.left + left } })) : [];
}
/** Moves the line at `path` to `ratio`, or as far that way as every window keeps its least size. */
export function sizeSplit(p: Pair, path: Path, ratio: number, a: Area): Pair {
  const n = p.tree && nodeAt(p.tree, path);
  const bar = bars(p, a).find((d) => d.path.join('') === path.join(''));
  if (!p.tree || !n || isSlot(n) || !bar) return p;
  const tree = p.tree, area = windowArea(p, a);
  const ok = (r: number): boolean => roomFor(setRatio(tree, path, r), area);
  let to = dragRatio(n, ratio, bar.length);
  if (!ok(to)) {
    let lo = n.ratio, hi = to;
    for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
    to = lo;
  }
  return to === n.ratio ? p : { ...p, tree: setRatio(tree, path, to) };
}
/** The line at `path` back to even parts, as far as there is room for it. */
export function evenSplit(p: Pair, path: Path, a: Area): Pair {
  const n = p.tree && nodeAt(p.tree, path);
  const even = n && !isSlot(n) ? equalise(n) : null;
  return even && !isSlot(even) ? sizeSplit(p, path, even.ratio, a) : p;
}

/** What Undo takes back now: the window the last press opened or brought to the front, and whether it brought the chat here. */
export const undoes = (p: Pair): { readonly id: string; readonly opened: boolean; readonly moved: boolean } | null =>
  (p.last && p.wins[p.last.id] ? { id: p.last.id, opened: p.last.opened, moved: p.last.moved } : null);
/** Whether Undo has a press to take back. */
export const undoable = (p: Pair): boolean => undoes(p) !== null;
/** Takes back what the last press did, and only that: the other windows stay as they are now, one closed since stays closed. */
export function undo(p: Pair): Pair {
  const s = p.last;
  if (!s || !p.tree || !p.wins[s.id]) return p;
  const rest = s.opened ? withoutWindow(p, p.tree, s.id, s.replaced) : p;
  const there = (id: string): boolean => id === CHAT || rest.wins[id] !== undefined;
  // What the person brought to the front since stays there.
  const front = p.front !== s.id && there(p.front) ? p.front : there(s.front) ? s.front : order(rest).at(-1) ?? CHAT;
  const big = p.big !== s.id ? p.big : s.opened ? s.replaced?.id ?? null : front === CHAT ? null : front;
  return { ...rest, front: big ?? front, last: null, big };
}

/** Brings the chat or a window to the front; a window that comes to the front while one is big is the big one then. */
export const show = (p: Pair, id: string): Pair => {
  if (id !== CHAT && !p.wins[id]) return p;
  const big = p.big === null || id === CHAT ? null : id;
  if (p.front === id && p.big === big) return p;
  // A press that only gave its window the front has nothing left to take back once another has it.
  return { ...p, front: id, big, last: p.last && !p.last.opened && !p.last.moved && p.last.id !== id ? null : p.last };
};

export interface Placed {
  readonly mode: 'one' | 'stack' | 'side';
  readonly chat: Box;
  readonly wins: Readonly<Record<string, Box>>;
  /** What is on screen: CHAT first where it is. */
  readonly shown: readonly string[];
  /** The room beside the chat while no window is open, or null. */
  readonly free: Box | null;
}

/** Where the chat and its windows stand in a place of w x h px (see the contract). */
export function place(p: Pair, a: Area): Placed {
  const ids = order(p);
  const whole: Box = { left: 0, top: 0, width: a.w, height: a.h };
  if (!isSide(a, p.size)) return { mode: 'one', chat: whole, wins: Object.fromEntries(ids.map((id) => [id, whole])), shown: [p.front], free: null };
  if (p.big !== null && p.wins[p.big]) {
    const small = place({ ...p, big: null }, a);
    return { ...small, mode: 'one', wins: { ...small.wins, [p.big]: whole }, shown: [p.big] };
  }
  const area = windowArea(p, a), left = a.w - area.w;
  const chat: Box = { left: 0, top: 0, width: left, height: a.h };
  const one: Box = { left: left + PAD, top: PAD, width: area.w - 2 * PAD, height: Math.max(0, a.h - 2 * PAD) };
  if (!p.tree) return { mode: 'side', chat, wins: {}, shown: [CHAT], free: one };
  const boxes = tileBoxes(p.tree, area.w, area.h);
  if (roomFor(p.tree, area)) {
    return { mode: 'side', chat, wins: Object.fromEntries(ids.map((id) => [id, { ...boxes[id]!, left: left + boxes[id]!.left }])), shown: [CHAT, ...ids], free: null };
  }
  const front = p.wins[p.front] ? p.front : (ids.at(-1) as string);
  return { mode: 'stack', chat, wins: Object.fromEntries(ids.map((id) => [id, one])), shown: [CHAT, front], free: null };
}
