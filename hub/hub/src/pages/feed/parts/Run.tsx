// A started Feed: its lines, the present card, the work beside it, the views. All rules are in the deck (deck.ts);
// here a finger, the wheel, the keys and the buttons become its calls.
//
// Wide: two frames that never move, the question on the left, what came out of it and what is decided (or a view) on the
// right. On a phone the question comes first, both stand below it, and a view covers all.
//
// What leaves the Feed is never on a key and never on a swipe: Put in, Repair (a message to a Bot), Start and Pause have
// only their buttons.
import { Button, Tabs, TextButton, Tooltip, useChromeHidden, usePageShortcuts, useStrings, type MenuEntry, type PageShortcut } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { pressNow, sinceThen } from '../back';
import { useBots } from '../bots';
import { changes, pageIn, useChange, useDeck, useModelChoices, type At } from '../data';
import { mapNow, openItems, shownId, type OwnCard as Own, type Press, type Seen, type Shown } from '../deck';
import type { Move } from '../gestures';
import type { FeedSheet } from '../links';
import { choiceOf } from '../models';
import { keepOpening, opensAt, typedFor, type OpensAt } from '../own';
import { useRoom } from '../room';
import { useSignIn } from '../signIn';
import { mapPartOf, newestMade, pageOf, progressOf, stageOf } from '../stage';
import { noteGoOn, noteMending, wasInVain } from '../tried';
import { canOpen, numbered, oneStopEach, saidShort } from '../words';
import type { Card, Feed, FeedPage, Item, Made, Place } from '../types';
import { useAway } from '../useAway';
import { useGestures } from '../useGestures';
import { useHeld } from '../useHeld';
import { currentOf } from '../versions';
import { useStill } from '../still';
import { useLeaving, type Leaving } from '../useLeaving';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { ChangeOutcome } from './ChangeOutcome';
import { ComingCard } from './ComingCard';
import { FeedCard } from './FeedCard';
import { ImproveSheet } from './ImproveSheet';
import { LearnedSheet } from './LearnedSheet';
import { Head, Note, NowLine, StandLine, TopLine, needsStart, problemNow, useStanding } from './Lines';
import { MadeSheet } from './MadeSheet';
import { MapSheet } from './MapSheet';
import { NeedsYou } from './NeedsYou';
import { NewCard } from './NewCard';
import { OwnCard } from './OwnCard';
import { AT_MODEL, SettingsSheet } from './SettingsSheet';
import { SheetFocus, SheetNeeds } from './sheetFocus';
import { Below, Stage } from './Stage';
import { ViewsTip } from './Tips';
import tips from './Tips.strings.en.json';
import { What } from './What';

export interface RunProps {
  at: At;
  feed: Feed;
  feeds: readonly Feed[];
  sheet: FeedSheet | null;
  /** `at`: what the view opens at. Run keeps it itself; it is for a host that opens the view on another page (own.ts opensAt). */
  onSheet: (sheet: FeedSheet | null, at?: OpensAt) => void;
  onFeed: (id: string) => void;
  onNewFeed: () => void;
  onGone: () => void;
  /** `?view=card`: only the card, without the Hub around it. */
  alone?: { line: boolean; onBack: () => void } | undefined;
  /** Beside a Bot's conversation (beside.tsx): the keys act and the focus moves only for somebody who is in here, so nobody who
   *  writes to the Bot loses the keyboard or answers a card with a letter. */
  beside?: boolean | undefined;
}

const KEYS = [1, 2, 3, 4] as const;
/** The 160 ms the pressed answer stands, and the 900 ms its row on the Map is lit. */
const FRESH_MS = 1100;
/** The views that stand in the right frame of a wide page; Improve always lies over the page. */
type Tab = 'draft' | Exclude<FeedSheet, 'improve'>;
const TABS: readonly Tab[] = ['draft', 'map', 'made', 'learned', 'settings'];

/** The keyboard or a press has just opened the box this stands in, and that box has the focus. */
const isOpened = (el: HTMLElement | null): boolean => document.activeElement !== null && document.activeElement !== document.body && document.activeElement.contains(el);

export function Run({ at, feed: listed, feeds, sheet, onSheet, onFeed, onNewFeed, onGone, alone, beside: isBeside = false }: RunProps) {
  const t = useStrings(strings);
  const tip = useStrings(tips);
  const room = useRoom();
  const wide = room.wide && !alone;
  const live = useDeck(at, listed);
  const { deck, state, feed, places: read, made } = live;
  const back = useAway(live);
  const again = useChange(changes.again);
  // What was pressed here stands on the Map at once, before it is read again; the row of the last answer lights up for a moment.
  const places = useMemo(() => read && mapNow(read, state.marks), [read, state.marks]);
  const line = state.line?.type === 'pressed' && (state.line.press.kind === 'choice' || state.line.press.kind === 'own') ? state.line : null;
  const answered = line && state.seen.find((x) => x.key === line.key)?.shown;
  const landed = answered?.type === 'card' ? answered.card.place : '';
  const lit = line?.key ?? '';
  const [dark, setDark] = useState('');
  useEffect(() => {
    if (lit === '') return undefined;
    const timer = setTimeout(() => setDark(lit), FRESH_MS);
    return () => clearTimeout(timer);
  }, [lit]);
  const fresh = lit !== '' && lit !== dark && landed !== '' ? { place: landed, key: lit } : null;
  const bots = useBots(at);
  const signIn = useSignIn();
  const pause = useChange(changes.pause);
  const start = useChange(changes.start);
  const goOn = (): void => {
    noteGoOn(feed);
    void start.run(feed.id);
  };
  const unwish = useChange(changes.removeWish);
  const takeBack = useChange(changes.takeBack);
  const decide = useChange(changes.decide);
  /** The answer to a question that came back, while it is being written. */
  const [choosing, setChoosing] = useState<{ place: string; value: string } | null>(null);
  // A view opened beside a Bot on a phone stands on this page, and opens here at the same thing.
  const mark = `${at.key}/${listed.id}`;
  const [from] = useState(() => (sheet === null ? undefined : opensAt(mark)));
  useEffect(() => { if (from) keepOpening(mark, null); }, [from, mark]);
  const [openMade, setOpenMade] = useState(from?.made ?? '');
  /** The question the Map opens at. `n`: asked for again, so the Map begins anew there. */
  const [asked, setAsked] = useState<{ place?: string | undefined; text?: string | undefined; n: number }>({ place: from?.place, text: from?.text, n: 0 });
  // Back in the browser closes a view too, without close(). Forward then opens the Map with what was written there last (own.ts),
  // not with the words it was opened with before.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && sheet === null) setAsked((a) => ({ n: a.n }));
    wasOpen.current = sheet !== null;
  }, [sheet]);
  /** The tab Improve was opened over: it is there again after it. */
  const [under, setUnder] = useState<Tab>('draft');
  useChromeHidden(alone !== undefined, alone?.onBack);
  const tab: Tab = sheet === 'improve' ? under : (sheet ?? 'draft');

  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const held = useHeld(root, isBeside);
  useEffect(() => { if (isBeside && isOpened(root.current)) stage.current?.focus({ preventScroll: true }); }, [isBeside]);
  /** The card one went back to. When its skip was the last press it is a card like the first time (`again`); else it is only
   *  looked at (`before`). */
  const seen: Seen | undefined = state.back > 0 ? state.seen[state.seen.length - state.back] : undefined;
  const reopened = seen?.press?.kind === 'skip' && seen.shown.type === 'card' && seen.shown.settled === null && deck.canUndo(seen.key);
  const before = reopened ? undefined : seen;
  const shown = back.finding ? null : seen?.shown ?? state.shown;
  // A card that is open again keeps its place when its skip is taken back: nothing moves then.
  const viewId = shown ? `${shownId(shown)}/${reopened ? 0 : state.back}` : '';
  const leaving = useLeaving(viewId, shown, state, room.real);
  const still = useStill({ id: viewId, lasts: leaving?.lasts ?? 0, free: before !== undefined, place: stage });

  /** Skip and Next, by whatever hand; going on from a card one only looks at is free. */
  const on = (): void => {
    if (before) still.went();
    else if (!still.skip()) return;
    deck.next();
  };
  const move = (m: Move): void => {
    // Not while somebody writes here: the wheel or a finger that reads to the end of the words would skip the question.
    if (!before && card && typedFor(card.id) !== null) return;
    if (m === 'on') on();
    else deck.goBack();
  };
  const { swiped } = useGestures(stage, move);
  /** A button's press, unless the finger moved over it: a swipe never presses anything. */
  const quiet = <A extends unknown[]>(run: (...a: A) => void) => (...a: A): void => { if (!swiped()) run(...a); };
  /** The same for what stands on the card itself: it counts once the card stood still for a moment. */
  const settled = <A extends unknown[]>(run: (...a: A) => void) => quiet((...a: A): void => { if (before || still.open()) run(...a); });

  // The card changes, the keyboard stays: the focus goes to the card's place, never to nothing. What somebody does in the
  // right frame is not taken from them.
  const last = useRef(viewId);
  const focusCard = useCallback((): HTMLElement | null => stage.current, []);
  const covered = sheet !== null && (!wide || sheet === 'improve');
  useEffect(() => {
    if (last.current === viewId) return;
    const first = last.current === '';
    last.current = viewId;
    if (!first && !covered && (!isBeside || held.current) && !side.current?.contains(document.activeElement)) stage.current?.focus({ preventScroll: true });
  }, [viewId, covered, isBeside, held]);

  const receive = useCallback((page: FeedPage): void => { deck.receive(page); }, [deck]);
  const took = (raw: unknown): void => {
    const page = raw === null ? null : pageIn(raw);
    if (page) deck.receive(page);
  };
  const undo = (): void => {
    const r = deck.undo();
    if (typeof r === 'object' && r.wish) void unwish.run({ feed: feed.id, wish: r.wish }).then(took);
  };
  const undoItem = (i: Item): void => { void takeBack.run({ feed: feed.id, place: i.place }).then((raw) => { took(raw); if (raw !== null) deck.decidedElsewhere(i.place); }); };
  /** The card of a skipped question is gone for the agent, so its answer is written on the Map, as Change does it. */
  const choose = (place: string, value: string): void => {
    if (choosing) return;
    setChoosing({ place, value });
    void decide.run({ feed: feed.id, place, value }).then((raw) => {
      setChoosing(null);
      if (raw === null) return;
      // First the next card, then what came with the answer: the page on the screen is never the answered one.
      deck.decidedHere(place, value);
      took(raw);
    });
  };
  const openSheet = (which: FeedSheet, place?: string, text?: string): void => {
    if (which === 'improve') setUnder(tab);
    setAsked((a) => ({ place, text, n: a.n + 1 }));
    setOpenMade('');
    onSheet(which, { place, text });
  };
  const openThing = (id: string): void => {
    setOpenMade(id);
    onSheet('made', { made: id });
  };
  const close = (): void => {
    setAsked((a) => ({ n: a.n + 1 }));
    setOpenMade('');
    onSheet(wide && sheet === 'improve' && under !== 'draft' ? under : null);
  };
  const card = shown?.type === 'card' ? shown.card : null;
  /** The thing a "Ready to look at" card speaks of, as it lies now. */
  const finished = (c: Card): Made | undefined => (c.kind === 'result' ? made?.find((m) => m.id === c.made) : undefined);
  const isPutIn = (c: Card): boolean => finished(c)?.state === 'put_in';
  // Put in is the answer to its card: "Not for me" would leave the file in the folder, "Take out" does that.
  // A card about several, all of them decided since, has nothing left to answer.
  const isEmpty = (c: Card): boolean => c.kind === 'take' && openItems(c.items, read, state.marks).length === 0;
  const now = !before && shown?.type === 'card' && shown.settled === null && !isPutIn(shown.card) && !isEmpty(shown.card) ? shown.card : null;
  /** What a place holds, as it is said on the page. */
  const saidOf = (place: string): string | undefined => {
    const p = places?.find((x) => x.id === place);
    return p?.state === 'decided' ? saidShort(p) : undefined;
  };
  const say = (p: Press): void => {
    // Only the words somebody was typing when another device decided still go out, so that the page says they came too late.
    if (!now && !before && p.kind === 'own' && shown?.type === 'card' && shown.settled === 'decided') deck.press(shown.card.id, p);
    // Withdrawn meanwhile: the card takes no answer any more and goes, its place on the Map takes one. The words stand there in the field.
    if (!before && p.kind === 'own' && shown?.type === 'card' && shown.settled === 'withdrawn' && places?.some((x) => x.id === shown.card.place)) {
      openSheet('map', shown.card.place, p.text);
      deck.next();
      return;
    }
    if (!now) return;
    if (reopened) deck.answerSkipped(now.id, p);
    else if (p.kind === 'unsure') deck.askSuggestion(now.id);
    else deck.press(now.id, p);
  };
  const thing = card?.made || (shown?.type === 'own' && shown.own.kind === 'exists' ? shown.own.made[0]?.id : '') || (shown?.type === 'own' && shown.own.kind === 'new' ? shown.own.made.id : '');
  const answers = now ? numbered(now) : [];
  /** What the open question of the page's own card holds by now; undefined while nobody has answered it. */
  const answeredSince = (own: Own): { said: string } | undefined => {
    if (own.kind !== 'open' || !places) return undefined;
    const p = places.find((x) => x.id === own.place.id);
    return p?.state === 'open' ? undefined : { said: p?.state === 'decided' ? p.value : '' };
  };
  /** The question that came back, with its answers, as long as it is open. */
  const asksAgain = !before && shown?.type === 'own' && shown.own.kind === 'open' && !answeredSince(shown.own) ? shown.own.card : undefined;
  const byKey = (n: number): (() => void) | undefined => {
    const p = answers[n - 1];
    if (p) return () => say(p);
    const c = asksAgain?.choices[n - 1];
    return c && asksAgain ? () => choose(asksAgain.place, c.text) : undefined;
  };

  const keys: PageShortcut[] = [
    ...KEYS.map((n): PageShortcut => ({ key: String(n), label: t('keys.answer', { n }), group: t('keys.group'), palette: false, enabled: byKey(n) !== undefined, run: () => { if (still.open()) byKey(n)?.(); } })),
    { key: 'ArrowDown', label: t('keys.on'), group: t('keys.group'), palette: false, run: () => move('on') },
    { key: 'ArrowUp', label: t('keys.back'), group: t('keys.group'), palette: false, run: () => move('back') },
    { key: 'n', label: t('keys.unsure'), group: t('keys.group'), palette: false, enabled: now?.can.includes('unsure') === true, run: () => { if (still.open()) say({ kind: 'unsure' }); } },
    { key: 'u', label: t('keys.undo'), group: t('keys.group'), run: undo },
    { key: 'i', label: t('keys.improve'), group: t('keys.group'), enabled: !alone, run: () => openSheet('improve') },
    { key: 'm', label: t('keys.map'), group: t('keys.group'), enabled: !alone, run: () => openSheet('map') },
    { key: 'o', label: t('keys.open'), group: t('keys.group'), palette: false, enabled: thing !== '', run: () => { if (thing) openThing(thing); } },
  ];
  // A key that is held down counts once, whatever it does here.
  usePageShortcuts(isBeside ? [] : keys.map((k) => ({ ...k, once: true })));
  // Beside a conversation they belong to this part of the page: the Bots page has keys of its own, and one of them is the same.
  const onKeys = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target instanceof Element) || !e.currentTarget.contains(e.target)) return;
    if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const key = keys.find((k) => k.key === e.key && k.enabled !== false);
    if (!key) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) key.run();
  };
  // A focused button keeps the arrows for itself (shell pageShortcuts.ts). On this page they are the card's, also right after
  // a press; only a button that opens a menu keeps them, and the right frame, where they scroll.
  const onArrows = (e: KeyboardEvent<HTMLDivElement>): void => {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target instanceof Element)) return;
    // A text that scrolls keeps them: a draft beside the question, and the card's own text while it is cut.
    if (e.target.matches('[data-cut], [role="region"][tabindex="0"]')) {
      e.stopPropagation();
      return;
    }
    const button = e.target.closest('button');
    if (!button || !e.currentTarget.contains(button) || button.hasAttribute('aria-haspopup') || side.current?.contains(button)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) move(e.key === 'ArrowDown' ? 'on' : 'back');
  };

  const answer = quiet((p: Press) => { if (p.kind === 'skip') on(); else if (still.open()) say(p); });
  const next = quiet(on);
  const others = useMemo(() => feeds.filter((f) => f.id !== feed.id), [feeds, feed.id]);
  const trouble = [start, pause, unwish, takeBack, decide, again].filter((c) => c.outcome !== null);
  const standing = useStanding({
    feed, state, busy: start.running, backAgain: useBackAgain(feed),
    onStart: goOn,
    onSettings: () => openSheet('settings', AT_MODEL),
    onSignIn: signIn && (() => { noteMending(feed); signIn(); }),
  });

  // What stands beside the question. While the pressed answer still stands, so does its place on the Map, with its words.
  const beside = leaving?.holding ? leaving.shown : shown;
  const shows = useMemo(() => stageOf(beside, places, made, feed.working), [beside, places, made, feed.working]);
  /** On a phone: the part of the Map the question belongs to, whatever a wide page shows beside it. */
  const partHere = useMemo(() => {
    if (!places) return null;
    const c = beside?.type === 'card' && beside.card.kind === 'question' ? beside.card : null;
    return mapPartOf(places, c && { place: c.place, title: c.title, area: c.progress?.area ?? '' }, feed.working);
  }, [beside, places, feed.working]);
  const pressed = leaving?.holding ? leaving.press : null;
  const [peek, setPeek] = useState<string | null>(null);
  useEffect(() => { setPeek(null); }, [viewId]);
  const newest = newestMade(made);
  /** The draft whose words stand beside the question now. */
  const draftHere = shows?.type === 'draft' ? shows.made : newest;
  const page = pageOf(made);

  // At the top, not on the card: it stays whatever card is there, and when none is.
  const waits = bots.waits(feed.bots);
  const needs = <NeedsYou at={at} feed={feed.id} waits={waits} framed={wide} />;
  const more: MenuEntry[] = alone || !card ? [] : [
    ...(card.place && places?.some((p) => p.id === card.place) ? [{ id: 'map', label: t('own.openDo'), icon: 'board' as const, onAction: () => openSheet('map', card.place) }] : []),
    ...(thing ? [{ id: 'open', label: t('card.openDraft'), icon: 'file' as const, onAction: () => openThing(thing) }] : []),
    { id: 'improve', label: t('own.improve'), icon: 'pen' as const, onAction: () => openSheet('improve') },
  ];
  /** Its area and how far that is stand once: beside the question or below it. Only where they do not, the card says them. */
  const saysHowFar = alone !== undefined || room.flat || (wide && (tab !== 'draft' || shows?.type === 'draft'));
  const progress = (x: Shown): string | undefined => {
    const p = saysHowFar && x.type === 'card' ? progressOf(x.card, places) : null;
    return p ? (p.total === undefined ? p.area : t('card.progress', { area: p.area, decided: p.done, count: p.total })) : undefined;
  };
  /** Its own title as long as it speaks of all its items. */
  const counted = (c: Card, items: Item[]): Card => (items.length === c.items.length && !c.fewer ? c : { ...c, items, title: t('take.title', { count: items.length }) });
  /** "Take all" speaks only of what is still open. */
  const open = (c: Card): Card => (c.kind === 'take' ? counted(c, openItems(c.items, read, state.marks)) : c);
  /** What stands pressed on a card one looks back at: what its place holds now (back.ts). */
  const pressedNow = ({ press, key }: Seen, c: Card): Press | null => {
    const place = c.place ? places?.find((p) => p.id === c.place) : undefined;
    return pressNow(c, press, place, sinceThen(c, press, place, deck.canUndo(key)));
  };
  // Counted on the Map as it stands here, so the card, the note and the Map never say two numbers.
  const counts = places ? { ...feed.counts, decided: places.filter((p) => p.state === 'decided').length, open: places.filter((p) => p.state === 'open').length } : feed.counts;
  const ownNow = {
    decided: counts.decided, open: counts.open,
    working: wide ? [] : feed.working, problem: problemNow(feed, state), paused: feed.state === 'paused', starting: start.running, stopped: needsStart(feed),
    asking: feed.working.some((x) => x.kind === 'cards'),
    drafting: feed.working.some((x) => x.kind === 'cards') ? '' : feed.working.find((x) => x.title !== '')?.title ?? '',
    ready: feed.state === 'running' ? state.stock.length : 0,
    idle: feed.state === 'running' && feed.working.length === 0 && feed.problem === null && state.outbox.length === 0 && state.stock.length === 0,
  };
  const cardOf = (x: Shown, ghost?: Leaving): ReactNode => {
    if (x.type === 'own') {
      const { own } = x;
      if (own.kind === 'new') return <NewCard own={own} places={places ?? []} leaving={ghost !== undefined} lookedAt={before !== undefined && !ghost} onNext={next} onOpen={settled(openThing)} onAnswer={settled((place: string) => openSheet('map', place))} />;
      return (
        <OwnCard
          own={own}
          now={ownNow}
          name={feed.name}
          draft={own.kind === 'open' ? namesOpen(made, own.place) : ''}
          {...(ghost ? { leaving: true } : {})}
          onNext={next}
          onStart={settled(goOn)}
          onOpen={settled(openThing)}
          onSheet={settled(openSheet)}
          onChoose={settled(choose)}
          choosing={!ghost && own.kind === 'open' && choosing?.place === own.place.id ? choosing.value : ''}
          lookedAt={before !== undefined && !ghost}
          answered={ghost ? undefined : answeredSince(own)}
        />
      );
    }
    // What the agent says of a finished draft stands there word for word, in every language: its last sentence can be a warning
    // ("Not checked against your decisions."). The page only adds how the draft lies now.
    const c = ghost || before ? counted(x.card, x.card.items) : open(x.card);
    const draft = finished(c);
    return (
      <FeedCard
        card={draft ? { ...c, title: t('result.title', { title: draft.title }), body: oneStopEach(c.body) } : c}
        added={draft?.state === 'draft' ? t('result.draft') : undefined}
        botName={bots.nameOf(x.card.bot) ?? feed.name}
        noMark={bots.nameOf(x.card.bot) === null}
        onPeek={setPeek}
        progress={progress(x)}
        settled={isPutIn(c) && (x.settled ?? 'withdrawn') === 'withdrawn' ? 'put_in' : x.settled ?? (c.kind === 'take' && c.items.length === 0 ? 'withdrawn' : null)}
        decided={x.settled === 'decided' || x.settled === 'withdrawn' ? saidOf(c.place) : undefined}
        refused={x.refused}
        advice={x.advice}
        {...(ghost ? { leaving: { press: ghost.press } } : { before: before ? { press: pressedNow(before, x.card), onReturn: next } : undefined })}
        more={more}
        onAnswer={answer}
        onUnsure={settled(() => say({ kind: 'unsure' }))}
        onNext={next}
        onOpen={settled(openThing)}
        onUndoItem={settled(undoItem)}
        stateOf={(place) => places?.find((p) => p.id === place)?.state}
      />
    );
  };

  const view = (inline: boolean): ReactNode => (
    <>
      {tab === 'map' && <MapSheet key={asked.n} feed={feed.id} place={asked.place} text={asked.text} onTaken={() => setAsked((a) => ({ ...a, text: undefined }))} inline={inline} onClose={close} onPage={receive} onDecided={(place) => { deck.decidedElsewhere(place); back.onDecided(place); }} />}
      {tab === 'made' && <MadeSheet feed={feed} open={openMade} inline={inline} onOpen={setOpenMade} onSettings={() => openSheet('settings')} onClose={close} />}
      {tab === 'learned' && <LearnedSheet feed={feed} inline={inline} onClose={close} />}
      {tab === 'settings' && <SettingsSheet at={at} feed={feed} begin={asked} inline={inline} onClose={close} onGone={onGone} />}
    </>
  );
  const newThings = feed.counts.new;
  const TAB: Record<Tab, string> = { draft: t('top.now'), map: t('top.map'), made: t('top.made'), learned: t('top.learned'), settings: t('top.settings') };
  // A strip in a page that is covered would only cost work. Where there is hardly any height it only says what stands still.
  const strip = !wide && !alone && !covered && (!room.flat || standing !== null);

  return (
    <SheetFocus.Provider value={focusCard}>
      <div ref={root} className={s.run} onKeyDownCapture={onArrows} {...(isBeside ? { onKeyDown: onKeys } : {})} data-feed-run="">
        {alone ? <div className={s.top}><TextButton icon="arrow-left" onPress={alone.onBack}>{t('top.back')}</TextButton><span className={s.on}>{needs}</span></div>
          : wide ? (
            <Head feeds={feeds} current={feed.id} onFeed={onFeed} onNewFeed={onNewFeed} bots={bots} what={<What at={at} feed={feed} bots={bots} />}>
              {needs}
              <Tooltip content={tip('improve')} placement="bottom"><Button chip={false} onPress={() => openSheet('improve')}>{t('top.improve')}</Button></Tooltip>
              {needsStart(feed) ? !standing?.starts && <Button chip={false} icon="play" busy={start.running} onPress={goOn}>{t('top.goOn')}</Button>
                : feed.state === 'running' && <Button chip={false} icon="pause" busy={pause.running} onPress={() => void pause.run(feed.id)}>{t('top.pause')}</Button>}
            </Head>
          )
          : <TopLine feed={feed} needs={waits.count > 0 || !waits.known ? needs : null} things={(made ?? []).filter((m) => canOpen(m) && m.state !== 'rejected').length} others={others} onSheet={openSheet} onFeed={onFeed} onNewFeed={onNewFeed} onPause={() => void pause.run(feed.id)} onGoOn={goOn} />}
        {!wide && !alone && <What at={at} feed={feed} bots={bots} />}
        {trouble.length > 0 && <ChangeOutcome change={trouble[0]!} />}
        <div className={s.frames}>
          <div className={s.left} data-feed-left="">
            {alone && standing && <StandLine standing={standing} />}
            <div ref={stage} className={s.place} tabIndex={-1} role="region" aria-label={shown?.type === 'card' ? shown.card.title : t('card.region')} data-feed-place="" data-early={before ? undefined : still.early}>
              <div key={viewId} className={s.move} data-from={leaving ? (leaving.back ? 'above' : 'below') : undefined} data-late={leaving?.press && leaving.press.kind !== 'skip' ? '' : undefined}>
                {/* Without a connection nothing is on its way: the second line says so, and the cards come when it is back. */}
                {shown ? cardOf(shown) : state.connected && <ComingCard />}
              </div>
              {leaving && (
                <div key={`gone-${leaving.id}`} className={s.leaving} data-to={leaving.back ? 'below' : 'above'} data-late={leaving.press && leaving.press.kind !== 'skip' ? '' : undefined} aria-hidden="true" inert>
                  {cardOf(leaving.shown, leaving)}
                </div>
              )}
            </div>
            {(!alone || alone.line) && (
              <Note
                feed={feed}
                state={state}
                before={seen}
                reopened={reopened}
                places={places}
                canUndo={(key) => key !== null && deck.canUndo(key)}
                onUndo={undo}
                onUndoItem={undoItem}
                onChange={(place, text) => openSheet('map', place, text)}
                onMap={() => openSheet('map')}
                made={made}
                last={back.away?.last}
                counts={counts}
                again={{
                  busy: again.running,
                  // One thing is begun at once; of several one chooses on Made.
                  run: (old) => { if (old.length === 1 && old[0]) void again.run({ feed: feed.id, made: old[0].id }); else openSheet('made'); },
                }}
              />
            )}
            {strip && (
              <Below feed={feed.id} newest={draftHere} part={partHere} onMap={() => openSheet('map')} onOpen={openThing}>
                {standing && <StandLine standing={standing} />}
              </Below>
            )}
          </div>
          {wide && (
            <div ref={side} className={s.right} data-feed-right="">
              <Tabs
                label={t('top.label')}
                value={tab}
                onChange={(id) => { const to = TABS.find((x) => x === id) ?? 'draft'; if (to === 'draft') close(); else openSheet(to); }}
                items={TABS.map((id) => ({ id, label: TAB[id], ...(id === 'made' && newThings > 0 ? { badge: <span className={s.small}>{t('top.new', { count: newThings })}</span> } : {}) }))}
                after={<ViewsTip />}
                className={s.tabs}
                panelClassName={s.view}
              >
                {/* The page is opened from its own beginning; where none stands, it is said once what brings the first draft. */}
                <NowLine feed={feed} standing={standing} page={tab === 'draft' && page?.id === draftHere?.id ? undefined : page} first={tab === 'draft' && made !== undefined && !newest && shows?.type === 'part'} onOpen={openThing} />
                {tab === 'draft' ? (
                  <div className={s.work}>
                    <Stage feed={feed.id} shows={shows} newest={newest} coming={!shown && state.connected} pressed={pressed} peek={leaving || before ? null : peek} fresh={fresh} working={feed.working} onMap={() => openSheet('map')} onChange={(place) => openSheet('map', place)} onOpen={openThing} />
                  </div>
                ) : view(true)}
              </Tabs>
            </div>
          )}
        </div>
      </div>
      {/* A drawer covers the top of the page, so it carries the button itself (on a wide page that is Improve). */}
      <SheetNeeds.Provider value={waits.count === 0 && waits.known ? null : needs}>
        {!wide && sheet !== 'improve' && view(false)}
        {sheet === 'improve' && <ImproveSheet feed={feed} onClose={close} onPage={receive} onWish={(id, text, preset) => deck.noteWish(id, text, preset)} onLearned={() => openSheet('learned')} />}
      </SheetNeeds.Provider>
    </SheetFocus.Provider>
  );
}

/** The sign-in a Feed stopped at is there again. The agent goes on only when somebody says so. */
function useBackAgain(feed: Feed): boolean {
  const { data } = useModelChoices(feed.problem?.code === 'signed_out');
  return choiceOf(data ?? [], feed.settings.models)?.ready === true && !wasInVain(feed);
}

/** The first draft whose text calls this open question open: the agent lists such questions with the draft, by their words. */
const namesOpen = (made: readonly Made[] | undefined, place: Place): string => currentOf(made ?? [], (m) => m.state === 'draft' || m.state === 'put_in').find((m) => m.open.includes(place.question))?.title ?? '';
