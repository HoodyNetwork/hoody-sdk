// The seven ways to connect, one picked: a sign, the name and what it is for.
import { PixelSign, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import s from './desk.module.css';

export interface WayChoice<V extends string> { id: V; sign: PixelSignName; name: string; note: string }

export function Ways<V extends string>({ label, ways, value, onPick, children }: { label: string; ways: readonly WayChoice<V>[]; value: V; onPick: (id: V) => void; children?: ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label} className={s.sockets}>
      {ways.map(({ id, sign, name, note }) => (
        <label key={id} className={s.socket}>
          <input type="radio" name="api-way" value={id} checked={value === id} onChange={() => onPick(id)} />
          <PixelSign name={sign} size={24} />
          <b>{name}</b>
          <span>{note}</span>
        </label>
      ))}
      {children}
    </div>
  );
}

/** The way to the Guide: at the heading where there is room, under the ways on a phone. */
export const GuideWay = ({ place, children }: { place: 'heading' | 'under'; children: ReactNode }) => <span className={place === 'heading' ? s.wideWays : s.phoneWays}>{children}</span>;
