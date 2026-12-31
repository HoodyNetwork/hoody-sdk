// One part of an opened program on the look's stepped surface (kit/look), with its own heading inside and its sign beside
// that heading. Nothing in it: no surface.
import { PixelSign, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import s from './run.module.css';

export function Sheet({ sign, children }: { sign?: PixelSignName; children: ReactNode }) {
  return <div className={s.sheet} data-sign={sign ? '' : undefined}><span className={s.sheetGround}>{sign ? <PixelSign name={sign} size={24} /> : null}</span>{children}</div>;
}
