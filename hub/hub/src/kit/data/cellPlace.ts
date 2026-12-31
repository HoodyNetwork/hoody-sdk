// Where a DataTable cell is drawn: in a table column, under its header, or in a headerless list row or card field.
// A cell that leans on its header (a price whose term the header names: Billing > Bare metal, "From · 30 days" over
// "$29.90") draws its full words where no header is above it. DataTable provides 'table' around its table body when
// it draws columns, and 'list' when the same body draws list rows, cards or icons (its header row then visually
// hidden); anywhere else a cell is drawn reads the default, 'list'.
import { createContext, useContext } from 'react';

/** 'table': a table column's cell, its header above it. 'list': a list row's or a card's field (no header). */
export type CellPlace = 'table' | 'list';

export const CellPlaceContext = createContext<CellPlace>('list');

/** The second-line columns (ColumnMeta.lineOf) that stand in the table now. None in a list, a card, or anywhere else. */
export const NO_LINES: ReadonlySet<string> = new Set();
export const LineColumnsContext = createContext<ReadonlySet<string>>(NO_LINES);

/** Whether the second-line column `id` (ColumnMeta.lineOf) stands: the cell it belongs to then leaves that line out. */
export function useLineColumn(id: string): boolean {
  return useContext(LineColumnsContext).has(id);
}

/** Where the cell being drawn sits (CellPlace). */
export function useCellPlace(): CellPlace {
  return useContext(CellPlaceContext);
}
