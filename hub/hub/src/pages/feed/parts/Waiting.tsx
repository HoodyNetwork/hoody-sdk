// What stands behind the last card while the Bot makes something: that thing as far as it is, and what is ready so far. It is a card to
// look at. Nothing on it has to be answered, so it has no "Next" and no "Ignore"; one can only say what should be different, now, while
// it still costs nothing.
//
// What somebody says goes out with the number the thing had when they began to write. It can be finished, or be another one, by then.
import { Heading, LeaveGuard, TextButton, useStrings } from '@kit';
import { useId } from 'react';
import type { Begun } from '../own';
import { useRoom } from '../room';
import type { Making, Ready } from '../types';
import { Mark } from './Mark';
import { LastRow, OwnButton, OwnWords, SendRow } from './OneCard';
import { Real, useReady, type Thing } from './Real';
import { Said } from './Said';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

/** So many finished things stand in the row. */
const TILES = { narrow: 3, wide: 4 } as const;

export interface WaitingProps {
  feed: string;
  bot: string;
  /** While somebody writes, what they write about. */
  making: Making;
  /** It, as far as it is; null: there is nothing to look at. */
  thing: Thing | null;
  ready: readonly Ready[];
  /** The words that are being written; null: the field is closed. */
  begun: Begun | null;
  /** It is the one on the screen (OneCard.tsx). */
  isNear: boolean;
  isSending: boolean;
  isNarrow: boolean;
  onWrite: (text: string | null) => void;
  onSend: (words: Begun) => void;
  /** Opens one of the finished things, large. */
  onOpen: (ready: Ready) => void;
}

export function Waiting({ feed, bot, making, thing, ready, begun, isNear, isSending, isNarrow, onWrite, onSend, onOpen }: WaitingProps) {
  const t = useStrings(strings);
  const id = useId();
  const { wide } = useRoom();
  const text = begun?.text ?? '';
  const send = (): void => { if (begun && text.trim() !== '' && !isSending) onSend(begun); };
  return (
    <div className={s.card} inert={!isNear} data-feed-waiting="" data-writing={begun ? '' : undefined} data-fills={thing?.kind === 'page' ? '' : undefined} role="group" aria-labelledby={id}>
      <LeaveGuard active={text.trim() !== ''} within="" />
      <div className={s.who}><Mark name={bot} /><span className={s.whoName} data-literal="">{bot}</span><span className={s.whoIs}>{t('card.yourBot')}</span></div>
      <div className={s.main}>
        {thing && <Real show={thing} />}
        <div className={s.say}>
          <div className={s.question} data-feed-question=""><Heading id={id}>{t('making.title', { title: making.title })}</Heading></div>
          <span className={s.body}><Said>{t('making.body')}</Said></span>
        </div>
      </div>
      {!begun && ready.length > 0 && (
        <div className={s.ready} role="group" aria-label={t('making.ready')} data-feed-ready="">
          <span className={s.closed} aria-hidden="true"><Said>{t('making.ready')}</Said></span>
          <div className={s.tiles}>{ready.slice(0, wide ? TILES.wide : TILES.narrow).map((x) => <Tile key={`${x.card}/${x.outcome.point}/${x.file}`} feed={feed} ready={x} onOpen={() => onOpen(x)} />)}</div>
        </div>
      )}
      {begun && <OwnWords label={t('card.different')} text={text} onText={onWrite} onSend={send} />}
      {(begun !== null || making.can.includes('own')) && (
        <LastRow>
          {begun ? <SendRow canSend={text.trim() !== ''} isBusy={isSending} onCancel={() => onWrite(null)} onSend={send} /> : <OwnButton isNarrow={isNarrow} onPress={() => onWrite('')} />}
        </LastRow>
      )}
    </div>
  );
}

/** A finished thing, small, over its name. One that cannot be read has no place in the row. */
function Tile({ feed, ready, onOpen }: { feed: string; ready: Ready; onOpen: () => void }) {
  const thing = useReady(feed, ready);
  return thing && <TextButton look="row" literal onPress={onOpen}><span className={s.tile}><Real show={thing} isTile /><span data-literal="">{ready.name}</span></span></TextButton>;
}
