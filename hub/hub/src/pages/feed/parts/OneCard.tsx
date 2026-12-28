// One card of the line: who asks, the real thing where there is one, the question, two to four answers, and one last row. Every kind
// of card is this same card: a question, a finished thing, a choice between two real versions, an idea. `card.can` alone says what can
// be pressed.
//
// A finished card of the Bot (`outcome`) speaks of one result, large. Further ones are quiet lines under it, and a press on one makes
// that the large one. "Done" stands there only where the Bot said so itself, and where there is nothing to look at: the thing itself
// says it better.
//
// A question can have a sheet with a gap: the answer then stands in the gap from its press on, on this card, and nobody else is asked.
//
// A picture is never needed: with only a text to show the card shows the text, and with nothing it is a smaller card of words and
// answers, without a frame or a drawing in its place.
//
// A card is as high as what it holds. The answers and the last row stand at its lower end, and an answered card keeps all its answers
// in their places, with the chosen one marked. How far the Bot is with it stands in the line over the cards (BotLine.tsx) and never
// here.
import { Button, Disclosure, Facts, Heading, Icon, LeaveGuard, LinkButton, SrOnly, Tag, TextButton, TextField, isComposing, useStrings } from '@kit';
import { useCallback, useEffect, useId, useMemo, useRef,useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Given, Press } from '../deck';
import { ignoreOf, isAnswered, isIgnored } from '../ignore';
import { linkOf, thingAt, whereOf } from '../outcome';
import { keepTyped, openTyped, sentTyped, typedAbout, typedFor } from '../own';
import type { Card, Made, Outcome } from '../types';
import { oneStopEach, saysWhere, tied } from '../words';
import { Mark } from './Mark';
import { Real, sentOf, useThing, type Thing } from './Real';
import { Said } from './Said';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

/** The key that ignores the card on the screen. */
export const IGNORE_KEY = 'i';
/** The agent takes this many characters of one's own words. */
const WORDS_MOST = 2000;
/** The way on is down. Drawn as the line icon: a button with chip={false} has no pixel glyph, so none is needed for it. */
const DOWN = 'arrow-down' as const;
type T = ReturnType<typeof useStrings<typeof strings>>;

export interface OneCardProps {
  card: Card;
  /** The name of the Bot that asks; the Feed's own where none does. */
  bot: string;
  /** No Bot asks: no mark stands before the name. */
  noMark: boolean;
  given: Given | undefined;
  /** The agent has put it away: it takes no answer any more. */
  gone: boolean;
  /** It was left for later before, and is here again. */
  isBack: boolean;
  /** The answer a question of the Bot is about, in words; '' for none. */
  about: string;
  /** What is decided by now, in a sentence, where that is not the answer that was given here. */
  decided?: string;
  /** "Put into the folder", for a finished draft (PutIn.tsx). */
  putIn?: ReactNode;
  /** It lies in the folder: that is what the card says then, and it asks nothing. */
  isPut?: boolean;
  /** Its agent takes no answer to it any more, so none is offered. */
  isShut?: boolean;
  /** The answers a draft was made from, each with its question: behind "What it is made from". undefined: this is no draft. */
  madeOf?: readonly { label: string; value: string }[] | undefined;
  /** The finished thing it speaks of. */
  made: Made | undefined;
  /** Not to be seen yet: a finished thing is only read when its card comes, for the agent counts it as looked at then. */
  off: boolean;
  /** It is the one on the screen. The others can be read and take no press, so neither Tab nor a finger lands on one by mistake. */
  isNear: boolean;
  /** It has come to rest on the screen. */
  isHere: boolean;
  isNarrow: boolean;
  /** It was answered a moment ago: what is said beside the pressed answer until the next card comes. */
  just?: 'sent' | 'noted' | undefined;
  /** Counts the times a field was opened from outside of the card, under its open thing (own.ts openTyped). */
  opened: number;
  /** The pressed button goes away: the keyboard stays on this card. */
  onStay: () => void;
  /** false: the answer was not taken. `isSure`: it was written, so it is no second half of a double click. */
  onPress: (p: Press, isSure?: boolean) => boolean;
  onNext: () => void;
  onIgnore: () => void;
  /** Opens the thing, whole; for a finished card that of its result at this place. */
  onLook: (open: number) => void;
  /** Opens the Bot's chat at this line; undefined: it stands beside the cards. */
  onChat: ((reply: number | null) => void) | undefined;
}

/** `press` null: it sends nothing, and opens the field. `takes`: the Bot has a reason to take this one, and says so in a word. */
/** `isMain`: the one to press where nothing should be different, so it does not look like "Next" below it. */
interface Plate { key: string; press: Press | null; text: string; sub: string; literal: boolean; takes?: string; show?: Thing; isMain?: true }

/** What stands at the end of the first row, in a word or two. */
function markOf({ card, given, isBack }: OneCardProps, outcome: Outcome | undefined, isOpen: boolean, t: T): string {
  if (given && isIgnored(card, given.press)) return t('card.ignored');
  // A finished thing that was gone past was seen: it does not come again.
  if (given?.press.kind === 'skip' && !outcome) return t('card.later');
  if (isBack && isOpen) return t('card.back');
  if (outcome) return stateWord(outcome, t);
  switch (card.kind) {
    case 'result': return t('card.finished');
    case 'question': return card.from !== 'bot' ? '' : t(card.answersPoint ? 'card.asksBack' : 'card.asks');
    default: return '';
  }
}
const whyText = (why: string, t: T): string => (saysWhere(why) ? why : t('card.from', { source: why }));
const stateWord = ({ state }: Outcome, t: T): string => t(state === 'done' ? 'card.done' : state === 'not_done' ? 'card.notDone' : 'card.said');
/** What the Bot needs: its own question as it is, and only a name of a thing gets words around it. */
const needsOf = (needs: string, t: T): string => (needs === '' || /[?？؟]\s*$/u.test(needs) ? needs : t('card.needs', { needs }));

export function OneCard(props: OneCardProps) {
  const { card, bot, given, gone, made, off, about } = props;
  const t = useStrings(strings);
  const id = useId();
  const [words, setWords] = useState<string | null>(() => typedFor(card.id));
  /** Which of several results is the large one, by its number: while somebody writes, the one the words are about. */
  const [openAt, setOpenAt] = useState(() => typedAbout(card.id));
  const answer = given && isAnswered(card, given.press) ? given.press : null;
  const wasIgnored = given !== undefined && isIgnored(card, given.press);
  /** What own.ts keeps is what stands in the field. */
  const showKept = useCallback((): void => {
    setWords(typedFor(card.id));
    setOpenAt((was) => typedAbout(card.id) ?? was);
  }, [card.id]);
  // Taken back: one's own words are in their field again (deck.ts takeBack).
  const was = useRef(answer);
  useEffect(() => {
    if (was.current && !answer) showKept();
    was.current = answer;
  }, [answer, showKept]);
  const { opened } = props;
  useEffect(() => { if (opened > 0) showKept(); }, [opened, showKept]);
  const isOpen = answer === null && !gone && !props.isShut;
  const closed = given?.stands === 'late' ? t('card.late', { bot }) : given?.stands === 'refused' ? t('card.refused', { bot })
    : props.decided ? props.decided
    : !gone || answer || props.isPut ? '' : t(card.from === 'bot' && card.kind === 'question' ? 'card.inChat' : 'card.gone');

  const all = card.outcomes ?? [];
  const open = Math.max(0, all.findIndex((x) => x.point === openAt));
  const outcome = all[open];
  const plates = platesOf(card, outcome, props.noMark ? '' : bot, t);
  const versions = plates.some((p) => p.show);
  const thing = useThing(card, made, off, open);
  /** What can stand in the gap of its sheet with the next press, Undo as well. */
  const ahead = useMemo(() => (card.kind === 'question' ? ['', ...card.choices.map((c) => c.text)] : undefined), [card]);
  /** Two versions are looked at side by side, each over its own answer. */
  const hasLook = !versions && thing !== null;
  const look = (): void => props.onLook(open);
  const link = outcome && thing?.kind !== 'web' ? linkOf(outcome) : '';
  // A page, a picture or a text that is not shown is gone, and so it lies nowhere. Any other file is never shown.
  const where = outcome && !versions && (thing !== null || thingAt(outcome, '') === null) ? whereOf(outcome) : '';
  const isFilling = ['page', 'web'].includes(thing?.kind ?? plates[0]?.show?.kind ?? '');

  // Words about a finished thing say what should be different; for one that could not be done they are what the Bot needs.
  const canTell = outcome !== undefined && card.can.includes('not_for_me');
  const isWriting = words !== null && isOpen;
  /** What could not be done waits for words: their field is there from the start, with what the Bot needs over it. */
  const isAsking = canTell && outcome.state === 'not_done' && isOpen;
  /** The result the words are about; undefined: they are an answer to a question. */
  const aboutPoint = outcome?.point ?? (card.kind === 'result' ? 0 : undefined);
  const write = (v: string): void => {
    // A field that is there by itself and stands empty is nothing somebody writes on.
    const next = isAsking && v === '' ? null : v;
    keepTyped(card.id, next, aboutPoint);
    setWords(next);
  };
  const begin = (): void => {
    if (aboutPoint === undefined) keepTyped(card.id, '');
    else openTyped(card.id, aboutPoint);
    showKept();
  };
  const close = (): void => {
    keepTyped(card.id, null);
    setWords(null);
  };
  const send = (): void => {
    if (!words?.trim()) return;
    const value = words.trim();
    const isTaken = props.onPress(aboutPoint === undefined ? { kind: 'own', text: words, value } : { kind: 'not_for_me', ...(outcome ? { choice: String(outcome.point) } : {}), reason: words, value }, true);
    // Not taken, they stay where they are.
    if (!isTaken) return;
    sentTyped(card.id);
    setWords(null);
  };
  // Settled elsewhere while somebody was writing: what they wrote stays to be read, and was not sent.
  const unsent = !isOpen && answer === null ? words?.trim() ?? '' : '';
  const mine = unsent || (answer?.kind === 'own' ? answer.text ?? '' : answer?.instead === undefined ? answer?.reason ?? '' : '');
  const said = markOf(props, outcome, isOpen, t);
  const mark = hasLook && said === t('card.done') ? '' : said;
  const from = [
    outcome && outcome.value !== '' ? t('card.after', { answer: outcome.value }) : '',
    card.goesOnFrom?.what === 'answer' && card.goesOnFrom.value !== '' ? t('card.after', { answer: card.goesOnFrom.value }) : card.goesOnFrom?.what === 'bot' ? t('card.afterBot', { bot }) : '',
    about === '' ? '' : t('card.about', { answer: about }),
    card.why === '' || props.madeOf ? '' : whyText(card.why, t),
  ].filter(Boolean).join(' · ');
  const body = outcome ? outcome.text : oneStopEach(card.body);
  const main = (text: string, onPress: () => void): ReactNode => <Button variant="primary" chip={false} literal className={s.choice} onPress={onPress}>{text}</Button>;
  /** The one thing to press first, where there is one: to open its address, to read what the Bot wrote. */
  const chat = outcome?.state === 'said' && props.onChat ? main(t('line.chat'), () => props.onChat?.(outcome.reply)) : null;
  const first = !hasLook && link ? <LinkButton variant="primary" chip={false} className={s.choice} href={link}>{t('card.open')}</LinkButton> : chat;
  const hasOwnButton = isOpen && (card.can.includes('own') || canTell);
  const needs = needsOf(outcome?.needs ?? '', t);
  /** Gone past, a question comes back and a finished thing does not: the button says which. */
  const comesBack = isOpen && !wasIgnored && (isAsking || (!outcome && card.kind !== 'result')) && card.can.includes('skip');
  const canIgnore = isOpen && !wasIgnored && ignoreOf(card) !== null;
  /** Where it was pressed, for a moment. */
  const just = props.just && <span className={s.just} data-feed-just="">{t(`card.${props.just}`)}</span>;
  const next = <span data-feed-next=""><Button chip={false} iconEnd={DOWN} onPress={props.onNext}>{t(comesBack ? 'card.goLater' : 'card.next')}</Button></span>;
  return (
    <div className={s.card} inert={!props.isNear} data-feed-card={card.kind} data-answered={answer ? '' : undefined} data-ignored={wasIgnored ? '' : undefined} data-writing={isWriting ? '' : undefined} data-fills={isFilling ? '' : undefined} role="group" aria-labelledby={id}>
      <LeaveGuard active={isWriting && words.trim() !== ''} within="" />
      <div className={s.who}>
        {!props.noMark && <Mark name={bot} />}
        <span className={s.whoName} data-literal="">{bot}</span>
        {!props.noMark && <span className={s.whoIs}>{t('card.yourBot')}</span>}
        {(mark || hasLook) && <span className={s.kind}>{mark && outcome?.state === 'done' && <Icon name="check" size="sm" />}{mark && <Tag>{mark}</Tag>}{hasLook && <LookAtIt onPress={look} />}</span>}
      </div>
      <div className={s.main}>
        {thing && <Real show={{ ...thing, answer: given ? answerInGap(given) : '' }} card={card.id} isHere={props.isHere} ahead={ahead} onOpen={hasLook ? look : undefined} />}
        <div className={s.say}>
          <div className={s.question} data-literal="" data-feed-question=""><Heading id={id}>{tied(outcome?.title || card.title)}</Heading></div>
          {body && <span className={s.body} data-literal=""><Said>{body}</Said></span>}
          {needs && !isAsking && <span className={s.body} data-literal="" data-feed-needs=""><Said>{needs}</Said></span>}
          {thing?.hasChanged && <span className={s.why}>{t('card.changedAgain')}</span>}
          {outcome?.linkAnswers === 'no' && <span className={s.why}>{t('card.noAnswer')}</span>}
          {where && <span className={s.why} data-literal="" data-feed-where="">{t('card.where', { files: where, bot })}</span>}
          {from && <span className={s.why} data-literal=""><Said>{from}</Said></span>}
        </div>
      </div>
      {props.madeOf && !isWriting && (
        <div className={s.madeOf} data-feed-made-of="">
          <Disclosure title={t('card.madeOf')} heading={false}>
            <div className={s.madeOfIn}>
              {props.madeOf.length > 0 && <Facts columns={1} label={t('card.madeOf')} items={props.madeOf} />}
              {card.why !== '' && <span className={s.why} data-literal=""><Said>{whyText(card.why, t)}</Said></span>}
              {made?.unchecked && <span className={s.why}>{t('card.unchecked')}</span>}
            </div>
          </Disclosure>
        </div>
      )}
      {card.items.length > 0 && <div className={s.facts}><Facts columns={1} label={card.title} items={card.items.map((i) => ({ label: i.question, value: i.value }))} /></div>}
      {!isWriting && all.length > 1 && (
        <div className={s.others} role="group" aria-label={t('card.others')} data-feed-others="">
          {all.map((x) => (x === outcome ? null : (
            <div key={x.point} className={s.other}><TextButton literal className={s.otherTitle!} onPress={() => setOpenAt(x.point)}>{x.title}</TextButton><span className={s.why}>{stateWord(x, t)}</span></div>
          )))}
        </div>
      )}
      {isAsking && first && <div className={s.answers} data-count={1}>{first}</div>}
      {isWriting || isAsking
        ? <OwnWords label={isAsking ? needs || t('card.ownLabel') : t(outcome || card.kind === 'result' ? 'card.different' : 'card.ownLabel')} text={words ?? ''} takesFocus={!isAsking} onText={write} onSend={send} />
        : mine
          ? <div className={s.answers} data-count={1}><div className={s.plate} data-picked=""><Face text={mine} sub={t(unsent ? 'card.unsent' : 'card.yours')} />{just && <span className={s.picked}>{just}<Icon name="check" /></span>}</div></div>
          : (props.isPut || props.isShut) && !answer ? null : (
            <div className={s.answers} role="group" aria-label={t('card.answers')} data-feed-answers="" data-count={plates.length + (first ? 1 : 0)} data-versions={versions ? '' : undefined}>
              {first}
              {plates.map((p) => {
                const { press } = p;
                const isPicked = press !== null && answer?.kind === press.kind && answer.choice === press.choice && answer.instead === press.instead;
                const face = <Face text={p.text} sub={p.sub} takes={p.takes} />;
                return (
                  <div key={p.key} className={s.answer}>
                    {p.show && <Real show={p.show} />}
                    {isOpen
                      ? <Button {...(p.isMain ? { variant: 'primary', chip: false } as const : { variant: 'bubble' } as const)} className={s.choice} literal={p.literal} onPress={press ? () => props.onPress(press) : begin}>{face}</Button>
                      : <div className={s.plate} data-picked={isPicked ? '' : undefined}>{face}{isPicked && <span className={s.picked}>{just}<Icon name="check" /><SrOnly>{t('card.yours')}</SrOnly></span>}</div>}
                  </div>
                );
              })}
            </div>
          )}
      <LastRow>
        {isAsking
          ? (
            <>
              {plates.map(({ key, press, text, literal }) => press && <Button key={key} variant="ghost" literal={literal} onPress={() => { if (props.onPress(press)) close(); }}>{text}</Button>)}
              <span className={s.on}>
                {next}
                <Button variant="primary" chip={false} literal isDisabled={!words?.trim()} onPress={send}>{t('card.tell', { bot })}</Button>
              </span>
            </>
          )
          : isWriting
          ? <SendRow canSend={words.trim() !== ''} onCancel={() => { props.onStay(); close(); }} onSend={send} />
          : (
            <>
              {props.putIn}
              {hasOwnButton && <OwnButton isNarrow={props.isNarrow} onPress={begin} />}
              {closed && <span className={s.closed} role="status" /* reason: why this card takes no answer any more, or keeps the one it has */>{closed}</span>}
              <span className={s.on}>
                {canIgnore && <Button variant="ghost" aria-keyshortcuts={IGNORE_KEY} onPress={props.onIgnore}>{t('card.ignore')}</Button>}
                {next}
              </span>
            </>
          )}
      </LastRow>
      {canIgnore && comesBack && !isWriting && !isAsking && <span className={s.tells} data-feed-tells="">{t('card.tells')}</span>}
    </div>
  );
}

/** The answer that stands in the gap of a question's sheet: from its press on, for as long as it counts. '': none does. */
export const answerInGap = ({ card, press, stands }: Given): string =>
  (card.kind === 'question' && (press.kind === 'choice' || press.kind === 'own') && stands !== 'refused' ? press.value ?? press.text ?? '' : '');

/** Opens the thing on the card, large. A press on the thing does the same. */
function LookAtIt({ onPress }: { onPress: () => void }) {
  const t = useStrings(strings);
  return <TextButton icon="maximize" onPress={onPress}>{t('card.look')}</TextButton>;
}

/** The last row of a card. */
export const LastRow = ({ children }: { children: ReactNode }): ReactNode => <div className={s.last} data-feed-last="">{children}</div>;
export function OwnButton({ isNarrow, onPress }: { isNarrow: boolean; onPress: () => void }) {
  const t = useStrings(strings);
  return <Button chip={false} {...(isNarrow ? {} : { icon: 'pen' as const })} onPress={onPress}>{t('card.own')}</Button>;
}
/** The same row while somebody writes. */
export function SendRow({ canSend, isBusy = false, onCancel, onSend }: { canSend: boolean; isBusy?: boolean; onCancel: () => void; onSend: () => void }) {
  const t = useStrings(strings);
  return <><Button chip={false} onPress={onCancel}>{t('card.ownCancel')}</Button><span className={s.on}><Button variant="primary" chip={false} busy={isBusy} isDisabled={!canSend} onPress={onSend}>{t('card.ownUse')}</Button></span></>;
}

const Face =({ text, sub, takes = '' }: { text: string; sub: string; takes?: string | undefined }): ReactNode => (
  <span className={s.face}>
    <span className={s.faceText} data-literal=""><Said>{text}</Said></span>
    {sub && <span className={s.faceSub} data-literal=""><Said>{sub}</Said></span>}
    {takes && <span className={s.faceTakes} data-literal="" data-feed-takes="">{takes}</span>}
  </span>
);

/** "Do the other one": to the Bot it is what should be different, and `instead` tells the Feed which answer holds from now on. */
export const otherPress = (point: number, { choice, text }: NonNullable<Outcome['other']>): Press => ({ kind: 'not_for_me', choice: String(point), reason: text, instead: choice, value: text });
const otherPlate = (point: number, other: NonNullable<Outcome['other']>): Plate => ({ key: 'other', press: otherPress(point, other), text: other.text, sub: '', literal: true });

/** The answers of a card, in the order of their buttons. `bot`: who asks, '' for nobody. */
function platesOf(card: Card, outcome: Outcome | undefined, bot: string, t: T): Plate[] {
  const own = (kind: Press['kind'], text: string, choice?: string): Plate[] => (card.can.includes(kind) ? [{ key: kind, press: { kind, value: text, ...(choice === undefined ? {} : { choice }) }, text, sub: '', literal: false }] : []);
  const choices = card.can.includes('choice') ? card.choices.map((c): Plate => ({ key: c.id, press: { kind: 'choice', choice: c.id, value: c.text }, text: c.text, sub: c.sub, literal: true, ...(bot !== '' && c.id === card.recommended ? { takes: t('card.takes', { bot }) } : {}), ...(c.show ? { show: sentOf(c.show) } : {}) })) : [];
  const change: Plate[] = card.can.includes('not_for_me') ? [{ key: 'change', press: null, text: t('card.change'), sub: '', literal: false }] : [];
  /** As under the opened thing (LookSheet.tsx KeepIt). */
  const keep = own('good', t('card.keep')).map((p): Plate => ({ ...p, isMain: true }));
  switch (card.kind) {
    // A Bot's own repair and the rest of a notice: the agent words them, each its own kind of answer.
    case 'notice': return card.choices.flatMap((c) => { const kind = (['repair', 'already', 'quiet', 'never'] as const).find((k) => k === c.id); return kind && card.can.includes(kind) ? [{ key: kind, press: { kind, value: c.text }, text: c.text, sub: c.sub, literal: true }] : []; });
    case 'result': return [...keep, ...change];
    // What could not be done, or was only answered, is nothing to keep or to change.
    case 'outcome': return outcome?.state === 'done' ? [...keep, ...(card.can.includes('not_for_me') && outcome.other ? [otherPlate(outcome.point, outcome.other)] : change)] : own('good', t(outcome?.state === 'not_done' ? 'card.leave' : 'card.good'));
    // "Not for me" is what "Ignore" does (ignore.ts), so an idea has only that one.
    case 'idea': return own('good', t('card.yes'));
    default: return [...choices, ...own('good', t('card.good')), ...own('take_all', t('card.takeAll')), ...own('one_by_one', t('card.oneByOne')), ...own('all_fine', t('card.allFine'))];
  }
}

/** `takesFocus` false: the field came with its card, and nobody has asked for it. */
export function OwnWords({ label, text, takesFocus = true, onText, onSend }: { label: string; text: string; takesFocus?: boolean; onText: (v: string) => void; onSend: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const comes = useRef(takesFocus);
  useEffect(() => {
    const el = field.current;
    if (!comes.current) return;
    // Words from before open by themselves: the keyboard stays with whoever writes in another field, to the Bot for one.
    if (document.activeElement?.matches('input, textarea, [contenteditable="true"]')) return;
    el?.focus({ preventScroll: true });
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);
  // Enter sends the words, Shift and Enter begins a new line. Never the Enter an input method takes for itself.
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || isComposing(e.nativeEvent)) return;
    e.preventDefault();
    onSend();
  };
  return <div className={s.answers} data-count={1}><TextField label={label} value={text} onChange={onText} onKeyDown={onKeyDown} maxLength={WORDS_MOST} multiline rows={3} inputRef={field} /></div>;
}
