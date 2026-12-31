// The computers chosen in the left list to do one thing with all of them. Kept apart from the rows: a press changes the two rows it
// is about, not sixty.
let chosen: ReadonlySet<string> = new Set();
/** Where a range begins: the row pressed last. */
let from: string | null = null;
const heard = new Set<() => void>();
const set = (next: ReadonlySet<string>) => {
  chosen = next;
  for (const fn of heard) fn();
};

export const picked = {
  subscribe(this: void, fn: () => void): () => void {
    heard.add(fn);
    return () => { heard.delete(fn); };
  },
  all: () => chosen,
  has: (id: string) => chosen.has(id),
  /** Presses one row. `range`: every row from the one pressed last gets what this one gets, in the order `rows` shows them. */
  press(id: string, rows: readonly string[], range: boolean): void {
    const on = !chosen.has(id);
    const [a, b] = [from === null ? -1 : rows.indexOf(from), rows.indexOf(id)];
    const ids = range && a >= 0 && b >= 0 ? rows.slice(Math.min(a, b), Math.max(a, b) + 1) : [id];
    const next = new Set(chosen);
    for (const x of ids) if (on) next.add(x); else next.delete(x);
    from = id;
    set(next);
  },
  /** Leaves out what is not in the list any more. */
  keep(rows: ReadonlySet<string>): void {
    if ([...chosen].every((id) => rows.has(id))) return;
    set(new Set([...chosen].filter((id) => rows.has(id))));
  },
  clear(): void {
    from = null;
    if (chosen.size) set(new Set());
  },
};
