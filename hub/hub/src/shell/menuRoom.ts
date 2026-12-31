// Whether the window is too low for all rows of a left menu. Only the window's height and the menu's own fixed rows count, never
// a list that loads (computers, chats, realms): what arrives late moves no row from its group.
import { useState } from 'react';
import { useMedia } from '@kit/media';

/** The logo's line, the panel's title, and the air between and around the list's parts. */
const TOP = 136;
/** A row as it is in a low window (up to 900 px, where folding matters; in a higher one it is a little taller), and by touch. */
const ROW = 36;
const TOUCH_ROW = 44;
/** A group's heading (--title-h) with the air above and below it. */
const HEAD = 44;
/** Rows folded away come back only in a window this much higher: at the edge nothing jumps to and fro. */
const APART = 40;

/** The height a menu needs for its rows and headings. */
export const menuNeeds = (rows: number, heads: number, touch: boolean): number => TOP + rows * (touch ? TOUCH_ROW : ROW) + heads * HEAD;

/** True in a window lower than `needs` px, and from then on until it is clearly higher. */
export function useTooLow(needs: number): boolean {
  const under = useMedia(`(height < ${needs}px)`);
  const near = useMedia(`(height < ${needs + APART}px)`);
  const [was, setWas] = useState(under);
  const low = under || (near && was);
  if (low !== was) setWas(low);
  return low;
}
