import { hostEnv } from '@core';
import { BotMark as Picture, LiveMark } from '@kit';

/** The Bot's picture, from its name alone (kit/botShape.ts). The name is present even on an archived reply.
 *  `live`: given where the picture also says whether the Bot works (the conversation's line, the header, the list): true, its
 *  pixels walk (kit LiveMark). Absent: a plain picture (a message, a card). */
export function BotMark({ name, size = 'card', live }: { name: string; size?: 'card' | 'team' | 'row' | 'rail' | 'reply' | 'header'; live?: boolean }) {
  if (!hostEnv().browserPage) return null;
  const mark = <Picture name={name} size={size} />;
  if (live === undefined) return mark;
  return <LiveMark on={live} size={size === 'reply' ? 'sm' : size === 'rail' ? 'md' : size === 'row' ? 'row' : 'lg'} bot>{mark}</LiveMark>;
}
