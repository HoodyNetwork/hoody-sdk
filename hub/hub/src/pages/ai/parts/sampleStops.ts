// Sample data only: the Bots whose turn was stopped in this visit, by id. The samples of the Bots page and of the AI pages both list
// the same Bots, so both read it: a stopped Bot stays stopped on every page.
export const sampleStopped = new Set<string>();
/** The tasks stopped in this visit, by session id, and whether each was closed with it: a stopped task no longer works in any list. */
export const sampleTaskStops = new Map<string, { closed: boolean }>();
/** The Bots whose own question was answered in this visit (a decision, or a message): it waits no longer in any list. */
export const sampleAnswered = new Set<string>();
/** The Bots written to in this visit: one that had used up its turns by itself goes on with a message. */
export const sampleWrittenTo = new Set<string>();
