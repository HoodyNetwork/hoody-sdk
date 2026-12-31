import { hostEnv } from '@core';
import s from './BotMark.module.css';
import { BotBody } from './botBody';
import { botShape } from './botShape';

/** A Bot has the same mark beside its name and in its messages: its figure with its sign, in a line only the head. */
export function BotMark({ name, size = 'inline' }: { name: string; size?: 'inline' | 'header' | 'row' | 'rail' | 'card' | 'team' | 'reply' }) {
  if (!hostEnv().browserPage) return null;
  return <BotBody className={s.botMark} size={size} sign={botShape(name)} form={size === 'inline' || size === 'reply' || size === 'rail' ? 'mini' : 'full'} />;
}
