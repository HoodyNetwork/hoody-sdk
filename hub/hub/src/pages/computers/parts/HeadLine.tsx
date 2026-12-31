// The detail header's location, project and realms wrap as whole items.
import type { ReactNode } from 'react';
import s from './parts.module.css';

export function HeadLine({ children }: { children: ReactNode }) {
  return <span className={s.headLine}>{children}</span>;
}

/** `address`: it holds an address, which is what gives way where there is little room. */
export function HeadItem({ children, address }: { children: ReactNode; address?: boolean }) {
  return <span className={s.headItem} data-address={address ? '' : undefined}>{children}</span>;
}
