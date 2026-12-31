// The Support page with no ticket open, on the web. It asks what is wrong: under the question stands what the Hub sees
// already, then the person's own tickets; while something is typed the answers take their place. The ticket list, its filters
// and its notices are the page's own (view.tsx).
import { hostEnv } from '@core';
import { Button, ComputerLink, Link, SearchField, Skeleton, TextButton, askOn, usePageLink, useSearchParam, useStringParts, useStrings } from '@kit';
import { useState, type ReactNode } from 'react';
import { openAskDock } from '../../../kit/ask';
import { Lamp } from '../../../kit/chat/Lamp';
import { Area, EmptyScene, LookPage, PageLead } from '../../../kit/look';
import { PixelSign } from '../../../kit/PixelSign';
import { links as guide } from '../../guide/links';
import type { Ticket } from '../logic';
import strings from '../strings.en.json';
import { Answers } from './Answers';
import type { KnownThing } from './Known';
import s from './desk.module.css';

interface DeskProps {
  /** No ticket at all: the tickets' area says how it begins. */
  empty: boolean;
  /** The tickets read so far: the question finds them too. */
  tickets: readonly Ticket[];
  known: readonly KnownThing[];
  /** What is known is being read for the first time: its place is kept, and what stands under it shows after it. */
  looking: boolean;
  unread: number;
  banner?: ReactNode;
  /** The page's questions; their "?" stands in the lead. */
  questions: ReactNode;
  /** New ticket, with the words typed here. */
  onNew: (words: string) => void;
  children: ReactNode;
}

function KnownCard({ thing }: { thing: KnownThing }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const { ask, says } = thing;
  return (
    <li className={s.thing}>
      <span className={s.thingSign}><PixelSign name={thing.sign} size={24} /><Lamp state={thing.state} label={t(`known.state.${thing.state}`)} /></span>
      <div className={s.thingWords}>
        <h3 className={s.thingName}>{says ? tp(says.key, { ...says.vars, name: <ComputerLink name={says.computer.name} id={says.computer.id} /> }) : thing.title}</h3>
        <p className={s.thingLine}>{thing.line}</p>
      </div>
      <div className={s.thingWays}>
        {ask && askOn() && hostEnv().browserPage && <TextButton onPress={() => openAskDock({ text: ask, source: t('title') })}>{t('known.agent')}</TextButton>}
        {thing.way && <Link variant="nav" href={thing.way.href} iconEnd="chevron-right">{thing.way.label}</Link>}
      </div>
    </li>
  );
}

export function Desk({ empty, tickets, known, looking, unread, banner, questions, onNew, children }: DeskProps) {
  const t = useStrings(strings);
  // A link may bring the question with it (#/support?ask=...).
  const [asked] = useSearchParam('ask');
  const [typed, setTyped] = useState(asked ?? '');
  const guidePage = usePageLink('guide');
  const asking = typed.trim().length > 1;
  const write = () => onNew(typed.trim());
  return (
    <LookPage>
      <PageLead
        scene="support"
        title={t('title')}
        why={t('subtitle')}
        action={<Button variant="primary" icon="plus" onPress={write}>{t('action.new')}</Button>}
      >
        <SearchField width="full" label={t('ask.label')} placeholder={t('ask.hint')} value={typed} onChange={setTyped} />
      </PageLead>
      {questions}
      {banner}
      {asking ? <Answers typed={typed} tickets={tickets} onNew={write} /> : (
        <>
          {looking ? <Skeleton rows={3} /> : known.length > 0 && (
            <Area sign="pulse" title={t('known.title')}>
              <ul className={s.known}>{known.map((k) => <KnownCard key={k.id} thing={k} />)}</ul>
            </Area>
          )}
          <Area sign="headset" title={t('here.title')} {...(unread > 0 ? { note: t('nav.countTip', { count: unread }) } : {})} flush={empty} {...(looking ? { className: s.after } : {})}>
            {empty ? <EmptyScene scene="support" title={t('empty.title')} why={t('empty.body')} action={guidePage && <Link variant="nav" href={guide.supportTopic} iconEnd="chevron-right">{t('empty.learn')}</Link>} /> : <div className={s.list}>{children}</div>}
          </Area>
        </>
      )}
    </LookPage>
  );
}
