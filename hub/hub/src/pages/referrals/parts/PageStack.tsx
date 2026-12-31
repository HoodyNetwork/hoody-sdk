// The page body's stack: the writes' outcomes, then the state's blocks, as far apart as the cards beside each other. Its .term
// sibling spaces them by the terminal's height.
import type { ReactNode } from 'react';
import s from './look.module.css';

export function PageStack({ children }: { children: ReactNode }) {
  return <div className={s.blocks}>{children}</div>;
}
