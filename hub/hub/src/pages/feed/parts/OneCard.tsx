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
import { SignText, Button, Disclosure, Facts, Heading, Icon, IconButton, InfoTip, LeaveGuard, LinkButton, SrOnly, Tag, TextButton, TextField, isComposing, useStrings } from '@kit';
import { hostEnv } from '@core';
import { Children, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { AnswerBoxHandle, AnswerFile } from '../../bots/links';
import type { Given, Press, Unfiled } from '../deck';
import { ignoreOf, isAnswered, isIgnored } from '../ignore';
import { linkOf, thingAt, whereOf } from '../outcome';
import { keepTyped, openTyped, sentTyped, typedAbout, typedFor } from '../own';
import { useTight } from '../room';
import type { Card, Made, Outcome } from '../types';
import { oneStopEach, saysWhere, tied } from '../words';
import { CardFiles } from './CardFiles';
import { CardPlace } from './CardPlace';
import { hasGap } from './paper';
import { Real, sentOf, useThing, type Thing } from './Real';
import { Said } from './Said';
import { fitsTip } from './Tips';
import { useReaders } from './readers';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

/** The key that ignores the card on the screen. */
export const IGNORE_KEY = 'i';
/** The agent takes this many characters of one's own words. */
const WORDS_MOST = 2000;
/** The way on is down. */
const DOWN = 'arrow-down' as const;
type T = ReturnType<typeof useStrings<typeof strings>>;

export interface Version {
  choice: string;
  text: string;
  show: Thing;
  trigger?: HTMLElement;
}

export interface OneCardProps {
  card: Card;
  /** The standalone view keeps the emphasis of the opened result. */
  alone?: boolean;
  /** The Feed's own page: the answers are what to press now, and carry the yellow of the page. */
  leads?: boolean;
  /** What was made stands large beside the card (Bots.tsx MadeOf). */
  besidePage?: boolean;
  /** "Later" or "Ignore" was used before: what they do is not said again. */
  knowsWays?: boolean;
  /** The name of the Bot that asks; the Feed's own where none does. */
  bot: string;
  /** Who asks, with the face the list of Bots and agents has for it (the Feed's own page). */
  face?: ReactNode;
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
  /** It was taken out of the folder again, and its card is put away: `putIn` says where the draft is found. */
  isOut?: boolean;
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
  /** It was answered a moment ago: what is said beside the pressed answer until the next card comes. */
  just?: 'sent' | 'noted' | undefined;
  /** Counts the times a field was opened from outside of the card, under its open thing (own.ts openTyped). */
  opened: number;
  /** The pressed button goes away: the keyboard stays on this card. */
  onStay: () => void;
  /** false: the answer was not taken. `isSure`: it was written, so it is no second half of a double click. */
  onPress: (p: Press, isSure?: boolean) => boolean;
  /** Whether a press on this card counts by now (useStops.ts). */
  stands?: () => boolean;
  /** Every answer on it that was given for the person stands on the Map as such. */
  areOnMap?: boolean;
  onNext: () => void;
  onIgnore: () => void;
  /** Asks for a suggested answer; it decides nothing. */
  onUnsure?: () => void;
  /** Its answer can still be taken back. */
  canUndo?: boolean;
  /** Its last answer was not taken because of its files. */
  unfiled?: Unfiled | undefined;
  /** How that stands, until the card itself says it. */
  advice?: 'asking' | 'offline' | 'failed' | undefined;
  /** Opens the thing, whole; for a finished card that of its result at this place. */
  onLook: (open: number, version?: Version) => void;
  /** Opens the Bot's chat at this line; undefined: it stands beside the cards. */
  onChat: ((reply: number | null) => void) | undefined;
  /** To this question on the Map, where an answer can be changed after it was sent; from several answers that were given for the person, to the whole Map. */
  onMap?: (() => void) | undefined;
}

/** `press` null: it sends nothing, and opens the field. `takes`: the Bot has a reason to take this one, and says so in a word. */
/** `isMain`: the one to press where nothing should be different, so it does not look like "Next" below it. */
interface Plate { key: string; press: Press | null; text: string; sub: string; literal: boolean; takes?: string; show?: Thing; isMain?: true; colour?: string }

/** The colour an answer names by its code, to be shown beside it: `#0B3D91` in its words, or a bare `0B3D91` where every answer of the card
 *  is such a code and a letter says that they are no numbers. */
export function colourOf(text: string, all: readonly { text: string }[]): string | undefined {
  const named = /#[0-9a-f]{6}(?![0-9a-z])/i.exec(text)?.[0];
  if (named) return named;
  const areCodes = all.every((c) => /^[0-9a-f]{6}$/i.test(c.text)) && all.some((c) => /[a-f]/i.test(c.text));
  return areCodes ? `#${text}` : undefined;
}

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
const namesOf = (files: readonly { name: string }[]): string => files.map((f) => f.name).join(', ');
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
    : !gone || answer || props.isPut || props.isOut ? '' : t(card.from === 'bot' && card.kind === 'question' ? 'card.inChat' : 'card.gone');

  const all = card.outcomes ?? [];
  const open = Math.max(0, all.findIndex((x) => x.point === openAt));
  const outcome = all[open];
  const plates = platesOf(card, outcome, props.noMark ? '' : bot, t);
  const versions = plates.some((p) => p.show);
  const seen = useThing(card, made, off, open);
  // The page a question is about stands large beside it already; only a sheet with a gap for the answer stays on the card.
  const thing = props.besidePage && card.kind === 'question' && seen?.kind === 'page' && seen.gap === undefined && !hasGap(seen.text) ? null : seen;
  /** What can stand in the gap of its sheet with the next press, Undo as well. */
  const ahead = useMemo(() => (card.kind === 'question' ? ['', ...card.choices.map((c) => c.text)] : undefined), [card]);
  /** A version opens above its own answer. */
  const hasLook = !versions && thing !== null;
  const plain = !hasLook && !versions && !card.items.length && !card.can.includes('take_all') && (card.kind === 'question' || card.kind === 'notice' || card.kind === 'for_you');
  const look = (): void => props.onLook(open);
  const link = outcome && thing?.kind !== 'web' ? linkOf(outcome) : '';
  // A page, a picture or a text that is not shown is gone, and so it lies nowhere. Any other file is never shown.
  const where = outcome && !versions && (thing !== null || thingAt(outcome, '') === null) ? whereOf(outcome) : '';
  const isFilling = ['page', 'web'].includes(thing?.kind ?? plates[0]?.show?.kind ?? '');

  // Words about a finished thing say what should be different; for one that could not be done they are what the Bot needs.
  const canTell = outcome !== undefined && card.can.includes('not_for_me');
  /** A photo or a file is asked for: the box for it is there from the start, under the answers. */
  const wants = card.can.includes('own') ? card.wants : undefined;
  /** The files its last answer went with: they are wanted again when it comes back. */
  const sentWith = given && answer?.files?.length ? { key: given.key, names: answer.files.map((f) => f.name) } : props.unfiled && { key: props.unfiled.key, names: props.unfiled.files };
  const box = useRef<AnswerBoxHandle>(null);
  const isWriting = words !== null && isOpen && wants === undefined;
  /** Its answers go while somebody writes, as on every card: a press on one would leave the words behind. */
  const hidesAnswers = wants !== undefined && isOpen && !!words?.trim();
  /** What could not be done waits for words: their field is there from the start, with what the Bot needs over it. */
  const isAsking = canTell && outcome.state === 'not_done' && isOpen;
  /** The result the words are about; undefined: they are an answer to a question. */
  const aboutPoint = outcome?.point ?? (card.kind === 'result' ? 0 : undefined);
  const write = (v: string): void => {
    // A field that is there by itself and stands empty is nothing somebody writes on.
    const next = (isAsking || wants) && v === '' ? null : v;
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
  /** The words with the files that are up, or either of them. */
  const sendWith = (files: readonly AnswerFile[]): boolean => {
    const text = words?.trim() ?? '';
    // The last file was taken out on the way: there is nothing to send.
    if (text === '' && files.length === 0) return false;
    const isTaken = props.onPress({ kind: 'own', ...(text ? { text: words! } : {}), ...(files.length > 0 ? { files } : {}), value: text || namesOf(files) }, true);
    if (isTaken) {
      sentTyped(card.id);
      setWords(null);
    }
    return isTaken;
  };
  /** One of the answers takes the files along that stand in the box: they are in sight, so they belong to it. */
  const choose = (press: Press): void => {
    // With files it goes out as something written, which no wait holds back: so the second half of a double click ends here.
    if (props.stands?.() === false) return;
    // Words that were begun on the way would be lost: then nothing goes, and they stand there with the files.
    if (!wants || !box.current?.sendWith((files) => !typedFor(card.id)?.trim() && props.onPress({ ...press, ...(files.length > 0 ? { files } : {}) }, true))) props.onPress(press);
  };
  useEffect(() => { if (wasIgnored) box.current?.stop(); }, [wasIgnored]);
  // Settled elsewhere while somebody was writing: what they wrote stays to be read, and was not sent.
  const unsent = !isOpen && answer === null ? words?.trim() ?? '' : '';
  const mine = unsent || (answer?.kind === 'own' ? answer.text ?? answer.value ?? '' : answer?.instead === undefined ? answer?.reason ?? '' : '');
  const said = markOf(props, outcome, isOpen, t);
  const mark = hasLook && said === t('card.done') ? '' : said;
  const from = [
    outcome && outcome.value !== '' ? t('card.after', { answer: outcome.value }) : '',
    card.goesOnFrom?.what === 'answer' && card.goesOnFrom.value !== '' ? t('card.after', { answer: card.goesOnFrom.value }) : card.goesOnFrom?.what === 'bot' ? t('card.afterBot', { bot }) : '',
    about === '' ? '' : t('card.about', { answer: about }),
    card.why === '' || props.madeOf ? '' : whyText(card.why, t),
  ].filter(Boolean).join(' · ');
  const body = outcome ? outcome.text : oneStopEach(card.body);
  const reason = card.kind === 'question' ? body : '';
  const explanation = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useLayoutEffect(() => {
    const el = explanation.current;
    if (!el || expanded) return;
    const measure = (): void => setCut(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = hostEnv().browserPage === true && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [reason, expanded]);
  // Keep follow-up references in sight. A longer explanation than the kit accepts opens in place.
  const context = `${reason} ${from}`;
  const withSource = cut && !!from && !card.goesOnFrom && !card.answersPoint && fitsTip(context);
  const action = props.alone ? 'primary' : 'secondary';
  const main = (text: string, onPress: () => void): ReactNode => <Button variant={action} chip={false} literal className={s.choice} onPress={onPress}>{text}</Button>;
  /** The one thing to press first, where there is one: to open its address, to read what the Bot wrote. */
  const chat = outcome?.state === 'said' && props.onChat ? main(t('line.chat'), () => props.onChat?.(outcome.reply)) : null;
  const first = !hasLook && link ? <LinkButton variant={action} chip={false} className={s.choice} href={link}>{t('card.open')}</LinkButton> : chat;
  /** The files that went with the answer, where its words or its button do not name them. */
  const sentFiles = answer?.files?.length && (answer.kind === 'choice' || answer.text) ? namesOf(answer.files) : '';
  const hasOwnButton = isOpen && !wants && (card.can.includes('own') || canTell);
  const needs = needsOf(outcome?.needs ?? '', t);
  /** Gone past, a question comes back and nothing else does (work.ts wentPast): the button says which. */
  const comesBack = isOpen && !wasIgnored && card.kind === 'question' && card.can.includes('skip');
  /** A finished thing beside "Looks good": to go past says nothing about it, and changes nothing on it. */
  const staysSo = isOpen && !props.isPut && card.can.includes('good') && (card.kind === 'result' || outcome?.state === 'done');
  const canIgnore = isOpen && !wasIgnored && ignoreOf(card) !== null;
  const canAsk = isOpen && !given && props.onUnsure !== undefined && card.can.includes('unsure') && !card.unsure && props.advice !== 'asking';
  /** What became of "Not sure". The suggested answer itself is marked on its button. */
  const advised = card.suggested;
  const advice = !isOpen || given ? ''
    : props.advice === 'offline' ? t('card.adviceOffline')
    : props.advice === 'failed' ? t('card.adviceFailed')
    : advised && card.unsure ? [advised.proposal ? t('card.proposal', { choice: advised.text }) : '', advised.reason].filter(Boolean).join(' ')
    : props.advice === 'asking' || card.suggesting ? t('card.asking')
    : card.unsure ? t('card.noSuggestion') : '';
  /** Where it was pressed, for a moment. */
  const just = props.just && <span className={s.just} data-feed-just="">{t(`card.${props.just}`)}</span>;
  const next = <span data-feed-next=""><Button variant="ghost" iconEnd={DOWN} onPress={props.onNext}>{t(comesBack ? 'card.goLater' : staysSo ? 'card.nextLeave' : 'card.next')}</Button></span>;
  return (
    <div className={s.card} inert={!props.isNear} data-feed-card={card.kind} data-plain={plain ? '' : undefined} data-answered={answer ? '' : undefined} data-ignored={wasIgnored ? '' : undefined} data-writing={isWriting ? '' : undefined} data-fills={isFilling ? '' : undefined} role="group" aria-labelledby={id}>
      <LeaveGuard active={(isWriting || (isOpen && wants !== undefined)) && !!words?.trim()} within="" />
      <div className={s.who}>
        {props.face ? <span className={s.asker} data-feed-asker="">{props.face}<span data-literal="">{bot}</span></span>
          : <SignText cut sign={props.noMark ? undefined : { bot }}><span data-literal="">{bot}</span></SignText>}
        {!props.noMark && <span className={s.whoIs} data-feed-whose="">{t('card.yourBot')}</span>}
        {reason && cut && (fitsTip(reason)
          ? <InfoTip subject={card.title} text={withSource ? context : reason} />
          : <IconButton icon="info" size="sm" label={t('card.showAll')} aria-controls={`${id}-reason`} aria-expanded={expanded} onPress={() => setExpanded(!expanded)} />)}
        {(mark || hasLook) && <span className={s.kind}>{mark && (outcome?.state === 'done' ? <Tag sign={{ icon: 'check' }}>{mark}</Tag> : <Tag>{mark}</Tag>)}{hasLook && <LookAtIt onPress={look} />}</span>}
      </div>
      <div className={s.main}>
        {thing && <Real show={{ ...thing, answer: given ? answerInGap(given) : '' }} card={card.id} isHere={props.isHere} ahead={ahead} onOpen={hasLook ? look : undefined} />}
        <div className={s.say}>
          <div className={s.question} data-literal="" data-feed-question=""><Heading id={id}>{tied(outcome?.title || card.title)}</Heading></div>
          {reason ? <span ref={explanation} id={`${id}-reason`} className={s.reason} data-feed-reason="" data-expanded={expanded ? '' : undefined} data-literal=""><Said>{reason}</Said></span>
            : body && <span className={s.body} data-literal=""><Said>{body}</Said></span>}
          {card.link && <CardPlace link={card.link} />}
          {needs && !isAsking && <span className={s.body} data-literal="" data-feed-needs=""><Said>{needs}</Said></span>}
          {thing?.hasChanged && <span className={s.why}>{t('card.changedAgain')}</span>}
          {outcome?.linkAnswers === 'no' && <span className={s.why}>{t('card.noAnswer')}</span>}
          {where && <span className={s.why} data-literal="" data-feed-where="">{t('card.where', { files: where, bot })}</span>}
          {from && !withSource && <span className={s.why} data-literal=""><Said>{from}</Said></span>}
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
      {card.items.length > 0 && <div className={s.facts}><Facts columns={1} label={card.title} items={card.items.map((i) => ({ label: i.question, value: i.value }))} />{card.kind === 'for_you' && isOpen && props.areOnMap && <span className={s.why} data-feed-for-you="">{t('card.forYou')}</span>}{card.kind === 'for_you' && isOpen && props.onMap && <TextButton onPress={props.onMap}>{t('card.changeOne')}</TextButton>}</div>}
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
          : ((props.isPut || props.isOut || props.isShut) && !answer) || (wants && plates.length === 0) || hidesAnswers ? null : (
            <div className={s.answers} role="group" aria-label={t('card.answers')} data-feed-answers="" data-count={plates.length + (first ? 1 : 0)} data-versions={versions ? '' : undefined}>
              {first}
              {plates.map((p, index) => {
                const { press, show } = p;
                const isPicked = press !== null && answer?.kind === press.kind && answer.choice === press.choice && answer.instead === press.instead;
                const label = `${id}-choice-${index}`;
                const words = <Face id={label} text={p.text} sub={p.sub} takes={p.takes} colour={p.colour} />;
                const isFilled = (props.alone || props.leads) && p.isMain;
                const face = props.leads && isOpen && press?.kind === 'choice' && !versions ? <>{words}<span data-answer-go="" aria-hidden="true"><Icon name="chevron-right" size="sm" /></span></> : words;
                return (
                  <div key={p.key} className={s.answer}>
                    {show && <Real show={show} version={{ describedBy: label, open: (trigger) => props.onLook(open, { choice: p.key, text: p.text, show, trigger }) }} />}
                    {isOpen
                      ? <Button {...(isFilled ? { variant: 'primary', chip: false } as const : { variant: 'bubble' } as const)} className={s.choice} literal={p.literal} onPress={press ? () => choose(press) : begin}>{face}</Button>
                      : <div className={s.plate} data-feed-plate="" data-picked={isPicked ? '' : undefined}>{face}{isPicked && <span className={s.picked}>{just}<Icon name="check" /><SrOnly>{t('card.yours')}</SrOnly></span>}</div>}
                  </div>
                );
              })}
            </div>
          )}
      {sentFiles && <span className={s.why} data-literal="" data-feed-sent-files="">{t('card.with', { files: sentFiles })}</span>}
      {isOpen && props.unfiled && <span className={s.why} role="status" /* reason: why the last answer is not there, and what to do; the card takes one again */ data-feed-unfiled="">{t(`card.${props.unfiled.why}`)}</span>}
      {wants && <CardFiles ref={box} card={card} wants={wants} stage={isOpen ? 'open' : answer && (given?.stands === 'out' || props.canUndo) ? 'sent' : 'over'} sent={sentWith} text={words ?? ''} max={WORDS_MOST} onText={write} onSend={sendWith} />}
      {advice && !isWriting && <span className={s.why} role="status" /* reason: what became of "Not sure" */ data-feed-advice="" data-literal=""><Said>{advice}</Said></span>}
      <LastRow>
        {isAsking
          ? (
            <>
              {plates.map(({ key, press, text, literal }) => press && <Button key={key} variant="ghost" literal={literal} onPress={() => { if (props.onPress(press)) close(); }}>{text}</Button>)}
              <span className={s.on}>
                {next}
                <Button variant={action} chip={false} literal isDisabled={!words?.trim()} onPress={send}>{t('card.tell', { bot })}</Button>
              </span>
            </>
          )
          : isWriting
          ? <SendRow variant={action} canSend={words.trim() !== ''} onCancel={() => { props.onStay(); close(); }} onSend={send} />
          : (
            <>
              {props.putIn}
              {hasOwnButton && <OwnButton onPress={begin} />}
              {canAsk && <Button variant="ghost" onPress={() => props.onUnsure?.()}>{t('card.unsure')}</Button>}
              {closed && <span className={s.closed} role="status" /* reason: why this card takes no answer any more, or keeps the one it has */>{closed}</span>}
              {given?.stands === 'late' && props.onMap && <TextButton onPress={props.onMap}>{t('card.lateMap')}</TextButton>}
              <span className={s.on}>
                {canIgnore && <Button variant="ghost" icon="x" aria-keyshortcuts={IGNORE_KEY} onPress={props.onIgnore}>{t('card.ignore')}</Button>}
                {next}
              </span>
            </>
          )}
      </LastRow>
      {canIgnore && comesBack && !props.knowsWays && !isWriting && !isAsking && <span className={s.tells} data-feed-tells="">{t('card.tells')}</span>}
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
export function LastRow({ children }: { children: ReactNode }): ReactNode {
  const row = useRef<HTMLDivElement>(null);
  // In a language with long words the signs go before a word would go onto a second line.
  const isTight = useTight(row, String(Children.count(children)));
  return <div ref={row} className={s.last} data-feed-last="" data-bare-words="" data-tight={isTight ? '' : undefined}>{children}</div>;
}
export function OwnButton({ onPress }: { onPress: () => void }) {
  const t = useStrings(strings);
  return <Button variant="ghost" icon="pen" onPress={onPress}>{t('card.own')}</Button>;
}
/** The same row while somebody writes. */
export function SendRow({ variant = 'primary', canSend, isBusy = false, onCancel, onSend }: { variant?: 'primary' | 'secondary'; canSend: boolean; isBusy?: boolean; onCancel: () => void; onSend: () => void }) {
  const t = useStrings(strings);
  return <><Button chip={false} onPress={onCancel}>{t('card.ownCancel')}</Button><span className={s.on}><Button variant={variant} chip={false} busy={isBusy} isDisabled={!canSend} onPress={onSend}>{t('card.ownUse')}</Button></span></>;
}

const Face = ({ id, text, sub, takes = '', colour }: { id?: string; text: string; sub: string; takes?: string | undefined; colour?: string | undefined }): ReactNode => (
  <span className={s.face}>
    <span id={id} className={s.faceText} data-literal="">{colour && <span className={s.colour} style={{ backgroundColor: colour }} aria-hidden="true" data-feed-colour="" />}<Said>{text}</Said></span>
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
  const colourIn = (text: string): { colour?: string } => {
    const colour = colourOf(text, card.choices);
    return colour ? { colour } : {};
  };
  const choices = card.can.includes('choice') ? card.choices.map((c): Plate => ({ key: c.id, press: { kind: 'choice', choice: c.id, value: c.text }, text: c.text, sub: c.sub, literal: true, ...(card.unsure && card.suggested?.choice === c.id ? { takes: t('card.suggested') } : bot !== '' && c.id === card.recommended ? { takes: t('card.takes', { bot }) } : {}), ...(c.show ? { show: sentOf(c.show) } : {}), ...colourIn(c.text) })) : [];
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
  const readers = useReaders();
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
  return <div className={s.answers} data-count={1}><TextField label={label} value={text} onChange={onText} onKeyDown={onKeyDown} maxLength={WORDS_MOST} multiline rows={3} inputRef={field} {...readers} /></div>;
}
