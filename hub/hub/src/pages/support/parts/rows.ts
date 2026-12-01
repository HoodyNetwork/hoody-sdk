// How tall the reply box and New ticket's Message box are. On the web the reply box keeps its four rows and Message the
// rows its screen gives it (logic.ts messageRows). The terminal sibling (rows.term.ts) keeps both small while they are
// idle, so a short terminal keeps room for the thread and for what a refusal says.

/** The reply box's rows: four. */
export function replyRows(_o: { focused: boolean; empty: boolean }): number {
  return 4;
}

/** New ticket's Message rows: what the screen gives (`rows`, logic.ts messageRows). */
export function messageBoxRows(rows: number, _body: string): number {
  return rows;
}
