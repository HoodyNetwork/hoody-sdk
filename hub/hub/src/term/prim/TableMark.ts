// TableMark: drawn decoration that is not part of the data (a row's cursor bar, a scrollbar, a checkbox, a sort arrow).
// It is left out of the engine's own mouse selection, so selecting a row or cells copies the values and the single
// spaces between them, never the marks. (A terminal's native selection copies whatever is on screen; marks stay at
// the edges of a row for that reason.)
import { type ReactElement } from 'react';
import { el, TextAttributes } from './otui';
import { fill, isTermDefault, plainInk, textColour, type Colour } from './tokens';
import { reversesRow, useReversed } from './ReverseRow';

export interface TableMarkProps {
  children: string;
  colour?: Colour;
  bg?: Colour;
  bold?: boolean;
  underline?: boolean;
  /** Fixed width in cells (the mark is padded or cut by the engine). */
  width?: number;
}

/** Draws table decorations outside the selectable data. */
export function TableMark(p: TableMarkProps): ReactElement {
  const props: Record<string, unknown> = { selectable: false, wrapMode: 'none', flexShrink: 0, attributes: (p.bold ? TextAttributes.BOLD : 0) | (p.underline ? TextAttributes.UNDERLINE : 0) };
  // A mark naming no colour (a ClipRow's "…") is ink where the Hub paints the ground, as a root Text is: the engine's
  // own default is white when the terminal never said its colours, so on the light theme the "…" was white on white.
  const fg = textColour(p.colour) ?? plainInk();
  const bg = fill(p.bg);
  if (fg !== undefined) props.fg = fg;
  if (bg !== undefined) props.bg = bg;
  if (p.width !== undefined) props.width = p.width;
  // On a reversed row (ReverseRow.ts), or on `selected` itself (a focused mark), a mark takes reverse video, as words
  // do, unless it stands on a plate of its own. Its words are the text colour (a tinted mark reversed is a tinted block
  // in the band). A run of block elements keeps its own colour and is not reversed: a swatch stays its colour, and the
  // focus bar "▌" stays a bar (reversed, its drawn half took the band's colour and the focused row lost its mark).
  const inRow = useReversed();
  if ((inRow && (bg === undefined || isTermDefault(bg))) || reversesRow(p.bg)) {
    delete props.bg;
    const ink = plainInk();
    const at = props.attributes as number;
    const runs = p.children.match(/[\u2580-\u259f]+|[^\u2580-\u259f]+/gu) ?? [];
    const block = (r: string): boolean => /^[\u2580-\u259f]/u.test(r);
    const words = { attributes: at | TextAttributes.INVERSE, ...(ink !== undefined ? { fg: ink } : {}) };
    if (!runs.some(block)) Object.assign(props, words);
    else return el('text', props, ...runs.map((r, i) => el('span', block(r) ? { key: i, attributes: at } : { key: i, ...words }, r)));
  }
  return el('text', props, p.children);
}
