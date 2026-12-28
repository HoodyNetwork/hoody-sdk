// A new Feed: three questions as cards, and beside them the draft that every tap writes a line of (FirstDraft.tsx). So whoever
// starts one does what a Feed is, instead of reading about it. The first question offers what is really on the computer.
// The third answer makes the Feed on the computer, not started: that costs nothing. Only Start begins cost (Start.tsx).
// Every answer is kept from the first on (begun.ts): whoever leaves goes on at the same question, here and beside the Bot.
import { Button, IconButton, TextButton, hubLocale, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { STEPS, type Said } from '../begun';
import { useOpenToVisitors, type FeedBots } from '../bots';
import { changes, feedIn, madeOf, useChange, useModelChoices, useNewFeeds, type Asked, type At } from '../data';
import { readBeforeSend } from '@core';
import { useHere } from '../here';
import type { Press } from '../deck';
import { keepBegun } from '../keep';
import { firstModels } from '../models';
import { keepTyped } from '../own';
import { refusedOf } from '../parse';
import { useRoom } from '../room';
import { useSignIn } from '../signIn';
import { useStill } from '../still';
import { aboutOf, goalOf, lastOf, needOf, placesOf, waysOf } from '../story';
import { useTopics } from '../useTopics';
import type { Card, Feed, Tone } from '../types';
import pageStrings from '../strings.en.json';
import s from '../feed.module.css';
import { GOAL_MOST, NAME_MOST, botRefusal, refusalWords } from './AboutFields';
import { BetaTag } from './BetaTag';
import { BotWaits, waitsFor } from './BotWaits';
import { ChangeOutcome } from './ChangeOutcome';
import { FeedCard } from './FeedCard';
import f from './First.module.css';
import strings from './First.strings.en.json';
import { Asker, FirstDraft, NOBODY } from './FirstDraft';
import { Head } from './Lines';
import makingStrings from './Making.strings.en.json';
import { WorkTip } from './Tips';

/** What can be typed for each question: together they stay within what a goal takes (GOAL_MOST). */
const ABOUT_MOST = 400;
const MORE_MOST = 90;

/** The first words of what was typed, whole ones as long as there are any. "…" says that there is more: the Feed's goal has it all. */
export function nameOf(words: string): string {
  const line = words.trim().replace(/\s+/gu, ' ');
  if (line.length <= NAME_MOST) return line;
  // The last of them is for the "…".
  const cut = line.slice(0, NAME_MOST);
  const at = cut.lastIndexOf(' ');
  return `${cut.slice(0, at > 0 ? at : -1).replace(/[\s,;:.–-]+$/u, '')}…`;
}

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
  /** Back to the Feeds there are; not given with the first one. */
  onLeave?: (() => void) | undefined;
  /** The words of that way back, where it leads to something else than the Feeds (beside a Bot). */
  leaveSays?: string | undefined;
  /** It was thrown away; without this one stays at the first question, or goes back where `onLeave` leads. */
  onDropped?: (() => void) | undefined;
  /** The first question takes the keyboard: a press beside a Bot opened it. */
  takesFocus?: boolean | undefined;
}

export function Begin({ at, feeds, bots, onFeed, onNewFeed, goal, tone, bot = '', onMade, onLeave, leaveSays, onDropped = onLeave, takesFocus = false }: BeginProps) {
  const t = useStrings(pageStrings);
  const tf = useStrings(strings);
  const tm = useStrings(makingStrings);
  const { wide, low, real } = useRoom();
  const create = useChange(changes.create);
  const said = useNewFeeds().find((b) => b.bot === bot)?.said ?? [];
  const setSaid = (next: readonly Said[]): void => keepBegun({ key: at.key, computer: at.target.container.id, bot }, next);
  const step = Math.min(said.length, STEPS - 1);
  /** Words that are written and not sent are kept by this (own.ts). After the first answer the questions are other ones for every
   *  answer to it, and on every computer: words for a price never stand in the field for a day. */
  const cardId = (n: number): string => (n === 0 ? `begin/${at.key}/0` : `begin/${at.key}/${said[0]?.choice?.id ?? said[0]?.text ?? ''}/${n}`);
  const [peek, setPeek] = useState<string | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  /** The question changed by a press in here. Questions that are gone on with, or answered in another tab, take no keyboard: beside
   *  a Bot somebody may be writing to it. */
  const pressed = useRef(takesFocus);
  useEffect(() => {
    // Every question is read from its first word, also after an answer that had to be scrolled to.
    if (column.current) column.current.scrollTop = 0;
    if (pressed.current) place.current?.focus({ preventScroll: true });
    pressed.current = false;
  }, [step]);
  // A second press right after the first never answers the next question unseen, here too.
  const still = useStill({ id: `begin-${step}`, lasts: 0, free: false, place });
  const signIn = useSignIn();
  const read = useModelChoices();
  const here = useHere();
  /** The third answer was pressed and made nothing: from then on the card says why, where one looks. */
  const [stopped, setStopped] = useState(false);
  // The agent takes no Feed without a model: that no sign-in is ready is said at the first question, not after the third.
  const noModel = read.data !== undefined && firstModels(read.data) === null;
  // Without a connection the read only waits, so nothing failed yet when the third answer needs it.
  const unread = (read.isError || stopped) && read.data === undefined;
  const why = noModel ? t('stand.signedOut') : unread ? t('set.viaFailed') : null;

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
  const found = useTopics(at, bots);
  // What is offered stays as it was first read: an answer never changes under the hand.
  const [topics, setTopics] = useState(found);
  if (topics === null && found !== null) setTopics(found);
  const [clock] = useState(() => ({ now: Date.now(), locale: hubLocale() }));

  const about = said[0]?.choice ?? null;
  // A folder is offered by the chats that worked in it: it can be gone since, or be one that a Feed cannot take. The agent says
  // so, and there is no field for a path here: the last answer can be pressed again, and the Feed is made without a folder.
  const [noFolder, setNoFolder] = useState<string | null>(null);
  const isFolderRefused = create.outcome === 'failed' && refusedOf(create.error).field === 'folder';
  if (isFolderRefused && about?.topic?.kind === 'folder' && about.topic.path !== noFolder) setNoFolder(about.topic.path);
  const offered = topics ? aboutOf(topics.filter((x) => x.kind !== 'bot' || x.id !== asks?.id), tf, clock) : { title: tf('about'), choices: [] };
  const q = step === 0 ? offered
    : step === 1 ? needOf(about, tf)
    : lastOf(about?.id, tf, clock);
  const lines = said.map((x, i) => (i === 0 ? nameOf(x.text) : x.text.trim()));
  // The next answer makes the Feed, and from then on the agent's rule about who gives work holds for every Bot, started or not:
  // said before, not after. With a Feed already there it holds anyway.
  const makesFirst = feeds.length === 0 && step === STEPS - 1 && why === null;
  // How the draft would go on: with the answer under the mouse, else the first one, and then the first of the question after it.
  // Not further: what a third question will ask nobody knows yet, and a day that stands there reads like a deadline.
  const next = said.length < STEPS ? q.choices.find((c) => c.text === peek) ?? q.choices[0] : undefined;
  const from = about ?? (step === 0 ? next : null) ?? null;
  // What is there is still being read: the sheet stays empty for that moment.
  const isReading = step === 0 && topics === null;
  const after = step === 0 ? needOf(from, tf) : step === 1 ? lastOf(from?.id, tf, clock) : null;
  const ahead = isReading ? [] : [next, after?.choices[0]].flatMap((c) => c?.text ?? []);
  const places = isReading ? [] : placesOf(goalOf([...lines, ...ahead]), tf);

  /** The Feed is there: nothing is begun any more. Whoever closed the panel or left meanwhile stays where they are. */
  const done = (feed: string): void => {
    keepTyped(cardId(STEPS - 1), null);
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
      setStopped(true);
      setSaid(answers.slice(0, -1));
      return;
    }
    const topic = answers[0]?.choice?.topic;
    const ask = { ...what(answers), before: feeds.map((x) => x.id) };
    // Which Bots there are can still be read, or cannot be: the one this Feed is begun for is in it all the same.
    const may = (id: string): boolean => id !== without && fits(id);
    const asker = (asks && may(asks.id) ? asks : able.find((b) => may(b.id)))?.id ?? (bot && bots?.read !== true && may(bot) ? bot : undefined);
    const named = [asker, topic?.kind === 'bot' && may(topic.id) ? topic.id : undefined].filter((x) => x !== undefined);
    const raw = await create.run({ ...ask, edit: { ...what(answers), models, bots: [...new Set(named)], ...(topic?.kind === 'folder' && topic.path !== noFolder ? { folder: topic.path } : {}), ...(tone ? { tone } : {}) } });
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
    if (last?.own) keepTyped(cardId(step - 1), last.text);
    pressed.current = true;
    setSaid(said.slice(0, step - 1));
  };
  /** The new Feed is thrown away: nothing was made of it yet. */
  const drop = (): void => {
    if (create.outcome === 'failed') create.dismiss();
    for (let n = 0; n < STEPS; n++) keepTyped(cardId(n), null);
    pressed.current = true;
    setSaid([]);
    onDropped?.();
  };
  const card: Card = {
    id: cardId(step), feed: '', bot: '', kind: 'question', title: q.title, why: '',
    // A phone has no line at the top that says what a Feed is, so whoever asks says it once, in the room the first question leaves.
    // Nothing more here: whatever is higher than that room moves the answers with the first tap (feed.places.spec.ts).
    body: step === 0 && !wide && !low ? tf('how') : '', topic: '', place: '', made: '', from: 'made', restsOn: [], progress: null,
    can: ['choice', 'own'], choices: q.choices.map(({ id, text, sub }) => ({ id, text, sub })),
    state: 'waiting', answer: null, unsure: false, suggesting: false, small: false, items: [], suggested: null, madeAt: 0,
  };
  // One's own words are one more way the draft can go.
  const abouts = [...offered.choices, ...(said[0]?.own ? [{ id: '', text: said[0].text }] : [])].map(({ id, text }) => ({ id, text: nameOf(text) }));
  const draft = <FirstDraft lines={lines} ahead={ahead} places={places} who={asks?.name ?? ''} {...(real && !wide ? { ways: waysOf(abouts, tf, clock) } : {})} />;
  // Said only where one of the answers is such a name: the Bot that asks is not among them.
  const names = step === 0 && offered.choices.some((c) => c.topic);
  const third = said[STEPS - 1]?.choice;
  return (
    <div ref={column} className={wide ? s.run : `${s.run} ${f.column}`} data-feed-run="">
      {wide
        ? <Head feeds={feeds} current="" onFeed={onFeed} onNewFeed={onNewFeed} making={bot} bots={bots} what={<p className={s.what}>{t('what')}</p>} />
        : onLeave && <div className={s.top}><TextButton literal icon="arrow-left" onPress={onLeave}>{leaveSays ?? t('gone.open')}</TextButton></div>}
      {waits
        ? <div className={wide ? undefined : f.waits}><BotWaits key={create.attempt} at={at} change={create} onAgain={() => send(said)} onWithout={(id) => send(said, id)} /></div>
        : <ChangeOutcome change={create} words={isFolderRefused ? tf('noFolder') : refusalWords(create.error, t)} />}
      {!wide && <div className={f.above}>{draft}</div>}
      <div className={wide ? f.pair : `${s.frames} ${f.flow}`}>
        <div className={s.left} data-feed-left="">
          <div ref={place} className={s.place} tabIndex={-1} role="region" aria-label={card.title} data-feed-place="" data-scrolls="" data-early={still.early}>
            <div key={step} className={s.move}>
              <FeedCard
                card={card}
                botName={knowsWho ? asks?.name ?? NOBODY : ''}
                mark={asks ? undefined : knowsWho ? <Asker bot="" /> : <></>}
                tag={wide ? undefined : <BetaTag />}
                progress={t('begin.step', { n: step + 1 })}
                added={stopped && why ? why : undefined}
                words={{ label: step === 0 ? t('begin.words') : undefined, most: step === 0 ? ABOUT_MOST : MORE_MOST, next: true }}
                chosen={third?.id}
                onPeek={setPeek}
                onAnswer={answer}
                onNext={() => undefined}
                noNext
              />
            </div>
          </div>
          <div className={`${f.under} ${f.stays}`} data-feed-note="">
            <div className={s.noteRow} data-quiet="">
              {making ? <span className={s.noteText} role="status" /* reason: one short line where the line about the third answer stood, while the Feed is made */>{tm('making')}</span> : makesFirst
                ? <div className={`${s.noteText} ${s.workLine}`} data-feed-work=""><span>{tf('work')}</span><WorkTip /></div>
                // How long it takes stands here, with the first question: below the answers it moves none of them.
                : <span className={s.noteText}>{why ?? <>{step === 0 && <span className={f.long}>{tf('long')} </span>}{tf(names ? 'free' : 'freeNobody')}</>}</span>}
              {noModel && signIn && <Button size="sm" chip={false} onPress={signIn}>{t('stand.signedOut.do')}</Button>}
              {(noModel || unread) && <Button size="sm" chip={false} busy={read.isFetching} onPress={() => void read.refetch()}>{t('begin.lookAgain')}</Button>}
              {step > 0 && <Button size="sm" chip={false} icon="arrow-left" isDisabled={making} onPress={back}>{t('keys.back')}</Button>}
              {/* Not while it is unknown whether the last answer made the Feed. */}
              {step > 0 && create.outcome !== 'pending' && <IconButton size="sm" icon="trash" label={tf('drop')} isDisabled={making} onPress={drop} />}
            </div>
          </div>
        </div>
        {wide && draft}
      </div>
    </div>
  );
}
