// The pure rules of the kit Tabs (Tabs.tsx on the web, Tabs.term.tsx in the terminal): a badge's words, where a dragged
// tab lands, and (terminal) which run of tabs fits a strip of a given width. No React runtime, no DOM.
import type { ReactNode } from 'react';

/** A number badge with its visible unit ("3 unread"); a badge that is not a count, or has no unit, stays as given. */
export function badgeText(badge: ReactNode, unit: ((n: number) => string) | undefined): ReactNode {
  if (!unit) return badge;
  const n = typeof badge === 'number' ? badge : typeof badge === 'string' && /^\d+\+?$/.test(badge) ? Number.parseInt(badge, 10) : null;
  return n === null ? badge : `${badge} ${unit(n)}`;
}

/** A number badge with a unit as its two parts ("5", "keys"), so a tight strip can leave the unit to the tab's name;
 *  `unit` is null for any other badge (badgeText's rules). */
export function badgeParts(badge: ReactNode, unit: ((n: number) => string) | undefined): { count: ReactNode; unit: string | null } {
  if (!unit) return { count: badge, unit: null };
  const n = typeof badge === 'number' ? badge : typeof badge === 'string' && /^\d+\+?$/.test(badge) ? Number.parseInt(badge, 10) : null;
  return n === null ? { count: badge, unit: null } : { count: badge, unit: unit(n) };
}

/** The marks one tab draws after its label (TabItem.marks), and on a phone; the rest is a "+3" after them. */
export const TAB_MARKS_MAX = 5;
export const TAB_MARKS_PHONE = 3;

/** The marks a tab draws, in the page's order, and how many more there are. */
export function shownMarks<M>(items: readonly M[], max: number): { shown: readonly M[]; more: number } {
  return items.length <= max ? { shown: items, more: 0 } : { shown: items.slice(0, max), more: items.length - max };
}

/** How many marks are not drawn ("+2"), and one mark's line in the tooltip ("Telegram · Running"). */
export const marksMoreText = (more: number): string => `+${more}`;
export const markLine = (m: { name: string; state: string }): string => `${m.name} · ${m.state}`;

/** One of the marks needs a look or failed: a chevron that hides the tab then carries its dot. */
export const marksNeedLook = (items: readonly { dot?: 'warn' | 'danger' | 'still' }[]): boolean => items.some((m) => m.dot === 'warn' || m.dot === 'danger');

/** The terminal's sign for a mark: in use, needs a look, failed, stands still, not in use. */
const signOf = (m: { quiet?: boolean; dot?: 'warn' | 'danger' | 'still' }): string => (m.quiet ? '○' : m.dot === 'danger' ? '✗' : m.dot === 'warn' ? '!' : m.dot === 'still' ? '‖' : '●');

/** A tab's marks in the terminal, which draws no logos: a sign and the name of each ("●Telegram ‖Discord ○Slack"), with the
 *  web's limit; `short`, when the names do not fit the strip, the signs alone ("●‖○"). */
export function marksText(items: readonly { name: string; quiet?: boolean; dot?: 'warn' | 'danger' | 'still' }[], short: boolean): string {
  const { shown, more } = shownMarks(items, TAB_MARKS_MAX);
  return [shown.map((m) => (short ? signOf(m) : `${signOf(m)}${m.name}`)).join(short ? '' : ' '), ...(more > 0 ? [marksMoreText(more)] : [])].join(' ');
}

/**
 * The index a tab dragged from `from` takes when dropped before (or `after`) the tab at `over`, counted once it has left
 * its place; null when that is where it already is.
 */
export function dropIndex(from: number, over: number, after: boolean): number | null {
  const slot = after ? over + 1 : over;
  const to = slot > from ? slot - 1 : slot;
  return to === from ? null : to;
}

/** The cells a hidden-tabs marker takes at one end of a strip ("‹ 12 " / " 12 ›"). */
export const TAB_MORE_CELLS = 5;

/**
 * The run of tabs a strip `room` cells wide shows, given each tab's width, so the tab at `at` is always in it: all of
 * them when they fit, else a window around `at`, grown to the right first, then to the left, while it fits beside the
 * markers that say how many are hidden at each end. `to` is exclusive.
 */
export function tabWindow(widths: readonly number[], at: number, room: number): { from: number; to: number } {
  const n = widths.length;
  if (n === 0) return { from: 0, to: 0 };
  const sum = (a: number, b: number) => widths.slice(a, b).reduce((x, w) => x + w, 0);
  if (sum(0, n) <= room) return { from: 0, to: n };
  const i = Math.min(Math.max(0, at), n - 1);
  const need = (a: number, b: number) => sum(a, b) + (a > 0 ? TAB_MORE_CELLS : 0) + (b < n ? TAB_MORE_CELLS : 0);
  let from = i;
  let to = i + 1;
  for (;;) {
    if (to < n && need(from, to + 1) <= room) to += 1;
    else if (from > 0 && need(from - 1, to) <= room) from -= 1;
    else break;
  }
  return { from, to };
}
