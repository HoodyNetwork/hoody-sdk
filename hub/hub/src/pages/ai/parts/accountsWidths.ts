// How narrow two columns of the Accounts table may get on the web. Their sum decides from which width "Used by" shows: with these it
// stands beside the others in a table 649 px wide, an ordinary laptop's window of 1350 px, in all 12 languages. The terminal counts in
// cells and keeps its own (accountsWidths.term.ts).

/** The provider's column: room for its mark and name; a longer name takes a second line. */
export const PROVIDER: { minWidth: number } = { minWidth: 166 };
/** Used by: as wide as its longest text, at least this; "Not known" goes onto two lines where it is long and room is short. */
export const USED: { minWidth?: number; wraps?: true } = { minWidth: 100, wraps: true };
