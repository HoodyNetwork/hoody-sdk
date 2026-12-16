// The detail header's location, project and realms wrap as whole items.
import type { ReactNode } from 'react';
import s from './parts.module.css';

export function HeadLine({ children }: { children: ReactNode }) {
  return <span className={s.headLine}>{children}</span>;
}

export function HeadItem({ children }: { children: ReactNode }) {
  return <span className={s.headItem}>{children}</span>;
}
