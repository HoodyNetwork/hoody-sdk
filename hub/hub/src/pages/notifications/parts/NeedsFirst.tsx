// What waits for the person, above the feed: the Bots and chats that wait for an answer, each with its name and what it asks, then the notices that need them. Each row has
// the one thing to do about it and its own Mark read, so most are settled without opening them. Only the first row
// carries the page's yellow button, and none while a notice is open beside them.
import { useState } from 'react';
import { Button, IconButton, Link, LinkButton, PixelSign, ThingHover, When, useBotThing, useStrings } from '@kit';
import { Face } from '@kit/chat/Face';
import { Area, StateWord } from '@kit/look';
import type { Notice } from '../data';
import { eventOf } from '../events';
import { links } from '../links';
import { noticeLead, plainMessage } from '../logic';
import { SIGN } from '../sign';
import strings from '../strings.en.json';
import { useNeedsBeside } from './useNeedsBeside';
import { useAsks } from './useWaitingNames';
import { shortWhen } from './when';
import s from './NeedsFirst.module.css';

/** This many stand open; the rest is one press away. */
const FIRST = 3;

/** What there is to do about a Bot or a chat, by why it waits. */
const DO = { answer: 'an.answer', tasks: 'needs.open', limit: 'needs.write', people: 'needs.open' } as const;

export interface NeedsLead {
  label: string;
  href: string;
  own: boolean;
}

export function NeedsFirst({ rows, leadOf, read, held, beside, open }: {
  rows: readonly Notice[];
  leadOf: (n: Notice) => NeedsLead | null;
  read: (id: string) => void;
  held: (id: string) => boolean;
  /** A notice is open beside the page: it has the yellow button. */
  beside: boolean;
  /** The notice open in the box beside the list: its row keeps its title and time, the box has the rest. */
  open?: string;
}) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const asks = useAsks();
  const botThing = useBotThing();
  const others = useNeedsBeside().rows;
  const count = asks.length + others.length + rows.length;
  if (!count) return null;
  const asksShown = all ? asks : asks.slice(0, FIRST);
  const othersShown = all ? others : others.slice(0, FIRST - asksShown.length);
  const top = asksShown.length + othersShown.length;
  const shown = all ? rows : rows.slice(0, Math.max(1, FIRST - top));
  const more = count - top - shown.length;
  return (
    <Area title={t('period.needs')} sign="chat" tone="needs" count={count} className={s.needs}
      foot={more > 0 || all ? <Button variant="ghost" onPress={() => setAll(!all)}>{all ? t('needs.fewer') : t('needs.more', { n: more })}</Button> : undefined}>
      <ul className={s.rows} aria-label={t('period.needs')}>
        {asksShown.map((a, i) => (
          <li key={a.href} className={s.row}>
            {a.kind === 'bot' ? <span className={s.face}><Face kind="bot" size={32} name={a.name} state="needs" /></span> : <PixelSign name="chat" size={24} />}
            <div className={s.words}>
              <div className={s.head}><ThingHover thing={botThing(a.bot) ?? { kind: a.kind === 'bot' ? 'bot' : 'agent', name: '' }}><Link variant="plain" className={s.name} href={a.href}><bdi>{a.asks ? t('needs.nameAsks', { name: a.name }) : a.name}</bdi></Link></ThingHover></div>
              <p className={s.line}>{a.asks ? <bdi className={s.asked}>{a.asks}</bdi> : t(`needs.${a.why}`)}{a.elsewhere && <> · <bdi>{a.elsewhere}</bdi></>}</p>
            </div>
            <div className={s.acts}><LinkButton href={a.href} variant={i === 0 && !beside ? 'primary' : 'secondary'} aria-label={`${t(DO[a.why])}: ${a.name}`}>{t(DO[a.why])}</LinkButton></div>
          </li>
        ))}
        {othersShown.map((o, i) => (
          <li key={o.key} className={s.row}>
            <PixelSign name={o.sign} size={24} />
            <div className={s.words}>
              <div className={s.head}><Link variant="plain" className={s.name} href={o.href}><bdi>{o.name}</bdi></Link></div>
              <p className={s.line}><bdi>{o.line}</bdi></p>
            </div>
            <div className={s.acts}><LinkButton href={o.href} variant={i === 0 && !beside && asks.length === 0 ? 'primary' : 'secondary'}>{o.go}</LinkButton></div>
          </li>
        ))}
        {shown.map((n, i) => {
          const lead = leadOf(n);
          const bare = n.id === open;
          const loud = !bare && (n.severity === 'ERROR' || n.severity === 'WARNING');
          return (
            <li key={n.id} className={s.row} aria-current={bare || undefined}>
              <PixelSign name={SIGN[eventOf(n).kind]} size={24} />
              <div className={s.words}>
                <div className={s.head}>
                  <Link variant="plain" className={s.name} href={links.item(n.id)}><bdi>{n.title || t('untitled')}</bdi></Link>
                  {loud && <StateWord tone={n.severity === 'ERROR' ? 'bad' : 'wait'} label={t(`sev.${n.severity}`)} />}
                  {n.at && <span className={s.when}><When at={n.at} text={shortWhen(n.at)} /></span>}
                </div>
                {!bare && <p className={s.line}><bdi>{noticeLead(plainMessage(n))}</bdi></p>}
              </div>
              {!bare && <div className={s.acts}>
                <IconButton icon="check" label={t('read')} isDisabled={held(n.id)} onPress={() => read(n.id)} />
                {lead && <LinkButton href={lead.href} variant={i === 0 && !beside && top === 0 ? 'primary' : 'secondary'} literal={lead.own}>{lead.label}</LinkButton>}
              </div>}
            </li>
          );
        })}
      </ul>
    </Area>
  );
}
