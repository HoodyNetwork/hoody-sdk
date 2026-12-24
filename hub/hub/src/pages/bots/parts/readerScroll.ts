// The one scroll rule of a Bot's messages (the log, its live reply, and on a phone the page around them): the view follows
// the end only while the reader is at the end. Any move up of theirs stops it, however small and whatever made it (the
// wheel, a key, the middle button, a text selection, a screen reader); reaching the end again resumes. A move made by the
// Hub's own code or by content that changes size is not the reader's. Pure: the web and the terminal share it.

/** How near the end counts as reaching it: about one line of text (activityScroll.pure.ts FOLLOW_LINE). */
const REACH = 24;

/** A scroll as last seen: its place, its content's height and its box's. The Hub's own moves are noted too, so what differs
 *  from it was made by the reader or by the layout. */
export interface ScrollSeen { top: number; height: number; client: number }
export const seenOf = (sc: HTMLElement): ScrollSeen => ({ top: sc.scrollTop, height: sc.scrollHeight, client: sc.clientHeight });

/** Whether the scroll stands higher than last seen by the reader's doing.
 *  `shift`: how far the layout moved the text the reader looks at (0 when not known): the browser may keep it in view.
 *  `input`: whether the reader has just scrolled by an input the page hears; asked only when the sizes leave it open. */
export function readerMovedUp(last: ScrollSeen, sc: HTMLElement, { shift = 0, input = () => false }: { shift?: number; input?: () => boolean } = {}): boolean {
  const now = seenOf(sc);
  // From the lower of the two places the layout may leave it at: where it was, or moved with the text.
  const upBy = Math.min(last.top, last.top + shift) - now.top;
  if (upBy <= 1) return false;
  if (now.height === last.height && now.client === last.client) return true;
  // Cut to an end that moved up: at that end, or by no more than the content lost.
  if (now.height - now.client - now.top <= 1) return false;
  if (now.height < last.height && upBy <= last.height - now.height + 1) return false;
  // Content that only grew cannot move the place up.
  if (now.client === last.client && now.height > last.height) return true;
  // The box itself changed (the chat box under it grew or shrank), or content went and came back in part: the browser may
  // have cut the place to an end that has moved on since. The reader's when they were just scrolling, or when it is far
  // (find in page).
  return input() || upBy > now.client / 2;
}

/** Whether the view follows the end after a scroll is heard: `was` is whether it did before. */
export function followsAfter(was: boolean, last: ScrollSeen, sc: HTMLElement, input?: () => boolean): boolean {
  if (readerMovedUp(last, sc, { input })) return false;
  if (was) return true;
  const left = sc.scrollHeight - sc.clientHeight - sc.scrollTop;
  // Reached by moving down to it, or by standing right on it: a small move up inside the last line is not reaching it.
  return left <= 1 || (left <= REACH && sc.scrollTop > last.top);
}
