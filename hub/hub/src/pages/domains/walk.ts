// A list read over several pages by cursor: where the walk no longer matches its pages, and each row once.

/** Where a cursor walk no longer matches its pages: the first i whose page's next is read and differs from cursors[i]. */
export function walkBreak(cursors: readonly string[], nexts: readonly (string | null | undefined)[]): number | null {
  for (let i = 0; i < cursors.length; i++) {
    const n = nexts[i];
    if (n === undefined) return null;
    if (cursors[i] !== n) return i;
  }
  return null;
}
/** A list read over several pages, each row once (a row that moved between pages while they were read is not doubled). */
export function uniqueById<T extends { readonly id: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  return items.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
}
