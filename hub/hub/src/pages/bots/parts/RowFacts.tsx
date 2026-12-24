// The facts of a list row whose name cell holds them on lines of their own (Chat apps, People and Chats; a Bot's addresses). On the web they are
// drawn under the name, in its pinned cell (a list row there draws every line of that cell), so this adds no field. The terminal
// sibling (RowFacts.term.tsx) adds them as fields of line 2: a terminal list row draws the name cell on one line, which cut
// everything after the name to "…".
import type { ReactNode } from 'react';
import type { ColumnDef } from '@kit';

/** One fact of a row: its field's name and what it draws (nothing: the fact is left out). */
export interface RowFact<T> {
  id: string;
  cell: (row: T) => ReactNode;
}

/** Whether the name cell draws the facts itself, under the name. */
export const FACTS_IN_CELL: boolean = true;

/** The list-only fields that draw the facts: none on the web. */
export function rowFactFields<T>(_facts: readonly RowFact<T>[]): ColumnDef<T, unknown>[] {
  return [];
}
