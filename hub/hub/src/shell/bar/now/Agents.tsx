// The agents a Bot has at work, under the Bot's own row: they are that Bot's work and are not counted on their own. Of many only those
// that wait for the person have a row, and one row leads to the others.
import { Link } from 'react-aria-components';
import { Face } from '@kit/chat/Face';
import { useStrings } from '@kit/strings';
import { useAllMenuChats, useMenuBots } from '../../menuWork';
import { usePageLink } from '../../pageLinks';
import strings from './agents.strings.en.json';
import { cx } from '@kit/controls/Button';
import mark from '@kit/overlays/rowMark.module.css';
import s from './Agents.module.css';

/** As many as stand under a Bot in the list of AI & Bots. */
const MOST = 3;

export function AgentsOf({ bot, name, href, close }: { bot: string; name: string; /** The Bot's own page. */ href: string | undefined; close: () => void }) {
  const t = useStrings(strings);
  const ai = usePageLink('ai');
  const mine = useAllMenuChats(true).filter((c) => c.active && c.bot === bot).sort((x, y) => Number(y.waiting) - Number(x.waiting));
  // As many as the Bot itself says are at work: the chats read so far may be fewer.
  const count = Math.max(mine.length, useMenuBots().find((b) => b.key === bot)?.tasks ?? 0);
  if (!ai || !count) return null;
  const few = (count > MOST ? mine.filter((c) => c.waiting) : mine).slice(0, MOST);
  const tasks = href && (/[?&]tab=/.test(href) ? href : href + '&tab=work');
  return <ul className={s.agents} aria-label={t('of', { name })}>
    {few.map((c) => <li key={c.tail}>
      <Link className={cx(s.agent, mark.ofList)} href={ai.href + c.tail} onPress={close}>
        <Face kind="agent" size={20} provider={c.provider} state={c.waiting ? 'needs' : 'working'} />
        <span className={s.name}><bdi>{c.title}</bdi></span>
        <small>{t(c.waiting ? 'waits' : 'works')}</small>
      </Link>
    </li>)}
    {count > few.length && tasks && <li><Link className={cx(s.agent, mark.ofList)} href={tasks} onPress={close}><span className={s.name}>{t(few.length ? 'more' : 'many', { count: count - few.length })}</span></Link></li>}
  </ul>;
}
