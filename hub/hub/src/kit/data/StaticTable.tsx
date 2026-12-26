// StaticTable: a small table written into the page, whole and never loading (which agent keeps its files where). A real
// <table>: column headers (scope col) and a row-header first column (scope row), named by `label`. Text only, no
// sorting, no toolbar, no actions: a list the person reads. A text cell breaks at spaces and after a path separator
// (`/`, `\`, `:`, `_`, `=`, `&`, `?`, `,`: a soft break the part writes), so columns share the width by their content
// and a path never splits inside a word; only a run of more than LONG_RUN characters with no such break may break
// anywhere (the last resort that keeps the page from widening). A non-text cell wraps as its own content does.
// A row without values may say so in one cell (`rest`), with the one button that brings them.
// Use DataTable for records the API returns, Facts for label/value pairs, Ledger for amounts, ShortcutTable for keys.
import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../controls/Button';
import { latinDir } from './latinDir';
import { OwnDirection } from './OwnDirection';
import s from './StaticTable.module.css';

/** A run longer than this with no space or separator (a hash, a token) may break anywhere. */
const LONG_RUN = 24;
const SEP = /([/\\:_=&?,])/;

/** A text cell with a soft break after each separator; an overlong run marked to break anywhere. */
function breakable(text: string): ReactNode {
  const out: ReactNode[] = [];
  let k = 0;
  for (const word of text.split(/(\s+)/)) {
    if (/^\s+$/.test(word) || word === '') {
      out.push(word);
      continue;
    }
    for (const p of word.split(SEP)) {
      if (p === '') continue;
      if (p.length === 1 && SEP.test(p)) {
        out.push(p, <wbr key={`w${k++}`} />);
      } else if (p.length > LONG_RUN) {
        out.push(
          <span key={`r${k++}`} className={s.longRun}>
            {p}
          </span>,
        );
      } else out.push(p);
    }
  }
  return out;
}

/** A cell as written keeps its own direction on a right-to-left page ("_dmarc", "10 mx1.example.net"), code or not. */
const cell = (v: ReactNode, mono?: boolean) => (typeof v !== 'string' ? v : mono || latinDir(v) ? <OwnDirection text={v}>{breakable(v)}</OwnDirection> : breakable(v));

export interface StaticTableColumn {
  id: string;
  /** The column header; the first column's header names the row headers ("Agent"). */
  label: string;
  /** `end`: a column of numbers, so that their digits stand under one another. */
  align?: 'end';
  /** With `wideFirst`: this column's part of the room, about how many letters its longest text has. Every column has one, or
   *  all share as they do without. */
  part?: number;
}

export interface StaticTableRow {
  id: string;
  /** One cell per column, in column order; the first is the row's header. */
  cells: readonly ReactNode[];
  /** One cell in place of all after the first: why this row has no values, and the way on. */
  rest?: ReactNode;
  /** Today's row of a plan: in heavier letters, and told to a screen reader. The first cell says it in words too. */
  now?: boolean;
}

export interface StaticTableProps {
  /** The table's accessible name (what it lists). */
  label: string;
  /** Column definitions in display order. */
  columns: readonly StaticTableColumn[];
  /** Rows to display in order. */
  rows: readonly StaticTableRow[];
  /** Every cell in the mono face (paths, names as typed); the column headers stay in the text face. */
  mono?: boolean;
  /** Where the table has less than 480 px, each row is a block: its first cell, then a line per column with the
   *  column's name before the value. For a table of four columns and more in a card. */
  stack?: boolean;
  /** The first column takes the room that is left and the others are as wide as what they hold, so they stand together at
   *  the end of the row; from 420 px on all columns share the room. For a name or number with a few short values. */
  wideFirst?: boolean;
}

/** Show a small read-only table with named columns. */
export function StaticTable({ label, columns, rows, mono, stack, wideFirst }: StaticTableProps) {
  // Blocks and a wide first column are drawn by the stylesheet alone, and `display` takes a table's own roles away: they
  // are named here.
  const role = (name: string) => (stack || wideFirst ? name : undefined);
  const end = (c: StaticTableColumn) => (c.align === 'end' ? s.end : undefined);
  const parts: Readonly<Record<string, string>> = columns.every((c) => c.part !== undefined) ? { '--parts': columns.map((c) => `minmax(min-content, ${c.part}fr)`).join(' ') } : {};
  const table = (
    <table className={cx(s.table, mono && s.mono, wideFirst && s.wideFirst)} style={wideFirst ? ({ '--others': Math.max(1, columns.length - 1), ...parts } as CSSProperties) : undefined} aria-label={label} data-static-table="" role={role('table')}>
      <thead role={role('rowgroup')}>
        <tr role={role('row')}>
          {columns.map((c) => (
            <th key={c.id} scope="col" role={role('columnheader')} className={end(c)}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role={role('rowgroup')}>
        {rows.map((r) => (
          <tr key={r.id} role={role('row')} className={r.now ? s.now : undefined} aria-current={r.now ? 'date' : undefined}>
            {(r.rest === undefined ? columns : columns.slice(0, 1)).map((c, i) =>
              i === 0 ? (
                <th key={c.id} scope="row" role={role('rowheader')} className={end(c)}>
                  {cell(r.cells[0], mono)}
                </th>
              ) : (
                <td key={c.id} role={role('cell')} className={end(c)} data-label={stack ? c.label : undefined}>
                  {/* A stacked cell is a grid: its name, then its value. An overlong run has a span of its own, which would be a grid item beside the rest. */}
                  {stack ? <span>{cell(r.cells[i], mono)}</span> : cell(r.cells[i], mono)}
                </td>
              ),
            )}
            {r.rest !== undefined && <td colSpan={Math.max(1, columns.length - 1)} role={role('cell')} aria-colspan={role('cell') === undefined ? undefined : Math.max(1, columns.length - 1)} className={s.rest}>{cell(r.rest)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return stack || wideFirst ? <div className={stack ? s.stack : s.room}>{table}</div> : table;
}
