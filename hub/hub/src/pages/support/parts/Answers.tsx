// What stands under the question while somebody types it: the answers the pages give themselves, the best one open, and
// beside them who can be asked: the agent on the computer in use, the person's own earlier tickets, Support.
import { hostEnv } from '@core';
import { Icon, Link, Skeleton, askOn, formatRelative, usePageLink, useStrings } from '@kit';
import { useId, useState } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { openAskDock } from '../../../kit/ask';
import { answerBlocks, boldRuns } from '../../../kit/layouts/faq.pure';
import { Area, Areas, Rows, ThingRow } from '../../../kit/look';
import { links as guide } from '../../guide/links';
import { useAnswers, type Answer } from '../answers';
import { findAnswers, indexOf } from '../answers.pure';
import { links } from '../links';
import { statusWord, type Ticket } from '../logic';
import strings from '../strings.en.json';
import { CategoryMark } from './CategoryMark';
import s from './desk.module.css';

const SHOWN = 6;
const TICKETS = 3;

function Body({ text }: { text: string }) {
  const words = (x: string) => boldRuns(x).map((r, i) => (r.bold ? <strong key={i}>{r.text}</strong> : r.text));
  return answerBlocks(text).map((b, i) => {
    if (b.kind === 'p') return <div key={i}>{words(b.text)}</div>;
    const List = b.kind;
    return <List key={i} style={{ margin: 0, paddingInlineStart: 20 }}>{b.items.map((x, n) => <li key={n}>{words(x)}</li>)}</List>;
  });
}

function AnswerRow({ answer, isOpen, onPress }: { answer: Answer; isOpen: boolean; onPress: () => void }) {
  const t = useStrings(strings);
  const id = useId();
  const page = usePageLink(answer.page);
  return (
    <li className={s.answer}>
      <AriaButton className={s.ask} aria-expanded={isOpen} aria-controls={id} onPress={onPress}><span>{answer.title}</span><Icon name="chevron-down" size="sm" /></AriaButton>
      {isOpen && (
        <div id={id} className={s.said}>
          <Body text={answer.body} />
          {page && answer.page !== 'support' && <Link variant="nav" href={page.href} iconEnd="chevron-right">{t('answers.page')}</Link>}
        </div>
      )}
    </li>
  );
}

/** Writing to Support stays the lead's one button: it takes the words typed here along. Where no answer is really about the
 *  question, a row for it stands first and no answer is open. */
export function Answers({ typed, tickets, onNew }: { typed: string; tickets: readonly Ticket[]; onNew: () => void }) {
  const t = useStrings(strings);
  const { ready, answers, sure } = useAnswers(typed, SHOWN);
  const guideOn = usePageLink('guide') !== null;
  // The best answer stands open; a press opens another one, or closes it, until the question changes.
  const [pressed, setPressed] = useState<{ typed: string; id: string | null } | null>(null);
  const open = pressed?.typed === typed ? pressed.id : ((sure && answers[0]?.id) || null);
  const own = findAnswers(indexOf(tickets.map((ticket) => ({ title: ticket.subject, body: '', ticket }))), typed, TICKETS);
  return (
    <>
    {ready && !sure ? (
      <Area title={t('answers.write')}>
        <Rows label={t('answers.write')}><ThingRow sign="headset" name={typed.trim()} line={t('answers.write.line')} onPress={onNew} /></Rows>
      </Area>
    ) : null}
    <Areas>
      <Area sign="book" title={t('answers.title')} count={ready && answers.length > 0 ? answers.length : undefined}>
        <div aria-live="polite">
          {!ready ? <Skeleton rows={4} /> : answers.length === 0 ? <p className={s.none}>{t('answers.none')}</p> : (
            <ul className={s.answers}>
              {answers.map((a) => <AnswerRow key={a.id} answer={a} isOpen={open === a.id} onPress={() => setPressed({ typed, id: open === a.id ? null : a.id })} />)}
            </ul>
          )}
        </div>
      </Area>
      <Area sign="headset" title={t('answers.ask')}>
        <Rows label={t('answers.ask')}>
          {askOn() && hostEnv().browserPage && <ThingRow sign="ai" name={t('answers.agent')} line={t('answers.agent.line')} onPress={() => openAskDock({ text: typed.trim(), source: t('title') })} />}
          {own.map(({ ticket }) => (
            <ThingRow key={ticket.id} mark={<CategoryMark category={ticket.category} />} name={ticket.subject} line={t('answers.ticket', { state: t(`status.${statusWord(ticket)}`), when: formatRelative(ticket.lastMessageAt) })} href={links.ticket(ticket.id)} />
          ))}
          {guideOn && <ThingRow sign="map" name={t('empty.learn')} line={t('answers.how.line')} href={guide.supportTopic} />}
        </Rows>
      </Area>
    </Areas>
    </>
  );
}
