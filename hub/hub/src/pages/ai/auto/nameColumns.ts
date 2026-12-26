// How the lists of Automations, Memory, Rules and Connections draw their first column: a mark, the name, and one line under it that
// says what the thing is for (a workflow's summary, a loop's chat, what a rule covers, what a hook runs). In a table the
// mark stands in the name's cell (TABLE_NAME). A narrow list row draws the name without it (LIST_NAME) and has the mark as
// its lead (LEAD), so the facts line starts under the name, not under the mark.
export const TABLE_NAME = { pinned: true, wraps: true, list: false } as const;
export const LIST_NAME = { table: false, list: 'primary', listWraps: true } as const;
export const LEAD = { table: false, list: 'lead' } as const;
