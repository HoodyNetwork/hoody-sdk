// The chat list as the whole screen (a phone): the "ask" over it, the way to the message box of a new chat.
import { Icon, Link } from '@kit';
import s from './crew.module.css';

export function Arrive({ ask, href }: { ask: string; href: string }) {
  return (
    <div className={s.arrive}>
      <div className={s.askBox}>
        <Link href={href} variant="plain" className={s.askField}>
          <span>{ask}</span>
          <span className={s.askGo} aria-hidden="true"><Icon name="arrow-right" /></span>
        </Link>
      </div>
    </div>
  );
}
