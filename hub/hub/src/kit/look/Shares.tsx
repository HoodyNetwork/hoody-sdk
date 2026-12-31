// A sum and its parts: one bar true to scale, then each part with its mark, its name and its amount right beside it. A part
// whose note holds a link opens it as a whole row.
import type { ReactNode } from 'react';
import s from './Shares.module.css';

export interface ShareRow {
  id: string;
  label: string;
  amount: ReactNode;
  note?: ReactNode;
  /** The row's part of the bar is the quieter one, and so is its mark. */
  held?: boolean | undefined;
}

/** `value`: the first part, `maxValue`: both together, in one unit (cents); the rest is the quieter part. With nothing there is no bar. */
export function Shares({ value, maxValue, rows, label }: { value: number; maxValue: number; rows: readonly ShareRow[]; label: string }) {
  const held = maxValue - value;
  return (
    <>
      {maxValue > 0 && (
        <div className={s.bar} aria-hidden="true">
          {value > 0 && <span style={{ flexGrow: value }} />}
          {held > 0 && <span data-held="" style={{ flexGrow: held }} />}
        </div>
      )}
      <dl className={s.rows} aria-label={label}>
        {rows.map((r) => (
          <div key={r.id} className={s.row}>
            <span className={s.key} data-held={r.held ? '' : undefined} aria-hidden="true" />
            <dt>{r.label}</dt>
            <dd>{r.amount}</dd>
            {r.note !== undefined && <dd className={s.note}>{r.note}</dd>}
          </div>
        ))}
      </dl>
    </>
  );
}
