// A started Feed: one card after the other in a scroll area, one line about the Bot over them, and one button for everything else.
//
// The deck keeps and sends the answers (deck.ts), line.ts says which card stands where, useStops.ts how the scroll area moves, and
// OneCard.tsx is a card. Here they are put together.
//
// Going past a card is no answer: it is left for later, and it can be answered whenever one scrolls back to it. No press here
// pays, publishes, writes to others or deletes: a Bot asks for the person's own yes to those in its chat.
//
// The Map, Made, Learned, Improve and Settings lie over the cards. Beside a Bot on a phone the Feed stands in a drawer already, so
// there they take the place of the cards.
import { ActionMenu, Button, Drawing, IconButton, RestartLine, TextButton, artFeed, useChromeHidden, useDrawer, useGo, usePageShortcuts, useStrings, type MenuEntry, type PageShortcut } from '@kit';
import { botKeyOf, hostEnv, newKey } from '@core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sinceThen } from '../back';
import { useBots, type BotWait } from '../bots';
import { changes, pageIn, useChange, useDeck, useModelChoices, useNewFeeds, useOlderAgent, useSeen, type At } from '../data';
import type { Given, Press } from '../deck';
import { ignoreOf, isAnswered } from '../ignore';
import { fromBot, links, type FeedSheet } from '../links';
import { lineOf } from '../line';
import { choiceOf } from '../models';
import { begunFor, keepBegun, openTyped, type Begun } from '../own';
import { useBox, useRoom } from '../room';
import { useSignIn } from '../signIn';
import { noteBotSignIn, noteGoOn, noteMending, wasBotSignIn, wasInVain } from '../tried';
import type { Card, Dispatch, Feed, FeedPage, Ready } from '../types';
import { useSettled } from '../useSettled';
import { useStops } from '../useStops';
import { saidShort } from '../words';
import { comingFrom, isToldTo, mattersOf, goesOut, offlineSay, onTheWay, sayOf, takesBack, toldTo, turned, wentPast, workNow, type Say } from '../work';
import { links as botLinks } from '../../bots/links';
import pageStrings from '../strings.en.json';
import { BetaTag } from './BetaTag';
import { BotLine, useFresh } from './BotLine';
import { ChangeOutcome } from './ChangeOutcome';
import { EarlierSheet, type Earlier } from './EarlierSheet';
import first from './First.strings.en.json';
import { ImproveSheet } from './ImproveSheet';
import { LearnedSheet } from './LearnedSheet';
import { needsStart, useStanding, wishWords } from './Lines';
import { CardSheet, LookSheet, ReadySheet, type Answers } from './LookSheet';
import { MadeSheet } from './MadeSheet';
import { MapSheet } from './MapSheet';
import { NeedsYou, wayTo } from './NeedsYou';
import { IGNORE_KEY, OneCard } from './OneCard';
import { Instead } from './Panel';
import { Measuring } from './Measuring';
import { PutIn } from './PutIn';
import { useMakingThing } from './Real';
import { AT_MODEL, SettingsSheet } from './SettingsSheet';
import { SheetFocus, SheetNeeds } from './sheetFocus';
import { Waiting } from './Waiting';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

export interface RunProps {
  at: At;
  feed: Feed;
  feeds: readonly Feed[];
  sheet: FeedSheet | null;
  /** `done`: the open sheet closes itself, so its question about typed words is not asked again. */
  onSheet: (sheet: FeedSheet | null, done?: boolean) => void;
  onFeed: (id: string) => void;
  /** `bot`: goes on with the new Feed that is begun for this Bot. */
  onNewFeed: (bot?: string) => void;
  onGone: () => void;
  /** `?view=card`: only the cards, without the Hub around them. */
  alone?: { line: boolean; onBack: () => void } | undefined;
  /** The Bot whose conversation this stands beside (beside.tsx): the keys act only for somebody who is in here, so nobody who
   *  writes to the Bot loses the keyboard. */
  beside?: string | undefined;
  /** Whatever the host puts before "More" (beside.tsx). */
  end?: ReactNode;
  /** "More" stands in the host's head, in this place (null until it is drawn). */
  menuAt?: HTMLElement | null | undefined;
}

/** The cards this near to the one on the screen are drawn. The others keep their place and their name, so that the hundredth card
 *  is as quick as the first. */
const DRAWN = 3;
/** Below this the last row of a card has no room for a sign beside each word. */
const NARROW_PX = 380;
/** So long the line says that words were sent which no card keeps. */
const TOLD_MS = 4000;
/** So long an answer says "Sent" where it was pressed: until its card has left (useStops.ts SHOWN_MS, and the way of the next one). */
const JUST_MS = 1200;
/** So long it says that a wish from Improve was taken: there is something to read then, and an Undo to reach. */
const WISHED_MS = 10_000;
/** So long the refusal of "only ask me" stands before the answers that waited for it go out all the same. */
const HELD_MS = 5000;
/** So long a refused card has to stand on the screen until it counts as read. */
const READ_MS = 1600;
const NOTHING_READY: readonly Ready[] = [];

const isAnswer = (g: Given | undefined): g is Given => g !== undefined && isAnswered(g.card, g.press);
/** The card waits for somebody: a question does, and what could not be done. A finished thing only shows itself. */
const waitsFor = ({ kind, can, outcomes }: Card): boolean => (kind === 'outcome' ? can.includes('not_for_me') && (outcomes?.some((x) => x.state === 'not_done') ?? false) : kind !== 'result');
const wordsOf = ({ press }: Given): string => press.value ?? press.text ?? '';

export function Run({ at, feed: listed, feeds, sheet, onSheet, onFeed, onNewFeed, onGone, alone, beside: forBot, end, menuAt }: RunProps) {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  const tf = useStrings(first);
  const go = useGo();
  const { wide } = useRoom();
  const isBeside = forBot !== undefined;
  /** In a drawer already (beside a Bot on a phone): no second one opens over it, a view takes the cards' place. */
  const inDrawer = useDrawer() !== null;
  const { deck, state, feed, places, made, madeUnread } = useDeck(at, listed, forBot);
  const { visible } = useSeen();
  const line = useMemo(() => lineOf(deck, forBot), [deck, forBot]);
  /** The cards that wait and stand here. */
  const order = forBot === undefined ? state.order : state.order.filter((x) => state.botOf[x] === forBot);
  /** What the other Bots of this Feed ask, for the line below this one's cards. */
  const elsewhere = forBot === undefined ? 0 : state.elsewhere[forBot] ?? 0;
  const { stops: all, at: rests } = useSyncExternalStore(line.subscribe, line.state, line.state);
  /** What somebody writes to the Bot about what it is making. That card keeps its place meanwhile, and what is new waits behind it. */
  const [begun, setBegun] = useState(() => begunFor(feed.id));
  const writes = useCallback((words: Begun | null): void => {
    keepBegun(feed.id, words);
    setBegun(words);
  }, [feed.id]);
  const stops = begun ? all.slice(0, begun.place) : all;
  const box = useRef<HTMLDivElement>(null);
  /** Without a connection the last card stays, and nothing empty stands behind it. */
  const hasEnd = state.connected || stops.length === 0 || begun !== null;
  const lastPlace = hasEnd ? stops.length : stops.length - 1;
  const move = useStops(box, line, lastPlace, sheet ?? '');
  const near = Math.min(move.near, lastPlace);
  const { w: width } = useBox(box);
  const isNarrow = width > 0 && width < NARROW_PX;
  useChromeHidden(alone !== undefined, alone?.onBack);

  const bots = useBots(at);
  const nameOf = (id: string): string => bots.nameOf(id) ?? feed.name;
  /** Who gets the answers: the first Bot of the Feed. */
  const bot = nameOf(feed.bots[0] ?? '');
  const waits = bots.waits(feed.bots);

  const pause = useChange(changes.pause);
  const start = useChange(changes.start);
  const signIn = useSignIn();
  const goOn = (): void => {
    noteGoOn(feed);
    void start.run(feed.id);
  };
  /** Where a sheet opens, when that is not its beginning. `n`: asked for again, so it begins anew there. */
  const [asked, setAsked] = useState<{ place?: string | undefined; n: number }>({ n: 0 });
  const [openMade, setOpenMade] = useState('');
  const openSheet = (which: FeedSheet, place?: string): void => {
    setAsked((a) => ({ place, n: a.n + 1 }));
    setOpenMade('');
    onSheet(which);
  };
  const close = (): void => {
    setAsked((a) => ({ n: a.n + 1 }));
    setOpenMade('');
    onSheet(null, true);
  };
  const standing = useStanding({
    feed, state, busy: start.running, backAgain: useBackAgain(feed),
    onStart: goOn, onSettings: () => openSheet('settings', AT_MODEL), onSignIn: signIn && (() => { noteMending(feed); signIn(); }),
  });
  const again = useChange(changes.sendNow);
  const setting = useChange(changes.update);
  const telling = useChange(changes.tellMaking);
  const unwish = useChange(changes.removeWish);
  const trouble = [start, pause, again, setting, telling, unwish].find((c) => c.outcome !== null);
  /** What was said in Improve was just taken: the view has closed by then, so the line says it, with the way to take it back. */
  const wished = state.line?.type === 'wish' ? state.line : null;
  useEffect(() => {
    if (!wished) return undefined;
    const timer = setTimeout(() => deck.clearLine(), WISHED_MS);
    return () => clearTimeout(timer);
  }, [deck, wished]);
  /** Those words were just taken: the line says so for a moment. */
  const [isTold, setIsTold] = useState(false);
  useEffect(() => {
    if (!isTold) return undefined;
    const timer = setTimeout(() => setIsTold(false), TOLD_MS);
    return () => clearTimeout(timer);
  }, [isTold]);
  /** The switch "Send my answers to the Bot" while it is being turned, until the agent says the same. */
  const [turning, setTurning] = useState<Dispatch | null>(null);
  const { dispatch: said } = feed.settings;
  useEffect(() => { if (turning !== null && said === turning) setTurning(null); }, [said, turning]);
  const turn = (to: Dispatch): void => {
    setTurning(to);
    // From the press on the page says that the answers stay here, so none leaves before the agent knows it too. This goes on when
    // the page is left: the answers wait in the deck, and not here.
    if (to === 'off') deck.hold(true);
    void setting.run({ feed: feed.id, edit: { dispatch: to } }).then((r) => {
      if (r !== null) return deck.hold(false);
      setTurning(null);
      // It was not taken, and that is said first.
      if (to === 'off') setTimeout(() => deck.hold(false), HELD_MS);
    });
  };
  const dispatch = said && (turning ?? said);

  /** The finished thing that is open, for a card with several results the one at `open`. */
  const [look, setLook] = useState<{ card: Card; open: number } | null>(null);
  /** One of the things that are ready, open. */
  const [lookReady, setLookReady] = useState<Ready | null>(null);
  /** Counts the times "Change it" was pressed under an open thing: the field for the words is on its card. */
  const [opened, setOpened] = useState(0);

  // Whoever looks away does not take back any more: the Bot gets it now, also when the page is closed.
  useEffect(() => {
    const off = hostEnv().onVisibilityChange(() => { if (!hostEnv().visible()) deck.flush(); });
    return () => {
      off();
      deck.flush();
    };
  }, [deck]);

  // ── the line about the Bot ──────────────────────────────────────────────────────
  const fresh = useFresh(state.feed);
  // The newer of the two: a setting changes in the list a moment before the cards come with it.
  const newest = state.feed && { ...feed, work: turned(feed.work ?? null, turning) };
  const work = workNow({ ...state, feed: newest });
  const known = { ...state, feed: newest && { ...newest, work } };
  const placeOf = (id: string): number => all.findLastIndex((x) => x.card.id === id);
  const here = stops[near]?.card;
  const looks = { fresh, cardOf: (id: string) => all[placeOf(id)]?.card, isAhead: (id: string) => placeOf(id) > near };
  const told: Say | null = isTold ? { is: 'sent', undo: null, until: null } : null;
  const past = useWentPast(state.given);
  const refused = useRefused(state.given, here?.id ?? '');
  const wish: Say | null = wished && { is: 'wish', text: wishWords(feed, state, wished, p), wish: wished.id };
  const say = state.connected ? wish ?? takesBack(known) ?? past.say ?? told ?? refused ?? sayOf(known, here, looks) : offlineSay(state);
  /** Left for later is still open; ignored or answered is not. */
  const isOpenStill = (id: string): boolean => !state.gone.includes(id) && (state.given[id]?.press.kind ?? 'skip') === 'skip';
  const older = useOlderAgent();
  /** An older agent takes no answer to an idea or a draft any more once it was gone past, only to a question. */
  const isShut = ({ id, kind }: Card): boolean => older.isOlder && (kind === 'idea' || kind === 'result') && state.given[id]?.press.kind === 'skip';
  const asks = stops.slice(near).find(({ card }) => waitsFor(card) && isOpenStill(card.id) && !isShut(card))?.card;
  const last = Object.values(state.given).find((g) => g.key === state.takeable?.key);
  const back = `&from=feed&feed=${encodeURIComponent(feed.id)}`;
  const botKey = botKeyOf(at.target.container.id, at.realm, feed.work?.bot || (feed.bots[0] ?? ''));
  /** The Bots page knows no address for one line of a chat yet: until it does, `line` is passed over and the chat opens at its end. */
  const openChat = (reply: number | null): void => go(`${botLinks.item(botKey)}${back}${reply === null ? '' : `&line=${reply}`}`);
  const goToCard = (id: string): (() => void) | undefined => {
    const place = placeOf(id);
    return place >= 0 && place < stops.length && (place > near || refused?.card === id) ? () => move.go(place) : undefined;
  };
  const botSignIn = {
    wasThere: wasBotSignIn,
    // Its sign-in is where its model is chosen.
    onOpen: (news: string): void => { noteBotSignIn(news); go(`${botLinks.settings(botKey, 'model')}${back}`); },
    onAgain: (): void => void again.run(feed.id),
    isBusy: again.running,
  };
  const [waiter] = waits.bots;
  /** What waits for the person at the Bots: a yes, or some of their tasks. With several of them the way there names each. */
  const waitsAt = (b: BotWait): string => (b.approval ? t('line.yes', { bot: b.name }) : `${b.name}: ${p('needs.tasks', { count: b.tasks })}`);
  const yes = waiter ? {
    words: waitsAt(waiter),
    way: waits.bots.length > 1 ? <NeedsYou at={at} feed={feed.id} waits={waits} /> : <TextButton onPress={() => go(wayTo(at, feed.id, waiter))}>{t('line.yesOpen')}</TextButton>,
  } : null;
  /** The answer a question of the Bot is about. */
  const aboutOf = (card: Card): string => (card.answersPoint && work ? mattersOf(work).find((m) => m.item.point === card.answersPoint)?.item.value ?? '' : '');
  /** What the Map says by now of a question that was answered here, where that is something else: it was changed there, or on another
   *  device. Not of the last press, which the Map may not have yet. */
  const decidedSince = (card: Card): string => {
    const g = state.given[card.id];
    const place = places?.find((x) => x.id === card.place);
    if (!g || !place || g === last || g.stands !== 'taken' || !isAnswered(card, g.press) || sinceThen(card, g.press, place, false) !== 'decided') return '';
    return p('back.decided', { value: saidShort(place) });
  };
  /** A draft has its own title. On a card an agent made before 28 December it stands behind "Ready to look at:", and the sign "Finished"
   *  says that already. */
  const named = (card: Card): Card => {
    const title = card.kind === 'result' ? made?.find((m) => m.id === card.made)?.title : undefined;
    return title ? { ...card, title } : card;
  };
  /** Several small questions at once: what was decided since is not asked again, and "Take them" leaves it as it is. */
  const stillOpen = (card: Card): Card => {
    if (card.kind !== 'take') return named(card);
    const given = state.given[card.id];
    if (given) return given.card;
    const items = card.items.filter((i) => (places?.find((x) => x.id === i.place)?.state ?? 'open') === 'open');
    return items.length === 0 || items.length === card.items.length ? card : { ...card, items, title: p('take.title', { count: items.length }) };
  };
  /** What a card speaks of lies in the folder: the agent asks nothing about it any more, and the card says where it is, with Undo. */
  const isPut = (card: Card): boolean => card.made !== '' && made?.find((m) => m.id === card.made)?.state === 'put_in';
  useSettled(deck, state, stops, near, near === rests, isPut, move.answered);
  /** The answers a draft rests on, in the agent's order. One that is open again is no answer. */
  const madeOf = (card: Card): { label: string; value: string }[] | undefined => {
    if (card.kind !== 'result') return undefined;
    const from = made?.find((m) => m.id === card.made)?.restsOn ?? card.restsOn;
    return from.flatMap((id) => (places ?? []).filter((x) => x.id === id && x.state !== 'open' && x.value !== '').map((x) => ({ label: x.question, value: x.value })));
  };
  const putInOf = (card: Card, place: number): ReactNode => {
    const thing = card.kind === 'result' ? made?.find((m) => m.id === card.made) : undefined;
    const toMade = (): void => {
      openSheet('made');
      setOpenMade(card.made);
    };
    return thing && <PutIn feed={feed} made={thing} all={made ?? []} stands={() => move.stands(place)} onStay={() => stay(place)} onOpen={toMade} onSettings={() => openSheet('settings')} />;
  };

  /** The answer that was just pressed says so where it was pressed. */
  const [just, setJust] = useState<{ card: string; is: 'sent' | 'noted' } | null>(null);
  useEffect(() => {
    if (!just) return undefined;
    const timer = setTimeout(() => setJust(null), JUST_MS);
    return () => clearTimeout(timer);
  }, [just]);

  // ── pressing ────────────────────────────────────────────────────────────────────
  /** The button that has the keyboard goes away with its press: its card takes it, never nothing. */
  const stay = (place: number): void => {
    const card = box.current?.children[place];
    if (card instanceof HTMLElement && card.contains(document.activeElement)) card.focus({ preventScroll: true });
  };
  /** `isSure`: what was written, or pressed under an open thing, is no second half of a double click. false: it was not taken. */
  const press = (place: number, card: Card, x: Press, isSure = x.kind === 'own'): boolean => {
    if (!isSure && !move.stands(place)) return false;
    stay(place);
    if (deck.post(card, x) === null) return false;
    past.forget();
    // Without a connection it is kept here, and the line says so.
    if (state.connected) setJust({ card: card.id, is: goesOut(card, x, work) ? 'sent' : 'noted' });
    move.answered(place);
    return true;
  };
  /** The next one comes at once: there is no answer to look at first. */
  const ignore = (place: number): void => {
    const card = stops[place]?.card;
    const x = card && ignoreOf(card);
    if (!x || isShut(card) || !move.stands(place)) return;
    stay(place);
    if (deck.post(card, { ...x, value: t('card.ignore') }) === null) return;
    past.forget();
    move.go(place + 1);
  };
  const undo = (key: string): void => {
    const card = last?.card;
    stay(near);
    if (!deck.takeBack(key) || !card) return;
    // Its card is on the screen again, open.
    const place = stops.findLastIndex((x, i) => x.card.id === card.id && i <= near);
    if (place >= 0) move.go(place);
  };

  const takeWishBack = (id: string): void => {
    stay(near);
    deck.clearLine();
    void unwish.run({ feed: feed.id, wish: id });
  };

  // ── the keyboard ────────────────────────────────────────────────────────────────
  // It goes with the cards: whoever was on one is on the next one, and never on a button that has scrolled away. Before anything is
  // drawn: a card that is not on the screen any more is inert then, and the browser takes the keyboard from it.
  useLayoutEffect(() => {
    const el = box.current;
    const focused = document.activeElement;
    const card = el?.children[near];
    if (el && focused && card instanceof HTMLElement && el.contains(focused) && focused !== el && !card.contains(focused)) card.focus({ preventScroll: true });
  }, [near]);
  const byKey = (key: string, isRepeat: boolean): boolean => {
    const step = key === 'ArrowDown' || key === 'PageDown' ? 1 : key === 'ArrowUp' || key === 'PageUp' ? -1 : 0;
    if (step === 0) return false;
    const focused = document.activeElement;
    // From the page itself the keyboard comes to the cards, so Tab goes on to the answers.
    if (!isBeside && (focused === document.body || focused?.matches('[data-hub-title]'))) (box.current?.children[near] as HTMLElement | undefined)?.focus({ preventScroll: true });
    move.by(step, isRepeat);
    return true;
  };
  const onKeyDownCapture = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target instanceof Element) || !e.currentTarget.contains(e.target)) return;
    // A field and an open menu keep them.
    if (e.target.closest('input, textarea, select, [contenteditable="true"], [aria-haspopup]')) return;
    // Beside a chat the page's own keys are the chat's.
    const isIgnoring = isBeside && e.key === IGNORE_KEY && !e.repeat;
    if (isIgnoring) ignore(near);
    else if (!byKey(e.key, e.repeat)) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const keys: PageShortcut[] = (['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp'] as const).map((key) => ({
    key, label: t(key.endsWith('Down') ? 'keys.next' : 'keys.back'), group: t('keys.group'), palette: false, run: () => { byKey(key, false); },
  }));
  keys.push({ key: IGNORE_KEY, label: t('keys.ignore'), group: t('keys.group'), palette: false, once: true, run: () => ignore(near) });
  usePageShortcuts(isBeside ? [] : keys);
  const focusCard = useCallback((): HTMLElement | null => box.current?.querySelector<HTMLElement>(':scope > [data-now]') ?? null, []);

  // ── everything else ─────────────────────────────────────────────────────────────
  const others = feeds.filter((f) => f.id !== feed.id);
  const newFeeds = useNewFeeds().filter((b) => forBot === undefined || b.bot === forBot);
  const items: MenuEntry[] = [
    // What stands still, or no connection, has the line for itself: a yes that waits is named here then, and never nowhere.
    ...(standing || !state.connected ? waits.bots.map((b): MenuEntry => ({ id: `yes-${b.id}`, label: waitsAt(b), icon: 'message', onAction: () => go(wayTo(at, feed.id, b)) })) : []),
    // The chat itself: the browser's own way back can lead to the view over it, where one came from.
    // A Bot that cannot be read has no name here, and whether it waits for a yes is not known either: then all of them are shown.
    ...(isBeside || feed.bots.length === 0 ? [] : [bots.nameOf(feed.bots[0] ?? '') === null
      ? { id: 'bots', label: p('needs.see'), icon: 'message', onAction: () => go(`${botLinks.byComputer(at.target.container.id)}${back}`) } satisfies MenuEntry
      : { id: 'chat', label: t('more.chat', { bot }), icon: 'message', onAction: () => openChat(null) } satisfies MenuEntry]),
    { id: 'earlier', label: t('more.earlier'), icon: 'history', onAction: () => openSheet('earlier') },
    // Drafts the Feed itself makes, all of them. While the Bot does the work there are none.
    // Not read is not "none": its sheet says so, and tries again.
    ...((made && made.length > 0) || madeUnread ? [{ id: 'made', label: feed.counts.new > 0 ? p('top.madeNew', { count: feed.counts.new }) : p('top.made'), icon: 'file', onAction: () => openSheet('made') } satisfies MenuEntry] : []),
    { id: 'improve', label: p('improve.title'), icon: 'sparkle', onAction: () => openSheet('improve') },
    { id: 'settings', label: t('more.settings'), icon: 'settings', onAction: () => openSheet('settings') },
    ...(dispatch && feed.bots.length > 0 ? [{ id: 'dispatch', label: t('more.dispatch'), checked: dispatch === 'auto', onAction: () => turn(dispatch === 'auto' ? 'off' : 'auto') } satisfies MenuEntry] : []),
    needsStart(feed) ? { id: 'go-on', label: t('more.goOn'), icon: 'play', onAction: goOn } : { id: 'pause', label: t('more.pause'), icon: 'pause', onAction: () => void pause.run(feed.id) },
    '-',
    ...others.map((f): MenuEntry => ({ id: `feed-${f.id}`, label: f.name, icon: 'page-feed', onAction: () => onFeed(f.id) })),
    ...newFeeds.map((b): MenuEntry => ({ id: `begun-${b.bot}`, label: tf('begunNew', { n: b.said.length }), icon: 'plus', onAction: () => onNewFeed(b.bot) })),
    ...(newFeeds.some((b) => b.bot === (forBot ?? '')) ? [] : [{ id: 'new', label: t('more.newFeed'), icon: 'plus', onAction: () => onNewFeed() } satisfies MenuEntry]),
  ];
  const answerOf = (g: Given): string => (g.stands === 'refused' ? [wordsOf(g), t('card.refused', { bot })].filter(Boolean).join(' · ') : isAnswer(g) ? wordsOf(g) : t('card.ignored'));
  /** What is still on its way from before the page was loaded anew stands there too, without a card in the line. */
  const earlier = (): Earlier[] => [
    ...stops.flatMap(({ card }, place): Earlier[] => {
      const g = state.given[card.id];
      return g && g.press.kind !== 'skip' && stops.findLastIndex((x) => x.card.id === card.id) === place ? [{ place, card, answer: answerOf(g) }] : [];
    }).reverse(),
    ...Object.values(state.given).filter((g) => g.press.kind !== 'skip' && placeOf(g.card.id) < 0).map((g): Earlier => ({ place: null, card: g.card, answer: answerOf(g) })),
  ];
  const isStopped = standing?.look === 'stopped' || standing?.look === 'paused';
  /** It is no end before the agent was heard at all, while it has cards, or while it is just being told what was gone past: what was
   *  left for later comes back then. */
  const isComing = !isStopped && state.connected && (state.feed === null || order.length > 0 || state.outbox.length > 0 || (!isBeside && feed.working.some((w) => w.kind === 'cards')));
  const coming = comingFrom(state);
  // What the Bot is making stands here while no card waits, and none can come of an answer that is still on its way. One that was
  // answered waits no more, and a finished thing was seen when it was gone past; a question that was left for later comes again.
  const isOver = (id: string): boolean => {
    const g = state.given[id];
    return state.gone.includes(id) || (g !== undefined && (g.card.kind === 'outcome' || isAnswered(g.card, g.press)));
  };
  const hasNoCard = state.feed !== null && state.outbox.length === 0 && order.every(isOver) && stops.every(({ card }) => state.given[card.id] !== undefined || state.gone.includes(card.id));
  // While somebody writes the card stays with what they write about.
  // Beside a Bot only what that one makes.
  const isIts = forBot === undefined || work?.bot === forBot;
  const making = begun?.making ?? (state.connected && !isStopped && hasNoCard && isIts ? work?.making : undefined);
  const thing = useMakingThing(feed.id, making);
  const ready = state.feed?.ready ?? NOTHING_READY;
  const waiting = making && (begun || thing || ready.length > 0) ? making : null;
  const endTitle = waiting ? t('making.title', { title: waiting.title }) : t(isComing ? 'end.coming' : state.connected ? 'end.title' : 'end.offline');
  const receive = useCallback((page: FeedPage): void => { deck.receive(page); }, [deck]);
  /** The words are with the Bot. What was written on meanwhile was not sent, and stays. */
  const wasTold = useCallback((text: string): void => {
    setIsTold(true);
    const now = begunFor(feed.id);
    if (now?.text.trim() !== text) return;
    const card = box.current?.children[now.place];
    if (card instanceof HTMLElement && card.contains(document.activeElement)) card.focus({ preventScroll: true });
    writes(null);
  }, [feed.id, writes]);
  const tell = (words: Begun): void => {
    const text = words.text.trim();
    // The same words go out with the key they had, for as long as nobody knows what became of them.
    const sent = words.sent ?? { key: newKey(), known: work ? toldTo(work).map((i) => i.id) : [] };
    writes({ ...words, sent });
    void telling.run({ feed: feed.id, point: words.making.point, text, ...sent }).then((r) => {
      if (r === null) return;
      const page = pageIn(r);
      if (page) deck.receive(page);
      wasTold(text);
    });
  };
  // Their answer was lost: it is looked for at once. Found, the words are sent; not found, the same press sends them again.
  const { outcome: toldAs, check: lookForTold } = telling;
  const isLost = toldAs === 'pending';
  const lookFor = useRef(lookForTold);
  useEffect(() => { lookFor.current = lookForTold; });
  useEffect(() => { if (isLost) void lookFor.current(); }, [isLost]);
  const lostText = begun?.sent && !telling.running && feed.work && isToldTo(feed.work, begun.text, begun.sent.known) ? begun.text.trim() : '';
  useEffect(() => { if (lostText !== '') wasTold(lostText); }, [lostText, wasTold]);
  // An empty field that somebody has left holds nothing up.
  const isLeft = begun !== null && begun.text.trim() === '' && near !== stops.length;
  useEffect(() => { if (isLeft) writes(null); }, [isLeft, writes]);

  const sheetOf = (inline: boolean): ReactNode => {
    switch (sheet) {
      case null: return null;
      case 'earlier': return <EarlierSheet all={earlier().map((x) => ({ ...x, card: named(x.card) }))} inline={inline} onGo={move.go} onMap={() => openSheet('map')} onClose={close} />;
      case 'map': return <MapSheet key={asked.n} feed={feed.id} place={asked.place} inline={inline} onClose={close} onPage={receive} onDecided={(place) => deck.decidedElsewhere(place)} />;
      case 'made': return <MadeSheet feed={feed} open={openMade} inline={inline} onOpen={setOpenMade} onSettings={() => openSheet('settings')} onClose={close} />;
      case 'learned': return <LearnedSheet feed={feed} inline={inline} onClose={close} />;
      case 'improve': return <ImproveSheet feed={feed} inline={inline} onClose={close} onPage={receive} onWish={(id, text, preset) => deck.noteWish(id, text, preset)} onLearned={() => openSheet('learned')} />;
      case 'settings': return <SettingsSheet at={at} feed={feed} begin={asked} inline={inline} onClose={close} onGone={onGone} />;
    }
  };
  const TITLE: Record<FeedSheet, string> = { earlier: t('earlier.title'), map: p('top.map'), made: p('top.made'), learned: p('top.learned'), improve: p('improve.title'), settings: p('top.settings') };
  const things = (
    <>
      {look && (look.card.kind === 'outcome' || look.card.made === ''
        ? <CardSheet card={look.card} open={look.open} bot={nameOf(look.card.bot)} given={state.given[look.card.id]} answers={answersFor((c) => c.id === look.card.id, look.card.outcomes?.[look.open]?.point)} inline={inDrawer} onClose={() => setLook(null)} />
        : <LookSheet card={look.card} bot={bot} answers={answersFor((c) => c.made === look.card.made)} inline={inDrawer} onClose={() => setLook(null)} />)}
      {lookReady && <ReadySheet feed={feed.id} ready={lookReady} bot={bot} inline={inDrawer} onClose={() => setLookReady(null)} />}
    </>
  );
  /** A view stands where the cards were. They stay as they are behind it. */
  const isInstead = inDrawer && (sheet !== null || look !== null || lookReady !== null);
  // A drawer that closes gives the keyboard back by itself; a view that stood in the cards' place does it here.
  const wasInstead = useRef(isInstead);
  useEffect(() => {
    if (wasInstead.current && !isInstead) focusCard()?.focus({ preventScroll: true });
    wasInstead.current = isInstead;
  }, [isInstead, focusCard]);

  // ── the head ────────────────────────────────────────────────────────────────────
  const name = alone ? <TextButton icon="arrow-left" onPress={alone.onBack}>{t('more.back')}</TextButton>
    : <span className={s.name}><span className={s.title} aria-hidden="true">{p('title')}</span><BetaTag /></span>;
  const what = <p className={s.what} data-feed-what="">{t('what')}</p>;
  const about = (
    <div className={s.middle}>
      <BotLine bot={feed.work ? nameOf(feed.work.bot) : bot} standing={standing} yes={yes} say={say} isMeanwhile={here !== undefined && !isAnswer(state.given[here.id])} asker={asks ? nameOf(asks.bot) : ''} isOlder={older.isOlder} onTheWay={say === told ? 0 : onTheWay(work)} answer={last ? wordsOf(last) : ''} onUndo={undo} onUnwish={takeWishBack} onChat={isBeside ? undefined : openChat} onAddBot={() => openSheet('settings')} onCard={goToCard} signIn={botSignIn} />
    </div>
  );
  const inHead = menuAt !== undefined;
  const menu = !alone && <ActionMenu label={t('more.button')} title={feed.name} titleIsData placement="bottom end" items={items} trigger={wide && !inHead ? <Button chip={false} iconEnd="chevron-down">{t('more.button')}</Button> : <IconButton icon="dots" label={t('more.button')} {...(inHead ? {} : { variant: 'secondary' as const })} />} />;
  const tools = inHead && !end ? null : <div className={s.tools}>{end}{!inHead && menu}</div>;

  return (
    <SheetFocus.Provider value={focusCard}>
      {menuAt && createPortal(menu, menuAt)}
      <div className={s.run} data-feed-run="" onKeyDownCapture={onKeyDownCapture}>
        {isInstead && (sheet ? <Instead title={TITLE[sheet]} onBack={close}>{sheetOf(true)}</Instead> : things)}
        {/* A computer has all of it in one row, with what the Feed is below. Beside a Bot and on a phone that comes first, with "More" at
            its end, and the line about the Bot stands right over the card: where it says nothing it takes no room. */}
        <div className={s.head} data-beside={isBeside ? '' : undefined} data-away={isInstead ? '' : undefined}>
          {wide && !isBeside ? <>{name}{about}{tools}{what}</> : <><div className={s.first}>{isBeside ? what : name}{tools}</div>{!isBeside && what}{about}</>}
        </div>
        {older.isOlder && <div className={s.older} data-feed-older="" data-away={isInstead ? '' : undefined}><RestartLine needs="feed_effort" onReady={older.again}>{t('older')}</RestartLine></div>}
        {trouble && <ChangeOutcome change={trouble} />}
        <div ref={box} className={s.cards} role="feed" aria-label={t('cards')} aria-busy={feed.working.some((w) => w.kind === 'cards')} data-feed-cards="" data-away={isInstead ? '' : undefined}>
          {/* By place and not by card: a card that comes takes the place of the end, and nothing on the screen moves. */}
          {stops.map((stop, i) => ({ ...stop, card: stillOpen(stop.card), isDrawn: Math.abs(i - near) <= DRAWN || Math.abs(i - rests) <= DRAWN })).map(({ key, card, isDrawn }, i) => (
            // A card that is not drawn keeps the height it had, so nothing on the screen moves for it.
            <div key={i} ref={move.watch} className={s.slot} style={isDrawn ? undefined : { blockSize: move.heightOf(key) }} role="article" tabIndex={-1} aria-posinset={i + 1} aria-setsize={-1} aria-label={card.title} data-feed-stop={i} data-feed-key={key} data-feed-drawn={isDrawn ? '' : undefined} data-now={i === near ? '' : undefined} {...(i === near ? { 'data-feed-place': '' } : {})}>
              {!isDrawn ? <div className={s.card} /> : <OneCard
                key={key}
                card={card}
                bot={nameOf(card.bot)}
                noMark={bots.nameOf(card.bot) === null}
                given={state.given[card.id]}
                gone={state.gone.includes(card.id)}
                isBack={!key.endsWith('/0')}
                made={card.made ? made?.find((m) => m.id === card.made) : undefined}
                off={Math.abs(i - near) > 1}
                isNear={i === near}
                isHere={i === near && near === rests}
                isNarrow={isNarrow}
                just={just?.card === card.id ? just.is : undefined}
                opened={opened}
                onStay={() => stay(i)}
                onPress={(x, isSure) => press(i, card, x, isSure)}
                onNext={() => { if (move.stands(i)) move.go(i + 1); }}
                onIgnore={() => ignore(i)}
                about={aboutOf(card)}
                decided={decidedSince(card)}
                madeOf={madeOf(card)}
                putIn={putInOf(card, i)}
                isPut={isPut(card)}
                isShut={isShut(card)}
                // A press on the edge of the next card brings that card, and opens nothing on it.
                onLook={(open) => { if (i === near) setLook({ card, open }); }}
                onChat={isBeside ? undefined : openChat}
              />}
            </div>
          ))}
          {hasEnd && (
            <div key={stops.length} className={s.slot} role="article" tabIndex={-1} aria-label={endTitle} data-feed-stop={stops.length} data-feed-end={waiting ? 'making' : isComing ? 'coming' : ''} data-now={stops.length === near ? '' : undefined}>
              {waiting ? <Waiting feed={feed.id} bot={feed.work ? nameOf(feed.work.bot) : bot} making={waiting} thing={thing} ready={ready} begun={begun} isNear={stops.length === near} isSending={telling.running} isNarrow={isNarrow} onWrite={(text) => { if (text === null) stay(stops.length); writes(text === null ? null : { text, making: waiting, place: stops.length }); }} onSend={tell} onOpen={setLookReady} /> : <div className={s.end}>
                <Drawing art={artFeed} />
                <span className={s.endTitle}>{endTitle}</span>
                {isComing && coming !== null && <span className={s.body} data-literal="" data-feed-coming="">{t('end.comingFrom', { answer: coming })}</span>}
                {!isComing && <span className={s.body}>{!state.connected ? t('end.offlineBody') : isStopped ? t('end.stopped') : feed.work?.sent.some((n) => n.state === 'sent' || n.state === 'working') ? t('end.working', { bot }) : t('end.body')}</span>}
              </div>}
              {forBot !== undefined && <div className={s.elsewhere} data-feed-elsewhere=""><TextButton onPress={() => go(fromBot(links.item(feed.id), botKeyOf(at.target.container.id, at.realm, forBot)))}>{elsewhere > 0 && !older.isOlder ? t('end.elsewhere', { count: elsewhere }) : t('end.whole')}</TextButton></div>}
            </div>
          )}
        </div>
        <Measuring key={feed.id} feed={feed.id} deck={deck} files={state.toMeasure} isSeen={visible} />
      </div>
      {!inDrawer && (
        // A drawer covers the top of the page, so it carries what waits at the Bots itself.
        <SheetNeeds.Provider value={waits.count === 0 && waits.known ? null : <NeedsYou at={at} feed={feed.id} waits={waits} />}>
          {things}
          {sheetOf(false)}
        </SheetNeeds.Provider>
      )}
    </SheetFocus.Provider>
  );

  /** The two answers under an open thing are its card's; undefined where that takes none any more. `point`: which of its results. */
  function answersFor(isIt: (c: Card) => boolean, point = 0): Answers | undefined {
    const place = stops.findLastIndex((x) => isIt(x.card));
    const card = stops[place]?.card;
    if (!card || isAnswer(state.given[card.id]) || state.gone.includes(card.id)) return undefined;
    return {
      onPress: (x) => { press(place, card, x, true); },
      onChange: () => {
        openTyped(card.id, point);
        setOpened((n) => n + 1);
        setLook(null);
      },
    };
  }
}

/** The sign-in a Feed stopped at is there again. The agent goes on only when somebody says so. */
function useBackAgain(feed: Feed): boolean {
  const { data } = useModelChoices(feed.problem?.code === 'signed_out');
  return choiceOf(data ?? [], feed.settings.models)?.ready === true && !wasInVain(feed);
}

const NOT_PAST = { key: '', say: null } as const;
/** What going past a card means, for a moment after it was gone past: with "Later" and "Next", a key or a finger. An answer after it
 *  makes it forgotten. */
function useWentPast(given: Readonly<Record<string, Given>>): { say: Say | null; forget: () => void } {
  const [now, setNow] = useState<{ key: string; say: Say | null }>(NOT_PAST);
  const skips = Object.values(given).filter((g) => g.press.kind === 'skip');
  // What was gone past before the page was opened is no news.
  const known = useRef(new Set(skips.map((g) => g.key)));
  const last = skips.findLast((g) => !known.current.has(g.key));
  useEffect(() => {
    if (!last) return;
    known.current.add(last.key);
    setNow({ key: last.key, say: wentPast(last.card) });
  }, [last]);
  const { key } = now;
  useEffect(() => {
    if (key === '') return undefined;
    const timer = setTimeout(() => setNow(NOT_PAST), TOLD_MS);
    return () => clearTimeout(timer);
  }, [key]);
  return { say: now.say, forget: () => setNow(NOT_PAST) };
}

/** The last answer the agent refused, until its card was on the screen again: the card says why, and one's own words stand on it. */
function useRefused(given: Readonly<Record<string, Given>>, here: string): Extract<Say, { is: 'refused' }> | null {
  const [seen, setSeen] = useState<readonly string[]>([]);
  const g = Object.values(given).findLast((x) => x.stands === 'refused' && !seen.includes(x.key));
  const key = g?.card.id === here ? g.key : '';
  // The page goes on from an answer in less time than it takes to read why it was refused: that is not seen yet.
  useEffect(() => {
    if (key === '') return undefined;
    const timer = setTimeout(() => setSeen((was) => [...was, key]), READ_MS);
    return () => clearTimeout(timer);
  }, [key]);
  return g && key === '' ? { is: 'refused', card: g.card.id } : null;
}
