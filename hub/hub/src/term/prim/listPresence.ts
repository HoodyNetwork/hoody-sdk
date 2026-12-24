// listPresence: which list keys do something on the screen now. Whatever takes them (the kit DataTable, a page's own list,
// a settings page's section menu, an open detail) registers how to read what it answers; the `?` sheet asks when it opens
// and lists only those keys (it named "Space Select the row" on pages with no list, and beside tables that select
// nothing). Read, never watched: a table costs nothing until the sheet is opened.

/** The list keys that do something on the screen. */
export interface ListKeys {
  /** j and k move from row to row. */
  move: boolean;
  /** Enter opens a row. */
  open: boolean;
  /** Space selects a row. */
  select: boolean;
  /** `.` opens a row's menu. */
  menu: boolean;
  /** Esc closes the detail that is open. */
  close: boolean;
}
type Up = { visible?: boolean; isDestroyed?: boolean; parent?: Up | null };
/** One list: its box, and the keys it answers now (one left out: not answered; null: it has no rows). */
interface List { node: () => unknown; keys: () => Partial<ListKeys> | null }

const lists = new Set<List>();

/** A list is on the page from now until the returned function runs (an effect's cleanup). */
export function registerList(l: List): () => void {
  lists.add(l);
  return () => { lists.delete(l); };
}

/** Not drawn: gone, or inside a hidden box (the list pane a detail alone on a narrow page hides). */
export const unseen = (n: unknown): boolean => {
  if (!n) return true;
  for (let a = n as Up | null; a; a = a.parent ?? null) if (a.isDestroyed === true || a.visible === false) return true;
  return false;
};

/** What the lists on screen answer, together; null with none. */
export function listKeysNow(): ListKeys | null {
  const now = [...lists].map((l) => (unseen(l.node()) ? null : l.keys())).filter((k): k is Partial<ListKeys> => k !== null);
  if (now.length === 0) return null;
  const any = (key: keyof ListKeys): boolean => now.some((k) => k[key] === true);
  return { move: any('move'), open: any('open'), select: any('select'), menu: any('menu'), close: any('close') };
}
