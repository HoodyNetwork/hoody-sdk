// Terminal ComputerMark: one cell in the computer's colour, a screen in its frame (▣), drawn by prim FieldSwatch (its tier rule:
// the hex in truecolor, the nearest xterm hue in 16 colours, nothing in mono). `plain` is the full cell: a project, a realm.
// Decorative like the web's: the name always sits beside it, so colour is never the only cue. Inline inside a Text, its own text
// node outside one.
import { computerColor } from '@core';
import { FieldSwatch } from '../../term/prim/FieldSwatch';
import type * as Web from './ComputerMark';

export type { ComputerMarkProps } from './ComputerMark';

/** Terminal ComputerMark — draw a computer’s sign in its validated colour when available. */
export const ComputerMark: typeof Web.ComputerMark = ({ color, plain }) => {
  const c = computerColor({ color: color ?? undefined });
  return c ? <FieldSwatch value={c} cells={1} shape={plain ? 'block' : 'computer'} /> : null;
};
