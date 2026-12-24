// The facts of a list row in the terminal: fields of line 2, joined by " · ", on as many lines as they need (listWraps). A list row
// draws its name cell on one line, so facts stacked under the name there were cut to "…" (RowFacts.tsx says how the web draws them).
import type { ColumnDef } from '@kit';
import type * as Web from './RowFacts';

export type { RowFact } from './RowFacts';

export const FACTS_IN_CELL: typeof Web.FACTS_IN_CELL = false;

export const rowFactFields: typeof Web.rowFactFields = <T,>(facts: readonly Web.RowFact<T>[]): ColumnDef<T, unknown>[] =>
  facts.map((f) => ({
    id: f.id,
    header: '',
    enableSorting: false,
    meta: { table: false, list: 'meta', listWraps: true },
    cell: (x) => f.cell(x.row.original),
  }));
