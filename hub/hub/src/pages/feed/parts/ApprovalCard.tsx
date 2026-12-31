// A Bot, or a task of it, waits for the person's yes: the card in the line with that very request on it, so it is answered here. The Feed
// itself allows nothing (its agent takes no such answer): what stands here is the request of the conversation, the same as in the Bot's
// Messages, and answered there it is answered here too. Only the card on the screen opens that conversation.
import { Button, SignText, Skeleton, useStrings } from '@kit';
import { refreshWaitingBot } from '@core';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BotAsk, TaskAsk } from '../../bots/links';
import type { Approval, Card } from '../types';
import { LastRow } from './OneCard';
import strings from './Run.strings.en.json';
import s from './Run.module.css';
import { Said } from './Said';

export interface ApprovalCardProps {
  card: Card & { approval: Approval };
  bot: string;
  /** The Bot's mark, where the page has one. */
  face?: ReactNode;
  /** Computer, realm and id of the Bot. */
  botKey: string;
  /** The id of its computer. */
  computer: string;
  isNear: boolean;
  /** The agent has put the card away: the request was answered. */
  gone: boolean;
  /** Whether a press on this card counts by now (useStops.ts). */
  stands?: () => boolean;
  /** A task's request was answered on this card. Has to keep its identity. */
  onAnswered: (bot: string) => void;
  onNext: () => void;
  /** Opens the Bot, where the same request waits. */
  onOpen: () => void;
}

export function ApprovalCard({ card, bot, face, botKey, computer, isNear, gone, stands, onAnswered, onNext, onOpen }: ApprovalCardProps) {
  const t = useStrings(strings);
  const { gate, question, summary, helper, session, state } = card.approval;
  // Answered while it stands here, it says how; one that was over before anybody came to it says no more than that. Neither does one that
  // was answered and left: opened anew, its conversation would show here the next request of the same task, which has a card of its own.
  const [wasOver, setWasOver] = useState(gone || state === 'ended');
  if (!wasOver && gone && !isNear) setWasOver(true);
  const ask = useMemo(() => ({ id: gate, kind: question ? 'question' as const : 'approval' as const, summary }), [gate, question, summary]);
  const asks = useMemo(() => [{ key: botKey, gate }], [botKey, gate]);
  // Answered: the list of Bots is read again at once, so the line over the cards does not go on saying that the Bot waits.
  const onGone = useCallback(() => { onAnswered(card.bot); refreshWaitingBot(botKey); }, [botKey, card.bot, onAnswered]);
  // The request is the conversation's own and knows nothing of the cards: a press that comes too early never reaches its buttons, so the
  // second half of a double click on the card before allows nothing (as in still.ts).
  const request = useRef<HTMLDivElement>(null);
  const counts = useRef(stands);
  useEffect(() => { counts.current = stands; });
  useEffect(() => {
    const el = request.current;
    if (!el) return undefined;
    let refused = false;
    const stop = (e: Event): void => {
      if (e.type === 'pointerdown') refused = counts.current?.() === false;
      // A click of the keyboard has no pointer before it: what became of the last one says nothing about it.
      if (e.type === 'click' && (e as MouseEvent).detail === 0) return;
      if (!refused) return;
      e.stopPropagation();
      if (e.type !== 'pointerdown') e.preventDefault();
      if (e.type === 'click') refused = false;
    };
    const kinds = ['pointerdown', 'mousedown', 'click'] as const;
    for (const k of kinds) el.addEventListener(k, stop, true);
    return () => { for (const k of kinds) el.removeEventListener(k, stop, true); };
  }, []);
  return (
    <div className={s.card} inert={!isNear} data-feed-card={card.kind} data-plain="" role="group" aria-label={card.title}>
      <div className={s.who}>
        {face ? <span className={s.asker}>{face}<span data-literal="">{bot}</span></span> : <SignText cut sign={{ bot }}><span data-literal="">{bot}</span></SignText>}
      </div>
      <div ref={request} className={s.main}>
        {wasOver ? <>{summary && <span className={s.body} data-literal=""><Said>{summary}</Said></span>}<span className={s.body}>{t('card.gone')}</span></>
          : !isNear ? <span className={s.body} data-literal=""><Said>{summary || card.title}</Said></span>
          : (
            <Suspense fallback={<Skeleton rows={3} />}>
              {helper === ''
                ? <BotAsk asks={asks} words={{ next: t('card.next'), open: t('more.chat', { bot }), unread: t('look.failed') }} />
                : <TaskAsk botKey={botKey} botName={bot} computer={computer} session={session} title={helper} ask={ask} onOpen={onOpen} onGone={onGone} />}
            </Suspense>
          )}
      </div>
      <LastRow><span data-feed-next=""><Button variant="ghost" iconEnd="arrow-down" onPress={onNext}>{t(gone || wasOver ? 'card.next' : 'card.goLater')}</Button></span></LastRow>
    </div>
  );
}
