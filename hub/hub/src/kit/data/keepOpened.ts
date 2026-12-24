// A row the person opened stays where it is: opening an unread message marks it read, and a list that shows only unread
// ones would then take it away under the pointer. Pure: no React, no I/O.

/**
 * `next` with every row of `prev` that is gone from it and named in `opened` put back on its place: right after the row
 * that stood before it (the nearest one still there), else at the top. `asRead` gives the row its read look. The rest of
 * `next` keeps its order. The same array comes back when nothing was missing.
 */
export function keepOpened<T>(prev: readonly T[], next: readonly T[], opened: ReadonlySet<string>, idOf: (row: T) => string, asRead: (row: T) => T): readonly T[] {
  if (opened.size === 0) return next;
  const there = new Set(next.map(idOf));
  const out = [...next];
  let put = false;
  let before: string | undefined;
  for (const row of prev) {
    const id = idOf(row);
    if (!there.has(id)) {
      if (!opened.has(id)) continue;
      const above = before;
      const at = above === undefined ? 0 : out.findIndex((r) => idOf(r) === above) + 1;
      out.splice(at, 0, asRead(row));
      there.add(id);
      put = true;
    }
    before = id;
  }
  return put ? out : next;
}
