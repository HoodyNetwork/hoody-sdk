// Rows made anew from an answer keep their identity while they say the same: what is drawn from one row is then drawn again
// only when that row changed, and not at every answer about something else.
interface Kept<T> { list: readonly T[]; said: ReadonlyMap<T, string> }

/** `keep(rows)`: the same rows as last time where nothing in them changed, and the very same list where no row did. The rows are
 *  plain data (what JSON shows of them is all of them). */
export function sameRows<T extends { id: string }>(): (rows: readonly T[]) => readonly T[] {
  let kept: Kept<T> = { list: [], said: new Map() };
  return (rows) => {
    const before = new Map(kept.list.map((r) => [r.id, r]));
    const said = new Map<T, string>();
    const list = rows.map((row) => {
      const now = JSON.stringify(row);
      const old = before.get(row.id);
      const use = old && kept.said.get(old) === now ? old : row;
      said.set(use, now);
      return use;
    });
    if (list.length === kept.list.length && list.every((r, i) => r === kept.list[i])) return kept.list;
    kept = { list, said };
    return list;
  };
}
