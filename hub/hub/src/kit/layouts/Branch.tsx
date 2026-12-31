// What belongs to the row above it, in a menu: a line comes down from that row's face, with a short branch to each row here.
// So a Bot's agents read as its own, and a chat the person started has no line. The line is half as strong as the one from a
// server to its computers. The row above has its face in the menu's usual column (its middle 22 px from the edge; --branch-at says another).
import type { ReactNode } from 'react';
import s from './Branch.module.css';

/** `label`: whose they are, for those who do not see the line ("Agents of Chief"). `children`: list items; one with
 *  `data-aside` is a sentence about the row above: the line passes it without a branch. */
export function Branch({ label, id, children }: { label: string; id?: string; children: ReactNode }) {
  return <ul className={s.branch} id={id} role="list" aria-label={label}>{children}</ul>;
}
