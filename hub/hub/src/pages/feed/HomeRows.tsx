// The place of the Feed's rows on Home, as wide as "Ask your agent" above it.
import type { ReactNode } from 'react';
import s from './feed.module.css';

export function HomeRows({ children }: { children: ReactNode }) {
  return <div className={s.homeRows} data-feed-rows="">{children}</div>;
}
