// A status as a list or table shows it: the tone's mark, then the word ("● Running", "✗ Failed"). The mark comes first
// and the cell is start-aligned in its column, so in a column the marks stand under each other whatever the words'
// lengths; `width` pads the cell to its column (the widest status word of the table). The word is always there: the
// mark and the word say the state without colour, so it reads in mono.
//   ●  a steady state (running, working): `dot`;
//   ○  a steady state that is down (stopped, off): `down`;
//   ◷  a state that is moving (starting, stopping, restarting): `moving`;
//   ✗  failed: the danger tone, `dot` or not;
//   the tone's own mark otherwise (! warn, ✓ ok, i info, · neutral).
// So up, down, needs a look, moving and failed are five shapes without colour. The caller says which it is: a tone is a
// colour, and does not say whether a thing is up.
import { createElement, type ReactElement } from 'react';
import { cellWidth } from './TableCells';
import { Text } from './Text';
import { TONE_COLOUR, TONE_MARK, type Tone } from './tokens';

export interface StatusCellProps {
  tone: Tone;
  word: string;
  /** A steady state: the dot instead of the tone's mark. */
  dot?: boolean;
  /** A steady state that is down: the hollow dot. */
  down?: boolean;
  /** A state on its way to another: the clock mark. */
  moving?: boolean;
  /** Pad the cell to this many cells (its column's widest status). */
  width?: number;
}

/** The mark a status carries. */
export const statusMark = (tone: Tone, dot?: boolean, moving?: boolean, down?: boolean): string => (moving ? '◷' : tone === 'danger' ? TONE_MARK.danger : down ? '○' : dot ? '●' : TONE_MARK[tone]);
/** Cells a status takes: its mark, a space and its word. */
export const statusCells = (word: string): number => 2 + cellWidth(word);

/** Aligns a status mark and its word in a table or list. */
export function StatusCell({ tone, word, dot, down, moving, width }: StatusCellProps): ReactElement {
  const text = `${statusMark(tone, dot, moving, down)} ${word}`;
  const pad = width !== undefined ? Math.max(0, width - cellWidth(text)) : 0;
  // One line in a column (`width`). On its own it never shrinks either, but where its place is narrower than its
  // words (a squeezed value beside a row's actions) it wraps onto a second line: no word is cut off.
  return createElement(Text, { colour: TONE_COLOUR[tone], shrink: 0, ...(width !== undefined ? { maxLines: 1 } : {}) }, text + ' '.repeat(pad));
}
