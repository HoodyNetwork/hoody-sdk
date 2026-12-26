// A made table's text (.csv) as rows of cells, for reading only. Pure.

/** At most this many rows are drawn; `more` says how many there are beyond them. */
const ROWS_MOST = 500;

export function csvOf(text: string): { head: string[]; rows: string[][]; more: number } {
  const all: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = (): void => {
    row.push(cell);
    cell = '';
  };
  const endRow = (): void => {
    endCell();
    if (row.some((c) => c !== '')) all.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  endRow();
  const [head = [], ...rest] = all;
  // Every row as wide as the head, so no cell stands under a wrong name.
  const width = Math.max(head.length, ...rest.slice(0, ROWS_MOST).map((r) => r.length));
  const wide = (r: string[]): string[] => Array.from({ length: width }, (_, i) => r[i] ?? '');
  return { head: wide(head), rows: rest.slice(0, ROWS_MOST).map(wide), more: Math.max(0, rest.length - ROWS_MOST) };
}
