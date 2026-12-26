// The Feed's data: its reads, its changes and the one live deck per Feed.
//
// Reads and changes go to the shown computer's agent, in the shown realm (routes.ts). A change of the Map, a setting, Start
// and so on is an ordinary Hub change: sent once, never again by itself, and one whose answer was lost is held until a
// fresh read proves it. Answers to cards are the one exception: they go through the deck's outbox (deck.ts), which sends
// a lost one again with its own key.
import { alive, api, capture, defineMutation, defineQuery, hostEnv, newKey, onAuthPurge, outcomeOf, useCore, useCurrentComputer, versionRoute, type HubError, type MutationDef, type Target } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { forgetRead } from './checksOut';
import { AHEAD, createDeck, type Deck, type DeckState, type Outgoing, type Sent } from './deck';
import { forget, forgetAll, read, waiting, write } from './keep';
import { createNews } from './news';
import { forgetTyped } from './own';
import { answeredOf, contentOf, feedOf, feedsCapOf, feedsOf, madeListOf, modelChoicesOf, pageOf, placesOf, refusedOf, switchedOf, type Switched } from './parse';
import { routes } from './routes';
import { forgetTried } from './tried';
import { oneLine } from './words';
import type { Card, Feed, FeedPage, LimitMode, Made, MadeContent, ModelChoice, Models, Place, Suggestions, Tone } from './types';

// ── where ─────────────────────────────────────────────────────────────────────────

/** The computer and realm whose Feeds the page shows. */
export interface At {
  target: Target;
  realm: string;
  /** Account, computer and realm in one word: what a deck belongs to. */
  key: string;
}

/** A Feed lives in one realm, and the agent takes no "all" here. With All realms shown it is Global, as for a new Bot
 *  (pages/bots/data.ts newBotRealm): an account without a realm has no other. */
const feedRealm = (shown: string): string => (shown === 'all' ? 'global' : shown);
/** What a call names beside its own parts: by itself core sends the realm shown, also "all". */
const into = (): { realm?: string } => {
  const { realm } = capture();
  return realm === 'all' ? { realm: feedRealm(realm) } : {};
};

/** 'none': no computer chosen. */
export function useAt(): At | 'none' {
  const target = useCurrentComputer();
  const { account, realm: shown } = useCore();
  return useMemo(() => {
    if (!target) return 'none';
    const realm = feedRealm(shown);
    return { target, realm, key: JSON.stringify([account, target.container.id, realm]) };
  }, [target, account, shown]);
}

// ── reads ─────────────────────────────────────────────────────────────────────────

const capQ = defineQuery<unknown, boolean>(versionRoute, { select: feedsCapOf, staleTime: 300_000, keepFailed: true }); // a "no" is not kept: useAccess
const switchQ = defineQuery<unknown, Switched>(routes.switch, { select: switchedOf,staleTime: 60_000, keepFailed: true });
const feedsQ = defineQuery<unknown, Feed[]>(routes.list, { input: into, select: feedsOf, staleTime: 15_000, keepFailed: true });
const mapQ = defineQuery<unknown, Place[], string>(routes.map, { input: (feed) => ({ ...into(), params: { feed } }), select: placesOf });
const madeQ = defineQuery<unknown, Made[], string>(routes.made, { input: (feed) => ({ ...into(), params: { feed } }), select: madeListOf });
const contentQ = defineQuery<unknown, MadeContent, { feed: string; made: string }>(routes.content, { input: (p) => ({ ...into(), params: p }), select: contentOf });
const choicesQ = defineQuery<unknown, ModelChoice[]>(routes.modelChoices, { input: into, select: modelChoicesOf, staleTime: 60_000 });
/** One waiting card of a Feed, for Home's row. */
const firstCardQ = defineQuery<unknown, Card | null, string>(routes.cards, { input: (feed) => ({ ...into(), params: { feed }, query: { ahead: 1 } }), select: (v) => pageOf(v).cards[0] ?? null, staleTime: 30_000 });

export type Access =
  | { state: 'reading' }
  | { state: 'failed'; error: unknown; retry: () => void }
  /** The agent does not name the capability `feeds`. */
  | { state: 'old'; asking: boolean; retry: () => void }
  | { state: 'off' }
  /** The agent cannot read its settings file: Feeds stand still, and switching them on is refused. */
  | { state: 'unread'; retry: () => void }
  | { state: 'on' };

/** Whether this computer has Feeds: its agent says it can, and they are switched on. */
export function useAccess(enabled = true): Access {
  const cap = capQ.use(undefined, { enabled });
  const can = cap.data === true;
  // "Too old" ends with a restart, so a "no" from before is asked again by whoever comes to the page.
  const { refetch } = cap;
  const saidNo = useRef(enabled && cap.data === false);
  useEffect(() => { if (saidNo.current) void refetch(); }, [refetch]);
  const on = switchQ.use(undefined, { enabled: enabled && can });
  if (cap.isError) return { state: 'failed', error: cap.error, retry: () => void cap.refetch() };
  if (cap.data === undefined) return { state: 'reading' };
  if (!can) return { state: 'old', asking: cap.isFetching, retry: () => void refetch() };
  if (on.isError) return { state: 'failed', error: on.error, retry: () => void on.refetch() };
  if (on.data === undefined) return { state: 'reading' };
  return on.data === 'unread' ? { state: 'unread', retry: () => void on.refetch() } : { state: on.data };
}

export const useFeeds = (enabled = true) => feedsQ.use(undefined, { enabled });
export const useMap = (feed: string, enabled = true) => mapQ.use(feed, { enabled });
export const useMade = (feed: string, enabled = true) => madeQ.use(feed, { enabled });
/** The agent counts a thing as opened once its text is read: read it only where it is shown. */
export const useContent = (feed: string, made: string, enabled = true) => contentQ.use({ feed, made }, { enabled });
export const useModelChoices = (enabled = true) => choicesQ.use(undefined, { enabled });
export const useFirstCard = (feed: string) => firstCardQ.use(feed);

// ── changes ───────────────────────────────────────────────────────────────────────

/** What can be said about a Feed when it is made or changed; only the members given are sent. */
export interface Edit {
  name?: string;
  goal?: string;
  folder?: string;
  bots?: string[];
  tone?: Tone;
  suggestions?: Suggestions;
  models?: Models;
  limit?: LimitMode;
  limitUsd?: number;
}
const wireOf = ({ limitUsd, ...e }: Edit): Record<string, unknown> => ({ ...e, ...(limitUsd === undefined ? {} : { limit_usd: limitUsd }) });

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** A fresh read that shows the change proves it; one that does not proves nothing (the change may still be on its way). */
const shows = <T,>(answers: readonly unknown[] | undefined, holds: (v: T) => boolean): 'applied' | undefined => ((answers ?? []).some((a) => a !== undefined && holds(a as T)) ? 'applied' : undefined);
const inList = (answers: readonly unknown[] | undefined, feed: string, holds: (f: Feed) => boolean) => shows<Feed[]>(answers, (l) => l.some((f) => f.id === feed && holds(f)));

/** A new Feed that was asked for. `before`: the ids of those there were then, so one of the same name is not taken for it. */
export interface Asked { name: string; goal: string; before: string[] }
export const madeOf = (feeds: readonly Feed[], a: Asked): Feed | undefined => feeds.find((f) => f.name === a.name && f.goal === a.goal && !a.before.includes(f.id));

interface OfPlace { feed: string; place: string }
interface OfMade { feed: string; made: string }

export const changes = {
  enable: defineMutation<boolean>(routes.setSwitch, {
    page: 'feed', input: (enabled) => ({ body: { enabled } }), reads: [switchQ, feedsQ],
    lockKey: () => 'switch', identity: (enabled) => enabled, proves: (want, [on]) => shows<Switched>(on, (v) => v === (want ? 'on' : 'off')),
  }),
  create: defineMutation<Asked & { edit: Edit }>(routes.create, {
    page: 'feed', input: ({ edit }) => ({ ...into(), body: wireOf(edit) }), reads: [feedsQ],
    lockKey: ({ name, goal }) => [name, goal], identity: ({ name, goal, before }) => ({ name, goal, before }), proves: (id, [l]) => shows<Feed[]>(l, (all) => madeOf(all, id as Asked) !== undefined),
  }),
  update: defineMutation<{ feed: string; edit: Edit }>(routes.update, {
    page: 'feed', input: ({ feed, edit }) => ({ ...into(), params: { feed }, body: wireOf(edit) }), reads: [feedsQ],
    lockKey: ({ feed }) => feed, identity: (v) => v,
    proves: (id, [l]) => {
      const { feed, edit } = id as { feed: string; edit: Edit };
      return inList(l, feed, (f) => Object.entries(edit).every(([k, v]) => same({ name: f.name, goal: f.goal, folder: f.folder, bots: f.bots, ...f.settings }[k as keyof Edit], v)));
    },
  }),
  /** Questions a day of one Bot. null (no limit) is sent as null, never left out. */
  setBot: defineMutation<{ feed: string; bot: string; day: number | null }>(routes.setBot, {
    page: 'feed', input: ({ feed, bot, day }) => ({ ...into(), params: { feed, bot }, body: { cards_day: day } }), reads: [feedsQ],
    lockKey: ({ feed, bot }) => [feed, bot], identity: (v) => v,
    proves: (id, [l]) => {
      const { feed, bot, day } = id as { feed: string; bot: string; day: number | null };
      return inList(l, feed, (f) => f.attached?.some((a) => a.bot === bot && a.cardsDay === day) === true);
    },
  }),
  remove: defineMutation<string>(routes.remove, {
    page: 'feed', input: (feed) => ({ ...into(), params: { feed } }), reads: [feedsQ],
    lockKey: (feed) => feed, proves: (feed, [l]) => shows<Feed[]>(l, (all) => !all.some((f) => f.id === feed)),
  }),
  /** The only call that begins cost. */
  start: defineMutation<string>(routes.start, {
    page: 'feed', input: (feed) => ({ ...into(), params: { feed } }), reads: [feedsQ],
    // Not that all is well: what stood still before can stand still again at once.
    lockKey: (feed) => feed, proves: (feed, [l]) => inList(l, feed as string, (f) => f.state === 'running'),
  }),
  pause: defineMutation<string>(routes.pause, {
    page: 'feed', input: (feed) => ({ ...into(), params: { feed } }), reads: [feedsQ],
    lockKey: (feed) => feed, proves: (feed, [l]) => inList(l, feed as string, (f) => f.state === 'paused'),
  }),
  decide: defineMutation<OfPlace & { value: string }>(routes.decide, {
    page: 'feed', input: ({ feed, place, value }) => ({ ...into(), params: { feed, place }, body: { value } }), reads: [mapQ],
    lockKey: ({ feed, place }) => [feed, place], identity: (v) => v,
    proves: (id, [m]) => shows<Place[]>(m, (l) => l.some((p) => p.id === (id as OfPlace).place && p.state === 'decided' && p.value === oneLine((id as { value: string }).value))),
  }),
  takeBack: defineMutation<OfPlace>(routes.takeBack, {
    page: 'feed', input: ({ feed, place }) => ({ ...into(), params: { feed, place } }), reads: [mapQ],
    lockKey: ({ feed, place }) => [feed, place], identity: (v) => v,
    proves: (id, [m]) => shows<Place[]>(m, (l) => l.some((p) => p.id === (id as OfPlace).place && p.state === 'open')),
  }),
  /** `seen`: the ids of all that was decided since the draft was ordered and stood on the screen at the press. */
  putIn: defineMutation<OfMade & { seen?: string[] }>(routes.putIn, {
    page: 'feed', input: ({ feed, made, seen }) => ({ ...into(), params: { feed, made }, ...(seen ? { body: { seen } } : {}) }), reads: [madeQ, contentQ],
    lockKey: (p) => [p.feed, p.made], identity: ({ feed, made }) => ({ feed, made }), proves: (id, [m]) => shows<Made[]>(m, (l) => l.some((x) => x.id === (id as OfMade).made && x.state === 'put_in')),
  }),
  takeOut: defineMutation<OfMade>(routes.takeOut, {
    page: 'feed', input: (p) => ({ ...into(), params: { ...p } }), reads: [madeQ, contentQ],
    lockKey: (p) => [p.feed, p.made], identity: (p) => p, proves: (id, [m]) => shows<Made[]>(m, (l) => l.some((x) => x.id === (id as OfMade).made && x.state !== 'put_in')),
  }),
  again: defineMutation<OfMade>(routes.again, { page: 'feed', input: (p) => ({ ...into(), params: { ...p } }), reads: [madeQ, feedsQ], lockKey: (p) => [p.feed, p.made] }),
  addWish: defineMutation<{ feed: string; text: string }>(routes.addWish, {
    page: 'feed', input: ({ feed, text }) => ({ ...into(), params: { feed }, body: { text } }), reads: [feedsQ],
    lockKey: ({ feed, text }) => [feed, text], proves: (id, [l]) => inList(l, (id as string[])[0]!, (f) => f.settings.wishes.some((w) => w.text === (id as string[])[1])),
  }),
  removeWish: defineMutation<{ feed: string; wish: string }>(routes.removeWish, {
    page: 'feed', input: (p) => ({ ...into(), params: { ...p } }), reads: [feedsQ],
    lockKey: ({ feed, wish }) => [feed, wish], proves: (id, [l]) => inList(l, (id as string[])[0]!, (f) => !f.settings.wishes.some((w) => w.id === (id as string[])[1])),
  }),
} as const;

/** A change as a part of the page uses it: run answers what came back when it was done, else null, and `last` says the rest. */
export interface Change<V> {
  run(v: V): Promise<unknown>;
  running: boolean;
  outcome: 'pending' | 'failed' | null;
  error: unknown;
  /** Counts the times it was sent here: a question asked about one time is not answered for the next. */
  attempt: number;
  check(): Promise<boolean>;
  dismiss(): void;
}
export function useChange<V>(def: MutationDef<V, unknown>): Change<V> {
  const m = def.use();
  const { run, readBack, dismiss, reset } = m;
  const [attempt, setAttempt] = useState(0);
  const go = useCallback(async (v: V): Promise<unknown> => {
    setAttempt((n) => n + 1);
    const r = await run(v);
    return r.outcome === 'done' ? (r.data ?? {}) : null;
  }, [run]);
  const pending = m.outcome === 'pending';
  const outcome = pending ? 'pending' : m.outcome === 'failed' || m.outcome === 'not_sent' ? 'failed' : null;
  return {
    run: go, running: m.running, outcome, error: m.error, attempt,
    check: () => readBack(),
    dismiss: () => {
      // Also what an earlier visit of the page sent: core's dismiss frees only this visit's, and the notice stands for both.
      if (pending) { dismiss(); for (const row of m.held()) void m.dismissHeld(row); }
      reset();
    },
  };
}

/** What a change answered with, as a page of cards, when it carries one ({place, page} or the page itself). */
export function pageIn(raw: unknown): FeedPage | null {
  const inner = raw && typeof raw === 'object' && 'page' in raw ? raw.page : raw;
  try {
    return pageOf(inner);
  } catch {
    return null;
  }
}
/** The Feed a change answered with (create, update, start, pause). */
export function feedIn(raw: unknown): Feed | null {
  try {
    return feedOf(raw);
  } catch {
    return null;
  }
}

// ── the live deck ─────────────────────────────────────────────────────────────────

/** One request of the deck, as what it ended with. */
async function sent(run: () => Promise<unknown>, read: (raw: unknown) => { card: Card | null; page: FeedPage }): Promise<Sent> {
  let raw: unknown;
  try {
    raw = await run();
  } catch (e) {
    const { status, code } = e as HubError;
    if (outcomeOf(e, true) === 'failed' && typeof status === 'number' && status >= 400 && status < 500) return { ok: false, lost: false, status, code: code ?? '', reason: refusedOf(e).reason || refusedOf(e).state };
    return { ok: false, lost: true };
  }
  // A 2xx was taken, whatever its text says: sending it again would only read the same text.
  try {
    return { ok: true, ...read(raw) };
  } catch {
    return { ok: true, card: null, page: null };
  }
}

const later = (ms: number, run: () => void): (() => void) => {
  const t = setTimeout(run, ms);
  return () => clearTimeout(t);
};

/** One deck per Feed for as long as the account is here: leaving the page does not stop answers that still wait. */
const decks = new Map<string, Deck>();
let hooked = false;

function deckFor(at: At, feed: string): Deck {
  if (!hooked) {
    hooked = true;
    onAuthPurge(dropDecks);
  }
  const key = JSON.stringify([at.key, feed]);
  const was = decks.get(key);
  if (was) return was;
  const lies = { key, computer: at.target.container.id };
  const to = { target: at.target, realm: at.realm };
  const answer = (card: Card, key: string, body: Record<string, unknown>): Promise<Sent> =>
    sent(() => api(routes.answer, { ...to, params: { feed, card: card.id }, body, idem: key, recovers: true }), answeredOf);
  const deck = createDeck({
    now: Date.now,
    newKey,
    later,
    send(out: Outgoing) {
      if (out.type === 'undo') return sent(() => api(routes.undo, { ...to, params: { feed }, body: { key: out.key }, recovers: true }), (raw) => ({ card: null, page: pageOf(raw) }));
      const { kind, choice, text, reason } = out.press;
      return answer(out.card, out.key, { kind, ...(choice ? { choice } : {}), ...(text ? { text } : {}), ...(reason ? { reason } : {}), revision: out.revision });
    },
    ask: (card, key, revision) => answer(card, key, { kind: 'unsure', revision }),
    save: (s) => write(lies, s),
  }, read(lies));
  decks.set(key, deck);
  return deck;
}

/** The account left, or a test begins anew: nothing goes out any more, nothing stays. */
export function dropDecks(): void {
  for (const d of decks.values()) d.stop();
  decks.clear();
  forgetAll();
  forgetTyped();
  forgetRead();
  forgetTried();
}
/** Answers from before a reload go out whichever Feed is shown: a deck that has some sends them as soon as it is there. */
export function useWaitingAnswers(at: At, open: boolean): void {
  useEffect(() => {
    if (!open) return;
    for (const key of waiting(at.target.container.id)) {
      const [place, feed] = JSON.parse(key) as string[];
      if (place === at.key && feed) deckFor(at, feed);
    }
  }, [at, open]);
}

/** A deleted Feed's deck. */
export function dropDeck(at: At, feed: string): void {
  const key = JSON.stringify([at.key, feed]);
  decks.get(key)?.stop();
  decks.delete(key);
  forget({ key, computer: at.target.container.id });
}

/** Whether the page is seen and the browser has a connection. */
export function useSeen(): { visible: boolean; online: boolean } {
  const [visible, setVisible] = useState(() => hostEnv().visible());
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const off = [
      hostEnv().onVisibilityChange(() => setVisible(hostEnv().visible())),
      hostEnv().onLifecycle('online', () => setOnline(true)),
      hostEnv().onLifecycle('offline', () => setOnline(false)),
    ];
    return () => { for (const f of off) f(); };
  }, []);
  return { visible, online };
}

/** The Map and the made things follow the cards, but at most this often. */
const FACTS_MS = 800;

export interface LiveDeck {
  deck: Deck;
  state: DeckState;
  /** The Feed as it was heard of last. */
  feed: Feed;
  /** Its Map and its made things, once they were read. */
  places: Place[] | undefined;
  made: Made[] | undefined;
  /** When each of the two was read last; 0: not yet. */
  readAt: { places: number; made: number };
  /** One of the two could not be read. */
  unread: boolean;
}

/** The deck of one started Feed, with its news. `listed` is the Feed as the list has it. */
export function useDeck(at: At, listed: Feed): LiveDeck {
  const id = listed.id;
  const deck = useMemo(() => deckFor(at, id), [at, id]);
  const state = useSyncExternalStore(deck.subscribe, deck.state, deck.state);
  const { visible, online } = useSeen();
  const feed = state.feed && state.feed.createdAt >= listed.createdAt && state.feed.revision >= listed.revision ? state.feed : listed;

  const news = useRef<ReturnType<typeof createNews> | null>(null);
  const look = useCallback(async (wait: number, signal?: AbortSignal): Promise<boolean> => {
    const before = deck.state().revision;
    const page = pageOf(await api(routes.cards, { ctx: capture(at.target), realm: at.realm, params: { feed: id }, query: { ahead: AHEAD, since: before, wait_seconds: wait }, signal }));
    deck.receive(page);
    return page.revision !== before;
  }, [deck, at, id]);
  const onLost = useCallback((e: unknown): void => {
    const status = (e as HubError | null)?.status;
    // Refused, not lost: the Feed was deleted or switched off elsewhere. The list and the switch say what is so.
    if (outcomeOf(e) === 'failed' && typeof status === 'number' && status >= 400 && status < 500) {
      void feedsQ.invalidate();
      void switchQ.invalidate();
    } else if (alive(capture(at.target))) deck.lost();
  }, [deck, at]);

  useEffect(() => {
    const n = createNews({ ask: look, now: Date.now, later, onLost });
    news.current = n;
    return () => {
      n.stop();
      news.current = null;
    };
  }, [look, onLost]);
  // A paused Feed has news as well: a draft that was being written gets finished, and another window can answer or go on.
  useEffect(() => { news.current?.run(visible && online); }, [visible, online, look, onLost]);
  useEffect(() => { deck.setOnline(online); }, [deck, online]);

  const map = mapQ.use(id);
  const made = madeQ.use(id);
  useEffect(() => { deck.setFacts({ places: map.data, made: made.data }); }, [deck, map.data, made.data]);
  const { revision } = state;
  const first = useRef(revision);
  useEffect(() => {
    if (revision === first.current) return undefined;
    first.current = revision;
    return later(FACTS_MS, () => {
      void mapQ.refresh();
      void madeQ.refresh();
    });
  }, [revision]);
  return { deck, state, feed, places: map.data, made: made.data, readAt: { places: map.dataUpdatedAt, made: made.dataUpdatedAt }, unread: map.isError || made.isError };
}

/** A press outside the cards changed the Feed: the list is read again. */
export const refreshFeeds = (): void => { void feedsQ.refresh(); };
export const refreshMade = (): void => { void madeQ.refresh(); };
export const refreshMap = (): void => { void mapQ.refresh(); };
