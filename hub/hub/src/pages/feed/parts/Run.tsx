// A started Feed: one card after the other in a scroll area. On a wide page the Bot's line and the next questions stand beside it.
//
// The deck keeps and sends the answers (deck.ts), line.ts says which card stands where, useStops.ts how the scroll area moves, and
// OneCard.tsx is a card. Here they are put together.
//
// Going past a card is no answer: it is left for later, and it can be answered whenever one scrolls back to it. No answer to a card
// pays, publishes, writes to others or deletes: a Bot asks for the person's own yes to those in its chat.
//
// The Map, Made, Learned, Improve and Settings lie over the cards. Beside a Bot on a phone the Feed stands in a drawer already, so
// there they take the place of the cards.
import { ActionMenu, Button, Drawing, Icon, IconButton, InfoTip, LeaveGuard, RestartLine, Row, SignText, SrOnly, Stack, TextButton, artFeed, tellsPageScrolls, useChromeHidden, useDrawer, useDrawerParam, useGo, usePageShortcuts, useStrings, type MenuEntry, type PageShortcut } from '@kit';
import { botKeyOf, hostEnv, newKey } from '@core';
import { SoftRow } from '@kit/controls/SoftRow';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sinceThen } from '../back';
import { beforeOf, type Before } from '../before';
import { useBots, useWaits, type BotWait } from '../bots';
import { changes, pageIn, startOf, useChange, useDeck, useModelChoices, useNewFeeds, useOlderAgent, useSeen, type At } from '../data';
import type { Given, Press, Unfiled } from '../deck';
import { knowsWays, noteWays } from '../keep';
import { ignoreOf, isAnswered } from '../ignore';
import { fromBot, links, type FeedSheet } from '../links';
import { lineOf, waitingIn } from '../line';
import { choiceOf, modelName, rowsOf } from '../models';
import { begunFor, keepBegun, openTyped, typedFor, type Begun } from '../own';
import { useRoom } from '../room';
import { useSignIn } from '../signIn';
import { newestOf } from '../stage';
import { noteBotSignIn, noteGoOn, noteMending, wasBotSignIn, wasInVain } from '../tried';
import type { Card, Dispatch, Feed, FeedPage, ItemState, Ready } from '../types';
import { useUnderPointer } from '../underPointer';
import { useSettled } from '../useSettled';
import { useCardRoom } from '../useCardRoom';
import { useQuestionRoom } from '../useQuestionRoom';
import { useStops } from '../useStops';
import { currentOf } from '../versions';
import { MADE, botWorks, canOpen, saidShort } from '../words';
import { comingFrom, isAtWork, isToldTo, mattersOf, goesOut, heardBy, isOf, offlineSay, onTheWay, sayOf, takesBack, toldTo, turned, wentPast, workNow, type Say } from '../work';
import { links as botLinks } from '../../bots/links';
import pageStrings from '../strings.en.json';
import { BetaTag } from './BetaTag';
import { ReadersProvider, useReadersSaid } from './readers';
import { BotLine, useFresh } from './BotLine';
import { FilesPlace } from './CardFiles';
import { ChangeOutcome } from './ChangeOutcome';
import { PageLead, Rows, ThingRow } from '@kit/look';
import { ApprovalCard } from './ApprovalCard';
import { BotPlaces, BotRow, CardsOf, MadeLine, MadeOf, NextBot, Whose, itemsOf, tileOf } from './Bots';
import b from './Bots.module.css';
import { Face, InWork, TONE_OF, Trail, type TrailRow } from './Desk';
import d from './Desk.module.css';
import { EarlierSheet, type Earlier } from './EarlierSheet';
import besideStrings from './Beside.strings.en.json';
import { SeeExample } from './Example';
import first from './First.strings.en.json';
import { ImproveSheet } from './ImproveSheet';
import { LearnedSheet } from './LearnedSheet';
import { needsStart, useStanding, wishWords } from './Lines';
import { CardSheet, LookSheet, ReadySheet, VersionSheet, type Answers } from './LookSheet';
import { MadeSheet } from './MadeSheet';
import { MapSheet } from './MapSheet';
import { Said } from './Said';
import { NeedsYou, wayTo } from './NeedsYou';
import { IGNORE_KEY, OneCard, type Version } from './OneCard';
import { Instead } from './Panel';
import { Measuring } from './Measuring';
import { PastCard } from './PastCard';
import { PutIn } from './PutIn';
import { sentOf, useMakingThing } from './Real';
import { AT_MODEL, SettingsSheet, useFeedMenu, type FeedGone } from './SettingsSheet';
import { SheetFocus, SheetNeeds } from './sheetFocus';
import { Waiting } from './Waiting';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

export interface RunProps {
  at: At;
  feed: Feed;
  feeds: readonly Feed[];
  sheet: FeedSheet | null;
  draft?: string;
  /** `done`: the open sheet closes itself, so its question about typed words is not asked again. */
  onSheet: (sheet: FeedSheet | null, done?: boolean, item?: string) => void;
  onFeed: (id: string) => void;
  /** `bot`: goes on with the new Feed that is begun for this Bot. */
  onNewFeed: (bot?: string) => void;
  onGone: FeedGone;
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

/** How many full cards to keep above the current one, and how many questions to show below it. */
const DRAWN = 3;
const PREVIEWS = 2;
/** Beside the card there is room for more of them, and for this many of the last answers. */
const AHEAD_ROWS = 4;
const AHEAD_LOW = 3;
const TRAIL_ROWS = 6;
/** What became of an answer, in a word or two. */
const STATE_WORD = { waits: 'card.sent', sent: 'card.sent', working: 'card.inWork', done: 'card.done', not_done: 'card.notDone', question: 'card.asksBack', said: 'card.said', noted: 'card.noted', later: 'card.noted', ignored: 'card.ignored', over: 'card.noReply' } as const satisfies Record<ItemState, keyof typeof strings>;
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

interface PreviewTarget { card: Card; open: number; version?: Version | undefined }
const readyAddress = (feed: string, item: Ready): string =>
  `feed-ready.${feed}.${item.card}.${item.outcome.point}.${item.file}`;
const previewAddress = ({ card, open, version }: PreviewTarget): string =>
  `feed-look.${card.feed}.${card.id}.${version ? `choice.${version.choice}` : card.outcomes?.[open]?.point ?? 0}`;

function previewOf(key: string, stops: readonly { card: Card }[]): PreviewTarget | null {
  for (const { card } of stops) {
    if (!key.startsWith(`feed-look.${card.feed}.${card.id}.`)) continue;
    for (const choice of card.choices) {
      if (!choice.show || !card.can.includes('choice')) continue;
      const version = { choice: choice.id, text: choice.text, show: sentOf(choice.show) };
      if (previewAddress({ card, open: 0, version }) === key) return { card, open: 0, version };
    }
    if (card.show || card.made || card.outcomes?.length) {
      const open = card.outcomes?.length ? card.outcomes.findIndex((_, i) => previewAddress({ card, open: i }) === key) : 0;
      if (open >= 0 && previewAddress({ card, open }) === key) return { card, open };
    }
  }
  return null;
}

/** Inside the scroll area the article takes the click. Beside it the row belongs to a button. */
function Preview({ bot, title, repeated }: { bot: string; title: string; repeated: boolean }) {
  return (
    <span className={s.preview} data-feed-preview="">
      {repeated ? <SrOnly><Said>{bot}</Said></SrOnly> : <span className={s.whoName} data-feed-row-name="" data-literal=""><Said>{bot}</Said></span>}
      <span className={s.previewTitle} data-literal=""><Said>{title}</Said></span>
      <Icon name="chevron-right" size="sm" />
    </span>
  );
}

export function Run({ at, feed: listed, feeds, sheet, draft, onSheet, onFeed, onNewFeed, onGone, alone, beside: forBot, end, menuAt }: RunProps) {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  const tf = useStrings(first);
  const tb = useStrings(besideStrings);
  const go = useGo();
  const { wide, width, low, flat, tiny } = useRoom();
  const isBeside = forBot !== undefined;
  /** In a drawer already (beside a Bot on a phone): no second one opens over it, a view takes the cards' place. */
  const inDrawer = useDrawer() !== null;
  const fullPage = !alone && !isBeside && !inDrawer;
  const split = fullPage && wide && width >= 920;
  const views = fullPage && !flat && !tiny;
  const scene = views && wide && !low;
  const { deck, state, feed, places, made, madeUnread } = useDeck(at, listed, forBot);
  const previews = split ? (low ? AHEAD_LOW : AHEAD_ROWS) : PREVIEWS;
  const { visible } = useSeen();
  /** The first Bot asks for the Feed: a card that names none, as a finished draft, stands with its own. '': a Feed without a Bot. */
  const lead = feed.bots[0] ?? '';
  const ownerOf = (bot: string): string => bot || lead;
  /** The page's own row: the Bots of this Feed, and the Feed itself ('') where it has none. */
  const team = useMemo(() => (fullPage ? [...new Set([...feed.bots, ...state.order.flatMap((x) => { const of = state.botOf[x]; return of === undefined ? [] : of || lead; })])] : []), [fullPage, feed.bots, lead, state.order, state.botOf]);
  /** The Bot that is open on the page. The first one that asks is, until somebody chooses; it stays open when its last question is answered. */
  const [picked, setPicked] = useState<string | null>(null);
  const comers = fullPage && picked === null ? waitingIn(state) : [];
  /** A yes that is needed goes before every question: work stands still until it is given. */
  const firstCard = comers.find((c) => c.kind === 'approval') ?? comers[0];
  const asksFirst = firstCard && ownerOf(firstCard.bot);
  const chosen = picked !== null && team.includes(picked) ? picked : asksFirst ?? (feed.work?.bot || team[0]) ?? '';
  if (picked === null && team.length > 0 && state.feed !== null && asksFirst !== undefined) setPicked(chosen);
  /** Whose cards alone stand in the line: a Bot's own beside its chat, and on the page those of the open one. Also while it is the only
   *  one: another line would begin when a second one comes, without what was answered in this one. */
  const onlyOf = forBot ?? (fullPage && lead !== '' ? chosen : undefined);
  /** Beside a chat only what that Bot itself asks. */
  const takesLoose = forBot === undefined && onlyOf === lead;
  const line = useMemo(() => lineOf(deck, onlyOf, takesLoose), [deck, onlyOf, takesLoose]);
  /** The cards that wait and stand here. */
  const order = onlyOf === undefined ? state.order : state.order.filter((x) => state.botOf[x] === onlyOf || (takesLoose && state.botOf[x] === ''));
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
  // Only as a page of its own: beside a Bot, in a drawer and as one card alone its bar stays where its cards end.
  useLayoutEffect(() => (fullPage ? tellsPageScrolls(box.current) : undefined), [fullPage]);
  /** Without a connection the last card stays, and nothing empty stands behind it. */
  const hasEnd = state.connected || stops.length === 0 || begun !== null;
  const lastPlace = hasEnd ? stops.length : stops.length - 1;
  const [win, openPreview, closePreview] = useDrawerParam('win');
  const move = useStops(box, line, lastPlace, JSON.stringify([sheet, draft, win]));
  useUnderPointer(box);
  const near = Math.min(move.near, lastPlace);
  useChromeHidden(alone !== undefined, alone?.onBack);

  const bots = useBots(at);
  const nameOf = (id: string): string => bots.nameOf(id) ?? feed.name;
  /** Who works for the Feed and gets the answers, as the agent says it; an older one doesn't: the first Bot. */
  const worker = feed.work?.bot || (feed.bots[0] ?? '');
  const bot = nameOf(worker);
  const canChat = feed.bots.length > 0 && bots.nameOf(worker) !== null;
  const readers = useReadersSaid(feed.settings.models, botWorks(feed) && canChat ? nameOf(worker) : '');
  const [waits, onAnsweredTask] = useWaits(bots.waits(feed.bots));

  const pause = useChange(changes.pause);
  const start = useChange(changes.start);
  const signIn = useSignIn();
  const goOn = (): void => {
    noteGoOn(feed);
    void start.run(startOf(feed));
  };
  /** Where a sheet opens, when that is not its beginning. `n`: asked for again, so it begins anew there. */
  const [asked, setAsked] = useState<{ place?: string | undefined; n: number }>({ n: 0 });
  const [openMade, setOpenMade] = useState('');
  /** In "Earlier cards" and in "Made": the card from before this visit, or the finished thing, that is open there. */
  const [openPast, setOpenPast] = useState<Before | null>(null);
  const [openReady, setOpenReady] = useState<Ready | null>(null);
  /** The button in the head that opened the Map: it has the keyboard again when the Map closes. */
  const opener = useRef<HTMLElement | null>(null);
  const openSheet = (which: FeedSheet, place?: string, item = ''): void => {
    setAsked((a) => ({ place, n: a.n + 1 }));
    opener.current = null;
    setOpenPast(null);
    setOpenReady(null);
    setOpenMade(item);
    onSheet(which, false, item);
  };
  const close = (): void => {
    setAsked((a) => ({ n: a.n + 1 }));
    setOpenPast(null);
    setOpenReady(null);
    setOpenMade('');
    onSheet(null, true);
  };
  const standing = useStanding({
    feed, state, busy: start.running, backAgain: useBackAgain(feed),
    onStart: goOn, onMap: () => openSheet('map'), onSettings: () => openSheet('settings', AT_MODEL), onFolder: () => openSheet('settings'), onSignIn: signIn && (() => { noteMending(feed); signIn(); }),
    onNewFeed: () => onNewFeed(), atWork: feed.work && isAtWork(feed.work) ? bot : '',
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

  // A preview link selects only a card already in this Feed. Its contents and actions
  // come from the card, never the address. Keep the pressed version while the deck moves.
  const [pressed, setPressed] = useState<PreviewTarget | null>(null);
  const [openedReady, keepReady] = useState<Ready | null>(null);
  const ready = state.feed?.ready ?? NOTHING_READY;
  const previewKey = !sheet && win?.startsWith('feed-look.') ? win : '';
  const readyKey = !sheet && win?.startsWith('feed-ready.') ? win : '';
  // Release the saved picture and its focus target when the window closes, including Back.
  useEffect(() => {
    if (!previewKey) setPressed(null);
    if (!readyKey) keepReady(null);
  }, [previewKey, readyKey]);
  const look = !previewKey ? null : pressed && previewAddress(pressed) === previewKey
    ? pressed : previewOf(previewKey, stops);
  const lookReady = !readyKey ? null : openedReady && readyAddress(feed.id, openedReady) === readyKey
    ? openedReady : ready.find((item) => readyAddress(feed.id, item) === readyKey) ?? null;
  const setLookReady = (item: Ready): void => {
    keepReady(item);
    openPreview(readyAddress(feed.id, item));
  };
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
  const restsAt = Math.min(rests, lastPlace);
  useCardRoom(box, split, restsAt, stops[restsAt]?.card.id ?? '', near === restsAt);
  useQuestionRoom(box, fullPage && !split && !flat && width < 760, near, here?.id ?? '');
  const looks = { ...fresh, cardOf: (id: string) => all[placeOf(id)]?.card, isAhead: (id: string) => placeOf(id) > near };
  const told: Say | null = isTold ? { is: 'sent', undo: null, until: null } : null;
  const past = useWentPast(state.given);
  const refused = useRefused(state.given, state.unfiled, here?.id ?? '');
  const wish: Say | null = wished && { is: 'wish', text: wishWords(feed, state, wished, p), wish: wished.id };
  /** The answer that was just pressed says so where it was pressed. */
  const [just, setJust] = useState<{ card: string; is: 'sent' | 'noted' } | null>(null);
  useEffect(() => {
    if (!just) return undefined;
    const timer = setTimeout(() => setJust(null), JUST_MS);
    return () => clearTimeout(timer);
  }, [just]);
  /** So does the line, also of a press that cannot be taken back (an answer to a notice). */
  const noted: Say | null = just?.is === 'noted' ? { is: 'noted', undo: null, until: null } : null;
  const say = state.connected ? wish ?? takesBack(known) ?? past.say ?? noted ?? told ?? refused ?? sayOf(known, here, looks) : offlineSay(state);
  /** Left for later is still open; ignored or answered is not. */
  const isOpenStill = (id: string): boolean => !state.gone.includes(id) && (state.given[id]?.press.kind ?? 'skip') === 'skip';
  const older = useOlderAgent();
  /** An older agent takes no answer to an idea or a draft any more once it was gone past, only to a question. */
  const isShut = ({ id, kind }: Card): boolean => older.isOlder && (kind === 'idea' || kind === 'result') && state.given[id]?.press.kind === 'skip';
  const asks = stops.slice(near).find(({ card }) => waitsFor(card) && isOpenStill(card.id) && !isShut(card))?.card;
  const last = Object.values(state.given).find((g) => g.key === state.takeable?.key);
  /** The card the line speaks of. */
  const saidOf = say?.is === 'refused' ? (state.unfiled[say.card] ?? state.given[say.card])?.card : last?.card;
  const back = `&from=feed&feed=${encodeURIComponent(feed.id)}`;
  const botKey = botKeyOf(at.target.container.id, at.realm, worker);
  const filesPlace = useMemo(() => ({ botKey: (id: string) => botKeyOf(at.target.container.id, at.realm, id), folder: feed.folder }), [at.target.container.id, at.realm, feed.folder]);
  /** The Bots page knows no address for one line of a chat yet: until it does, `line` is passed over and the chat opens at its end. */
  const openChat = (reply: number | null): void => go(`${botLinks.item(botKey)}${back}${reply === null ? '' : `&line=${reply}`}`);
  /** "Show it": the question on the screen is not put off by it. */
  const leadTo = (place: number): void => {
    line.leads(place);
    move.go(place);
  };
  const goToCard = (id: string): (() => void) | undefined => {
    const place = placeOf(id);
    return place >= 0 && place < stops.length && (place > near || refused?.card === id) ? () => leadTo(place) : undefined;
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
  /** The request for a yes that has a card here: it is answered on that card, and the line leads to it. Known from the card alone, also
   *  where the list of Bots does not name it yet. While it waits the line never says that the Bot is at work. */
  const permit = stops.findLast(({ card }) => card.approval?.state === 'open' && !state.gone.includes(card.id))?.card;
  const yes = permit ? {
    words: t(permit.approval?.question ? 'line.waits' : 'line.yes', { bot: nameOf(permit.bot) }),
    way: permit.id !== here?.id && <TextButton onPress={() => leadTo(placeOf(permit.id))}>{t('line.show')}</TextButton>,
  } : waiter ? {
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
    // Put away without an answer from here, while the Map has one: it was given in another tab, or on another device.
    if (!g && state.gone.includes(card.id) && place?.state === 'decided' && place.card === card.id) return t('card.elsewhere');
    if (!g || !place || g === last || g.stands !== 'taken' || !isAnswered(card, g.press) || sinceThen(card, g.press, place, false) !== 'decided') return '';
    return p('back.decided', { value: saidShort(place) });
  };
  /** A draft has its own title. On a card an older agent made it stands behind "Ready to look at:", and the sign "Finished"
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
  /** The things that were seen in the folder since the page was opened. Only of these it is known that a draft was taken out again. */
  const [seenPut, setSeenPut] = useState<readonly string[]>([]);
  const newlyPut = (made ?? []).filter((m) => m.state === 'put_in' && !seenPut.includes(m.id)).map((m) => m.id);
  if (newlyPut.length > 0) setSeenPut([...seenPut, ...newlyPut]);
  const isBackOut = (card: Card): boolean => card.kind === 'result' && !isAnswer(state.given[card.id]) && seenPut.includes(card.made) && made?.find((m) => m.id === card.made)?.state === 'draft';
  /** Taken out again. The agent put the card away as the file went in and does not bring it back, so it takes no answer: it says where
   *  the draft is found, and waits for the person. */
  const isOut = (card: Card): boolean => isBackOut(card) && state.gone.includes(card.id);
  useSettled(deck, state, stops, near, near === rests, (card) => isPut(card) || isBackOut(card), move.answered);
  /** The answers a draft rests on, in the agent's order. One that is open again is no answer. */
  const madeOf = (card: Card): { label: string; value: string }[] | undefined => {
    if (card.kind !== 'result') return undefined;
    const from = made?.find((m) => m.id === card.made)?.restsOn ?? card.restsOn;
    return from.flatMap((id) => (places ?? []).filter((x) => x.id === id && x.state !== 'open' && x.value !== '').map((x) => ({ label: x.question, value: x.value })));
  };
  const putInOf = (card: Card, place: number): ReactNode => {
    const thing = card.kind === 'result' ? made?.find((m) => m.id === card.made) : undefined;
    const toMade = (): void => {
      openSheet('made', undefined, card.made);
    };
    return thing && <PutIn feed={feed} made={thing} all={made ?? []} isOut={isOut(card)} stands={() => move.stands(place)} onStay={() => stay(place)} onOpen={toMade} onSettings={() => openSheet('settings')} />;
  };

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
    // Its files were on their way while somebody went on: the card they are on now stays.
    if (place === near) move.answered(place);
    return true;
  };
  // The files of an answer did not arrive, and its card is still on the screen: the page does not go on from it, for it takes one again.
  const lost = here && state.unfiled[here.id]?.key;
  const stood = useRef('');
  const holds = useRef(move.go);
  useEffect(() => { holds.current = move.go; });
  useEffect(() => {
    if (lost && stood.current === here?.id) holds.current(near);
    stood.current = here?.id ?? '';
  }, [lost, here?.id, near]);
  /** The next one comes at once: there is no answer to look at first. */
  const ignore = (place: number): void => {
    const card = stops[place]?.card;
    const x = card && ignoreOf(card);
    if (!x || isShut(card) || !move.stands(place)) return;
    stay(place);
    if (deck.post(card, { ...x, value: t('card.ignore') }) === null) return;
    noteWays(at.target.container.id);
    past.forget();
    move.go(place + 1);
  };
  const undo = (key: string): void => {
    const card = last?.card;
    stay(near);
    if (!deck.takeBack(key) || !card) return;
    // Another Bot was opened since: the question stands with the one that asked it.
    if (onlyOf !== undefined && !isBeside && ownerOf(card.bot) !== onlyOf) setPicked(ownerOf(card.bot));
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
    // From the page itself the keyboard comes to the cards, so Tab goes on to the open card’s controls.
    if (!isBeside && (focused === document.body || focused?.matches('[data-hub-title], button:has(> [data-feed-preview])'))) (box.current?.children[near] as HTMLElement | undefined)?.focus({ preventScroll: true });
    move.by(step, isRepeat);
    return true;
  };
  const onKeyDownCapture = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (look?.version) return;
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
  usePageShortcuts(isBeside || look?.version ? [] : keys);
  const focusCard = useCallback((): HTMLElement | null => box.current?.querySelector<HTMLElement>(':scope > [data-now]') ?? null, []);
  const focusBack = useCallback((): HTMLElement | null => (opener.current?.isConnected ? opener.current : focusCard()), [focusCard]);

  // ── everything else ─────────────────────────────────────────────────────────────
  const others = feeds.filter((f) => f.id !== feed.id);
  const actions = useFeedMenu(at, onGone, sheet ? [] : [feed]);
  const newFeeds = useNewFeeds().filter((b) => forBot === undefined || b.bot === forBot);
  const choices: MenuEntry[] = [
    ...others.map((f): MenuEntry => ({ id: `feed-${f.id}`, label: f.name, icon: 'page-feed', ...(f.counts.waiting > 0 ? { description: p('top.waits', { count: f.counts.waiting }) } : {}), onAction: () => onFeed(f.id) })),
    ...newFeeds.map((b): MenuEntry => ({ id: `begun-${b.bot}`, label: tf('begunNew', { n: b.said.length }), icon: 'plus', onAction: () => onNewFeed(b.bot) })),
  ];
  const madeLabel = feed.counts.new > 0 ? p('top.madeNew', { count: feed.counts.new }) : p('top.made');
  const create = { id: 'new', label: tf('choose'), icon: 'plus', onAction: () => onNewFeed() } satisfies MenuEntry;
  const resumed = newFeeds.find((b) => b.bot === (forBot ?? ''));
  const items: MenuEntry[] = [
    // What stands still, or no connection, has the line for itself: a yes that waits is named here then, and never nowhere.
    ...(standing || !state.connected ? waits.bots.map((b): MenuEntry => ({ id: `yes-${b.id}`, label: waitsAt(b), icon: 'message', onAction: () => go(wayTo(at, feed.id, b)) })) : []),
    // The chat itself: the browser's own way back can lead to the view over it, where one came from.
    // A Bot that cannot be read has no name here, and whether it waits for a yes is not known either: then all of them are shown.
    ...(isBeside || feed.bots.length === 0 ? [] : [bots.nameOf(feed.bots[0] ?? '') === null
      ? { id: 'bots', label: p('needs.see'), icon: 'message', onAction: () => go(`${botLinks.byComputer(at.target.container.id)}${back}`) } satisfies MenuEntry
      : { id: 'chat', label: t('more.chat', { bot }), icon: 'message', onAction: () => openChat(null) } satisfies MenuEntry]),
    { id: 'earlier', label: t('more.earlier'), icon: 'history', onAction: () => openSheet('earlier') },
    // What the Bot finished, and the drafts the Feed itself makes.
    // Not read is not "none": its sheet says so, and tries again.
    ...(!split && (made?.length || ready.length > 0 || madeUnread) ? [{ id: 'made', label: madeLabel, icon: 'file', onAction: () => openSheet('made') } satisfies MenuEntry] : []),
    { id: 'improve', label: p('improve.title'), icon: 'sparkle', onAction: () => openSheet('improve') },
    ...(views ? [{ id: 'learned', label: p('top.learned'), icon: 'book', onAction: () => openSheet('learned') } satisfies MenuEntry] : []),
    ...(feed.settings.models ? [{ id: 'model', label: `${p('set.model')}: ${modelName(rowsOf(feed.settings.models).model.model)}`, icon: 'gauge', onAction: () => openSheet('settings', AT_MODEL) } satisfies MenuEntry] : []),
    ...(fullPage && feed.goal ? [{ id: 'goal', label: `${p('desk.goal')}: ${feed.goal}`, icon: 'page-feed', onAction: () => openSheet('settings') } satisfies MenuEntry] : []),
    ...(fullPage && feed.folder ? [{ id: 'folder', label: `${p('start.folder')}: ${feed.folder}`, icon: 'files', onAction: () => openSheet('settings') } satisfies MenuEntry] : []),
    { id: 'settings', label: t('more.settings'), icon: 'settings', onAction: () => openSheet('settings') },
    '-',
    ...actions.rows(feed),
    '-',
    ...(dispatch && feed.bots.length > 0 ? [{ id: 'dispatch', label: t('more.dispatch'), checked: dispatch === 'auto', onAction: () => turn(dispatch === 'auto' ? 'off' : 'auto') } satisfies MenuEntry] : []),
    needsStart(feed) ? { id: 'go-on', label: t('more.goOn'), icon: 'play', onAction: goOn } : { id: 'pause', label: t('more.pause'), icon: 'pause', onAction: () => void pause.run(feed.id) },
    ...(split ? [] : ['-' as const, ...choices]),
    ...(split || resumed ? [] : [create]),
  ];
  const answerOf = (g: Given): string => (g.stands === 'refused' ? [wordsOf(g), t('card.refused', { bot: nameOf(g.card.bot) })].filter(Boolean).join(' · ') : isAnswer(g) ? wordsOf(g) : t('card.ignored'));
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
  // The cards the line above speaks of, less the open one and the rows: also the ones that were left for later and stand in no place yet.
  const inSight = new Set(stops.slice(near, near + previews + 1).map((x) => x.card.id));
  const further = order.filter((id) => !inSight.has(id) && !isOver(id)).length;
  const rest = further > 0 && <span className={s.further} data-feed-further="">{t('further', { n: further })}</span>;
  const hasNoCard = state.feed !== null && state.outbox.length === 0 && order.every(isOver) && stops.every(({ card }) => state.given[card.id] !== undefined || state.gone.includes(card.id));
  // While somebody writes the card stays with what they write about.
  // Beside a Bot only what that one makes.
  const isIts = forBot === undefined || work?.bot === forBot;
  const making = begun?.making ?? (state.connected && !isStopped && hasNoCard && isIts ? work?.making : undefined);
  const thing = useMakingThing(feed.id, making);
  const waiting = making && (begun || thing || ready.length > 0) ? making : null;
  // Each row belongs to a different scroll stop. Share only the width of the names still visible in those rows.
  useLayoutEffect(() => {
    const cards = box.current;
    if (!cards || split) return;
    const names = [...cards.querySelectorAll<HTMLElement>('[data-feed-row-name] > span')];
    const align = (): void => {
      const width = Math.max(0, ...names.map((el) => el.offsetWidth));
      cards.style.setProperty('--preview-name', `${width}px`);
    };
    align();
    if (!names.length) return;
    const observer = hostEnv().browserPage === true && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(align) : null;
    names.forEach((el) => observer?.observe(el));
    return () => observer?.disconnect();
  }, [near, stops, waiting, worker, split]);
  const endTitle = waiting ? t('making.title', { title: waiting.title }) : t(isComing ? 'end.coming' : !state.connected ? 'end.offline' : standing?.look === 'paused' ? 'end.paused' : isStopped ? 'end.halted' : 'end.title');
  /** Not one card was here in this visit, and nothing is wrong or on its way: whoever looks may never have seen one. Beside a Bot only
   *  once the agent was heard for that one: the cards of another say nothing of it. An older agent never names one Bot: its answer is
   *  for all of them. */
  const isHeard = forBot === undefined || (older.isOlder ? state.feed !== null : state.elsewhere[forBot] !== undefined);
  const isBare = isHeard && stops.length === 0 && !waiting && !isComing && state.connected && !isStopped && feed.problem?.code !== 'busy' && !(isIts && work?.making)
    && !feed.work?.sent.some((n) => n.state === 'sent' || n.state === 'working');
  const soFar = fullPage ? currentOf(made ?? [], canOpen).sort((a, b) => b.at - a.at).slice(0, 4) : [];
  const endWords = isComing ? (coming === null ? undefined : t('end.comingFrom', { answer: coming })) : !state.connected ? t('end.offlineBody') : isStopped ? t('end.stopped')
    : feed.work?.sent.some((n) => n.state === 'sent' || n.state === 'working') ? t('end.working', { bot }) : t('end.body');
  const preview = (i: number, id: string, title: string) => (
    <Preview bot={nameOf(id)} title={title} repeated={stops[i - 1]?.card.bot === id} />
  );
  const waitingRow = waiting && stops.length > near && stops.length - near <= previews && preview(stops.length, worker, endTitle);
  // Keep every stop in the scroll area. Move only its label, and hand focus to the article before the row goes away.
  const jump = (i: number): void => {
    if (box.current?.hasAttribute('data-moving')) return;
    focusCard()?.focus({ preventScroll: true });
    move.go(i);
  };
  const running = fullPage && state.connected && !isStopped ? feed.working : [];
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

  // A new address can select only a known draft. A draft opened here stays open while its list refreshes.
  const activeDraft = draft === undefined || draft === openMade ? openMade : made?.find((m) => m.id === draft && canOpen(m))?.id ?? '';
  const selectDraft = (item: string): void => {
    setOpenMade(item);
    if (!isBeside) onSheet('made', false, item);
  };
  const sheetOf = (inline: boolean): ReactNode => {
    switch (sheet) {
      case null: return null;
      case 'earlier': {
        if (openPast) return <PastCard key={openPast.key} feed={feed.id} past={openPast} nameOf={nameOf} inline={inline} onMap={(place) => openSheet('map', place)} onBack={() => setOpenPast(null)} onClose={close} />;
        const all = earlier().map((x) => ({ ...x, card: named(x.card) }));
        return <EarlierSheet all={all} before={beforeOf(places, feed.work, all.map((x) => x.card))} inline={inline} onGo={move.go} onOpen={setOpenPast} onMap={(place) => openSheet('map', place)} onClose={close} />;
      }
      case 'map': return <MapSheet key={asked.n} feed={feed.id} place={asked.place} inline={inline} onClose={close} onPage={receive} onDecided={(place) => deck.decidedElsewhere(place)} />;
      case 'made': return openReady ? <ReadySheet feed={feed.id} ready={openReady} bot={bot} inline={inline} onClose={() => setOpenReady(null)} />
        : <MadeSheet feed={feed} computer={at.target.container.id} open={activeDraft} inline={inline} onOpen={selectDraft} ready={ready} onReady={setOpenReady} onSettings={() => openSheet('settings')} onClose={close} />;
      case 'learned': return <LearnedSheet feed={feed} inline={inline} onImprove={() => openSheet('improve')} onClose={close} />;
      case 'improve': return <ImproveSheet feed={feed} inline={inline} onClose={close} onPage={receive} onWish={(id, text, preset) => deck.noteWish(id, text, preset)} onLearned={() => openSheet('learned')} />;
      case 'settings': return <SettingsSheet at={at} feed={feed} begin={asked} inline={inline} onClose={close} onGone={onGone} />;
    }
  };
  const TITLE: Record<FeedSheet, string> = { earlier: t('earlier.title'), map: p('top.map'), made: p('top.made'), learned: p('top.learned'), improve: p('improve.title'), settings: p('top.settings') };
  const version = look?.version;
  const choose = version && here && here.id === look?.card.id && !state.gone.includes(here.id) && !isAnswer(state.given[here.id])
    && here.can.includes('choice') && here.choices.some((c) => c.id === version.choice && c.text === version.text)
    ? () => { if (press(near, here, { kind: 'choice', choice: version.choice, value: version.text }, true)) closePreview(); }
    : undefined;
  const things = (
    <>
      {look && (version ? <VersionSheet version={version} title={look.card.title} onChoose={choose} inline={inDrawer} onClose={() => closePreview()} />
        : look.card.kind === 'outcome' || look.card.made === ''
        ? <CardSheet card={look.card} open={look.open} bot={nameOf(look.card.bot)} given={state.given[look.card.id]} answers={answersFor((c) => c.id === look.card.id, look.card.outcomes?.[look.open]?.point)} inline={inDrawer} onClose={() => closePreview()} />
        : <LookSheet card={look.card} bot={nameOf(look.card.bot)} answers={answersFor((c) => c.made === look.card.made)} inline={inDrawer} onClose={() => closePreview()} />)}
      {lookReady && <ReadySheet feed={feed.id} ready={lookReady} bot={bot} inline={inDrawer} onClose={() => closePreview()} />}
    </>
  );
  /** A view stands where the cards were. They stay as they are behind it. */
  const isInstead = inDrawer && (sheet !== null || look !== null || lookReady !== null);
  // A drawer that closes gives the keyboard back by itself; a view that stood in the cards' place does it here.
  const wasInstead = useRef(isInstead);
  const picture = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (wasInstead.current && !isInstead) {
      const target = picture.current;
      (target && focusCard()?.contains(target) ? target : focusCard())?.focus({ preventScroll: true });
    }
    picture.current = version?.trigger ?? null;
    wasInstead.current = isInstead;
  }, [isInstead, focusCard, version]);

  // ── the head ────────────────────────────────────────────────────────────────────
  // The deck knows about a press before the agent does. Undo can empty both counts, but the person has seen how it works.
  const answered = feed.counts.decided > 0 || Object.values(state.given).some(isAnswer);
  const [hasAnswered, setHasAnswered] = useState(answered);
  useEffect(() => { if (answered) setHasAnswered(true); }, [answered]);
  // A sentence under the title waits behind BETA, as on every page. In a Bot's tab there is no title, so it stands there until the first
  // answer. Beside the conversation the panel's title has it behind its info sign (pages/bots InFeed.tsx).
  const intro = !isBeside || menuAt !== undefined || answered || hasAnswered ? null : <p className={s.what} data-feed-what="">{t('what')}</p>;
  const tip = !intro && <InfoTip subject={p('title')} text={t('what')} />;
  const chooser = choices.length > 0 && (
    <ActionMenu label={p('top.feeds')} items={choices} placement="bottom start"
      trigger={<Button chip={false} literal shrink iconEnd="chevron-down">{feed.name}</Button>} />
  );
  const name = (
    <span className={s.name} data-feed-name="">
      {alone ? <><TextButton icon="arrow-left" onPress={alone.onBack}>{t('more.back')}</TextButton>{tip}</>
        : <><span className={s.title} aria-hidden="true">{p('title')}</span><BetaTag about={intro ? undefined : t('what')} /></>}
      {split && chooser}
      {views && !split && width >= 380 && (chooser || <SignText cut sign={undefined}><Said>{feed.name}</Said></SignText>)}
    </span>
  );
  const hasUndo = say !== null && 'undo' in say && say.undo !== null;
  const spoken = hasUndo ? last?.card : say?.is === 'sent' && say !== told && here && isAnswer(state.given[here.id]) ? here : undefined;
  /** Who hears the answer the line speaks of: the Bot whose own question it was, or the one that does the work. */
  const hearer = heardBy(state.feed?.work, spoken, worker);
  const about = (
    <BotLine bot={bot} cardBot={saidOf ? nameOf(saidOf.bot) : bot} sentTo={bots.nameOf(hearer) ?? bot} standing={standing} yes={yes} say={say} isMeanwhile={here !== undefined && !isAnswer(state.given[here.id])} asker={asks ? nameOf(asks.bot) : ''} isFurtherOn={here !== undefined && asks !== undefined && asks.id !== here.id} isOlder={older.isOlder} onTheWay={say === told ? 0 : onTheWay(work)} answer={last ? wordsOf(last) : ''} onUndo={undo} onUnwish={takeWishBack} onChat={isBeside ? undefined : openChat} onAddBot={() => openSheet('settings')} onCard={goToCard} signIn={botSignIn} />
  );
  const middle = <div className={s.middle}>{about}</div>;
  /** The line leads into the chat itself then (BotLine), at the right place: a second button of that name would only go to its end. */
  const lineToChat = !standing && !yes && (say?.is === 'answered' || (say?.is === 'over' && say.why !== 'signed_out'));
  /** The line has something else to say first (BotLine), and names nobody who waits. */
  const isElse = Boolean(standing) || (say !== null && (say.is === 'offline' || say.is === 'later' || say.is === 'next' || say.is === 'wish'));
  /** Whom the line names: who waits for a yes or an answer, or who hears the answer. Its figure and its chat stand beside the line then,
   *  not those of the Bot that does the work. */
  const whom = hasUndo ? hearer : isElse ? undefined : permit?.bot ?? waiter?.id ?? (say === null || say.is === 'rest' || say.is === 'none' ? asks?.bot : hearer);
  const asking = whom !== undefined && bots.nameOf(whom) !== null ? whom : worker;
  const openTheirChat = (): void => { if (asking === worker) openChat(null); else go(`${botLinks.item(filesPlace.botKey(asking))}${back}`); };
  const inHead = menuAt !== undefined;
  const menu = !alone && <ActionMenu label={t('more.button')} title={feed.name} titleIsData placement="bottom end" items={items}
    trigger={<IconButton icon="dots" label={t('more.button')} />} />;
  /** Yellow is what the person should do now: while a card waits for an answer, that is the answer. */
  const isAsked = (here !== undefined && isOpenStill(here.id) && !isShut(here)) || (waiting !== null && near === stops.length);
  const newFeed = fullPage && (
    /* reason: while this Feed stands still, what helps is the button beside the line that says why, not another Feed */
    <Button variant={isAsked || isStopped ? 'secondary' : 'primary'} chip={false} onPress={create.onAction}
      aria-label={resumed ? tf('begunNew', { n: resumed.said.length }) : tf('choose')}>{p('top.newFeed')}</Button>
  );
  const tools = inHead && !end ? null : (
    <div className={s.tools}>
      <Row>
        {end}
        {!inHead && menu}
        {newFeed}
      </Row>
    </div>
  );
  // The page has no tabs of its own: the Bots are the only ones. The Map opens at the side, so it is a button that stays pressed.
  const mapButton = views && (
    <Button variant="ghost" size={width < 760 ? 'sm' : 'md'} icon="place" pressed={sheet === 'map'}
      onPress={(e) => {
        if (sheet === 'map') { close(); return; }
        openSheet('map');
        opener.current = e.target instanceof HTMLElement ? e.target : null;
      }}>{p('top.map')}</Button>
  );

  const furtherAt = near + 1 + previews;
  // Show this visit first. Until the first answer, show the latest decisions on the Map.
  const recent = split || views ? earlier().slice(0, TRAIL_ROWS) : [];
  const previous = (split || views) && !recent.length ? newestOf(places).slice(0, TRAIL_ROWS) : [];
  /** Every answer the Bot was told, the newest message first. */
  // What waits goes out only in these three (work.ts goesOut). Without a Bot, paused, or with a Bot that can't be reached it is kept, and
  // not on its way.
  const waitsAs: ItemState = work?.state === 'waits' || work?.state === 'sending' || work?.state === 'idle' ? 'waits' : 'noted';
  const matters = work ? [...work.waiting.map((item) => ({ item, state: waitsAs })), ...mattersOf(work)] : [];
  const stateRow = (state: ItemState | undefined): TrailRow['state'] => state && { tone: TONE_OF[state], label: t(STATE_WORD[state]) };
  const trail: TrailRow[] = split || views ? [
    ...recent.map(({ card, answer, place }): TrailRow => ({
      key: card.id, value: answer || named(card).title, question: answer ? named(card).title : '',
      state: stateRow(state.given[card.id]?.press.kind === 'ignore' ? 'ignored' : matters.find((m) => isOf(card)(m.item))?.state),
      onPress: () => { if (place === null) openSheet('earlier'); else jump(place); },
    })),
    ...previous.map((place): TrailRow => ({
      key: place.id, value: saidShort(place), question: place.question, state: stateRow(matters.find((m) => m.item.id === place.id)?.state), onPress: () => openSheet('map', place.id),
    })),
  ] : [];
  // ── the Bots ────────────────────────────────────────────────────────────────────
  const openCards = waitingIn(state).filter((c) => isOpenStill(c.id));
  const waitingCards = openCards.filter(waitsFor);
  /** How many of its cards wait: the ones that are here, or as many as the agent counts, less the answers that are on their way to it. */
  const countOf = (id: string, here: number): number => {
    const all = feed.attached?.find((x) => x.bot === id)?.waiting ?? 0;
    return Math.max(here, all - state.outbox.filter((o) => o.type === 'answer' && o.card.bot === id).length);
  };
  const tiles = team.flatMap((id) => {
    const cards = waitingCards.filter((c) => ownerOf(c.bot) === id);
    const named = bots.nameOf(id);
    // A Bot that is gone has no place here. While a question of it waits, that stands under the Feed's own name.
    if (named === null && cards.length === 0 && id !== chosen) return [];
    const finished = openCards.find((c) => c.kind === 'result' && ownerOf(c.bot) === id);
    return tileOf({ id, name: named ?? feed.name, isFeed: named === null, feed, worker, cards, finished, count: countOf(id, cards.length), waits: waits.bots.some((w) => w.id === id), isStopped, made, places, ready });
  });
  const showsPage = itemsOf(ready, made)[0] !== undefined;
  /** The next one that asks, once the open one has nothing more. */
  const nextBot = tiles.find((x) => x.id !== chosen && (x.state === 'asks' || x.state === 'yes'));
  const panelId = useId();
  const row = tiles.length > 0 && (bots.read || bots.failed) && <BotRow tiles={tiles} chosen={chosen} panel={panelId} slim={!split} isKnown={state.feed !== null && state.connected} onChoose={setPicked} />;
  /** On a phone: what the Bot does now. It stands under the question, unless something keeps the Feed from going on. */
  const status = <div className={d.status}>{middle}{canChat && !lineToChat && <IconButton icon="message" label={t('line.chat')} onPress={openTheirChat} />}</div>;
  const isUnder = views && !split && !isInstead && !standing && state.connected && team.length > 1;

  return (
    <SheetFocus.Provider value={focusBack}>
     <ReadersProvider value={readers}>
     <FilesPlace value={filesPlace}>
      {actions.dialog}
      {menuAt && createPortal(menu, menuAt)}
      <div className={fullPage ? `${s.run} ${d.run}` : s.run} data-feed-run="" data-bar-still={fullPage ? 'window' : undefined} data-split={split ? '' : undefined} onKeyDownCapture={onKeyDownCapture}>
        {isInstead && (sheet ? <Instead title={TITLE[sheet]} onBack={close}>{sheetOf(true)}</Instead> : things)}
        {/* Beside a Bot the introduction takes the title's place. Without a BETA tag its small i stays there. */}
        {views && (
          <div className={d.lead} data-slim={scene ? undefined : ''} data-away={isInstead ? '' : undefined}>
            <PageLead
              title={p('title')} {...(scene ? { scene: 'feed' as const } : { sign: 'feed' as const })}
              {...(width >= 760 ? { why: <><>{!chooser && <span className={d.whose} data-literal="">{feed.name}</span>}{standing?.look === 'paused' ? t('end.paused') : p(botWorks(feed) ? 'desk.lead' : 'desk.leadAlone')}</><span className={d.beta}><BetaTag about={t('what')} /></span></> } : {})}
              action={newFeed} more={width >= 760 ? <>{mapButton}{chooser}{menu}</> : menu}
            />
          </div>
        )}
        {!split && <div className={s.head} data-wide={wide && !isBeside && !views ? '' : undefined} data-beside={isBeside ? '' : undefined} data-away={isInstead ? '' : undefined}>
          {views ? <div className={d.which}>{width < 760 && <div className={d.feedName}>{chooser || <Said>{feed.name}</Said>}<BetaTag about={t('what')} /><span className={d.mapAt}>{mapButton}</span></div>}{!isUnder && status}</div> : wide && !isBeside ? <>{name}{middle}{tools}{intro}</> : (
            <>
              {/* Beside a Bot nothing stands alone on a line: without the sentence the Bot's line has the place beside the buttons, or the whole row. */}
              {/* The line stays the same element when the sentence goes: a status that is drawn anew together with its words is often not read out. */}
              {isBeside
                ? intro || tools ? <div className={s.first} data-under={intro ? '' : undefined}>{intro}{middle}{tools}</div> : middle
                : <><div className={s.first}>{name}{tools}</div>{middle}</>}
            </>
          )}
        </div>}
        {older.isOlder && <div className={s.older} data-feed-older="" data-away={isInstead ? '' : undefined}><RestartLine needs="feed_effort" onReady={older.again}>{t('older')}</RestartLine></div>}
        {trouble && <ChangeOutcome change={trouble} />}
        {/* Only once it is open for good: its cards alone would say nothing about who asks first. */}
        {!isBeside && picked !== null && onlyOf !== undefined && feed.bots.includes(onlyOf) && !older.isOlder && <CardsOf key={onlyOf} at={at} feed={listed} bot={onlyOf} />}
        {row && !split && team.length > 1 && !isInstead && <SoftRow as="div" className={b.slim} current={chosen} selector="[aria-pressed='true']">{row}</SoftRow>}
        <div className={split ? b.lead : b.plain}>
        {split && row}
        <div id={split ? panelId : undefined} className={split ? `${d.desk} ${b.open}` : fullPage ? d.desk : d.bare} data-split={split ? '' : undefined}>
         <div className={split ? b.ask : b.plain}>
          {split && <Whose tiles={tiles} chosen={chosen} />}
          <div ref={box} className={s.cards} data-bar-out={fullPage ? 'window' : undefined} role="feed" aria-label={t('cards')} aria-busy={feed.working.some((w) => w.kind === 'cards')} data-feed-cards="" data-away={isInstead ? '' : undefined}>
            {/* By place and not by card: a card that comes takes the place of the end, and nothing on the screen moves. */}
            {stops.map(({ key, card: original }, i) => {
              const ahead = i > near;
              const height = i < near ? move.heightOf(key) : undefined;
              // When a jump passes a row for the first time, draw its full card until it has been measured at rest.
              const drawn = !ahead && (near - i <= DRAWN || Math.abs(i - rests) <= DRAWN || (i > rests && height === undefined));
              const card = stillOpen(original);
              // Only a full card lends its height to a later render. A row never reads or replaces that measurement.
              return (
                <div
                  key={i} ref={move.watch} className={s.slot} role="article" tabIndex={-1}
                  style={drawn || ahead ? undefined : { blockSize: height }}
                  aria-posinset={i + 1} aria-setsize={-1} aria-label={card.title}
                  data-feed-stop={i} data-feed-key={key} data-feed-drawn={drawn ? '' : undefined}
                  data-ahead={ahead ? '' : undefined} data-now={i === near ? '' : undefined} data-feed-place={i === near ? '' : undefined}
                >
                  {!split && ahead && i - near <= PREVIEWS && preview(i, card.bot, card.title)}
                  {!split && i - near === PREVIEWS + 1 && rest}
                  {ahead && typedFor(card.id)?.trim() && <LeaveGuard active within="" />}
                  {drawn && (card.approval ? <ApprovalCard
                    key={key}
                    card={{ ...card, approval: card.approval }}
                    bot={nameOf(card.bot)}
                    face={fullPage ? <Face bot={bots.nameOf(card.bot)} feed={feed} /> : undefined}
                    botKey={filesPlace.botKey(card.bot)}
                    computer={at.target.container.id}
                    isNear={i === near}
                    gone={state.gone.includes(card.id)}
                    onAnswered={onAnsweredTask}
                    stands={() => move.stands(i)}
                    onNext={() => { if (move.stands(i)) move.go(i + 1); }}
                    onOpen={() => go(wayTo(at, feed.id, { id: card.bot, name: nameOf(card.bot), approval: card.approval?.helper === '', tasks: 1 }))}
                  /> : <OneCard
                    key={key}
                    alone={!!alone}
                    leads={fullPage}
                    besidePage={(split || views) && showsPage}
                    knowsWays={knowsWays(at.target.container.id)}
                    card={card}
                    bot={nameOf(card.bot)}
                    noMark={bots.nameOf(card.bot) === null}
                    face={fullPage ? <Face bot={bots.nameOf(card.bot)} feed={feed} /> : undefined}
                    given={state.given[card.id]}
                    gone={state.gone.includes(card.id)}
                    isBack={!key.endsWith('/0')}
                    made={card.made ? made?.find((m) => m.id === card.made) : undefined}
                    off={Math.abs(i - near) > 1}
                    isNear={i === near}
                    isHere={i === near && near === rests}
                    just={just?.card === card.id ? just.is : undefined}
                    opened={opened}
                    onStay={() => stay(i)}
                    onPress={(x, isSure) => press(i, card, x, isSure)}
                    stands={() => move.stands(i)}
                    areOnMap={card.items.every((x) => places?.find((p) => p.id === x.place)?.state === 'for_you')}
                    onNext={() => {
                      if (!move.stands(i)) return;
                      if (isOpenStill(card.id)) noteWays(at.target.container.id);
                      move.go(i + 1);
                    }}
                    onIgnore={() => ignore(i)}
                    canUndo={state.given[card.id] !== undefined && state.takeable?.key === state.given[card.id]?.key}
                    unfiled={state.unfiled[card.id]}
                    advice={state.asks[card.id]}
                    onUnsure={() => { if (!move.stands(i)) return; stay(i); deck.ask(card); }}
                    about={aboutOf(card)}
                    decided={decidedSince(card)}
                    madeOf={madeOf(card)}
                    putIn={putInOf(card, i)}
                    isPut={isPut(card)}
                    isOut={isOut(card)}
                    isShut={isShut(card)}
                    onLook={(open, selected) => {
                      if (i !== near) return;
                      selected?.trigger?.focus({ preventScroll: true });
                      const target = { card, open, version: selected };
                      setPressed(target);
                      openPreview(previewAddress(target));
                    }}
                    onChat={isBeside ? undefined : openChat}
                    onMap={card.place ? () => openSheet('map', card.place) : card.kind === 'for_you' ? () => openSheet('map') : undefined}
                  />)}
                  {/* It stands under every card that was passed too, unseen, so no card changes its height as the next one comes. */}
                  {views && !split && !ahead && drawn && (i < near || stops.length > near + 1) && (
                    <h2 className={d.aheadHead} data-past={i < near ? '' : undefined} aria-hidden={i < near ? true : undefined}>{p('desk.ahead')}<span>{Math.max(1, stops.length - near - 1)}</span></h2>
                  )}
                </div>
              );
            })}
            {hasEnd && (
              <div key={stops.length} className={s.slot} role="article" tabIndex={-1} aria-label={endTitle} data-feed-stop={stops.length} data-feed-end={waiting ? 'making' : isComing ? 'coming' : ''} data-now={stops.length === near ? '' : undefined}>
                {!split && waitingRow}
                {!split && stops.length > near && stops.length - near <= previews + 1 && !waiting && rest}
                {stops.length > near && begun?.text.trim() && <LeaveGuard active within="" />}
                {stops.length === near && (waiting ? <Waiting feed={feed.id} bot={bot} making={waiting} thing={thing} ready={ready} begun={begun} isNear isSending={telling.running} onWrite={(text) => { if (text === null) stay(stops.length); writes(text === null ? null : { text, making: waiting, place: stops.length }); }} onSend={tell} onOpen={setLookReady} /> : fullPage ? (
                  <div className={d.end} data-feed-end-card="">
                    <div className={d.endHead}>
                      {!split && <span className={d.endWho}><Face bot={bots.nameOf(onlyOf ?? worker)} feed={feed} /><span data-literal="">{nameOf(onlyOf ?? worker)}</span></span>}
                      <h2>{endTitle}</h2>
                      {endWords && <p>{endWords}</p>}
                      {!isComing && standing?.search}
                      {nextBot && <NextBot tile={nextBot} onChoose={setPicked} />}
                    </div>
                    {!split && !isComing && running.length === 0 && soFar.length === 0 && <div className={d.endArt}><Drawing art={artFeed} /></div>}
                    {!split && <InWork running={running} made={made} />}
                    {!split && soFar.length > 0 && (
                      <div className={d.soFar}>
                        <h3>{t('making.ready')}</h3>
                        <Rows label={t('making.ready')}>{soFar.map((m) => <ThingRow key={m.id} sign={m.kind === 'page' ? 'web' : 'list'} name={m.title} line={m.file} end={p(MADE[m.state])} onPress={() => openSheet('made', undefined, m.id)} />)}</Rows>
                      </div>
                    )}
                  </div>
                ) : <div className={s.end} data-top={isBeside ? '' : undefined}>
                  {!isBeside && <Drawing art={artFeed} />}
                  <span className={s.endTitle}>{endTitle}</span>
                  {isComing && coming !== null && <span className={s.body} data-literal="" data-feed-coming="">{t('end.comingFrom', { answer: coming })}</span>}
                  {!isComing && <span className={s.body}>{!state.connected ? t('end.offlineBody') : isStopped ? t('end.stopped') : feed.work?.sent.some((n) => n.state === 'sent' || n.state === 'working') ? t('end.working', { bot }) : t('end.body')}</span>}
                  {!isComing && standing?.search}
                </div>)}
                {stops.length === near && forBot !== undefined && (
                  <div className={s.elsewhere} data-feed-elsewhere="">
                    {elsewhere > 0 && !older.isOlder && <span>{t('end.elsewhere', { count: elsewhere })}</span>}
                    <Button size="sm" chip={false} onPress={() => go(fromBot(links.item(feed.id), botKeyOf(at.target.container.id, at.realm, forBot)))}>{t('end.whole')}</Button>
                  </div>
                )}
                {/* Nothing of this Bot was ever here in this visit: what a card looks like, and a Feed of its own. */}
                {isBare && forBot !== undefined && (
                  <Stack align="start">
                    <SeeExample bot={nameOf(forBot)} />
                    <Button size="sm" chip={false} literal onPress={() => onNewFeed(forBot)}>{tb('startNew', { bot: nameOf(forBot) })}</Button>
                  </Stack>
                )}
              </div>
            )}
          </div>
          {split && (
            <>
              <div className={b.trail}><Trail running={[]} made={made} rows={showsPage || madeUnread || running.some((w) => w.kind === 'draft') ? trail : []} isMaking /></div>
              {/* The line says it, unless something else has the line. More than the one with a card here is counted. */}
              {(!waits.known || (waits.count > 0 && (standing || !state.connected)) || (permit && waits.count > 1)) && <div className={d.needs}><NeedsYou at={at} feed={feed.id} waits={waits} /></div>}
              <div className={b.foot}>
                {/* What was finished stands large on the right, with the answer it came from. */}
                <div>{!(say?.is === 'done' && !standing && !yes && ready.length > 0) && about}</div>
                {bots.nameOf(chosen) !== null && <BotPlaces bot={nameOf(chosen)} botKey={filesPlace.botKey(chosen)} back={back} />}
              </div>
            </>
          )}
         </div>
         {split && <MadeOf feed={feed} made={made} unread={madeUnread} ready={ready} places={places} running={running} answers={recent.length > 0 ? trail : []} known={trail} bot={bots.nameOf(chosen)}
           ahead={waiting ? [] : stops.slice(near + 1).filter(({ card }) => isOpenStill(card.id) && waitsFor(card) && !isShut(card)).map(({ card }) => ({ id: card.id, title: named(card).title }))} onAll={() => openSheet('made')} onOpen={(id) => openSheet('made', undefined, id)} onReady={setLookReady} onFolder={() => openSheet('settings')} />}
        </div>
        </div>
        {isUnder && <div className={b.now}>{status}</div>}
        {views && !split && <MadeLine made={made} ready={ready} places={places} running={running} answers={recent.length > 0 ? trail : []} known={trail} onOpen={(id) => openSheet('made', undefined, id)} onReady={setLookReady} />}
        <Measuring key={feed.id} feed={feed.id} deck={deck} files={state.toMeasure} isSeen={visible} />
      </div>
      {!inDrawer && (
        // A drawer covers the top of the page, so it carries what waits at the Bots itself.
        <SheetNeeds.Provider value={waits.count === 0 && waits.known ? null : <NeedsYou at={at} feed={feed.id} waits={waits} />}>
          {things}
          {sheetOf(false)}
        </SheetNeeds.Provider>
      )}
     </FilesPlace>
     </ReadersProvider>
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
        closePreview();
      },
    };
  }
}

/** Whether the sign-in a Feed stopped at is there again. The agent goes on only when somebody says so. A trouble that begins while
 *  the page is open is never over at once: the agent's list calls a sign-in ready as soon as one is stored, also one that was just
 *  refused. One that is older than the page may be mended by now, for the way to sign in leads away from here; the list from before
 *  says nothing about that, so it is read anew. null: that is just being done. */
function useBackAgain(feed: Feed): boolean | null {
  const trouble = feed.problem?.code === 'signed_out' ? `${feed.id} ${feed.problem.at}` : '';
  const [older] = useState(trouble);
  const isOlder = trouble !== '' && trouble === older;
  const { data, isError, refetch } = useModelChoices(isOlder);
  const [isRead, setIsRead] = useState(false);
  useEffect(() => {
    if (!isOlder) return undefined;
    let isHere = true;
    void refetch().then(() => { if (isHere) setIsRead(true); });
    return () => { isHere = false; };
  }, [isOlder, refetch]);
  if (!isOlder || wasInVain(feed)) return false;
  return isRead ? !isError && choiceOf(data ?? [], feed.settings.models)?.ready === true : null;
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

/** The last answer the agent refused, until its card was on the screen again: the card says why, and one's own words stand on it. One
 *  whose files did not arrive goes first: its card waits for them. */
function useRefused(given: Readonly<Record<string, Given>>, unfiled: Readonly<Record<string, Unfiled>>, here: string): Extract<Say, { is: 'refused' }> | null {
  const [seen, setSeen] = useState<readonly string[]>([]);
  const lacks = Object.values(unfiled).findLast((x) => !seen.includes(x.key));
  const g = lacks ?? Object.values(given).findLast((x) => x.stands === 'refused' && !seen.includes(x.key));
  const key = g?.card.id === here ? g.key : '';
  // The page goes on from an answer in less time than it takes to read why it was refused: that is not seen yet.
  useEffect(() => {
    if (key === '') return undefined;
    const timer = setTimeout(() => setSeen((was) => [...was, key]), READ_MS);
    return () => clearTimeout(timer);
  }, [key]);
  return g && key === '' ? { is: 'refused', card: g.card.id, ...(lacks ? { why: lacks.why } : {}) } : null;
}
