// A few amounts over time as columns on a scale: its lines lie behind them with their amounts at the start, each column has its
// own amount over it and its name under it. One without an amount is a low mark and says so under the pointer.
import type { CSSProperties } from 'react';
import s from './Columns.module.css';

export interface Column {
  id: string;
  /** Under the column, short ("Aug"). */
  name: string;
  value: number;
  /** The value in words, over the column. */
  amount: string;
  /** The whole column for a screen reader ("August 2026: $5.00 earned"). */
  says: string;
}

/** The scale's step: a round number (1, 2 or 5 and noughts, `least` at the smallest) that gives two or three lines over the ground. */
export function stepOf(top: number, least: number): number {
  const ten = 10 ** Math.floor(Math.log10(Math.max(least, top)));
  return [ten / 5, ten / 2, ten, ten * 2, ten * 5].find((x) => x >= least && top / x <= 3) ?? ten * 10;
}

export function Columns({ items, least, scaleLabel }: { items: readonly Column[]; least: number; scaleLabel: (value: number) => string }) {
  const most = Math.max(1, ...items.map((x) => x.value));
  const step = stepOf(most, least);
  const top = step * Math.ceil(most / step);
  return (
    <div className={s.plot} style={{ '--columns': items.length } as CSSProperties}>
      {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((at) => <span key={at} className={s.scale} style={{ '--at': at / top } as CSSProperties} aria-hidden="true">{scaleLabel(at)}</span>)}
      <ul className={s.columns}>
        {items.map((x) => (
          <li key={x.id} className={s.column} aria-label={x.says}>
            <span className={s.amount} data-none={x.value > 0 ? undefined : ''} aria-hidden="true">{x.amount}</span>
            <span className={s.bar} data-none={x.value > 0 ? undefined : ''} style={{ '--part': x.value / top } as CSSProperties} />
            <span className={s.name} aria-hidden="true">{x.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
