// A card the page makes itself while no other waits. It decides nothing: there is only Next, and a way to look at what it
// speaks of. Only a question that was skipped a moment ago comes back with its own answers; they are written on the Map, for
// its card is gone. Its parts stand on the same lines as those of a question.
import { Button, Drawing, Heading, TextButton, artTodo, artTray, useStrings } from '@kit';
import { useId } from 'react';
import type { OwnCard as Own } from '../deck';
import type { FeedSheet } from '../links';
import type { Problem, Working } from '../types';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { Said } from './Said';

export interface OwnCardProps {
  own: Own;
  /** What is being written now, and what stands still: newer than what the card was made with. */
  now: {
    working: readonly Working[]; problem: Problem | null; paused: boolean; starting: boolean;
    /** It goes on only when somebody says so. */
    stopped: boolean;
    /** New questions are being written; nothing at all is (and no answer is on its way that could begin something). */
    asking: boolean; idle: boolean;
    /** The model had no further question, but this draft is still being written: its title. Else ''. */
    drafting: string;
    /** How far the Map is, with the answer of a moment ago: the same as stands beside the card. */
    decided: number; open: number;
    /** Cards that came since: Next leads to them. */
    ready: number;
  };
  /** The Feed's name: this card is the Feed's own. */
  name: string;
  /** The title of a draft that calls the open question of this card still open; '' when none does. */
  draft: string;
  /** Only its picture while it leaves. */
  leaving?: boolean;
  onNext: () => void;
  /** Asks the model once more, when it does not do so by itself. */
  onStart: () => void;
  onOpen: (made: string) => void;
  onSheet: (sheet: FeedSheet, place?: string) => void;
  /** Answers the question that came back. */
  onChoose: (place: string, value: string) => void;
  /** The answer that is being written now; '' when none is. */
  choosing: string;
  /** Looking back at it: only the way on. */
  lookedAt?: boolean;
  /** The question of this card was answered since; `said` is what its place holds now, '' when it holds no words. */
  answered?: { said: string } | undefined;
}

export function OwnCard({ own, now, name, draft, leaving, onNext, onStart, onOpen, onSheet, onChoose, choosing, lookedAt = false, answered }: OwnCardProps) {
  const t = useStrings(strings);
  const id = useId();
  const asked = own.kind === 'open' && !lookedAt ? own.card : undefined;
  /** The question as it stood when it was skipped, with its answers. Once it is answered, on the Map or by another hand, it
   *  offers none: a press here would write over that answer. */
  const card = answered ? undefined : asked;
  // "busy" goes on by itself: only what needs somebody has stopped.
  const still = now.paused || now.idle || (now.problem !== null && now.problem.code !== 'busy');
  const code = now.problem?.code;
  const again = lookedAt ? null
    : now.paused ? t('stand.paused.do')
    : code === 'ask_failed' ? t('stand.askFailed.do')
    : code === 'nothing_new' || (now.idle && own.kind === 'writing') ? t('stand.nothingNew.do')
    : code === 'daily_limit' && now.problem?.until != null ? t('stand.limit.do')
    : now.stopped ? t('stand.paused.do') : null;
  const title = own.kind === 'exists' ? t('own.exists')
    : own.kind === 'open' ? asked?.title ?? (answered ? own.place.question : t('own.openTitle', { question: own.place.question }))
    : own.kind === 'whole' ? t('own.whole')
    : code === 'nothing_new' && !now.paused ? t('own.nothingNew')
    : still ? t('own.writingStopped')
    : now.ready > 0 ? t('own.ready')
    : now.drafting ? t('own.writingDraft', { title: now.drafting }) : t('own.writing');
  return (
    <div className={s.card} {...(leaving ? {} : { role: 'group', 'aria-labelledby': id, 'data-feed-card': `own-${own.kind}` })}>
      <div className={s.body}>
        <div className={s.say} data-long={own.kind === 'exists' || own.kind === 'writing' ? '' : undefined}>
          {(own.kind === 'whole' || own.kind === 'writing') && code === 'nothing_new' && !now.paused && !lookedAt && <div className={s.sayArt}><Drawing art={own.kind === 'whole' ? artTodo : artTray} /></div>}
          <div className={s.who} data-feed-who={leaving ? undefined : ''}>
            <span className={s.whoName} data-literal="">{name}</span>
          </div>
          <div className={s.question} data-feed-question={leaving ? undefined : ''}>{leaving ? title : <Heading id={id}>{title}</Heading>}</div>
          {own.kind === 'exists' && (
            <ul className={s.items} aria-label={t('own.exists')}>
              {own.made.map((m) => (
                <li key={m.id} className={s.item}>
                  <span className={s.itemText} data-literal=""><Said>{m.title}</Said></span>
                  <TextButton aria-label={t('made.openWhat', { title: m.title })} onPress={() => onOpen(m.id)}>{t('made.open')}</TextButton>
                </li>
              ))}
            </ul>
          )}
          {own.kind === 'open' && !answered && <span className={s.sentence}>{draft ? t('own.openDraft', { title: draft }) : card ? t('back.skipped') : t('own.openBody')}</span>}
          {answered && answered.said !== '' && <span className={s.sentence}><Said>{t('back.decided', { value: answered.said })}</Said></span>}
          {own.kind === 'whole' && <span className={s.sentence}>{t('own.wholeBody', { decided: now.decided, open: now.open })}</span>}
          {own.kind === 'writing' && !still && now.working.length > (now.drafting ? 1 : 0) && <WritingList working={now.working} />}
          {own.kind === 'writing' && <span className={s.sentence}>{t('own.writingBody')}</span>}
          {/* The other cards say it too: whoever has no question before them must see that the Feed works on. */}
          <div className={s.told} role={leaving ? undefined : 'status'}>{own.kind !== 'writing' && !still && !lookedAt && (now.asking ? t('own.asking') : now.ready > 0 ? t('stand.cards', { count: now.ready }) : now.drafting && t('own.drafting', { title: now.drafting }))}</div>
        </div>
        <div className={s.answers} role="group" aria-label={t('card.choices')} data-feed-answers={leaving ? undefined : ''} data-many={card && card.choices.length > 3 ? '' : undefined}>
          {again !== null && !card && <Way label={again} busy={now.starting} onPress={onStart} />}
          {card?.choices.map((c) => <Way key={c.id} label={c.text} sub={c.sub} busy={choosing === c.text} onPress={() => onChoose(card.place, c.text)} />)}
          {own.kind === 'open' && !card && !answered && <Way label={t('own.openDo')} onPress={() => onSheet('map', own.place.id)} />}
          {(own.kind === 'whole' || own.kind === 'writing') && <Way label={t('own.wholeDo')} onPress={() => onSheet('map')} />}
          {own.kind === 'writing' && <Way label={t('own.improve')} onPress={() => onSheet('improve')} />}
        </div>
        <div className={s.last} data-feed-last={leaving ? undefined : ''}>
          {card && <Button chip={false} onPress={() => onSheet('map', card.place)}>{t('card.own')}</Button>}
          <span className={s.on} data-feed-next=""><Button chip={false} {...(lookedAt ? {} : { iconEnd: 'arrow-down' as const })} onPress={onNext}>{lookedAt ? t('back.return') : t('card.next')}</Button></span>
        </div>
      </div>
    </div>
  );
}

export const Way = ({ label, sub = '', busy = false, onPress }: { label: string; sub?: string; busy?: boolean; onPress: () => void }) => (
  <Button variant="bubble" className={s.choice} literal busy={busy} onPress={onPress}>
    <span className={s.answer}>
      <span className={s.answerText}>{sub === '' ? label : <Said>{label}</Said>}</span>
      {sub !== '' && <span className={s.answerSub}><Said>{sub}</Said></span>}
    </span>
  </Button>
);

/** What is being written, by name. */
export function WritingList({ working }: { working: readonly Working[] }) {
  const t = useStrings(strings);
  return (
    <ul className={s.items} aria-label={t('own.writingList')}>
      {working.map((w) => <li key={`${w.kind}/${w.made}/${w.title}`} className={s.item} data-literal="">{w.kind === 'draft' ? t('own.draft', { title: w.title }) : w.title || t('own.cards')}</li>)}
    </ul>
  );
}
