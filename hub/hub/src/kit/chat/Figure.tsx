import { hostEnv } from '@core';
import { BotBody } from '../botBody';
import { botShape } from '../botShape';
import { NewDot } from '../data/Marks';
import type { FaceState } from './face.pure';
import { Lamp } from './Lamp';
import face from './Face.module.css';
import s from './Figure.module.css';

/** A Bot as a figure, where the Bots stand as a team (the menu of AI & Bots, the Feed): its body (botBody.tsx) with its own sign
 *  (botShape.ts) on the glass. `big`: 40 px and more, painted; else 24 px, drawn. `lamp`: 12 where the figure stands alone over its
 *  name, 8 in a row. `fresh`: something new in its chat, the dot beside it where no lamp stands.
 *  Decorative: the name and the state stand beside it in words. */
export function Figure({ name, state = 'rest', lamp = 8, big = false, fresh = false }: { name: string; state?: FaceState; lamp?: 8 | 12; big?: boolean; fresh?: boolean }) {
  if (!hostEnv().browserPage) return null;
  return (
    <span className={`${face.face} ${s.stand}`} data-lamp={state === 'rest' ? undefined : lamp} aria-hidden="true">
      <BotBody sign={botShape(name)} form={big ? 'full' : 'small'} className={s.figure} />
      {state !== 'rest' && <Lamp state={state} size={lamp} className={s.lamp} />}
      {fresh && <NewDot at="figure" />}
    </span>
  );
}
