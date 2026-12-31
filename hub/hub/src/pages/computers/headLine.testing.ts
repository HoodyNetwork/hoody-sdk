// For the terminal tests: the line under a computer's name, read from a drawn frame. It begins with the computer's ID and
// goes on in a second row when the pane is narrow, where the " · " between the two rows is not drawn.

/** The line from the ID to the row that holds `last`, as one text with single spaces. A dot drawn at the end or the start
 *  of a row stays in it, twice in a row then, so a test sees it. */
export function headLine(frame: string, last: string): string {
  const rows = frame.split('\n').map((l) => (l.split('│').at(-1) as string).trim().replace(/\s+/g, ' '));
  const from = rows.findIndex((l) => l.startsWith('Computer ID '));
  const to = rows.findIndex((l, i) => i >= from && l.includes(last));
  return from < 0 || to < 0 || to > from + 1 ? `no such line in: ${frame}` : rows.slice(from, to + 1).join(' · ');
}
