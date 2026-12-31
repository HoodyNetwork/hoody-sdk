// A new Feed: three questions as cards, and beside them the draft that every tap writes a line of (FirstDraft.tsx). So whoever
// starts one does what a Feed is, instead of reading about it. The first question starts with a field for one's own words.
// The third answer makes the Feed on the computer, not started: that costs nothing. Only Start begins cost (Start.tsx).
// Every answer is kept from the first on (begun.ts): whoever leaves goes on at the same question, here and beside the Bot.
import { Button, TextButton, hubLocale, useShellData, useStrings } from '@kit';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { STEPS, type Said } from '../begun';
import { useOpenToVisitors, type FeedBots } from '../bots';
import { changes, feedIn, madeOf, useChange, useModelChoices, type Asked, type At } from '../data';
import { readBeforeSend } from '@core';
import { useHere } from '../here';
import type { Press } from '../deck';
import { keepBegun } from '../keep';
import { firstModels } from '../models';
import { beginPrefix, keepTyped, takeTyped, typedFor, watchTyped } from '../own';
import { refusedOf } from '../parse';
import { useRoom } from '../room';
import { useSignIn } from '../signIn';
import { useStill } from '../still';
import { aboutOf, goalOf, lastOf, needOf, placesOf, waysOf } from '../story';
import { useTopics } from '../useTopics';
import type { Card, Feed, Tone } from '../types';
import pageStrings from '../strings.en.json';
import s from '../feed.module.css';
import { GOAL_MOST, botRefusal, nameOf, refusalWords } from './AboutFields';
import { BetaTag } from './BetaTag';
import { ReadersProvider, useReadersLater } from './readers';
import { BotChoice } from './Bots';
import b from './Bots.module.css';
import { BotWaits, waitsFor } from './BotWaits';
import { ChangeOutcome } from './ChangeOutcome';
import { Example } from './Example';
import exampleStrings from './Example.strings.en.json';
import { FeedCard } from './FeedCard';
import f from './First.module.css';
import strings from './First.strings.en.json';
import { Asker, FirstDraft, NOBODY } from './FirstDraft';
import d from './Desk.module.css';
import { Head } from './Lines';
import makingStrings from './Making.strings.en.json';
import { useBegunActions, type FeedGone } from './SettingsSheet';
import { WorkTip } from './Tips';

/** What can be typed for each question: together they stay within what a goal takes (GOAL_MOST). */
const ABOUT_MOST = 400;
const MORE_MOST = 90;

export interface BeginProps {
  at: At;
  feeds: readonly Feed[];
  /** The names of the Bots, for the tabs of the Feeds there are and for who asks here. */
  bots?: FeedBots;
  onFeed: (id: string) => void;
  /** Another new Feed that is begun, by its Bot (Lines.tsx Head). */
  onNewFeed: (bot?: string) => void;
  /** What an address proposes (`?goal=`, `?tone=`); nothing is sent for it. */
  goal?: string | undefined;
  tone?: Tone | undefined;
  /** The Bot it is begun for (`?bot=`, from that Bot's page): it asks here, and it is in the new Feed. */
  bot?: string | undefined;
  onMade: (feed: string) => void;
  /** Close keeps the answers and returns to the previous page, where there is one. */
  onLeave?: (() => void) | undefined;
  onGone: FeedGone;
  /** Discard returns to the same place as Close unless the host supplies another destination. */
  onDropped?: (() => void) | undefined;
  /** A press beside a Bot opened the questions. Only a wide panel focuses the first field. */
  takesFocus?: boolean | undefined;
  /** Shows what a Feed looks like, for whoever has none yet. */
  onExample?: (() => void) | undefined;
  /** The Feed's own page: the Bots stand above the question, and one of them can be chosen to ask. */
  leads?: boolean;
}

export function Begin({ at, feeds, bots, onFeed, onNewFeed, goal, tone, bot = '', onMade, onLeave, onGone, onDropped = onLeave, takesFocus = false, onExample, leads = false }: BeginProps) {
  const t = useStrings(pageStrings);
  const te = useStrings(exampleStrings);
  const tf = useStrings(strings);
  const computer = useShellData().computers.find((c) => c.id === at.target.container.id)?.name;
  const tm = useStrings(makingStrings);
  const { wide, real } = useRoom();
  const create = useChange(changes.create);
  const { begun, clear } = useBegunActions(at);
  const said = begun.find((b) => b.bot === bot)?.said ?? [];
  const setSaid = (next: readonly Said[]): void => keepBegun({ key: at.key, computer: at.target.container.id, bot }, next);
  const step = Math.min(said.length, STEPS - 1);
  /** Words that are written and not sent are kept by this (own.ts). After the first answer the questions are other ones for every
   *  answer to it, and on every computer: words for a price never stand in the field for a day. */
  const prefix = beginPrefix(at.key, bot);
  const cardId = (n: number): string => `${prefix}${n === 0 ? '0' : JSON.stringify([said[0]?.choice?.id ?? null, said[0]?.text, n])}`;
  const typed = useSyncExternalStore(watchTyped, () => typedFor(cardId(0)) ?? '');
  const [peek, setPeek] = useState<string | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  /** The question changed by a press in here. Questions that are gone on with, or answered in another tab, take no keyboard: beside
   *  a Bot somebody may be writing to it. */
  const pressed = useRef(takesFocus);
  useEffect(() => {
    // Every question is read from its first word, also after an answer that had to be scrolled to. Where the draft above it leaves the
    // answers no room (a low phone), the column begins at the question, and the draft is a short scroll up.
    const run = column.current;
    if (run) {
      run.scrollTop = 0;
      const answers = run.querySelector('[data-feed-answers]')?.getBoundingClientRect();
      const { top, bottom } = run.getBoundingClientRect();
      if (!wide && step > 0 && answers && place.current && answers.bottom > bottom) run.scrollTop = place.current.getBoundingClientRect().top - top;
    }
    if (pressed.current && !(step === 0 && wide && takesFocus)) place.current?.focus({ preventScroll: true });
    pressed.current = false;
    if (place.current) place.current.scrollTop = 0;
  }, [step, wide, takesFocus]);
  const signIn = useSignIn();
  const read = useModelChoices();
  const readers = useReadersLater(firstModels(read.data ?? []));
  const here = useHere();
  /** How often the third answer was pressed and made nothing: from then on the card says why, where one looks. */
  const [stopped, setStopped] = useState(0);
  // The agent takes no Feed without a model: that no sign-in is ready is said at the first question, not after the third.
  const noModel = read.data !== undefined && firstModels(read.data) === null;
  // Without a connection the read only waits, so nothing failed yet when the third answer needs it.
  const unread = (read.isError || stopped > 0) && read.data === undefined;
  const why = noModel ? t('stand.signedOut') : unread ? t('set.viaFailed') : null;
  // On a narrow page what is missing, and what an answer changes, stand below the question from the second one on: at the foot they
  // would lie over the answers.
  const below = !wide && step > 0;
  // A second press right after the first never answers the next question unseen, here too. Nor does a press right after the line about
  // what is missing came and moved the answers.
  const still = useStill({ id: `begin-${step}${below && why ? '-lacks' : ''}`, lasts: 0, free: false, place });
  /** The press may have been made far below that line: it comes into sight and is read out, or nothing would seem to happen. */
  const lacking = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (stopped === 0) return;
    lacking.current?.focus();
    // It may have the focus still, from such a press before: then the focus alone scrolls nothing.
    lacking.current?.scrollIntoView?.({ block: 'nearest' });
  }, [stopped]);

  // The Bot that asks is in the new Feed: the one it is begun for, else the first. One that visitors write to cannot be. The agent
  // knows that better than the list here: once it has refused a Bot for that, the next one asks, and the last answer can be pressed
  // again. A Bot it could not check stays the one that asks (BotWaits.tsx), unless the person goes on without it.
  const isOpen = useOpenToVisitors(at);
  const [refused, setRefused] = useState<readonly string[]>([]);
  const barred = create.outcome === 'failed' ? botRefusal(create.error) : null;
  const no = barred?.key === 'bots.visitors' ? barred.bot : undefined;
  if (no !== undefined && !refused.includes(no)) setRefused([...refused, no]);
  const waits = said.length === STEPS && waitsFor(create) !== null;
  const fits = (id: string): boolean => !isOpen(id) && !refused.includes(id);
  const able = bots?.list.filter((b) => fits(b.id)) ?? [];
  const asks = able.find((b) => b.id === bot) ?? able[0] ?? null;
  /** Which Bots there are is read: until then nobody is named, so no name changes under the eye. */
  const knowsWho = bots === undefined || bots.read || bots.failed;
  const [clock] = useState(() => ({ now: Date.now(), locale: hubLocale() }));
  const topics = useTopics(at, knowsWho ? asks?.id ?? '' : null, feeds, clock.now, tf);

  const about = said[0]?.choice ?? null;
  // A folder is offered by the chats that worked in it: it can be gone since, or be one that a Feed cannot take. The agent says
  // so, and there is no field for a path here: the last answer can be pressed again, and the Feed is made without a folder.
  const [noFolder, setNoFolder] = useState<string | null>(null);
  const isFolderRefused = create.outcome === 'failed' && refusedOf(create.error).field === 'folder';
  if (isFolderRefused && about?.topic?.kind === 'folder' && about.topic.path !== noFolder) setNoFolder(about.topic.path);
  const offered = aboutOf(topics, tf, clock, asks?.name);
  const q = step === 0 ? offered
    : step === 1 ? needOf(about, tf)
    : lastOf(about?.id, tf, clock);
  const lines = said.map((x, i) => (i === 0 ? nameOf(x.text) : x.text.trim()));
  // The next answer makes the Feed, and from then on the agent's rule about who gives work holds for every Bot, started or not:
  // said before, not after. With a Feed already there it holds anyway.
  const makesFirst = feeds.length === 0 && step === STEPS - 1 && why === null;
  const work = makesFirst ? <div className={`${s.noteText} ${s.workLine}`} data-feed-work=""><span>{tf('work')}</span><WorkTip /></div> : null;
  // What is missing, with the way to it.
  const lacks = why === null ? null : (
    <div ref={below ? lacking : undefined} className={f.lacks} tabIndex={-1}>
      <span className={s.noteText}>{why}</span>
      {noModel && signIn && <Button size="sm" chip={false} onPress={signIn}>{t('stand.signedOut.do')}</Button>}
      <Button size="sm" chip={false} busy={read.isFetching} onPress={() => void read.refetch()}>{t('begin.lookAgain')}</Button>
    </div>
  );
  // Only the first question waits for the mouse or the first few words. Later questions preview their first answer as well.
  const next = said.length < STEPS ? q.choices.find((c) => c.text === peek) ?? (step ? q.choices[0] : undefined) : undefined;
  const preview = next?.text ?? (step === 0 ? nameOf(typed) : '');
  const after = step === 0 ? needOf(next ?? null, tf) : step === 1 ? lastOf(about?.id, tf, clock) : null;
  const ahead = preview ? [preview, ...(after?.choices[0] ? [after.choices[0].text] : [])] : [];
  const places = lines.length || ahead.length ? placesOf(goalOf([...lines, ...ahead]), tf) : [];

  /** The Feed is there: nothing is begun any more. Whoever closed the panel or left meanwhile stays where they are. */
  const done = (feed: string): void => {
    // Also words that a suggestion was pressed instead of: they never stand in the next new Feed.
    takeTyped(prefix);
    setSaid([]);
    if (here()) onMade(feed);
  };
  const what = (answers: readonly Said[]) => ({ name: nameOf(answers[0]?.text ?? ''), goal: goalOf([...answers.map((x) => x.text), goal ?? '']).slice(0, GOAL_MOST) });
  /** `without`: the Bot the person goes on without. */
  const make = async (answers: readonly Said[], without?: string): Promise<void> => {
    // Signed in since, on another page or device: asked once more before it is said that nothing is ready.
    const models = firstModels(read.data ?? []) ?? firstModels((await readBeforeSend(read.refetch, here))?.data ?? []);
    // Left while that was read: no Feed is made for somebody who is gone.
    if (!here()) return;
    if (models === null) {
      setStopped((n) => n + 1);
      setSaid(answers.slice(0, -1));
      return;
    }
    const topic = answers[0]?.choice?.topic;
    const ask = { ...what(answers), before: feeds.map((x) => x.id) };
    // Which Bots there are can still be read, or cannot be: the one this Feed is begun for is in it all the same.
    const may = (id: string): boolean => id !== without && fits(id);
    const asker = (asks && may(asks.id) ? asks : able.find((b) => may(b.id)))?.id ?? (bot && bots?.read !== true && may(bot) ? bot : undefined);
    const raw = await create.run({ ...ask, edit: { ...what(answers), models, bots: asker ? [asker] : [], ...(topic?.kind === 'folder' && topic.path !== noFolder ? { folder: topic.path } : {}), ...(tone ? { tone } : {}) } });
    const feed = raw === null ? null : feedIn(raw);
    if (feed) done(feed.id);
    // The same asked for again: what was there before the first time counts.
    else setAsked((was) => (was?.name === ask.name && was.goal === ask.goal ? was : ask));
  };
  // The answer that names the Feed got lost: once the list shows it and nothing is open about it, the page goes on to it, as
  // after an answer. Another press here would make a second one. It may have been lost in an earlier visit, or by a reload right
  // after the third answer: all three are kept then, and a Feed with just their words is the one they made.
  const [asked, setAsked] = useState<Asked | null>(() => (create.outcome === 'pending' ? (changes.create.heldAny().at(-1)?.identity as Asked | undefined) ?? null
    : said.length === STEPS ? { ...what(said), before: [] } : null));
  const there = asked && create.outcome !== 'pending' ? madeOf(feeds, asked)?.id : undefined;
  useEffect(() => {
    if (there) done(there);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per Feed found
  }, [there]);
  // From the third answer until the Feed is there: the agent can take a while to say which sign-ins are ready, and a second
  // press meanwhile would make a second Feed.
  const [making, setMaking] = useState(false);
  const answer = (p: Press): void => {
    if (making || there || !still.open()) return;
    const choice = q.choices.find((c) => c.id === p.choice) ?? null;
    const answers = [...said.slice(0, STEPS - 1), { text: choice?.text ?? p.text ?? '', own: choice === null, choice }];
    // Words written in the open field stay when a suggestion under it is pressed instead: Back shows them again.
    if (step === 0 && choice === null) keepTyped(cardId(0), null);
    setPeek(null);
    pressed.current = answers.length < STEPS;
    setSaid(answers);
    if (answers.length < STEPS) return;
    // The card lets go of its words with the press. Until the Feed is there they are kept, or a sign-in that is missing, a
    // refusal or a lost answer would take them.
    if (choice === null) keepTyped(cardId(STEPS - 1), p.text ?? '');
    // The answer to the last try got lost, and it may have made the Feed: that is asked first, with the buttons above. Another
    // third answer is another goal, and would make a second Feed.
    if (create.outcome === 'pending') return;
    send(answers);
  };
  const send = (answers: readonly Said[], without?: string): void => {
    if (making || there) return;
    if (without !== undefined) setRefused([...refused, without]);
    setMaking(true);
    void make(answers, without).finally(() => setMaking(false));
  };
  /** The question before, with what was written there in its field again. */
  const back = (): void => {
    const last = said[step - 1];
    // What the agent refused was about the first answer. That one is chosen anew now, and nobody has refused the next. What waits
    // for a Bot is all three answers, and they are not all there any more.
    if ((step === 1 || waits) && create.outcome === 'failed') create.dismiss();
    setPeek(null);
    if (last?.own) keepTyped(cardId(step - 1), last.text);
    pressed.current = true;
    setSaid(said.slice(0, step - 1));
  };
  const locked = making || create.outcome === 'pending';
  const reset = (drop: boolean): void => {
    if (locked) return;
    if (create.outcome === 'failed') create.dismiss();
    pressed.current = step > 0;
    if (step === 0 && place.current) place.current.scrollTop = 0;
    setAsked(null);
    setPeek(null);
    setStopped(0);
    setNoFolder(null);
    clear(bot, drop && onDropped ? () => onNewFeed(bot) : undefined);
    if (drop) onDropped?.();
  };
  const card: Card = {
    id: cardId(step), feed: '', bot: '', kind: 'question', title: q.title, why: '',
    body: '', topic: '', place: '', made: '', from: 'made', restsOn: [], progress: null,
    can: ['choice', 'own'], choices: q.choices.map(({ id, text, sub }) => ({ id, text, sub })),
    state: 'waiting', answer: null, unsure: false, suggesting: false, small: false, items: [], suggested: null, madeAt: 0,
  };
  // Only the chosen subject can affect the height of the sheet between the second and third questions.
  const subject = { id: about?.id ?? '', text: lines[0] ?? '' };
  const draft = <FirstDraft lines={lines} ahead={ahead} places={places} who={asks?.name ?? ''} {...(real && !wide ? { ways: waysOf([subject], tf, clock) } : {})} />;
  const panelId = useId();
  /** Which Bot asks. The first one asks where none is named, so its own words are under no name. */
  const choice = leads && knowsWho && bots && <BotChoice list={able} chosen={asks?.id ?? null} computer={at.target.container.id} panel={panelId} slim={!wide} onChoose={(id) => onNewFeed(id === able[0]?.id ? '' : id)} />;
  // Nothing is written yet: beside the first question stands what an answer does, to try out.
  const showsExample = leads && wide && step === 0 && typed.trim() === '';
  const names = step === 0 && offered.choices.some((c) => c.topic);
  const third = said[STEPS - 1]?.choice;
  // On a phone they stand at the top: with a line of their own at the foot they lay over the last way to answer.
  const moves = (step > 0 || onLeave) && (
    <div className={f.actions}>
      {step > 0 && <Button size="sm" variant="ghost" icon="arrow-left" isDisabled={making} onPress={back}>{t('keys.back')}</Button>}
      {step > 0 && <Button size="sm" variant="ghost" isDisabled={locked} onPress={() => reset(false)}>{t('set.over')}</Button>}
      {onLeave && <span className={f.push} />}
      {onLeave && <Button size="sm" variant="ghost" icon="x" onPress={onLeave}>{t('made.close')}</Button>}
    </div>
  );
  return (
    <ReadersProvider value={readers}>
    <div ref={column} className={wide ? s.run : `${s.run} ${f.column}`} data-feed-run="">
      {wide
        ? (
          <Head
            at={at}
            feeds={feeds}
            current=""
            onFeed={onFeed}
            onNewFeed={onNewFeed}
            onGone={onGone}
            making={bot}
            onClear={reset}
            busy={locked}
            canReset={step > 0 || !!typed}
            canDrop={step > 0 || !!typed || !!onLeave}
          />
        )
        : <div className={`${s.top} ${f.caption}`}>{step === 0 && <span className={s.noteText}>{tf('choose')}</span>}{step === 0 && onExample && <TextButton onPress={onExample}>{te('see')}</TextButton>}{moves}</div>}
      {waits
        ? <div className={wide ? undefined : f.waits}><BotWaits key={create.attempt} at={at} change={create} onAgain={() => send(said)} onWithout={(id) => send(said, id)} /></div>
        : <ChangeOutcome change={create} words={isFolderRefused ? tf('noFolder') : refusalWords(create.error, t)} />}
      {!wide && step > 0 && <div className={f.above}>{draft}</div>}
      {!wide && choice}
      <div className={wide && leads ? b.lead : b.plain}>
      {wide && choice}
      <div id={panelId} data-papers={wide ? '' : undefined} {...(wide ? { role: 'region', 'aria-label': step > 0 ? t('top.newFeed') : tf('choose') } : {})} className={!wide ? `${s.frames} ${f.flow}` : leads ? `${f.pair} ${b.open} ${b.start}` : `${f.pair} ${d.papers}`}>
        <div className={s.left} data-feed-left="">
          <div ref={place} className={s.place} tabIndex={-1} role="region" aria-label={card.title} data-feed-place="" data-scrolls="" data-early={still.early}>
            <div key={step} className={s.move}>
              <FeedCard
                card={card}
                botName={knowsWho ? asks?.name ?? NOBODY : ''}
                mark={asks ? undefined : knowsWho ? <Asker /> : <></>}
                tag={wide ? undefined : <BetaTag />}
                progress={t('begin.step', { n: step + 1 })}
                added={stopped > 0 && why && !below ? why : undefined}
                tells={below && (lacks ?? work)}
                first={step === 0 ? { text: typed, or: tf('or'), takesFocus: takesFocus && wide } : undefined}
                words={{ label: step === 0 ? t('begin.words') : undefined, most: step === 0 ? ABOUT_MOST : MORE_MOST, next: true }}
                chosen={third?.id}
                onPeek={setPeek}
                onAnswer={answer}
                onNext={() => undefined}
                noNext
              />
            </div>
          </div>
          {/* After the first answer it ends the page and lies over nothing, unless it says what is going on. */}
          <div className={step === 0 || making ? `${f.under} ${f.stays}` : f.under} data-feed-note="">
            <div className={`${s.noteRow} ${f.controls}`} data-quiet="">
              {making ? <span className={s.noteText} role="status" /* reason: one short line at the foot while the Feed is made */>{tm('making')}</span> : (!below && (lacks ?? work))
                // How long it takes stands here, with the first question: below the answers it moves none of them.
                || <span className={s.noteText}>{step === 0 && <span className={f.long}>{tf('long')} </span>}{names ? tf('free', { name: computer || tf('computer.this') }) : tf('freeNobody')}</span>}
              {wide && step === 0 && onExample && !showsExample && <TextButton onPress={onExample}>{te('see')}</TextButton>}
              {wide && moves}
            </div>
          </div>
        </div>
        {wide && (showsExample ? <div className={b.tryOut} data-scrolls=""><Example bot={asks?.name} /></div> : draft)}
      </div>
      </div>
    </div>
    </ReadersProvider>
  );
}
