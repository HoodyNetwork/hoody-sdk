// Which computer, in a line of words: the computer's sign (ComputerSign) at the size of the text. Next to a computer, round = its
// state, square = which computer. Decorative: the computer's name always sits beside it. `plain` is the bare colour as a small
// square, for what has a colour and is no computer (a project, a realm).
import type { CSSProperties } from 'react';
import { computerColor } from '@core';
import { cx } from '../controls/Button';
import { ComputerSign } from './ComputerSign';
import s from './ComputerMark.module.css';

export interface ComputerMarkProps {
  /** The computer's colour as the API or a list gives it. The mark normalises it itself; anything that is not a hex
   * colour draws nothing. */
  color: string | null | undefined;
  /** sm = 16 px (lists, menus, pickers), md = 20 px (a title line). A plain one is 10 and 12 px. */
  size?: 'sm' | 'md';
  /** Only the colour: a project, a realm, the colour itself. */
  plain?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** The computer's sign in its colour, or nothing when it has no valid colour. */
export function ComputerMark({ color, size = 'sm', plain, className }: ComputerMarkProps) {
  const c = computerColor({ color: color ?? undefined });
  if (!c) return null;
  if (!plain) return <ComputerSign color={c} size={size === 'md' ? 20 : 16} className={className} />;
  return <span className={cx(s.mark, size === 'md' && s.md, className)} aria-hidden="true" data-computer-color={c} style={{ ['--computer' as string]: c } as CSSProperties} />;
}
