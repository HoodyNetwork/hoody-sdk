// The one sign of a computer: its own colour as the ground, a screen with its keyboard drawn in it. Every list, menu, card, picker
// and bar draws this one, so a computer is known as a computer before its name is read. Decorative: the name stands beside it.
//   - The drawing takes white or near-black, whichever reads on the colour (never under 3:1), so any colour a person picks works.
import { createContext, useContext, type CSSProperties } from 'react';
import { computerColor } from '@core';
import { cx } from '../controls/Button';
import s from './ComputerSign.module.css';

export type ComputerSignSize = 16 | 20 | 24 | 36;

export interface ComputerSignProps {
  /** The computer's colour as the API or a list gives it; anything that is not a hex colour draws the sign in grey. */
  color: string | null | undefined;
  /** 16 px beside words, 20 px in a menu, 24 px in a row or a picker, 36 px at the head of a card. */
  size?: ComputerSignSize;
  /** The computer does not run: its colour pales and stays its own. Its state is also said beside it. */
  off?: boolean | undefined;
  /** Extra class for the component root. */
  className?: string | undefined;
}

/** A place that draws every sign it is handed in one size (the field of a dropdown) says so here. */
export const ComputerSignSizeContext = createContext<ComputerSignSize | undefined>(undefined);

/** The whole computer on a grid of 24: what is drawn as a line, and what is filled. A screen alone is the sign of the Desktop. */
const LINE = 'M5.25 3.25H18.75Q20.75 3.25 20.75 5.25V13.25Q20.75 15.25 18.75 15.25H5.25Q3.25 15.25 3.25 13.25V5.25Q3.25 3.25 5.25 3.25Z';
const SOLID = 'M3.75 19H5V20H2.5ZM9 19H15V20H9ZM19 19H20.25L21.5 20H19Z';

/** The drawing alone, in the ink around it, for a larger picture (`<svg>`) that has a computer in it: a grid of 24 by 24 units from
 *  the place it is put at. A screen as a line, its keyboard below it in three filled parts. */
export function ComputerDrawing() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={LINE} />
      <path fill="currentColor" d={SOLID} />
    </g>
  );
}

/** The ink that reads on a colour: white where it keeps 3:1, else near-black (which then has more than 5:1). */
export function inkOn(hex: string): 'light' | 'dark' {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 3 ? 'light' : 'dark';
}

/** A computer's sign in its colour. */
export function ComputerSign({ color, size = 24, off, className }: ComputerSignProps) {
  const px = useContext(ComputerSignSizeContext) ?? size;
  const c = computerColor({ color: color ?? undefined });
  return (
    <span className={cx(s.sign, className)} aria-hidden="true" data-computer-sign={px} data-computer-color={c ?? undefined} data-ink={c ? inkOn(c) : undefined} data-off={off || undefined}
      style={c ? ({ ['--computer' as string]: c } as CSSProperties) : undefined}>
      <svg viewBox="-1.6 -1.6 27.2 27.2" width={px} height={px} focusable="false"><ComputerDrawing /></svg>
    </span>
  );
}
