// One server as a line of the statement: what it is and where, how full, until when and whether it renews, what it costs;
// under it the one step that fits, when there is one.
import { PixelSign, SR_ONLY } from '@kit';
import type { ReactNode } from 'react';
import s from './look.module.css';

export interface ServerCellProps {
  name: ReactNode;
  kind: ReactNode;
  /** What the column of the kind is called; read out before it. */
  kindIs: string;
  place: ReactNode;
  state: ReactNode;
  dates: ReactNode;
  price: ReactNode;
  renew: ReactNode;
  full: ReactNode;
  hint: ReactNode;
  step: ReactNode;
}

export function ServerCell({ name, kind, kindIs, place, state, dates, price, renew, full, hint, step }: ServerCellProps) {
  return (
    <div className={s.serverBox}>
      <div className={s.server}>
        <div className={s.who}>
          <PixelSign name="server" />
          <strong className={s.name}>{name}</strong>
          {place && <span className={s.small}>{place}</span>}
        </div>
        <div className={s.kind}>{kind && <><span className={SR_ONLY}>{kindIs} </span><bdi>{kind}</bdi></>}</div>
        <div className={s.full}>{full}</div>
        <div className={s.how}>
          {state}
          {dates && <span>{dates}</span>}
        </div>
        <div className={s.money}>
          {price && <bdi>{price}</bdi>}
          {renew}
        </div>
        {hint && <span className={s.hint}>{hint}</span>}
        {step}
      </div>
    </div>
  );
}
