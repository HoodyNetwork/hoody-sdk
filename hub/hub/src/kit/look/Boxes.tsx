// Things to pick from, side by side, each in a box of its own: the same padding on all four sides, one height, even gaps. The
// whole box is its link. For names with a line of words; a list that is read from top to bottom stays Rows.
import type { ReactNode } from 'react';
import s from './Boxes.module.css';

export interface BoxesProps {
  children: ReactNode;
  /** Accessible name of the list. */
  label: string;
  /** Three full rows at every width: what does not fill a row is left out. Give at least 18 and a way to all of them. */
  full?: boolean;
}

export function Boxes({ children, label, full }: BoxesProps) {
  return <div className={s.room}><ul className={s.boxes} aria-label={label} data-full={full ? '' : undefined}>{children}</ul></div>;
}

export interface BoxProps {
  name: string;
  /** What it is, in a few words: up to two lines. */
  line: string;
  href: string;
  /** Its mark, 32 px: it stands before the words. */
  children: ReactNode;
}

export function Box({ name, line, href, children }: BoxProps) {
  return (
    <li className={s.box}>
      {children}
      <span className={s.words}>
        <a className={s.name} href={href}>{name}</a>
        <span className={s.line}>{line}</span>
      </span>
    </li>
  );
}
