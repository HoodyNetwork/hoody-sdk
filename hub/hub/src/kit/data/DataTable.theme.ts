// A theme's say over the tables below it: a composed page (kit/layouts/composed) sets the density
// default its arrangement asks for (the template's own `density`, else the theme's `layout.density`), and a preview of a
// theme marks its tables as drawn in a preview, so they write nothing. No provider: no theme default, not a preview,
// so every table is drawn and stored exactly as before.
import { createContext, useContext } from 'react';

export interface TableTheme {
  /** The density a table draws in while the person has not chosen one (DataTable `densityDefault`). */
  densityDefault?: 'normal' | 'compact';
  /** The tables are drawn in a theme preview: nothing is written (DataTable `preview`). */
  preview?: boolean;
}

const NONE: TableTheme = {};

export const TableThemeContext = createContext<TableTheme>(NONE);

/** The theme's table settings where this table is drawn ({} without a composed page above it). */
export function useTableTheme(): TableTheme {
  return useContext(TableThemeContext);
}
