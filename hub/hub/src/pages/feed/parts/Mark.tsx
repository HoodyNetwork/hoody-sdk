// A Bot's small mark: always the same one for a name. The Bots page has its own (bots/parts/BotMark), which no other page may
// import; both take the shape from kit/botShape.ts, so a Bot has the same mark here.
import { botShape } from '@kit/pure';
import s from '../feed.module.css';

export function Mark({ name }: { name: string }) {
  const [ink, path] = botShape(name);
  return (
    <svg className={s.mark} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path fill="var(--hx-verdict-bg)" d="M0 0h16v13l-3 3H0z" />
      <path fill={ink} d={path} fillRule="evenodd" />
    </svg>
  );
}
