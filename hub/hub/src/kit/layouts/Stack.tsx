// Stack and Row: spacing between children on the token scale, so pages never write margins. For a whole page use an
// archetype (TablePage, DetailPage, SettingsPage, …) or PageFrame; `padding="page"` is for the rare page that is neither.
import type { ReactNode } from 'react';
import type { ToolbarSize } from './PageHeader';
import { cx } from '../controls/Button';
import s from './Stack.module.css';

type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface StackProps {
  /** Space between adjacent children. */
  gap?: Gap;
  /** Inner padding: 'page' matches the page gutters. */
  padding?: 'none' | 'sm' | 'md' | 'page';
  /** Alignment across the layout axis. */
  align?: 'start' | 'center' | 'end' | 'stretch';
  /** Extra class for the component root. */
  className?: string;
  /** Content supplied by the caller. */
  children: ReactNode;
}

/** Space related children vertically. */
export function Stack({ gap = 4, padding = 'none', align = 'stretch', className, children }: StackProps) {
  return <div className={cx(s.stack, s[`g${gap}`], s[`p_${padding}`], s[`a_${align}`], className)}>{children}</div>;
}

export interface RowProps extends StackProps {
  /** Distribution of children along the row. */
  justify?: 'start' | 'center' | 'end' | 'between';
  /** Allow content to continue on another line. */
  wrap?: boolean;
  /** For a wrapping row of rows of very short choices, such as the days of a week: on a phone they all stand in one line
   *  and share its width. */
  oneLine?: boolean;
}

export interface FieldRowProps extends Omit<RowProps, 'align' | 'oneLine'> {
  /** Choose the component size for the available space. */
  size?: ToolbarSize;
}

/** A wrapping line of labelled controls and their actions. */
export function FieldRow({ gap = 2, size = 'default', padding = 'none', justify = 'start', wrap = true, className, children }: FieldRowProps) {
  return (
    <div data-tb-size={size} className={cx(s.row, s.a_end, s[`g${gap}`], s[`p_${padding}`], s[`j_${justify}`], wrap && s.wrap, className)}>
      {children}
    </div>
  );
}

/** Align related content horizontally with a shared gap. */
export function Row({ gap = 2, padding = 'none', align = 'center', justify = 'start', wrap, oneLine, className, children }: RowProps) {
  const row = (
    <div className={cx(s.row, s[`g${gap}`], s[`p_${padding}`], s[`a_${align}`], s[`j_${justify}`], wrap && s.wrap, oneLine && s.oneLine, className)}>
      {children}
    </div>
  );
  return oneLine ? <div className={s.lineRoom}>{row}</div> : row;
}
