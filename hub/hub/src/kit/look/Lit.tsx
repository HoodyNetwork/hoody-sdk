// A group that stands out from the ground around it, as one block: a pale coloured head with its number, the lines on the card's own
// ground under it. Yellow is what waits for the person, green what runs. It stands inside a card; a card that is one group itself has
// the same head by its `tone` (Area).
import { useId, type ReactNode } from 'react';
import s from './Lit.module.css';

export type Tone = 'needs' | 'runs';
export interface LitProps {
  tone?: Tone;
  title: string;
  /** Left out while it is not known yet. */
  count?: number | undefined;
  /** At the end of the head: the way to the rest. */
  end?: ReactNode;
  children: ReactNode;
}

export function Lit({ tone = 'needs', title, count, end, children }: LitProps) {
  const id = useId();
  return (
    <section className={`${s.tone} ${s.lit}`} data-lit={tone} aria-labelledby={id}>
      <header className={s.head}><h3 id={id}>{title}</h3>{count === undefined ? null : <span className={s.count}>{count}</span>}{end ? <span className={s.end}>{end}</span> : null}</header>
      {children}
    </section>
  );
}
