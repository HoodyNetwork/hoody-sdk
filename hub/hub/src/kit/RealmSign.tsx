import type { CSSProperties } from 'react';
import type { RealmColor } from './data/Display';
import { HandSign, placeOf } from './pro/HandSign';
import s from './RealmSign.module.css';

/** The two houses of the drawing (signs/hand, realms), as areas for the realm's color. */
const WALLS = {
  24: 'M2.65 22.2V10.35Q2.65 8.4 4.6 8.4H8.65V22.2ZM8.65 22.2V3.75Q8.65 1.65 10.75 1.65H19.25Q21.35 1.65 21.35 3.75V22.2Z',
  16: 'M1.75 14.7V7.1Q1.75 5.65 3.2 5.65H5.65V14.7ZM5.65 14.7V2.75Q5.65 1.25 7.15 1.25H12.75Q14.25 1.25 14.25 2.75V14.7Z',
} as const;

/** The one sign of a realm: its houses in the realm's color. Without a color it stands for all realms, or a realm that has none.
 *  Squares are computers. Decorative: the realm's name always stands beside it. */
export function RealmSign({ color, size = 20, className }: { color?: RealmColor | undefined; size?: number; className?: string }) {
  const box = size <= 18 ? 16 : 24;
  return (
    <svg className={className ? `${s.sign} ${className}` : s.sign} viewBox={`0 0 ${box} ${box}`} {...placeOf(size)} aria-hidden="true" focusable="false">
      {color && <path className={s.wall} style={{ '--realm': `var(--hx-r-${color})` } as CSSProperties} d={WALLS[box]} />}
      <HandSign name="realms" size={size} at={{ x: 0, y: 0, width: box }} />
    </svg>
  );
}
