// GateDock: a question on the upper edge of the message box, in an agent's chat and in a Bot's. It stands whole from its first drawing;
// what is still written moves over it, and what it cannot show at once scrolls inside, its answers always in sight.
import type { ReactNode } from 'react';
import s from './GateDock.module.css';

export interface GateDockProps {
  children: ReactNode;
  /** Said over the cards: how many wait, where all of them stand here. */
  more?: string;
  /** At the end of the first line: the turn's Stop. */
  end?: ReactNode;
  narrow?: boolean;
}

export function GateDock({ children, more, end, narrow = false }: GateDockProps) {
  return (
    <div className={s.dock} data-gate-dock="" data-narrow={narrow ? '' : undefined}>
      {more && <p className={s.more}>{more}</p>}
      {end && <span className={s.end}>{end}</span>}
      {children}
    </div>
  );
}
