// How the account's two tables give up columns when the room runs out, on the web. The terminal has its own answers
// (tableShape.term.ts): a table there has a fraction of the cells, so what identifies a row must outlast the rest.
// A column's priority is 1 to 4; the planner drops 4 first.

/** Sign-in sessions: Keys made outranks IP / country, so Keys made, once drawn, stays drawn at every wider frame. Ended
 *  sessions' Signed in with keeps the priority it has in the other table. */
export const SESSION_PRIORITY: { readonly where: 1 | 2 | 3 | 4; readonly keys: 1 | 2 | 3 | 4; readonly reason: 1 | 2 | 3 | 4; readonly endedMethod: 1 | 2 | 3 | 4 } = { where: 4, keys: 3, reason: 4, endedMethod: 2 };

/** Ended sessions' IP / country: false lets it be cut like the other columns; true never cuts it. */
export const WHERE_WHOLE: boolean = false;

/** Ended sessions' Ended because: false keeps its fixed width; true sizes it to the words it shows. */
export const REASON_FIT: boolean = false;

/** Ended sessions' Ended because: false lets it be cut like the other columns; true never cuts it. */
export const REASON_WHOLE: boolean = false;

/** Security history: false keeps the fixed When, From and Through widths; true sizes each to the words it shows. */
export const HISTORY_FIT: boolean = false;

/** Security history's Event: false keeps the pinned column's default width. */
export const HISTORY_EVENT_FIT: boolean = false;

/** Security history events the terminal never cuts in Event; none on the web, whose Event keeps its own width. */
export const HISTORY_WHOLE_EVENTS: ReadonlySet<string> = new Set<string>();

/** The Event column's floor: none on the web. */
export function historyEventFloor(_words: readonly string[]): number | undefined {
  return undefined;
}

/** The From column's floor: none on the web, whose From keeps its fixed width. */
export function historyFromFloor(_addresses: readonly string[]): number | undefined {
  return undefined;
}
