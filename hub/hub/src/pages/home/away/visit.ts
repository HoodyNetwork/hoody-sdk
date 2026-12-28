// The last visit of Home in this browser: where "While you were away" begins. Pure: the clock is handed in.
//
// Contract, in plain words:
//   - Kept in Home's own account preference (hub_home_v1, field `seen`), so it is this browser's: the list says "since your
//     last visit here", not since the last visit on any device.
//   - `at` moves forward only once Home showed everything up to then (every source answered). While one did not, the old
//     mark stays, so what could not be shown is not lost at the next visit.
//   - Opening Home again soon after (a reload, the way back from another page) is the same visit: the list keeps its start.
//   - The list never reaches back more than LONGEST: past that the pages of each source hold the history.

/** What is stored: up to when Home showed everything, and where that visit's list began (null: it was the first visit). */
export interface Seen {
  readonly at: number;
  readonly from: number | null;
}
export interface Visit {
  /** The last visit, or null: Home was never seen in this browser. */
  readonly last: number | null;
  /** Where the list begins. */
  readonly from: number;
}

const HOUR = 3_600_000;
/** Opened again within this, it is still the same visit. */
export const SAME_VISIT = HOUR / 2;
/** The first visit in this browser shows the last day. */
export const FIRST_LOOK = 24 * HOUR;
export const LONGEST = 7 * 24 * HOUR;

const time = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

/** The stored field, or undefined for anything else. */
export function seenOf(raw: unknown): Seen | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { at, from } = raw as Record<string, unknown>;
  if (!time(at) || !(from === null || (time(from) && from <= at))) return undefined;
  return { at, from };
}

/** Where this visit's list begins. A mark in the future (the clock was set back) says nothing. */
export function visitOf(seen: Seen | undefined, now: number): Visit {
  const last = !seen || seen.at > now ? null : now - seen.at < SAME_VISIT ? seen.from : seen.at;
  if (last === null) return { last, from: now - FIRST_LOOK };
  const from = Math.max(last, now - LONGEST);
  return { last: from, from };
}

/** What to store once this visit's list was shown whole. `now`: when its sources were asked. */
export const seenAfter = (visit: Visit, now: number): Seen => ({ at: now, from: visit.last });
