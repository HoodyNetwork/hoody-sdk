// The Activity log's follow rule values, shared by the web scroll (activityScroll.ts) and its terminal sibling. Whose move a scroll
// was, and whether the log follows the end after it: readerScroll.ts.
import type { MutableRefObject } from 'react';
import { seenOf, type ScrollSeen } from './readerScroll';

/** How near the end counts as the end: about one line of text (the kit's follow rule, kit/agent/SessionView.tsx FOLLOW_LINE). */
export const FOLLOW_LINE = 24;

export const noteSeen = (last: MutableRefObject<ScrollSeen>, sc: HTMLElement) => {
  last.current = seenOf(sc);
};
/** noteSeen for a scroll heard: a move up of a pixel or less (rounding, or the reader's own) is not noted, so several of them
 *  add up to a move of the reader's. */
export const noteHeard = (last: MutableRefObject<ScrollSeen>, sc: HTMLElement) => {
  const now = seenOf(sc);
  const upBy = last.current.top - now.top;
  if (upBy > 0 && upBy <= 1 && now.height === last.current.height && now.client === last.current.client) return;
  last.current = now;
};
const left = (sc: HTMLElement) => sc.scrollHeight - sc.clientHeight - sc.scrollTop;
export const atEnd = (sc: HTMLElement) => left(sc) <= FOLLOW_LINE;
/** Right on the end, not only near it. */
export const onEnd = (sc: HTMLElement) => left(sc) <= 1;
export const toEnd = (sc: HTMLElement) => {
  sc.scrollTop = sc.scrollHeight - sc.clientHeight;
};
export const SHOW_GAP = 8;

/** The log's head (the task filter, the Archive) over a long thread: `in` it shows, `out` it has gone, `off` it is not shown
 *  and never was (a thread opened at its end), so nothing fades then. */
export type HeadShown = 'in' | 'out' | 'off';
/** Whether the head shows. At the thread's start it stands in its own place, always; further down it comes when the reader
 *  moves back up and goes when they move down, or at the end. A change of size (null) leaves it as it is, and the log's own
 *  move to its end (`own`, a thread that opens) takes it away without a fade.
 *  `room`: the head's own height; until that much is scrolled away it is still in its place. */
export function headShown(was: HeadShown | null, at: { top: number; room: number; end: boolean }, moved: HeadMove): HeadShown {
  if (at.top <= at.room || (!at.end && (moved === 'up' || (moved === null && was === 'in')))) return 'in';
  if (was === 'in') return moved === 'own' ? 'off' : 'out';
  return was ?? 'off';
}
export type HeadMove = 'up' | 'down' | 'own' | null;

/** What the log measures and places at its end: the card that waits. A kept answer ("not used", KeptAnswer) stands above it in the
 *  same box and waits for nothing: measured with it, a tall one in sight hid that a new request below it was not. With no card
 *  that waits it is the box itself. */
export const waitingIn = (end: HTMLElement | null): HTMLElement | null => end?.querySelector<HTMLElement>('[data-gate-waits]') ?? end;

type Span = { top: number; bottom: number };

/** Whether the waiting card is in sight, so that the dock names it no second time: normally any part of it a line high.
 *  Over a card half in view the bar covers more of the very words it points to. `room` is what the dock's own "Waiting for
 *  you" bar takes now: the question is always about the screen WITHOUT the bar, or a bar once shown would keep out of sight the
 *  part it covers, and stay. Gone, the bar lets the log down by its room, less what is left below the reader (`below`). */
export function cardSeen(card: Span, space: Span, room = 0, below = 0, answers?: (space: Span) => boolean): boolean {
  const down = Math.min(room, Math.max(0, room - below));
  const withoutBar = { top: space.top - down, bottom: space.bottom + room - down };
  const shown = Math.min(card.bottom, withoutBar.bottom) - Math.max(card.top, withoutBar.top);
  return shown >= Math.min(FOLLOW_LINE, card.bottom - card.top) && (!answers || answers(withoutBar));
}
