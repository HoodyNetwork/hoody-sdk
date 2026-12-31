// A sign of a page, a row or a head by its name, drawn by the Hub's one hand (kit/pro/HandSign) in every look.
import type { ReactElement } from 'react';
import { HandSign, hasAction, signInside } from './pro/HandSign';
import { handOf, type SignName } from './pro/signs/names';
import { marks } from './signMarks';
import s from './PixelSign.module.css';

export type PixelSignName = SignName | keyof typeof marks;

const isMark = (name: string): name is keyof typeof marks => Object.hasOwn(marks, name);

/** Decorative menu or row sign. A name without any drawing keeps its place empty, in the same size: a sign never stops a page. */
export function PixelSign({ name, size = 22, className }: { name: PixelSignName; size?: number; className?: string }) {
  const cls = className ? `${s.sign} ${className}` : s.sign;
  if (isMark(name)) return <svg className={cls} viewBox={marks[name].viewBox} width={size} height={size} aria-hidden="true" focusable="false"><path fill="currentcolor" d={marks[name].d} /></svg>;
  const hand = handOf(name);
  return signInside(hand, size) || hasAction(hand) ? <HandSign name={hand} size={size} className={cls} />
    : <svg className={cls} data-no-sign={name} viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" focusable="false" />;
}

/** A sign inside a small picture of a look (kit/look/LookRow), whose ink it takes: at `x`, `y`, `width` wide in that picture's units;
 *  `size`: about how many px that is on the screen. */
export function SignOfLook({ name, size, x, y, width }: { name: PixelSignName; size: number; x: number; y: number; width: number }): ReactElement | null {
  const drawn = signInside(handOf(name), size);
  return drawn ? <svg className={drawn.className} viewBox={drawn.viewBox} x={x} y={y} width={width} height={width} aria-hidden="true" focusable="false">{drawn.body}</svg> : null;
}
