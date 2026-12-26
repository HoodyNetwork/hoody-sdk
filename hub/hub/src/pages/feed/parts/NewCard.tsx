// The first card after a while away: the draft that was finished since the last answer and that nobody has opened. It decides
// nothing. It leads to the questions the draft calls open, on the Map, or into the draft, and Next to the question that waits.
// Its parts stand on the same lines as those of a question.
import { Button, Heading, hubLocale, useStrings } from '@kit';
import { useId } from 'react';
import { answersIn, dayName, openIn, type NewCard as New } from '../away';
import type { Place } from '../types';
import { SINCE, oneStop } from '../words';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { Way } from './OwnCard';

export interface NewCardProps {
  own: New;
  /** The Map as it is now: what the draft calls open can be answered by now. */
  places: readonly Place[];
  /** Only its picture while it leaves. */
  leaving: boolean;
  /** Looking back at it. */
  lookedAt: boolean;
  onNext: () => void;
  onOpen: (made: string) => void;
  /** Opens the Map at this question. */
  onAnswer: (place: string) => void;
}

export function NewCard({ own: { made, last, first }, places, leaving, lookedAt, onNext, onOpen, onAnswer }: NewCardProps) {
  const t = useStrings(strings);
  const id = useId();
  const open = openIn(made, places);
  /** The first of them that stands on the Map already. */
  const ask = open.find((o) => o.place !== '');
  const count = answersIn(made, places);
  const title = t(first ? 'own.firstDraft' : 'own.newDraft', { title: made.title });
  const says = [
    ...(count > 0 ? [t('own.onIt', { count })] : []),
    ...(open.length > 0 ? [oneStop(t('own.stillOpen', { questions: open.map((o) => o.question).join(', ') }))] : []),
  ].join(' ');
  return (
    <div className={s.card} {...(leaving ? {} : { role: 'group', 'aria-labelledby': id, 'data-feed-card': 'own-new' })}>
      <div className={s.body}>
        <div className={s.say}>
          {/* Not the Feed's name, as on its other cards: that stands at the top of the page, and what matters here is since when. */}
          <div className={s.who} data-feed-who={leaving ? undefined : ''}><span className={s.whoName}>{t(SINCE[last.day], { day: dayName(last.at, last.day, last.now, hubLocale()) })}</span></div>
          <div className={s.question} data-literal="" data-feed-question={leaving ? undefined : ''}>{leaving ? title : <Heading id={id}>{title}</Heading>}</div>
          {says && <span className={s.sentence} data-literal="">{says}</span>}
          <span className={s.why}>{t('result.draft')}</span>
        </div>
        <div className={s.answers} role="group" aria-label={t('card.choices')} data-feed-answers={leaving ? undefined : ''} data-three="">
          {ask && <Way label={t('own.answerOpen', { question: ask.question })} onPress={() => onAnswer(ask.place)} />}
          <Way label={t('card.openDraft')} onPress={() => onOpen(made.id)} />
        </div>
        <div className={s.last} data-feed-last={leaving ? undefined : ''}>
          <span className={s.on} data-feed-next=""><Button chip={false} {...(lookedAt ? {} : { iconEnd: 'arrow-down' as const })} onPress={onNext}>{t(lookedAt ? 'back.return' : 'card.next')}</Button></span>
        </div>
      </div>
    </div>
  );
}
