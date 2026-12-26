// NotUsedCard: what the person typed for a question that was already answered (notUsed.ts), in the place of the question's card. It
// says that the answer was not used and keeps the words in their box, to read or copy. It has no Send: whoever still wants to say it
// says it in a message of their own. Close folds it to the conversation's line.
import { useEffect, useRef } from 'react';
import { Button } from '../controls/Button';
import { TextField } from '../forms/fields';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { clean, scrubSecrets } from './code';
import { focusCard, swallowTyping } from './focusCard';
import { CardBody, CardHead } from './GateCard';
import { Prose } from './Reply';
import type { TypedAnswer } from './notUsed';
import { keyboardInUse } from './takesText';
import strings from './Conversation.strings.en.json';
import s from './Conversation.module.css';

export interface NotUsedCardProps {
  typed: readonly TypedAnswer[];
  /** The person is typing in the composer: the card does not take focus. */
  typing: boolean;
  onClose: () => void;
}

/** Words typed for a question that no longer takes an answer. */
export function NotUsedCard({ typed, typing, onClose }: NotUsedCardProps) {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const ref = useRef<HTMLElement>(null);
  const first = useRef(true);
  // The keyboard was in the question's card, which is gone: it goes to this one, itself and never its button. A person who types
  // elsewhere keeps it there.
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    if (!typing && ref.current && !keyboardInUse(ref.current)) focusCard(ref.current, 'card');
  }, [typing]);
  return (
    // Letters typed while the card itself has the keyboard do nothing, as on a question's card.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section ref={ref} className={s.card} aria-label={t('agent.d.notUsed')} data-not-used="" onKeyDown={swallowTyping}>
      <div role="status"><CardHead>{t('agent.d.notUsed')}</CardHead></div>
      <CardBody>
        {typed.map((x) => (
          <div key={x.n ?? 0} className={s.qGroup}>
            <Prose text={(x.n ? `${x.n}. ` : '') + clean(scrubSecrets(x.question), 4000).text} />
            <TextField label={x.n ? t('agent.somethingElseFieldN', { n: x.n }) : t('agent.somethingElseField')} multiline rows={2} isReadOnly value={x.text} />
          </div>
        ))}
      </CardBody>
      <div className={s.cardActions}><Button onPress={onClose}>{kt('action.close')}</Button></div>
    </section>
  );
}
