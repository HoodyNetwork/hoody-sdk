import { hostEnv } from '@core';
import { LiveMark } from '@kit';
import { botShape } from '@kit/pure';
import s from './pane.module.css';

/** The Bot's picture, from its name alone (kit/botShape.ts). The name is present even on an archived reply.
 *  `live`: given where the picture also says whether the Bot works (the conversation's line, the header, the list): true, its
 *  pixels walk (kit LiveMark). Absent: a plain picture (a message, a card). */
export function BotMark({ name, size = 'card', live }: { name: string; size?: 'card' | 'rail' | 'reply' | 'header'; live?: boolean }) {
  if (!hostEnv().browserPage) return null;
  const [ink, path] = botShape(name);
  const mark = (
    <svg className={s.botMark} data-size={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path fill="var(--hx-verdict-bg)" d="M0 0h16v13l-3 3H0z" />
      <path fill={ink} d={path} fillRule="evenodd" />
    </svg>
  );
  if (live === undefined) return mark;
  return <LiveMark on={live} size={size === 'reply' ? 'sm' : size === 'rail' ? 'md' : 'lg'} cut>{mark}</LiveMark>;
}
