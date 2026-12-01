// How the account's two tables give up columns in a terminal (the web's answers are in tableShape.ts). A terminal row
// has 60 to 100 cells: the columns that tell one session from another (where it signed in from, why it ended) stay
// longer than a count that is mostly 0, and the history columns take only the cells their words need, so Through
// (Browser or Hoody CLI) still fits at 80 columns.
import { cellWidth } from '@term/prim';

/** A terminal table column's px widths are read at 8 px per cell. */
const PX_PER_CELL = 8;

/** Sign-in sessions: Keys made goes first. In ended sessions Signed in with goes next, so where a session signed in from
 *  and why it ended both stay whole (at 120 columns there is no room for all three). */
export const SESSION_PRIORITY: { readonly where: 1 | 2 | 3 | 4; readonly keys: 1 | 2 | 3 | 4; readonly reason: 1 | 2 | 3 | 4; readonly endedMethod: 1 | 2 | 3 | 4 } = { where: 3, keys: 4, reason: 3, endedMethod: 4 };

/** Ended sessions' IP / country is never cut: the other columns give up their cells first. */
export const WHERE_WHOLE: boolean = true;

/** Ended sessions' Ended because is as wide as its widest words. */
export const REASON_FIT: boolean = true;

/** Ended sessions' Ended because is never cut either: Signed in with gives up its cells before a reason loses words. */
export const REASON_WHOLE: boolean = true;

/** Security history: each of When, From and Through is as wide as its widest words. */
export const HISTORY_FIT: boolean = true;

/** Security history's Event is as wide as its words; the address in From is what gives up its cells first. */
export const HISTORY_EVENT_FIT: boolean = true;

/** Security history events whose words differ from another event's only at the end ("turned on", "turned off"). */
export const HISTORY_WHOLE_EVENTS: ReadonlySet<string> = new Set(['otp_enabled', 'otp_disabled', 'token_gate_enabled', 'token_gate_disabled']);

/** A column floor (px, 8 per cell) that keeps each of `words` whole; undefined when there are none. */
function wholeFloor(words: readonly string[]): number | undefined {
  const widest = words.reduce((w, s) => Math.max(w, cellWidth(s)), 0);
  return widest > 0 ? widest * PX_PER_CELL : undefined;
}

/** The Event column's floor that keeps each of `words` whole, so turned on and turned off never read the same. */
export function historyEventFloor(words: readonly string[]): number | undefined {
  return wholeFloor(words);
}

/** The From column's floor that keeps each address whole: the country after it is what gets cut, and when Event, When,
 *  the whole addresses and Through do not fit, Through gives way (its priority) rather than an address being cut. */
export function historyFromFloor(addresses: readonly string[]): number | undefined {
  return wholeFloor(addresses);
}
