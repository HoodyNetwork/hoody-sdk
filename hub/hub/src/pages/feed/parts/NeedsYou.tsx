// "1 needs you": what waits for the person at the Bots of this Feed. It stands at the top, whatever card is there and when
// none is. The Feed itself allows and denies nothing: the press leads to the Bot, and there it is answered. One Bot: straight
// to where it waits. Several: a small menu with each one's name. When it cannot be known, the button leads to the Bots and
// names no number; it never says that nothing waits.
import { ActionMenu, Button, useGo, useStrings } from '@kit';
import { botKeyOf } from '@core';
import { links as botLinks } from '../../bots/links';
import type { At } from '../data';
import type { BotWait, Waits } from '../bots';
import strings from '../strings.en.json';
import s from '../feed.module.css';

/** The Bot's own approval first; else its tasks. The address says where to come back to. */
export function wayTo(at: At, feed: string, b: BotWait): string {
  const key = botKeyOf(at.target.container.id, at.realm, b.id);
  return `${b.approval ? botLinks.item(key) : botLinks.tab(key, 'work')}&from=feed&feed=${encodeURIComponent(feed)}`;
}

export interface NeedsYouProps {
  at: At;
  feed: string;
  waits: Waits;
  /** With the frame of Improve and Pause, in the head of a wide page. */
  framed?: boolean;
}

export function NeedsYou({ at, feed, waits, framed = false }: NeedsYouProps) {
  const t = useStrings(strings);
  const go = useGo();
  const { count, bots, known } = waits;
  if (count === 0 && known) return null;
  const look = framed ? ({ chip: false } as const) : ({ variant: 'ghost' } as const);
  if (count === 0) return <Button {...look} onPress={() => go(`${botLinks.byComputer(at.target.container.id)}&from=feed&feed=${encodeURIComponent(feed)}`)}>{t('needs.see')}</Button>;
  const [only] = bots;
  if (bots.length === 1 && only) return <Button {...look} onPress={() => go(wayTo(at, feed, only))}><i className={s.needsDot} aria-hidden="true" />{t('needs.you', { count })}</Button>;
  const what = (b: BotWait): string => (b.approval && b.tasks > 0 ? t('needs.both', { count: b.tasks }) : b.approval ? t('needs.approval') : t('needs.tasks', { count: b.tasks }));
  return (
    <ActionMenu
      label={t('needs.you', { count })}
      placement="bottom end"
      items={bots.map((b) => ({ id: b.id, icon: 'bot' as const, label: b.name, description: what(b), onAction: () => go(wayTo(at, feed, b)) }))}
      trigger={<Button {...look}><i className={s.needsDot} aria-hidden="true" />{t('needs.you', { count })}</Button>}
    />
  );
}
