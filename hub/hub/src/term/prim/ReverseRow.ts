// ReverseRow: the current row where the Hub paints no ground (16 colours, mono). There no palette grey is safe as a
// plate (a theme's slot 7 can be darker than its text), so a Box on `selected` draws its cells in reverse video and the
// words inside it take the same attribute. The terminal swaps its own pair: every word on the row keeps the contrast it
// has on the terminal's ground, on any palette, and the row reads as a band at a glance.
import { createContext, useContext } from 'react';
import { RGBA } from '@opentui/core';
import { TextAttributes } from './otui';
import { paintsGround, type Colour } from './tokens';

const Ctx = createContext(false);
/** Inside a row drawn in reverse video. */
export const useReversed = (): boolean => useContext(Ctx);
export const ReversedRow = Ctx.Provider;
/** True when a box or words on `bg` are drawn in reverse video on this tier (the current row, a picked item). */
export const reversesRow = (bg: Colour | undefined): boolean => bg === 'selected' && !paintsGround();

const FG = RGBA.defaultForeground();
const BG = RGBA.defaultBackground();
/** A reversed box's own cells (its renderBefore, so its children draw over them): spaces in the terminal's swapped pair. */
export function reverseCells(this: { x: number; y: number; width: number; height: number }, buf: { setCell(x: number, y: number, ch: string, fg: RGBA, bg: RGBA, attributes?: number): void }): void {
  for (let r = 0; r < this.height; r++) for (let c = 0; c < this.width; c++) buf.setCell(this.x + c, this.y + r, ' ', FG, BG, TextAttributes.INVERSE);
}
/** A swatch (full blocks only, a project's colour dot) keeps its own colour on the band: reversed, a full block would
 *  show the terminal's ground instead of its colour. Words that hold a half block among letters are reversed whole; a
 *  mark (TableMark) keeps every run of block elements unreversed, so a row's focus bar stays a bar. */
export const isSwatch = (s: string | null): boolean => s !== null && s !== '' && /^█+$/u.test(s);
