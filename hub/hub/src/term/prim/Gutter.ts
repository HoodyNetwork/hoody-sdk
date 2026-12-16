// The one-cell mark column that starts every list row and every member of a vertical set (look.ts GLYPH.current):
//   current  "▌" bold in ink: the chosen member of a vertical set (a side tab, a section, a step, the sidebar's page);
//   cursor   "▌" in the focus colour: the row the keys are on in a focused list, drawn with the row on the `selected`
//            plate (rowGround);
//   open     the open row of a list beside its detail, while the keys are elsewhere: its `selected` plate says so in the
//            colour tiers, so the cell is blank there; in mono it is "│";
//   none     a blank cell. The cell is always there, so a row's words never shift when the mark comes or goes.
// A list that does not have the focus draws no cursor at all: the mark comes back, on the same row, with the focus.
// The mark is a glyph, so the state reads without colour. It is drawn as a TableMark: left out of a mouse selection, and
// on a row drawn in reverse video (ReverseRow.ts) the bar stays a bar.
import { createElement, type ReactElement } from 'react';
import { TableMark } from './TableMark';
import { GLYPH } from './look';
import { colourTier } from './tokens';
import type { Colour } from './tokens';

export type GutterMark = 'none' | 'current' | 'cursor' | 'open';

/** The mark's cell as text. */
export const gutterText = (mark: GutterMark): string => (mark === 'none' ? ' ' : mark === 'open' ? (colourTier() === 'mono' ? '│' : ' ') : GLYPH.current);
/** The mark's colour; undefined for a blank cell (it takes its row's). */
export const gutterColour = (mark: GutterMark): Colour | undefined => (mark === 'cursor' ? 'focus' : mark === 'current' || mark === 'open' ? 'ink' : undefined);

/** Aligns row selection and cursor marks in a single column. */
export function Gutter({ mark }: { mark: GutterMark }): ReactElement {
  return createElement(TableMark, { colour: gutterColour(mark), bold: mark === 'current', children: gutterText(mark) });
}

/** The ground of a list row: the `selected` plate under the cursor row of a focused list and under the open row of a
 *  list beside its detail; nothing otherwise. */
export function rowGround({ cursor, focused, open }: { cursor: boolean; focused: boolean; open?: boolean }): { bg?: 'selected' } {
  return (cursor && focused) || open ? { bg: 'selected' } : {};
}
