// The address a pressed row opens, on the row's quiet line (TabA.tsx PressRow): one line, cut with "…" where the row is
// narrow. Not part of the press target's name: bullets read aloud say nothing, and Copy beside the row takes it whole.
import type { ReactNode } from 'react';
import s from './TabA.module.css';

export function RowAddress({ children }: { children: ReactNode }) {
  return <span className={s.rowAddress} aria-hidden="true">{children}</span>;
}
