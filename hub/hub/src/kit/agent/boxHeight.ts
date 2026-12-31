// How high the words of a message box may stand: as high as they need (growBox.ts), or what a person gave the box by its edge
// (BoxEdge.tsx). That is one height for every chat, remembered in this browser beside the width of a chat (`hub.v3.pane.chat.box`).
import { useLayoutEffect, useState, useSyncExternalStore, type RefObject } from 'react';
import { scrollerIn } from '../chat/width/holdPlace';
import { readPaneWidth, writePaneWidth } from '../layouts/paneWidth';

/** The edge that is dragged: the side the box grows to. */
export type BoxSide = 'top' | 'foot';

/** The whole box takes at most this share of its chat. */
const SHARE = 0.7;
/** And at least this much of the messages stays over it: the last one is in sight, also under the bar a Bot's chat has over them. */
const SEEN = 180;
/** Under a box that grows downwards: its edge and the line of buttons after it stay in the window. */
const UNDER = 56;
/** One line of words: the smallest box anywhere. */
const LEAST = 36;
/** 0: nothing chosen, the box grows by itself. Anything else that is stored and is no height reads as 0 too. */
const KEPT = { min: LEAST, max: 10_000, def: 0 };
/** A chat's messages. */
const LOG = '[data-thread], [data-log-head]';

let chosen: number | undefined;
const heard = new Set<() => void>();
/** The height chosen, 0 for none. */
export const boxHeight = (): number => (chosen ??= readPaneWidth('chat', 'box', KEPT));
const hear = (f: () => void) => {
  heard.add(f);
  return () => { heard.delete(f); };
};

export function setBoxHeight(px: number): void {
  const next = px === 0 ? 0 : Math.round(Math.min(KEPT.max, Math.max(LEAST, px)));
  if (next === boxHeight()) return;
  chosen = next;
  writePaneWidth('chat', 'box', next);
  heard.forEach((f) => f());
}

/** For tests: the stored value is read again. */
export const forgetBoxHeight = (): void => { chosen = undefined; };

/** What the box shares its height with: the first box around it that holds the messages too or scrolls. */
function roomOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.querySelector(LOG) || /auto|scroll/u.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

/** The box the messages scroll in, where it stands beside this one in the room. */
function logIn(room: HTMLElement | null): HTMLElement | null {
  const log = scrollerIn(room);
  return log && room !== log && room?.contains(log) ? log : null;
}

/** How low and how high the words may stand here now. The rest of the box (files, notes, its row of controls) counts too, and what stands
 *  between it and the messages (a card that waits for an answer) keeps its room. */
export function heightsOf(el: HTMLTextAreaElement, at: BoxSide): { least: number; most: number } {
  const least = Math.max(LEAST, Number.parseFloat(getComputedStyle(el).minHeight) || 0);
  const frame = el.parentElement, box = frame?.parentElement;
  if (!frame || !box) return { least, most: least };
  const room = roomOf(el), high = Math.min(room?.clientHeight || window.innerHeight, window.innerHeight);
  const words = el.getBoundingClientRect(), edge = room?.getBoundingClientRect();
  let most = high * SHARE - (frame.offsetHeight - el.offsetHeight);
  if (room && edge && at === 'foot') {
    const from = words.top - edge.top + room.scrollTop;
    most = Math.min(most, high - from - (frame.getBoundingClientRect().bottom - words.bottom) - UNDER);
  } else if (room && edge) {
    const log = logIn(room);
    // A box that is too high for the chat reaches past its foot.
    const over = Math.max(0, box.getBoundingClientRect().bottom - edge.bottom);
    if (log) most = Math.min(most, el.offsetHeight + log.clientHeight - over - SEEN);
  }
  return { least, most: Math.max(least, Math.floor(most)) };
}

/** The height the words have here, or 0 while they grow by themselves (always, without an edge). A chat with less room takes what there
 *  is, and the chosen height comes back with the room. */
export function useBoxHeight(input: RefObject<HTMLTextAreaElement | null>, at: BoxSide | undefined): number {
  const kept = useSyncExternalStore(hear, boxHeight, () => 0);
  const own = at ? kept : 0;
  const isOwn = own > 0;
  const [most, setMost] = useState(Infinity);
  const [log, setLog] = useState<HTMLElement | null>(null);
  // The first message comes later than its box: the messages are looked for until they are there.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs each commit on purpose; the same element is no update, so it settles at once
  useLayoutEffect(() => {
    const el = input.current;
    if (el && isOwn && at === 'top' && !log?.isConnected) setLog(logIn(roomOf(el)));
  });
  useLayoutEffect(() => {
    const el = input.current;
    if (!at || !isOwn || !el) return undefined;
    const read = () => setMost(heightsOf(el, at).most);
    read();
    window.addEventListener('resize', read);
    const room = roomOf(el);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    if (room) ro?.observe(room);
    // The messages get lower or higher with everything that comes and goes between them and the box.
    if (log) ro?.observe(log);
    // A box that grows downwards starts lower once files stand over its words.
    if (at === 'foot' && el.parentElement) ro?.observe(el.parentElement);
    return () => { window.removeEventListener('resize', read); ro?.disconnect(); };
  }, [isOwn, at, log, input]);
  return own && Math.min(own, most);
}
