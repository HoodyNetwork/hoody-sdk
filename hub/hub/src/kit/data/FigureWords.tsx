// FigureWords: a figure and what it counts, read as one phrase on one line ("3 unread", "12 of 100 sent today"), never a figure with
// its word under it: two of those side by side read as "3, 12 of 100". WidgetStat (a card) and Reading (a page's area) are made of it.
import type { ReactNode } from 'react';
import { cx } from '../controls/Button.pure';
import s from './FigureWords.module.css';

export interface FigureWordsProps {
  /** The figure, already formatted ("3", "$12.40"). */
  value: ReactNode;
  /** What it counts, in a few words that go on from the figure ("unread"). */
  words: ReactNode;
  /** The limit it is part of, said right after the figure and quieter ("of 100"). */
  of?: ReactNode;
  /** `lead`: the one figure a place is about; `md`: one of several; `quiet`: a line of text, for what matters less than the figure above it. */
  size?: 'lead' | 'md' | 'quiet';
  tone?: 'good' | 'warn' | 'bad';
}

export function FigureWords({ value, words, of, size = 'md', tone }: FigureWordsProps) {
  return (
    <span className={cx(s.phrase, s[size])} data-tone={tone}>
      <span className={s.figure}>{value}</span>{' '}
      {of !== undefined && <><span className={s.of}>{of}</span>{' '}</>}
      <span className={s.words}>{words}</span>
    </span>
  );
}
