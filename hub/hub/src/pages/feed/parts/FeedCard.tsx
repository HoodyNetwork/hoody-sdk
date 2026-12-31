// One card of a Feed, of every kind the agent knows. It takes values and callbacks only and knows no data, no route and no
// deck, so another page can show the same card later. `card.can` alone says which buttons it has.
//
// It is one composition from the top of its frame: who asks, the question, the answers, the last row. The answers begin on one
// line on nearly every card, and the last row stands on one line too (the measures: feed.module.css, --say-h). A longer text
// takes the room below the last row first; what is still too long scrolls inside the text part, never the answers and never the
// last row.
import { SignText, ActionMenu, Button, Heading, IconButton, LeaveGuard, StatusPill, TextButton, TextField, isComposing, useStrings, type MenuEntry } from '@kit';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import type { Press } from '../deck';
import { modelName } from '../models';
import { keepTyped, typedFor } from '../own';
import { useRoom, useTight } from '../room';
import type { AnswerKind, Card, Choice, Item, PlaceState } from '../types';
import { useReaders } from './readers';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { saysWhere, tied } from '../words';
import { Said } from './Said';

/** The agent takes this many characters of one's own words. */
const WORDS_MOST = 2000;

export interface FeedCardProps {
  card: Card;
  /** The Bot's name as people know it; the Feed's own name when no Bot asks. */
  botName: string;
  /** No Bot asks: no mark stands before the name. */
  noMark?: boolean;
  /** Who asks has a mark that is not a Bot's: Hoody itself, where there is no Bot yet. */
  mark?: ReactNode;
  /** A short word at the end of that row, where no page title stands above to carry it. */
  tag?: ReactNode;
  /** The mouse moved onto an answer (its words), or away (null). Never by touch, never by the keyboard. */
  onPeek?: ((words: string | null) => void) | undefined;
  /** Its area on the Map and how far that is: "Refills, 3 of 7". */
  progress?: string | undefined;
  /** The field for one's own words, where it is not that of a question: its name, how much it takes, and whether its button says
   *  Next. */
  words?: { label?: string | undefined; most: number; next: boolean };
  /** The opening question keeps the field and the suggestions visible together. */
  first?: { text: string; or: string; takesFocus: boolean } | undefined;
  /** What the page itself adds below the agent's words. It never stands in their place. */
  added?: string | undefined;
  /** What the next answer changes beyond this card. It stands above the answers, so it is read before one is pressed. */
  tells?: ReactNode;
  /** The card takes no answer any more: it is no longer needed, another device answered it, what it speaks of was put in, or its
   *  Undo was refused. */
  settled?: 'withdrawn' | 'decided' | 'put_in' | 'undo_late' | 'undo_put_in' | null;
  /** What its place holds now, for a card that takes no answer because its question was decided: answered on another device, or on
   *  the Map, where the agent withdraws the card. */
  decided?: string | undefined;
  /** The last answer to it was not taken. */
  refused?: 'answer_not_allowed' | 'bad_request' | null;
  /** How it stands with the suggested answer that was asked for. */
  advice?: 'asking' | 'offline' | 'failed' | null;
  /** The card of before, only to look at: what was pressed on it, and the way on. */
  before?: { press: Press | null; onReturn: () => void } | undefined;
  /** Only its picture while it leaves: nothing on it can be pressed, and what was pressed is shown pressed. */
  leaving?: { press: Press | null } | undefined;
  /** The answer that was pressed, while the card stays: it stands pressed. */
  chosen?: string | undefined;
  onAnswer: (p: Press) => void;
  onUnsure?: () => void;
  onNext: () => void;
  /** The card must be answered to go on (the questions of a start): neither Skip nor Next. */
  noNext?: boolean;
  onOpen?: ((made: string) => void) | undefined;
  onUndoItem?: ((item: Item) => void) | undefined;
  /** How a place stands on the Map; undefined while that is not known. */
  stateOf?: ((place: string) => PlaceState | undefined) | undefined;
  /** The rows of its "⋯". */
  more?: readonly MenuEntry[] | undefined;
}

export function FeedCard(props: FeedCardProps) {
  const { card, botName, progress, settled = null, refused = null, advice = null, before, leaving } = props;
  const t = useStrings(strings);
  const id = useId();
  const [kept, setWords] = useState<string | null>(() => (before || leaving ? null : typedFor(card.id)));
  const words = props.first?.text ?? kept;
  const write = (v: string | null): void => {
    keepTyped(card.id, v);
    if (!props.first) setWords(v);
  };
  /** The words of a withdrawn question go to its place on the Map. While that is not known to be there they stay here. */
  const stuck = settled === 'withdrawn' && props.stateOf?.(card.place) === undefined;
  const can = (k: AnswerKind): boolean => !before && settled === null && card.can.includes(k);
  const advised = before ? null : card.suggested;
  // The agent does not say why a card fell away, so its sentence is true whatever the reason was.
  const note = settled === 'withdrawn' || settled === 'decided' ? (props.decided ? t('back.decided', { value: props.decided }) : t('card.withdrawn'))
    : settled === 'put_in' ? t('card.isPutIn')
    // Only an answer to a question has a place on the Map where it can be changed.
    : settled === 'undo_late' ? t(card.place || card.kind === 'take' ? 'card.undoLate' : 'card.undoLateMade')
    : settled === 'undo_put_in' ? t('card.undoPutIn')
    : refused === 'answer_not_allowed' ? t('card.refused')
    : refused === 'bad_request' ? t('card.refusedText')
    : null;
  const suggestion = before || settled !== null ? null
    : advice === 'offline' ? t('card.adviceOffline')
    : advice === 'failed' ? t('card.adviceFailed')
    // The agent looks on by itself after it took the press; the answers can be pressed all the while.
    : advice === 'asking' || (card.unsure && card.suggesting && !card.suggested) ? t('card.asking')
    : card.unsure && !card.suggested ? t('card.noSuggestion')
    : null;
  // The reason of a suggested answer takes the place of the sentence below the question, and its source that of "From".
  // A proposal says first that nothing of the person speaks for it.
  const sentence = advised?.proposal ? [t('card.proposal', { choice: advised.text }), advised.reason].filter(Boolean).join(' ') : advised?.reason || card.body;
  const why = advised?.reason || advised?.proposal ? advised.source : card.why;
  const picked = leaving?.press ?? before?.press ?? null;
  const list = card.items.length > 0 || card.kind === 'notice';

  const text = useCut<HTMLDivElement>([card, advice, settled, refused]);
  const Title = leaving ? 'p' : 'div';
  return (
    <div className={s.card} {...(leaving ? {} : { role: 'group', 'aria-labelledby': id, 'data-feed-card': card.kind })}>
      {/* A reload asks first: what is being written lies only in this tab's memory. Inside the Hub it is kept, so nothing asks there. */}
      <LeaveGuard active={!leaving && !!words?.trim()} within="" />
      <div className={s.body} data-opening={props.first ? '' : undefined}>
        <div {...text} className={s.say} data-bar-beside="" data-long={list ? '' : undefined} data-whole={card.kind === 'result' ? '' : undefined}>
          <div className={s.who} data-feed-who={leaving ? undefined : ''}>
            {props.mark}
            <span className={s.whoName} data-literal=""><SignText cut sign={props.mark == null && !props.noMark ? { bot: botName } : undefined}>{botName}</SignText></span>
            {progress && <span className={s.whoArea} data-literal="">{progress}</span>}
            {props.tag}
          </div>
          <Title className={s.question} data-literal="" data-feed-question={leaving ? undefined : ''}>{leaving ? <Said>{tied(card.title)}</Said> : <Heading id={id}>{tied(card.title)}</Heading>}</Title>
          {sentence && <span className={s.sentence} data-literal=""><Said>{tied(sentence)}</Said></span>}
          {why && <span className={s.why} data-literal="">{saysWhere(why) ? <Said>{why}</Said> : t('card.from', { source: why })}</span>}
          {props.added && <span className={s.why}>{props.added}</span>}
          {props.tells && <div className={s.told}>{props.tells}</div>}
          <div className={s.told} role={leaving ? undefined : 'status'}>
            {note}
            {suggestion}
          </div>
          {card.items.length > 0 && <Items card={card} {...(before ? {} : { onUndoItem: props.onUndoItem, stateOf: props.stateOf })} />}
          {card.kind === 'notice' && !before && can('repair') && <Repair card={card} />}
        </div>
        {words !== null && !leaving && (
          <OwnWords label={props.words?.label} most={props.words?.most ?? WORDS_MOST} text={words} onText={write} onUse={() => submitWords(words)} takesFocus={props.first?.takesFocus ?? true} />
        )}
        {props.first && (
          <div className={s.proceed}>
            <Button variant="primary" isDisabled={!props.first.text.trim()} onPress={() => submitWords(words ?? '')}>{t('card.next')}</Button>
          </div>
        )}
        {props.first && card.choices.length > 0 && <div className={s.or}>{props.first.or}</div>}
        {(props.first || words === null || leaving) && (
          <Answers card={card} can={can} still={leaving !== undefined || before !== undefined} picked={picked} chosen={props.chosen} onAnswer={props.onAnswer} onPeek={props.onPeek} />
        )}
        {props.first ? null : before
          ? <div className={s.last} data-feed-last=""><span className={s.on}><Button chip={false} onPress={before.onReturn}>{t('back.return')}</Button></span></div>
          : words !== null && !leaving
            ? (
              <div className={s.last} data-feed-last="">
                <Button chip={false} onPress={() => write(null)}>{t('card.ownCancel')}</Button>
                <span className={s.on}><Button chip={false} isDisabled={stuck || words.trim() === ''} {...(stuck ? { disabledReason: t('card.withdrawn') } : {})} onPress={() => submitWords(words)}>{t(props.words?.next ? 'card.next' : 'card.ownUse')}</Button></span>
              </div>
            )
            : <Last {...props} can={can} onWords={() => write('')} next={settled !== null || !can('skip') || card.kind === 'result' || card.kind === 'for_you'} />}
      </div>
    </div>
  );

  function submitWords(said: string): void {
    if (stuck || said.trim() === '') return;
    if (!props.first) keepTyped(card.id, null);
    // Exactly what was typed, and always as one's own words: never the answer that reads the same.
    props.onAnswer({ kind: 'own', text: said, value: said.trim() });
  }
}

/** Whether a part that may get smaller is cut now. Only then does it take a finger's movement for itself (feed.module.css), so
 *  everywhere else a swipe is the card's. */
function useCut<E extends HTMLElement>(watched: readonly unknown[]): { ref: RefObject<E | null>; 'data-cut': '' | undefined; tabIndex?: 0 } {
  const ref = useRef<E>(null);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const look = (): void => setCut(el.scrollHeight > el.clientHeight + 1);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- what the part shows decides its height
  }, watched);
  // A part that scrolls can be reached by the keyboard as well.
  return { ref, 'data-cut': cut ? '' : undefined, ...(cut ? { tabIndex: 0 as const } : {}) };
}

type Can = (k: AnswerKind) => boolean;
interface Plate {
  key: string;
  press: Press;
  text: string;
  sub: string;
  suggested: string;
  /** The text is a person's or a model's, not the page's own. */
  literal: boolean;
}

/** Who suggests: "Hoody AI" and a Bot's name stand as they are, a model comes as provider/model. */
const whoIs = (by: string): string => (/^[a-z][\w-]*\/\S+$/.test(by) ? modelName(by) : by);

/** The answers of a card, in the order of their buttons. */
function platesOf(card: Card, can: Can, t: ReturnType<typeof useStrings<typeof strings>>): Plate[] {
  const said = (c: Choice): string => (card.suggested?.choice !== c.id ? '' : card.suggested.by ? t('card.suggestedBy', { who: whoIs(card.suggested.by) }) : t('card.suggested'));
  if (card.kind === 'notice') {
    return (['repair', 'already', 'quiet', 'never'] as const).flatMap((kind) => {
      const c = card.choices.find((x) => x.id === kind);
      return can(kind) && c ? [{ key: kind, press: { kind, value: c.text }, text: c.text, sub: '', suggested: '', literal: true }] : [];
    });
  }
  if (can('choice') && card.choices.length > 0) return card.choices.map((c) => ({ key: c.id, press: { kind: 'choice', choice: c.id, value: c.text }, text: c.text, sub: c.sub, suggested: said(c), literal: true }));
  const all = card.items.length === 3 ? t('card.takeAllThree') : t('card.takeAll');
  return ([['good', t('card.good')], ['not_for_me', t('card.notForMe')], ['take_all', all], ['one_by_one', t('card.oneByOne')], ['all_fine', t('card.allFine')]] as const)
    // Said on a finished thing it orders a new version, which costs again: that stands there before the press.
    .filter(([k]) => can(k)).map(([kind, text]) => ({ key: kind, press: { kind }, text, sub: kind === 'not_for_me' && card.kind === 'result' ? t('card.notForMeNew') : '', suggested: '', literal: false }));
}

interface AnswersProps extends Pick<FeedCardProps, 'card' | 'chosen' | 'onAnswer' | 'onPeek'> {
  can: Can;
  still: boolean;
  picked: Press | null;
}

function Answers({ card, can, still, picked, chosen, onAnswer, onPeek }: AnswersProps) {
  const t = useStrings(strings);
  // A card that is only looked at shows every answer it had, whatever it takes now.
  const plates = platesOf(card, still ? (k) => card.can.includes(k) || k === picked?.kind : can, t);
  if (plates.length === 0) return null;
  const isPicked = (p: Plate): boolean => picked !== null && picked.kind === p.press.kind && picked.choice === p.press.choice;
  /** A mouse that rests while the cards glide under it says nothing; only one that moved does. */
  const onMove = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.pointerType !== 'mouse' || (e.movementX === 0 && e.movementY === 0) || !(e.target instanceof Element)) return;
    const at = [...e.currentTarget.children].findIndex((x) => x.contains(e.target as Element));
    onPeek?.(plates[at]?.press.value ?? null);
  };
  return (
    <div
      className={s.answers}
      role="group"
      aria-label={t('card.choices')}
      data-feed-answers={still ? undefined : ''}
      data-many={plates.length > 3 ? '' : undefined}
      {...(still || !onPeek ? {} : { onPointerMove: onMove, onPointerLeave: () => onPeek(null) })}
    >
      {plates.map((p) => {
        const face = (
          <span className={s.answer}>
            <span className={s.answerText}><Said>{p.text}</Said></span>
            {p.sub && <span className={s.answerSub}><Said>{p.sub}</Said></span>}
            {p.suggested && <span className={s.suggested}>{p.suggested}</span>}
          </span>
        );
        // "Suggested" is a word on an answer, never the look of a pressed one. Only a card that was answered shows one pressed.
        return still
          ? <div key={p.key} className={s.plate} data-picked={isPicked(p) ? '' : undefined}>{face}{isPicked(p) && <span className={s.srOnly}>{t('back.yours')}</span>}</div>
          : <Button key={p.key} variant="bubble" className={s.choice} literal={p.literal} {...(chosen === undefined ? {} : { pressed: chosen === p.press.choice })} onPress={() => onAnswer(p.press)}>{face}</Button>;
      })}
    </div>
  );
}

/** A fault a Bot noticed: the message a repair sends stands there before the press. */
function Repair({ card }: { card: Card }) {
  const t = useStrings(strings);
  const message = card.choices.find((c) => c.id === 'repair')?.sub;
  if (!message) return null;
  return (
    <div className={s.message}>
      <span className={s.why}>{t('card.repairText')}</span>
      <span data-literal=""><Said>{message}</Said></span>
    </div>
  );
}

/** The small questions of a card about several, each with its answer. One that was taken back, or decided by the person since,
 *  says so in place of its Undo. */
function Items({ card, onUndoItem, stateOf }: { card: Card } & Pick<FeedCardProps, 'onUndoItem' | 'stateOf'>) {
  const t = useStrings(strings);
  const since = (i: Item): 'map.open' | 'map.decided' | null => {
    const now = stateOf?.(i.place) ?? 'for_you';
    return now === 'for_you' ? null : now === 'open' ? 'map.open' : 'map.decided';
  };
  const last = (i: Item): ReactNode => {
    const now = since(i);
    if (now) return <StatusPill tone={now === 'map.open' ? 'warn' : 'ok'}>{t(now)}</StatusPill>;
    return onUndoItem && <TextButton aria-label={t('card.undoItem', { question: i.question })} onPress={() => onUndoItem(i)}>{t('card.undo')}</TextButton>;
  };
  return (
    <ul className={s.items} aria-label={t('card.items')}>
      {card.items.map((i) => (
        <li key={`${i.card}/${i.place}`} className={s.item}>
          <span className={s.itemText} data-literal=""><span className={s.why}><Said>{i.question}</Said></span> <Said>{i.value}</Said></span>
          {card.kind === 'for_you' && last(i)}
        </li>
      ))}
    </ul>
  );
}

function OwnWords({ label, most, text, onText, onUse, takesFocus }: { takesFocus: boolean; label: string | undefined; most: number; text: string; onText: (v: string) => void; onUse: () => void }) {
  const t = useStrings(strings);
  const readers = useReaders();
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!takesFocus) return;
    const el = field.current;
    // Words from before open by themselves, also beside a Bot: the keyboard stays with whoever writes in another field, or the
    // next words to the Bot would go out as an answer.
    if (document.activeElement?.matches('input, textarea, [contenteditable="true"]')) return;
    el?.focus({ preventScroll: true });
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [takesFocus]);
  // Enter uses the words, Shift and Enter begins a new line. Never the Enter an input method takes for itself.
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || isComposing(e.nativeEvent)) return;
    e.preventDefault();
    onUse();
  };
  return <div className={s.answers}><TextField label={label ?? t('card.ownLabel')} value={text} onChange={onText} onKeyDown={onKeyDown} maxLength={most} multiline rows={2} inputRef={field} {...readers} /></div>;
}

function Last({ card, can, onWords, next, onUnsure, onNext, onAnswer, onOpen, advice, noNext, more, leaving }: FeedCardProps & { can: Can; onWords: () => void; next: boolean }) {
  const t = useStrings(strings);
  const row = useRef<HTMLDivElement>(null);
  const holds = [t('card.unsure'), next, can('own'), can('unsure'), card.made !== '', (more?.length ?? 0) > 0].join();
  const tight = useTight(row, holds);
  const { compact } = useRoom();
  /** Long words must not push Skip onto a second line. Side by side "In my words" becomes its pencil; on a phone it is one
   *  already, so there the same buttons have less around their words. */
  const less = tight && compact;
  const small = less ? { size: 'sm' as const } : {};
  if (noNext && !can('own')) return <div ref={row} className={s.last} />;
  /** Asked for already: the button stays where it was and stands pressed; the line below the question says the rest. */
  const asked = (card.unsure || advice === 'asking') && can('choice');
  return (
    <div ref={row} className={s.last} data-feed-last={leaving ? undefined : ''} data-tight={tight ? '' : undefined}>
      {asked ? <Button chip={false} {...small} pressed className={s.asked} onPress={() => undefined}>{t('card.unsure')}</Button>
        : can('unsure') && onUnsure && <Button chip={false} {...small} onPress={onUnsure}>{t('card.unsure')}</Button>}
      {can('own') && <Button variant="ghost" {...small} icon="pen"{...(noNext ? {} : { className: s.pen })} aria-label={t('card.own')} onPress={onWords}>{t('card.own')}</Button>}
      {card.made && onOpen && <Button chip={false} {...small} onPress={() => onOpen(card.made)}>{t('card.open')}</Button>}
      {more && more.length > 0 && <ActionMenu label={t('card.more')} placement="top start" items={[...more]} trigger={<IconButton icon="dots" variant="secondary" {...small} label={t('card.more')} />} />}
      {!noNext &&<span className={s.on} data-feed-next=""><Button chip={false} {...small} {...(less ? {} : { iconEnd: 'arrow-down' as const })} onPress={() => (next ? onNext() : onAnswer({ kind: 'skip' }))}>{t(next ? 'card.next' : 'card.skip')}</Button></span>}
    </div>
  );
}
