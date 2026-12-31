import { hostEnv } from '@core';
import { Icon } from '../icons';
import { botShape } from '../botShape';
import { BotBody } from '../botBody';
import { FOLDER, type FaceSize, type FaceState } from './face.pure';
import { useSkin } from '../pro/pro';
import { Lamp } from './Lamp';
import s from './Face.module.css';

/** Whose mark lies on the folder. `other`: a provider without a drawn mark here; the folder shows a terminal. */
const MARKS = { claude: 'claude', openai: 'openai', google: 'gemini', hoody: 'free-model', other: 'terminal' } as const;

export type FaceProps = {
  state?: FaceState;
  /** Paused, closed, or its computer does not run: the same face without colour. */
  off?: boolean;
  /* `size`: 20 in a list, 32 in a head. A Bot has its figure larger where there is room: 44 in the head of its page, 96 in its
     empty chat. */
} & ({ kind: 'bot'; name: string; size?: FaceSize | 44 | 96 } | { kind: 'agent'; provider: keyof typeof MARKS; size?: FaceSize; /** Its mark alone, without the tile or folder behind it: in a quiet list. */ bare?: boolean });

/** The face of whoever answers in a chat. Decorative: the name and the state stand beside it in words. */
export function Face(p: FaceProps) {
  const look = useSkin();
  if (!hostEnv().browserPage) return null;
  const { size = 20, state = 'rest', off } = p;
  const folder = FOLDER[size === 20 ? 20 : 32];
  const box = `0 0 ${size} ${size}`;
  const shape = p.kind === 'bot' ? botShape(p.name) : null;
  const bare = p.kind === 'agent' && p.bare;
  return (
    <span className={s.face} data-kind={p.kind} data-size={size} data-state={state} data-off={off || undefined} data-bare={bare || undefined} aria-hidden="true">
      <span className={s.body}>
        {shape ? <BotBody sign={shape} form={size === 20 ? 'mini' : 'full'} /> : (
          <svg viewBox={box} shapeRendering="crispEdges" focusable="false">
            {look || bare ? null : <><path className={s.back} d={folder.back} /><path className={s.front} d={folder.front} /><path className={s.light} d={folder.light} /></>}
          </svg>
        )}
        {p.kind === 'agent' && <span className={s.mark} data-provider={p.provider}><Icon name={MARKS[p.provider]} /></span>}
      </span>
      {state !== 'rest' && <Lamp state={state} size={size === 20 ? 8 : 12} className={s.lamp} />}
    </span>
  );
}
