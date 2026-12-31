// The Feed's data: its reads, its changes and the one live deck per Feed.
//
// Reads and changes go to the shown computer's agent, in the shown realm (routes.ts). A change of the Map, a setting, Start
// and so on is an ordinary Hub change: sent once, never again by itself, and one whose answer was lost is held until a
// fresh read proves it. Answers to cards are the one exception: they go through the deck's outbox (deck.ts), which sends
// a lost one again with its own key.
import { alive, api, capture, defineMutation, defineQuery, hostEnv, newKey, onAuthPurge, outcomeOf, queryClient, useCore, useCurrentComputer, versionRoute, type HubError, type MutationDef, type Target } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { capFeedAsks, useFeedAsksAt } from '@kit/feedAsks';
import { settleSent } from '../bots/links';
import type { Begun } from './begun';
import { forgetRead } from './checksOut';
import { forgetNotices } from './parts/notices';
import { ASK_AHEAD, createDeck, filesDone, type Deck, type DeckState, type Outgoing, type Sent } from './deck';
import { forget, forgetAll, mayGo, noteShown, read, useBegun, waiting, wasShown, write } from './keep';
import { canMeasure, forgetMeasured, notBefore, type ToMeasure } from './measured';
import { createNews } from './news';
import { forgetTyped } from './own';
import { answeredOf, contentOf, feedOf, feedsCapOf, feedsOf, fileContentOf, madeListOf, modelChoicesOf, oneCardOf, pageOf, placesOf, refusedOf, switchedOf, type FeedsCap, type Switched } from './parse';
import { routes } from './routes';
import { forgetTried } from './tried';
import { isToldTo } from './work';
import { oneLine } from './words';
import type { Card, Dispatch, Feed, FeedPage, FileContent, LimitMode, Made, MadeContent, ModelChoice, Models, Place, Suggestions, Tone } from './types';

// ── where ─────────────────────────────────────────────────────────────────────────

/** The computer and realm whose Feeds the page shows. */
export interface At {
  target: Target;
  realm: string;
  /** Account, computer and realm in one word: what a deck belongs to. */
  key: string;
}

/** The computer and realm of a question in the address (?win=): two computers can have a Feed under one id. */
export const spotOf = (at: At): string => `${at.target.container.id.slice(-12)}.${at.realm}`;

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

/** Whether a change goes to this place now: it goes to whatever computer and realm are shown when it is sent. */
export function isAt(at: At): boolean {
  const { target, realm } = capture();
  return target?.container.id === at.target.container.id && feedRealm(realm) === at.realm;
}

/** The new Feeds that are begun here and not made yet, with the answers given so far. */
export function useNewFeeds(): readonly Begun[] {
  const at = useAt();
  return useBegun(at === 'none' ? { key: '', computer: '' } : { key: at.key, computer: at.target.container.id });
}

// ── reads ─────────────────────────────────────────────────────────────────────────

const capQ = defineQuery<unknown, FeedsCap>(versionRoute, { select: feedsCapOf, staleTime: 300_000, keepFailed: true }); // a "no" is not kept: useAccess
const switchQ = defineQuery<unknown, Switched>(routes.switch, { select: switchedOf, staleTime: 60_000, keepFailed: true });
const feedsQ = defineQuery<unknown, Feed[]>(routes.list, { input: into, select: feedsOf, staleTime: 15_000, keepFailed: true });
const mapQ = defineQuery<unknown, Place[], string>(routes.map, { input: (feed) => ({ ...into(), params: { feed } }), select: placesOf });
const madeQ = defineQuery<unknown, Made[], string>(routes.made, { input: (feed) => ({ ...into(), params: { feed } }), select: madeListOf });
const contentQ = defineQuery<unknown, MadeContent, { feed: string; made: string }>(routes.content, { input: (p) => ({ ...into(), params: p }), select: contentOf });
/** `sum` is no part of the address: useBySum reads a file again that is another one by now. */
const fileIn = ({ feed, card, point, n }: FileAt) => ({ ...into(), params: { feed, card, point: String(point), n: String(n) } });
const fileQ = defineQuery<unknown, FileContent, FileAt>(routes.file, { input: fileIn, select: fileContentOf });
/** The same call for the sheet of a question: only another `sum` makes it another sheet, never the time that has passed. */
const sheetQ = defineQuery<unknown, FileContent, FileAt>(routes.file, { input: fileIn, select: fileContentOf, staleTime: Infinity });
const makingQ = defineQuery<unknown, FileContent, MakingAt>(routes.making, { input: ({ feed, point }) => ({ ...into(), params: { feed, point: String(point) } }), select: fileContentOf, staleTime: Infinity });
/** Which file: `point` and its place `n` in the list of that answer. */
export interface FileAt { feed: string; card: string; point: number; n: number; sum: string }
/** What is being made for the answer `point`, as it was when it had this `sum`. */
export interface MakingAt { feed: string; point: number; sum: string }
const choicesQ = defineQuery<unknown, ModelChoice[]>(routes.modelChoices, { input: into, select: modelChoicesOf, staleTime: 60_000 });
/** A card from before this visit, for "Earlier cards". */
const cardQ = defineQuery<unknown, Card, { feed: string; card: string }>(routes.card, { input: (p) => ({ ...into(), params: p }), select: oneCardOf });
export const usePastCard = (feed: string, card: string) => cardQ.use({ feed, card });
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

/** An agent that has Feeds and cannot finish anything in them yet; `again` reads once more what it can do. */
export function useOlderAgent(): { isOlder: boolean; again: () => void } {
  const { data, refetch } = capQ.use(undefined);
  return { isOlder: data === 'older', again: () => void refetch() };
}

/** Whether this computer has Feeds: its agent says it can, and they are switched on. */
export function useAccess(enabled = true, mode?: 'page'): Access {
  const cap = capQ.use(undefined, { enabled });
  useEarlyReads(mode === 'page' && enabled && cap.isPending);
  const can = cap.data !== undefined && cap.data !== 'none';
  // "Too old" ends with a restart, so a "no" from before is asked again by whoever comes to the page.
  const { refetch } = cap;
  const saidNo = useRef(enabled && cap.data === 'none');
  useEffect(() => { if (saidNo.current) void refetch(); }, [refetch]);
  const on = switchQ.use(undefined, { enabled: enabled && can });
  if (cap.isError) return { state: 'failed', error: cap.error, retry: () => void cap.refetch() };
  if (cap.data === undefined) return { state: 'reading' };
  if (!can) return { state: 'old', asking: cap.isFetching, retry: () => void refetch() };
  if (on.isError) return { state: 'failed', error: on.error, retry: () => void on.refetch() };
  if (on.data === undefined) return { state: 'reading' };
  return on.data === 'unread' ? { state: 'unread', retry: () => void on.refetch() } : { state: on.data };
}

// Only the full page needs both reads on arrival. Leave the ordinary observers disabled until
// their checks pass. A refusal of a speculative request must not stick under keepFailed.
function useEarlyReads(enabled: boolean) {
  const scope = useCore();
  useEffect(() => {
    if (!enabled) return;
    for (const read of [switchQ, feedsQ]) {
      const { queryKey, queryFn, select } = read.options(undefined, scope);
      if (typeof queryFn !== 'function') continue;
      const state = queryClient.getQueryState(queryKey);
      if (state && (state.status !== 'pending' || state.fetchStatus !== 'idle')) continue;
      void queryClient.fetchQuery({
        queryKey,
        queryFn: async (ctx) => {
          const raw = await queryFn(ctx);
          // fetchQuery stores the wire answer without running the observer's parser.
          // An unreadable early answer must not become a cached success.
          select?.(raw);
          return raw;
        },
      }).catch((error: unknown) => {
        // Reset only this refusal. If the checks passed in the meantime, the active
        // observer immediately asks again. Otherwise the read waits for that observer.
        if (queryClient.getQueryState(queryKey)?.error === error) {
          void queryClient.resetQueries({ queryKey, exact: true });
        }
      });
    }
  }, [scope, enabled]);
}

// A list already on its way can still contain a deleted Feed. Its id can be reused, so remember the creation time as well.
let removed = new Set<string>();
const watchers = new Set<() => void>();
function watchRemoved(tell: () => void): () => void {
  watchers.add(tell);
  return () => { watchers.delete(tell); };
}
const instance = (at: At, feed: Feed): string => JSON.stringify([at.key, feed.id, feed.createdAt]);

export function useFeeds(enabled = true) {
  const at = useAt();
  const list = feedsQ.use(undefined, { enabled });
  const gone = useSyncExternalStore(watchRemoved, () => removed);
  const data = useMemo(() => at === 'none' || !gone.size ? list.data : list.data?.filter((f) => !gone.has(instance(at, f))), [at, list.data, gone]);
  // Answered here or beside a Bot: Home's number in the menu does not go on counting it.
  const open = data?.filter((f) => f.state !== 'new' && f.counts.waiting > 0).length;
  const place = useFeedAsksAt();
  useEffect(() => { if (open !== undefined) capFeedAsks(place, open); }, [place, open]);
  return { ...list, data };
}
/** The list as the computer has it now, asked for from here; null when no such answer came. For a change that is sent as a whole
 *  list: a read that was given up hands back what was there before, without an error. */
export const feedsNow = async (): Promise<Feed[] | null> => (await feedsQ.readFresh(undefined, { own: true }))?.data ?? null;
export const useMap = (feed: string, enabled = true) => mapQ.use(feed, { enabled });
export const useMade = (feed: string, enabled = true) => madeQ.use(feed, { enabled });
/** The agent counts a thing as opened once its text is read: read it only where it is shown. */
export const useContent = (feed: string, made: string, enabled = true) => contentQ.use({ feed, made }, { enabled });
/** A file as it was read: what was there before stays until the next one has come. */
export interface FileRead { data: FileContent | undefined; isError: boolean }
/** The `sum` a file had when it was asked for last, by its address. */
const askedSums = new Map<string, string>();
/** Reads a file once more when its `sum` is another one, also when that changed while it was on its way. */
function useBySum({ data, isError, isFetching, refetch }: FileRead & { isFetching: boolean; refetch: () => Promise<unknown> }, name: string, sum: string): FileRead {
  useEffect(() => {
    if (name === '') return;
    const asked = askedSums.get(name);
    if (asked === sum || (isFetching && asked !== undefined)) return;
    askedSums.set(name, sum);
    if (asked !== undefined) void refetch();
  }, [name, sum, isFetching, refetch]);
  return { data, isError };
}
const NO_FILE: FileAt = { feed: '', card: '', point: 0, n: 0, sum: '' };
const NO_MAKING: MakingAt = { feed: '', point: 0, sum: '' };
/** A file on a card. null: there is none to read. `isSheet`: it is the sheet of a question. */
export function useFile(at: FileAt | null, enabled = true, isSheet = false): FileRead {
  const isOn = enabled && at !== null;
  const { feed, card, point, n, sum } = at ?? NO_FILE;
  return useBySum((isSheet ? sheetQ : fileQ).use(at ?? NO_FILE, { enabled: isOn }), isOn ? JSON.stringify([feed, card, point, n]) : '', sum);
}
/** What the Bot has in hand, where the Feed names only its `sum`. null: its text is there, or there is none. */
export const useMakingText = (at: MakingAt | null): FileRead =>
  useBySum(makingQ.use(at ?? NO_MAKING, { enabled: at !== null }), at ? JSON.stringify([at.feed, at.point]) : '', at?.sum ?? '');
export const useModelChoices =(enabled = true) => choicesQ.use(undefined, { enabled });
export const useFirstCard = (feed: string, enabled = true) => firstCardQ.use(feed, { enabled });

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
  dispatch?: Dispatch;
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
/** A Feed that is started. `problem`: since when it stood still then (Problem.at), null where it did not. */
interface Started { feed: string; problem: number | null }
export const startOf = (f: Pick<Feed, 'id' | 'problem'>): Started => ({ feed: f.id, problem: f.problem?.at ?? null });
/** One that stands still counts as running all along: there a start shows only by its problem, which is gone or a newer one. */
export const hasStarted = ({ problem }: Started, f: Pick<Feed, 'state' | 'problem'>): boolean => f.state === 'running' && (problem === null || f.problem?.at !== problem);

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
  start: defineMutation<Started>(routes.start, {
    page: 'feed', input: ({ feed }) => ({ ...into(), params: { feed } }), reads: [feedsQ],
    lockKey: ({ feed }) => feed, identity: ({ feed, problem }) => ({ feed, problem }),
    proves: (id, [l]) => inList(l, (id as Started).feed, (f) => hasStarted(id as Started, f)),
  }),
  pause: defineMutation<string>(routes.pause, {
    page: 'feed', input: (feed) => ({ ...into(), params: { feed } }), reads: [feedsQ],
    lockKey: (feed) => feed, proves: (feed, [l]) => inList(l, feed as string, (f) => f.state === 'paused'),
  }),
  /** What the Bot could not answer goes to it once more, after its sign-in was mended. */
  sendNow: defineMutation<string>(routes.sendNow, {
    page: 'feed', input: (feed) => ({ ...into(), params: { feed } }), reads: [feedsQ],
    lockKey: (feed) => feed, proves: (feed, [l]) => inList(l, feed as string, (f) => f.work?.sent[0]?.state !== 'over'),
  }),
  /** Words about what is being made, with the number of the answer it is made for. `key` is that of the press: the agent gives it its
   *  first result again, so the same words pressed again after a lost connection never go out twice. */
  tellMaking: defineMutation<{ feed: string; point: number; text: string; key: string; known: readonly string[] }>(routes.tellMaking, {
    page: 'feed', input: ({ feed, point, text, key }) => ({ ...into(), params: { feed }, body: { point, text }, idem: key }), reads: [feedsQ],
    lockKey: ({ key }) => key, identity: ({ feed, text, known }) => ({ feed, text, known }),
    // Not there: it may be pressed again at once, for it goes out with the same key.
    proves: (id, [l]) => {
      const { feed, text, known } = id as { feed: string; text: string; known: readonly string[] };
      return inList(l, feed, (f) => f.work != null && isToldTo(f.work, text, known)) ?? 'not_applied';
    },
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
      const { kind, choice, text, files, reason, instead } = out.press;
      return answer(out.card, out.key, { kind, ...(choice ? { choice } : {}), ...(text ? { text } : {}), ...(files?.length ? { files: files.map((f) => f.id) } : {}), ...(reason ? { reason } : {}), ...(instead ? { instead } : {}), revision: out.revision });
    },
    ask: (card, key, revision) => answer(card, key, { kind: 'unsure', revision }),
    save: (s) => write(lies, s),
    mayGo: (out) => mayGo(lies, out),
    // It has no key: the agent counts the first one, and one that was lost is not sent again.
    ...(canMeasure() ? {
      measured: ({ card, point, n, sum }: ToMeasure, faults: readonly string[]) =>
        sent(() => api(routes.measured, { ...to, params: { feed, card, point: String(point), n: String(n) }, body: { sum, faults }, recovers: true }), (raw) => ({ card: null, page: pageOf(raw) })),
      wasShown: (name: string) => wasShown(lies, name),
      noteShown: (names: readonly string[]) => noteShown(lies, names),
    } : {}),
  }, read(lies));
  decks.set(key, deck);
  deck.subscribe(settleFiles);
  return deck;
}
/** The files of an answer are kept for as long as it can come back, whichever Feed or page is on the screen meanwhile. */
const settleFiles = (): void => settleSent((card) => [...decks.values()].some((d) => filesDone(d.state(), card)));

/** The key of the answer to this card that is on its way. Only the sample asks (fixtures.ts): core does not hand it a call's key. */
export const keyOut = (card: string): string | undefined => [...decks.values()].flatMap((d) => d.state().outbox).findLast((o) => o.type === 'answer' && o.card.id === card)?.key;

/** The account left, or a test begins anew: nothing goes out any more, nothing stays. */
export function dropDecks(): void {
  for (const d of decks.values()) d.stop();
  decks.clear();
  settleSent(() => true);
  removed = new Set();
  forgetAll();
  forgetTyped();
  askedSums.clear();
  forgetRead();
  forgetNotices();
  forgetTried();
  forgetMeasured();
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
export function dropDeck(at: At, feed: Feed): void {
  removed = new Set(removed).add(instance(at, feed));
  const key = JSON.stringify([at.key, feed.id]);
  const deck = decks.get(key);
  const { given, unfiled, stock } = deck?.state() ?? { given: {}, unfiled: {}, stock: [] };
  settleSent((card) => card in given || card in unfiled || stock.some((c) => c.id === card));
  deck?.stop();
  decks.delete(key);
  forget({ key, computer: at.target.container.id });
  for (const tell of watchers) tell();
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
  /** The list of made things could not be read. */
  madeUnread: boolean;
}

/** The deck of one started Feed, with its news. `listed` is the Feed as the list has it. `beside`: the Bot whose chat it stands beside,
 *  whose cards alone are asked for then. An older agent does not know that and sends all of them (line.ts leaves the others out). */
export function useDeck(at: At, listed: Feed, beside?: string): LiveDeck {
  const id = listed.id;
  const { isOlder } = useOlderAgent();
  const bot = isOlder ? undefined : beside;
  const deck = useMemo(() => deckFor(at, id), [at, id]);
  const state = useSyncExternalStore(deck.subscribe, deck.state, deck.state);
  const { visible, online } = useSeen();
  const known = state.feed && state.feed.createdAt >= listed.createdAt ? state.feed : null;
  const feed = useMemo(() => {
    if (!known || known.revision >= listed.revision) return known ?? listed;
    const work = notBefore(listed.work, known.work);
    return work === undefined || work === listed.work ? listed : { ...listed, work };
  }, [known, listed]);
  // Its Bots are others than in the list, so they were changed on another device: beside a Bot the list decides which Feed is shown.
  const bots = same(feed.bots, listed.bots) ? '' : JSON.stringify(feed.bots);
  useEffect(() => { if (bots !== '') void feedsQ.refresh(); }, [bots]);

  const news = useRef<ReturnType<typeof createNews> | null>(null);
  const look = useCallback(async (wait: number, signal?: AbortSignal): Promise<boolean> => {
    const before = deck.heard(bot);
    const page = pageOf(await api(routes.cards, { ctx: capture(at.target), realm: at.realm, params: { feed: id }, query: { ahead: ASK_AHEAD, since: before, wait_seconds: wait, ...(bot === undefined ? {} : { bot }) }, signal }));
    deck.receive(page, bot);
    return page.revision !== before;
  }, [deck, at, id, bot]);
  useEffect(() => (bot === undefined ? undefined : () => deck.leaves(bot)), [deck, bot]);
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
  return { deck, state, feed, places: map.data, made: made.data, readAt: { places: map.dataUpdatedAt, made: made.dataUpdatedAt }, unread: map.isError || made.isError, madeUnread: made.isError };
}

/** A press outside the cards changed the Feed: the list is read again. */
export const refreshFeeds = (): void => { void feedsQ.refresh(); };
export const refreshMade = (): void => { void madeQ.refresh(); };
export const refreshMap = (): void => { void mapQ.refresh(); };
