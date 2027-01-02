// One Bot list per computer serves the shell badge, Bots page and Board picker.
// The badge skips held computers and failed reads. A partial count is a lower
// bound. Zero requires a complete list and an answer from every running computer.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { botMessageOf, botReportOf, byReport, stillUnseen, useReportsSeenRev, type UnseenReport, type UnseenReports } from './botReports';
import { useCapableComputers } from './agent-capabilities';
import { hashKey } from '@tanstack/react-query';
import { agentHeld, onAgentAnswered, useAgentBackoffRev } from './agent-backoff';
import { listSource } from './chat-attention.pure';
import { useVisible } from './chat-attention.web';
import { chatListRealm, chatPlace, markPinned, onPinned, pinnedRev, type ChatListIn, type ChatSessionPage } from './chat-lists';
import { computerState } from './computer';
import { snapshot, type Target } from './ctx';
import { routingNode } from './hosts';
import { answerTimes } from './oneSubscription';
import { computersPage, type ComputerWire } from './power';
import { keyComputer, prefix, queryClient, useCore } from './query';
import { useRealms } from './realms';
import { coreSource, endRest, sourceReads } from './source';
import { defineRoute } from './routes';
import { isoTime } from './shape';
import { refusalOf } from './shut-note';
import { useCan } from './token';
import type { Reading } from '../kit/tiles/tile.read';

/** GET /bots on one computer (agent; realm kind 'list'). */
export const botsListRoute = defineRoute<unknown>({ method: 'GET', path: '/bots', scope: 'agent', realm: 'list', query: ['page', 'limit'] });
/** GET /bots/:id: one Bot, in its own realm (agent; realm kind 'bot'): the Board's read of a watched Bot's approval. */
export const botGetRoute = defineRoute<unknown>({ method: 'GET', path: '/bots/:id', scope: 'agent', realm: 'bot' });

const rec = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);

/** True when this Bot (a row of GET /bots) waits for a person: a pending gate with a gate id. */
export function botWaiting(raw: unknown): boolean {
  const g = rec(rec(raw)?.pending_gate);
  return !!g && typeof g.gate_id === 'string' && g.gate_id !== '';
}

/** How many of this Bot's tasks wait for a person (a row of GET /bots: the agent's `waiting_delegates`, each task once whatever
 *  it asks): an approval or a question in a task's own conversation, which `pending_gate` (the Bot's own) never names.
 *  undefined: the agent does not say, or says no whole number from 0. */
export function botTasksWaiting(raw: unknown): number | undefined {
  const n = rec(raw)?.waiting_delegates;
  return isCount(n) ? (n as number) : undefined;
}

/** True when this Bot stopped at the limit of what it does on its own: it goes on once the person writes. */
export function botAtLimit(raw: unknown): boolean {
  const a = rec(rec(raw)?.autonomy);
  return !!a && count(a.max) > 0 && count(a.used) >= count(a.max);
}

/** True when another agent program serves this Bot: this Hub has no actions on it, so its approval is not this Hub's to show. */
const botServedElsewhere = (raw: unknown): boolean => rec(raw)?.owned_elsewhere === true;

/** True when this Bot (a row of GET /bots) needs a person: it waits (botWaiting), one of its tasks does (botTasksWaiting), it
 * stopped at its limit, or a group asks one of its chat apps to be let in. A paused app asks nothing (pages/bots
 * chatsWaitingOf's rule), and a Bot another program serves needs nothing here. The Bots page counts the same (pages/bots
 * needsYou), so the side bar, Home and the page never name different Bots. */
export function botNeedsYou(raw: unknown): boolean {
  if (botServedElsewhere(raw)) return false;
  if (botWaiting(raw) || (botTasksWaiting(raw) ?? 0) > 0 || botAtLimit(raw)) return true;
  const chans = rec(raw)?.channels;
  return Array.isArray(chans) && chans.some((c) => {
    if (rec(c)?.state === 'paused') return false;
    const n = rec(c)?.requested_chats;
    return typeof n === 'number' && Number.isFinite(n) && n > 0;
  });
}

/** Running computers with a routing address, skipping malformed rows. */
export function runningTargets(rows: readonly unknown[] | undefined): Target[] {
  return runningComputers(rows).targets;
}
// The same, plus how many running computers (an id and a project) have no address (no flat server_name): they are never
// read, so a count over the targets alone may miss Bots waiting there.
function runningComputers(rows: readonly unknown[] | undefined): { targets: Target[]; unaddressed: number } {
  const targets: Target[] = [];
  let unaddressed = 0;
  for (const row of rows ?? []) {
    const c = rec(row) as ComputerWire | undefined;
    if (!c) continue;
    if (computerState(c.status) !== 'running') continue;
    if (typeof c.id !== 'string' || !c.id || typeof c.project_id !== 'string' || !c.project_id) continue;
    // The routing node is the flat server_name only; the nested server.name is a subserver's display name (see routingNode).
    const sv = routingNode(c);
    if (!sv) { unaddressed++; continue; }
    targets.push({ project: { id: c.project_id }, container: { id: c.id, server_name: sv } });
  }
  return { targets, unaddressed };
}

/** A positive count can be a lower bound if some computers cannot answer. */
export interface BotsWaitingRead { count: number; atLeast: boolean }

/** Count Bots needing attention, leaving an unknown count undefined. */
export function useBotsWaiting(): number | undefined {
  return useBotsWaitingRead()?.count;
}

/** The running computers' Bot lists, shared by the badge and the Board (one read per computer, refreshed every 30 seconds
 *  while the page is visible, every WAITING_POLL_MS while a fresh answer shows a Bot waiting: computerBotsRead). A caller
 *  that passes `away` is the Bot alert's: it never polls a visible page itself (the badge does), and unless false it goes on
 *  reading while the page is hidden, about once a minute (computerBotsRead whileAway). `byTime`: the caller goes by when each list was
 *  read, so it hears of a list that says what it said before; the others do not. */
function useRunningBotLists(away?: BotsAway, observeOnly = false, byTime = false) {
  const core = useCore();
  const readable = useCan('computers.read');
  const visible = useVisible();
  const reads = visible || !!away;
  const on = core.account !== null && !core.loggingOut && readable;
  // Hidden, the computers are read only when this page never knew them (a tab opened in the background) or may know old ones
  // ('behind'): else the lists of the computers known when it was last shown are what the alert watches.
  const known = useRef<string | null>(null);
  const place = `${core.account ?? ''}\u0000${core.realm}`;
  const missing = on && !visible && (away === 'behind' || (!!away && known.current !== place));
  // Failed or refused, a hidden page asks for them again by itself (nothing else would: a hidden page has no poll of them).
  const retryAt = missing ? computersRetryAt() : 0;
  // Judged once per draw: the read below and the timer that ends the wait never disagree about it.
  const waiting = missing && retryAt > Date.now();
  // A page that knew them keeps this read enabled while hidden, which asks nothing: turned off and on again it would read them on
  // every return, under an open dialog too. The return's own read is the shell's, with its rules (shell/returnWatch.ts).
  const rows = computersPage.use(undefined, { enabled: !observeOnly && on && (visible || (missing ? !waiting : known.current === place)) });
  const [looks, lookAgain] = useState(0); // counted, so that a look that came too early (the clock was set back) waits again
  // Read here, so that a failure draws again and retryAt is known. The count, never errorUpdatedAt: of an answer that cannot be
  // read (no list in it) that one is the time of each draw, and reading it would draw without end.
  const failures = rows.errorUpdateCount;
  useEffect(() => {
    if (!waiting) return undefined;
    // A look a minute at most: a browser timer cannot hold a wait of weeks (it fires at once, and would again without end).
    const id = setTimeout(() => lookAgain((n) => n + 1), Math.min(Math.max(0, retryAt - Date.now()), AWAY_POLL_MS) + 50);
    return () => clearTimeout(id);
  }, [waiting, retryAt, failures, looks]);
  const listed = rows.data !== undefined;
  useEffect(() => { if (listed) known.current = place; }, [listed, place]);
  // A failed refresh keeps its last answer (the read is keyed by account and realm, so it is this account's, in this realm):
  // the Bot lists of the computers it listed stay read, so a gate they show is never dropped by a failed computers read.
  // The badge still says nothing while the fleet is unknown (useBotsWaitingRead).
  const computers = on ? rows.data?.rows : undefined;
  const { targets, unaddressed } = useMemo(() => runningComputers(computers), [computers]);

  // A password hold drops the background observer. Explicit page reads can still lift the hold.
  useAgentBackoffRev();
  const ids: string[] = [];
  for (const target of targets) {
    if (agentHeld(target)) continue;
    noteBotTarget(target);
    ids.push(target.container.id);
  }
  const lists = botsSource.useQueries<BotList, string>('computerBots', ids, {
    enabled: !observeOnly && reads,
    refetchInterval: !observeOnly && away === undefined ? 30_000 : false,
    away: !visible && !!away,
    shared: true,
    heeds: byTime ? answerTimes : undefined,
  });
  return { on, rows, targets, unaddressed, ids, lists };
}
/** A computer that gave no list. One that never gave any is "pending" each time it is asked again: it stays silent until it answers,
 *  else its row, its place and the numbers beside it would change at every poll (shell/menuWork.ts useSilentComputers, the same rule). */
const silent = (l: { readonly data?: unknown; readonly isError: boolean; readonly errorUpdateCount: number }): boolean => l.isError || (l.data === undefined && l.errorUpdateCount > 0);
/** The silent computers that a person has just asked again: their places say "reading" until the answer is here, or the press would show
 *  nothing. A poll is not a press. */
const pressed = new Set<string>();
const pressHears = new Set<() => void>();
let presses = 0;
const onPresses = (l: () => void) => { pressHears.add(l); return () => { pressHears.delete(l); }; };
const pressCount = () => presses;
function askSilent(id: string, list: { readonly refetch: () => Promise<unknown> }): void {
  const tell = () => { presses++; for (const l of pressHears) l(); };
  const end = () => { pressed.delete(id); tell(); };
  pressed.add(id);
  tell();
  list.refetch().then(end, end);
}
const stillSilent = (l: Parameters<typeof silent>[0], id: string | undefined): boolean => silent(l) && (l.isError || id === undefined || !pressed.has(id));

/** How a hidden page goes on reading the Bot lists: not at all; from what it knows ('seen': it was the last one shown); or
 *  from one fresh read of the computers and their lists ('behind': another Hub tab was shown since, and may have changed them). */
export type BotsAway = false | 'seen' | 'behind';

/** What one computer's Bot list says waits for a person, at the time it was read. */
export interface BotWaits {
  readonly computer: string;
  readonly at: number;
  /** The Bots this answer lists (botKeyOf): what it says nothing about is unknown (a realm's list has only its Bots). */
  readonly bots: ReadonlySet<string>;
  /** Each thing that waits, by its identity (the Bot's botKeyOf, then `~gate:` with the gate's id and generation, `~tasks:`
   *  for its tasks, `~chat:` with the chat app, or `~new:` with the Bot's uid for a message nobody has seen), with how many: 1 for an approval, the number of tasks that wait, the
   *  number of groups that ask for a chat app, the message's place in the Bot's log. A new gate, or the same gate asked again, is a new identity; one more task or
   *  group is a higher number. */
  readonly states: ReadonlyMap<string, number>;
}

/** What waits on one Bot (a row of GET /bots), under botNeedsYou's rule but its limit (reaching it alerts nobody); `bots`
 *  gets the Bot itself. */
function waitStatesOf(computer: string, bot: Record<string, unknown>, bots: Set<string>, into: Map<string, number>): void {
  if (!botIdOk(bot.id) || !botRealmOk(bot.realm)) return;
  const key = botKeyOf(computer, bot.realm, bot.id);
  bots.add(key);
  if (botServedElsewhere(bot)) return;
  const gate = botGateIdOf(bot);
  if (gate) into.set(`${key}~gate:${gate}`, 1);
  const tasks = botTasksWaiting(bot) ?? 0;
  if (tasks > 0) into.set(`${key}~tasks:`, tasks);
  const seq = typeof bot.uid === 'string' && bot.uid.trim() ? Math.max(...[botReportOf(bot), botMessageOf(bot)].map((r) => stillUnseen(key, bot.uid as string, r)?.seq ?? -1)) : -1;
  if (seq >= 0) into.set(`${key}~new:${bot.uid as string}`, seq + 1);
  if (!Array.isArray(bot.channels)) return;
  bot.channels.forEach((c, i) => {
    const ch = rec(c);
    const n = ch?.requested_chats;
    if (!ch || ch.state === 'paused' || typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return;
    into.set(`${key}~chat:${typeof ch.id === 'string' && ch.id ? ch.id : i}`, n);
  });
}

/** Nothing answered there: no answer at all, or the proxy in front of the computer said so. A list that fails with an answer of its own
 *  is no sign of a computer that was away. */
function wasSilent(error: unknown): boolean {
  // A read on its way: a list that never answered has no error meanwhile, and its own answer comes anyway.
  if (error == null) return false;
  const status = (error as { status?: number | null }).status ?? 0;
  return status === 0 || (status >= 502 && status <= 504);
}
// A computer that was silent for long answers something again, whoever started it and however quickly: its Bots are asked for at once.
onAgentAnswered((computer) => {
  const list = sourceReads('bots', ['computerBots']);
  endRest((q) => list(q.queryKey) && JSON.stringify(q.queryKey[8]) === computer && wasSilent(q.state.error) && !refused(q.state, Date.now()));
});

/** What waits on the running computers' Bots, one entry per computer whose list answered (a list whose last read failed is
 *  left out: unknown), for the shell's Bot alert; undefined with no account. The lists are the badge's own reads. `away`:
 *  go on reading while the page is hidden (useRunningBotLists); shown again after that, the lists are read at once, so what
 *  began waiting since the last hidden read is in the page without delay (a page that read nothing while hidden reads its
 *  old lists again by itself: they are enabled again). A page that is 'behind' reads the computers and the lists once, a
 *  computer that is new in that answer too, whatever older list of it is still kept. */
export function useBotWaits(away: BotsAway): readonly BotWaits[] | undefined {
  const { on, ids, lists } = useRunningBotLists(away, false, true);
  const visible = useVisible();
  const readHidden = useRef(false);
  const behindAt = useRef(0);
  useEffect(() => { behindAt.current = Date.now(); }, [away]);
  const watched = ids.join(' ');
  useEffect(() => {
    if (!visible && away) readHidden.current = true;
    if (visible ? !readHidden.current : away !== 'behind') return;
    if (visible) readHidden.current = false;
    const list = sourceReads('bots', ['computerBots']);
    const page = visible ? null : hashKey(computersPage.key(undefined));
    void queryClient.refetchQueries({
      type: 'active',
      predicate: (q) => (list(q.queryKey) || q.queryHash === page) && !refused(q.state, Date.now())
        // Behind: only what has not answered since, so a computer that joins later is read and the others are not again.
        && (visible || Math.max(q.state.dataUpdatedAt, q.state.errorUpdatedAt) < behindAt.current),
    }, { cancelRefetch: false }).catch(() => undefined);
  }, [visible, away, watched]);
  // A computer that runs again after it was off: if its list failed for long, it is not left to the long pause of that.
  const ran = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    const runs = new Set(watched ? watched.split(' ') : []), was = ran.current;
    ran.current = runs;
    const back = was ? [...runs].filter((id) => !was.has(id)) : [];
    if (back.length === 0) return;
    const list = sourceReads('bots', ['computerBots']);
    endRest((q) => list(q.queryKey) && back.includes(String((q.queryKey[8] as readonly unknown[] | null)?.[1])) && !refused(q.state, Date.now()));
  }, [watched]);
  if (!on) return undefined;
  const out: BotWaits[] = [];
  lists.forEach((list, i) => {
    const computer = list.data?.computerId ?? ids[i];
    if (!list.data || list.isError || !computer) return;
    const states = new Map<string, number>();
    const bots = new Set<string>();
    for (const bot of list.data.items) waitStatesOf(computer, bot, bots, states);
    out.push({ computer, at: list.dataUpdatedAt, bots, states });
  });
  return out;
}

/** Bots whose approval waits for a person, by Bot key (botKeyOf), read from the same lists as the badge (no read of its
 *  own): a pending gate (botWaiting) on a Bot this Hub can act on (not served elsewhere), as the newest readable answer
 *  about that Bot says, from any source (a list, a failed refetch's kept answer at its own time, the Bot's own read; the
 *  computers list's last answer keeps its computers read). Only the Bot's own waiting state counts (its pending gate), never
 *  its chat apps or its limit. `known` names the computers whose list answered: a Bot on any other computer is unknown,
 *  never "not waiting". The lists' reach is the badge's (the realm in view, or all, and a computer's first 100 Bots); a
 *  watched Bot past it is read on its own (below). */
export interface BotsAwaitingDecision {
  readonly keys: ReadonlySet<string>;
  readonly known: ReadonlySet<string>;
  /** Each waiting Bot's gate, by Bot key: its gate id and generation (botGateIdOf), so a caller says each gate once. */
  readonly gates: ReadonlyMap<string, string>;
}

/** A pending gate's identity: its gate id and generation ('' when none waits). A new gate, or the same gate asked again, is
 *  a new identity. */
export function botGateIdOf(raw: unknown): string {
  const g = rec(rec(raw)?.pending_gate);
  if (!g || typeof g.gate_id !== 'string' || g.gate_id === '') return '';
  return g.gate_id + ':' + (typeof g.generation === 'number' && Number.isFinite(g.generation) ? String(g.generation) : '');
}

/** A Bot the caller watches (a Board tile), by its parts. */
export interface WatchedBot { readonly computer: string; readonly realm: string; readonly bot: string }

/** A stream wake within this of a read's last answer reads nothing (refreshWaitingBot). */
const STREAM_COALESCE_MS = 2_000;

/** The wait a failure asks for (Retry-After), in ms: an agent's comes in ms, the platform's in seconds. */
function waitOf(error: unknown): number | null {
  const e = error as { retryAfterMs?: number | null; retryAfter?: number | null } | null;
  return e?.retryAfterMs ?? (typeof e?.retryAfter === 'number' ? e.retryAfter * 1000 : null);
}

/** When a hidden page may ask for the computers after their last read failed: AWAY_POLL_MS later, never sooner than the
 *  server's Retry-After. 0: that read did not fail. */
function computersRetryAt(): number {
  const s = queryClient.getQueryState(computersPage.key(undefined));
  return s?.error ? s.errorUpdatedAt + Math.max(AWAY_POLL_MS, waitOf(s.error) ?? 0) : 0;
}

/** A read's last failure asked for a wait (Retry-After) that has not passed. */
function refused(s: { error: unknown; errorUpdatedAt: number }, now: number): boolean {
  const wait = waitOf(s.error);
  return typeof wait === 'number' && wait > 0 && s.errorUpdatedAt + wait > now;
}

/** A Bot's stream said the Bot changed (its gate decided anywhere: another tab, another device, the agent): core's waiting
 *  reads that show this very Bot waiting read again (its computer's list, when a row of it says the Bot waits; the Bot's
 *  own read, when it says so), so the Board's and the badge's "waiting" follow in about a second. Nothing is read while no
 *  read shows the Bot waiting. Never a second request: a load already out is joined, never cancelled; nothing during the
 *  server's Retry-After, and nothing within STREAM_COALESCE_MS of the read's last answer (a burst of frames, a
 *  reconnect's first frame right after a read, costs one request). */
export function refreshWaitingBot(key: string): void {
  const [computer = '', realm = '', id = ''] = key.split('~');
  if (!computer || !realm || !id) return;
  const lists = sourceReads('bots', ['computerBots'], { computer });
  const own = sourceReads('bots', ['botGate'], { computer });
  const now = Date.now();
  void queryClient.refetchQueries({
    type: 'active',
    predicate: (q) => {
      const s = q.state;
      const waits = lists(q.queryKey) ? listShowsWaiting(s.data, realm, id) : own(q.queryKey) && q.queryKey[7] === key && (s.data as BotGate | undefined)?.waiting === true;
      if (!waits || s.fetchStatus === 'fetching') return false;
      if (refused(s, now)) return false;
      return now - Math.max(s.dataUpdatedAt, s.errorUpdatedAt) >= STREAM_COALESCE_MS;
    },
  }, { cancelRefetch: false }).catch(() => undefined);
}

/** `watch`: Bots the caller shows (the Board's Bot tiles). One the lists do not show (another realm than the one in view,
 *  past a computer's first 100 Bots, or a computer whose list never answered) is read on its own (GET /bots/:id in its
 *  realm, every 30 seconds while the page is visible), so its gate is never left out. A read that fails keeps its last
 *  answer, as the lists do; a 404 says the Bot waits for nothing. A watched Bot keeps what was last known of it while no
 *  source answers for it (left out of a list with its own read not in, or its computer under a password hold). */
export function useBotsAwaitingDecision(watch: readonly WatchedBot[] = []): BotsAwaitingDecision {
  const core = useCore();
  // The times only decide between a list and what is known of a watched Bot from elsewhere.
  const { on, rows, targets, ids, lists } = useRunningBotLists(undefined, false, watch.length > 0);
  const visible = useVisible();
  const known: string[] = [];
  // What each Bot is now, by key: the newest readable answer about it (waiting or not, with its gate and the time it was
  // read), from any source: a computer's list (a failed refetch's kept answer at its own time), the Bot's own read, or
  // (watched Bots only) what this hook last knew. An older answer never replaces a newer one, whatever its source. At the
  // same time an answer that is a source's latest beats a kept one (`kept`: what this hook last knew, or the answer a read
  // kept after its latest request failed), and between two latest answers the waiting one wins (a stale "waiting" only
  // names a tile whose line then says what it is).
  const now = new Map<string, Evidence>();
  const keptNow = new Set<string>();
  const put = (key: string, e: Evidence, kept = false): void => {
    const was = now.get(key);
    const wins = !was || e.at > was.at || (e.at === was.at && !kept && (keptNow.has(key) || (e.waiting && !was.waiting)));
    if (wins) {
      now.set(key, e);
      if (kept) keptNow.add(key); else keptNow.delete(key);
    }
  };
  // Bots a list that answered shows with a readable gate: never read on their own. A failed refetch's rows, and a row
  // whose gate is unreadable, are not counted: such a watched Bot is read on its own.
  const listed = new Set<string>();
  // The computers whose list has answered or failed: a watched Bot is read on its own only once its computer's list is in.
  const settled = new Set<string>();
  // A failed computers refresh keeps its last answer (useRunningBotLists): the lists of the computers it listed still count.
  if (on && rows.data) {
    lists.forEach((list, i) => {
      const id = list.data?.computerId ?? ids[i];
      if (id && (list.data || list.isError)) settled.add(id);
      if (!list.data) return;
      const computer = list.data.computerId ?? ids[i];
      if (!computer) return;
      // A failed refetch keeps its last answer: the computer is unknown again, but a gate that answer showed is kept (a
      // stale "waiting" only names a tile whose line then says what it is; a dropped one could hide an approval).
      if (!list.isError) known.push(computer);
      // One answer per Bot: rows of one Bot that disagree (waiting and not, or two gates) say nothing of it (null), so a
      // watched one is read on its own and what was last known of it stays meanwhile.
      const rowsOf = new Map<string, Evidence | null>();
      for (const bot of list.data.items) {
        if (!botIdOk(bot.id) || !botRealmOk(bot.realm)) continue;
        const key = botKeyOf(computer, bot.realm, bot.id);
        // An unreadable gate says nothing (not waiting, nor waiting): the Bot is read on its own when watched.
        const e = gateReadable(bot) ? evidenceOf(bot, list.dataUpdatedAt) : null;
        const was = rowsOf.get(key);
        rowsOf.set(key, was === undefined ? e : was && e && was.waiting === e.waiting && was.gate === e.gate ? was : null);
      }
      // A failed refetch's rows are kept answers, never "listed".
      for (const [key, e] of rowsOf) {
        if (!e) continue;
        put(key, e, list.isError);
        if (!list.isError) listed.add(key);
      }
    });
  }
  // The watched Bots no list shows: each read on its own, only on the computers the lists read (running, routed, not held
  // by a password hold: a held computer is never read in the background).
  const reading = new Set(ids);
  const alone = on ? [...new Set(watch.filter((w) => botIdOk(w.bot) && botRealmOk(w.realm) && reading.has(w.computer) && settled.has(w.computer)).map((w) => botKeyOf(w.computer, w.realm, w.bot)))].filter((k) => !listed.has(k)).sort() : [];
  const singles = botsSource.useQueries<BotGate, string>('botGate', alone, { enabled: visible, refetchInterval: 30_000 });
  // A Bot's own answer counts at its time, against the lists' (an older one never brings back a gate a newer list cleared).
  // A Bot that is not there (404) waits for nothing, from the time it was read: the answer its read kept is set aside, and
  // (the effect below) rewritten in the cache to say so, so a later failure or a Board switch never brings it back. Any
  // other failure keeps the last answer, as a kept one.
  const gone: Array<{ key: string; at: number }> = [];
  singles.forEach((q, i) => {
    const key = alone[i];
    if (!key) return;
    if (q.isError && q.error?.kind === 'not_found') {
      put(key, { waiting: false, gate: '', at: q.errorUpdatedAt });
      if (q.data?.waiting) gone.push({ key, at: q.errorUpdatedAt });
      return;
    }
    if (q.data) put(key, { waiting: q.data.waiting, gate: q.data.gate, at: q.dataUpdatedAt }, q.isError);
  });
  const goneSig = gone.map((g) => g.key + '@' + g.at).join(' ');
  useEffect(() => {
    if (!goneSig) return;
    const cache = queryClient.getQueryCache();
    for (const g of goneSig.split(' ')) {
      const key = g.slice(0, g.lastIndexOf('@'));
      const own = sourceReads('bots', ['botGate'], { computer: key.slice(0, key.indexOf('~')) });
      for (const q of cache.findAll({ predicate: (x) => own(x.queryKey) && x.queryKey[7] === key })) {
        const d = q.state.data as BotGate | undefined;
        if (d?.waiting && (q.state.error as { kind?: string } | null)?.kind === 'not_found') q.setState({ ...q.state, data: { waiting: false, gate: '' } });
      }
    }
  }, [goneSig]);
  // A watched Bot no source answers for now (a list that left it out, a Bot read not answered yet or failed, a computer
  // under a password hold, whose reads are suspended) keeps what this hook last knew of it, while its computer is one of
  // the running computers of this account, realm and generation. Unwatched Bots are not kept.
  const scope = `${core.account ?? ''}|${core.realm}|${core.gen}`;
  const memo = useRef<{ scope: string; known: Map<string, Evidence> }>({ scope, known: new Map() });
  if (memo.current.scope !== scope) memo.current = { scope, known: new Map() };
  const running = new Set(on ? targets.map((t) => t.container.id) : []);
  const watched = new Set(watch.filter((w) => botIdOk(w.bot) && botRealmOk(w.realm)).map((w) => botKeyOf(w.computer, w.realm, w.bot)));
  const last = memo.current.known;
  // Nor is a Bot of a computer whose access rules keep this Hub out: nothing here can answer it, and the page says why.
  const shut = (computer: string): boolean => refusalOf(computer)?.programs.get('agent-1') === 'rules';
  for (const key of [...last.keys()]) if (!watched.has(key) || !running.has(key.slice(0, key.indexOf('~'))) || shut(key.slice(0, key.indexOf('~')))) last.delete(key);
  for (const key of watched) {
    if (!running.has(key.slice(0, key.indexOf('~')))) continue;
    const was = last.get(key);
    if (was) put(key, was, true);
    const best = now.get(key);
    if (best) last.set(key, best);
  }
  const keys = [...now.keys()].filter((key) => now.get(key)?.waiting).sort();
  const gates = keys.map((key) => key + '\t' + (now.get(key)?.gate ?? ''));
  const sig = keys.join('\n') + '\u0000' + known.join('\n') + '\u0000' + gates.join('\n');
  return useMemo(() => {
    const [k = '', n = '', g = ''] = sig.split('\u0000');
    const lines = g ? g.split('\n') : [];
    return {
      keys: new Set(k ? k.split('\n') : []),
      known: new Set(n ? n.split('\n') : []),
      gates: new Map(lines.map((l) => { const at = l.indexOf('\t'); return [l.slice(0, at), l.slice(at + 1)] as const; })),
    };
  }, [sig]);
}

/** Does the shown realm (or the account, in All realms) have a Bot? True as soon as one list shows one; false only when
 *  the computers list is whole and every computer on it runs and answered with no Bot (a stopped computer, a failed or
 *  held read, an older agent leave it undefined: not known). The same reads as the badge, none of its own. */
export function useAnyBot(): boolean | undefined {
  const { on, rows, targets, ids, lists } = useRunningBotLists();
  if (!on || !rows.data) return undefined;
  if (lists.some((l) => !!l.data && (l.data.items.length > 0 || l.data.hasMore))) return true;
  const whole = !rows.isError && rows.data.complete && rows.data.rows.length === targets.length && ids.length === targets.length;
  return whole && lists.every((l) => !!l.data && !l.isError) ? false : undefined;
}

/** Share each computer's list with the page and refresh the visible badge every 30 seconds. */
export function useBotsWaitingRead(): BotsWaitingRead | undefined {
  const { on, rows, targets, unaddressed, lists } = useRunningBotLists();
  if (!on || !rows.data || rows.isError) return undefined;

  let answered = 0;
  let total = 0;
  let whole = rows.data.complete && unaddressed === 0;
  for (const list of lists) {
    if (silent(list)) continue; // A failed refetch can retain old data.
    if (!list.data) return undefined;
    answered++;
    if (list.data.hasMore) whole = false;
    for (const bot of list.data.items) if (botNeedsYou(bot)) total++;
  }
  // Zero requires the complete fleet and a complete answer from every running computer.
  if (answered !== targets.length) whole = false;
  return total === 0 && !whole ? undefined : { count: total, atLeast: !whole };
}

interface BotNeedingYou {
  computerId: string;
  realm: string;
  id: string;
  name: string;
}

/** Observe the badge's answers without starting a read or a poll. Only unambiguous keys can open a Bot. */
export function useBotsNeedingYou(): readonly BotNeedingYou[] {
  const { on, rows, ids, lists } = useRunningBotLists(undefined, true);
  const found: BotNeedingYou[] = [];
  if (on && rows.data && !rows.isError) {
    lists.forEach(({ data, isError }, i) => {
      const computerId = ids[i];
      if (!computerId || isError || !data || data.computerId !== computerId) return;
      const waiting = new Set<string>();
      for (const b of data.items) {
        if (botIdOk(b.id) && botRealmOk(b.realm) && typeof b.name === 'string' && b.name.trim() && botNeedsYou(b)) {
          waiting.add(botKeyOf(computerId, b.realm, b.id));
        }
      }
      for (const { realm, id, name } of data.bots) {
        if (waiting.has(botKeyOf(computerId, realm, id))) found.push({ computerId, realm, id, name });
      }
    });
  }
  const sig = JSON.stringify(found);
  return useMemo(() => JSON.parse(sig) as BotNeedingYou[], [sig]);
}

/** The Bots whose last scheduled run nobody has looked at yet, from the badge's own reads (none of its own): failed ones first. Only
 *  what an agent said is here: a computer that has not answered, or whose last read failed, adds nothing. A Bot another agent program
 *  serves is left out, as on the badge. undefined: no account, or no computer has answered. The answer keeps its identity while
 *  nothing in it changes. */
export function useUnseenReports(): UnseenReports | undefined {
  const { on, rows, targets, unaddressed, ids, lists } = useRunningBotLists();
  const capable = useReportComputers(ids, lists);
  useReportsSeenRev();
  let sig = '';
  if (on && rows.data && !rows.isError) {
    const found: UnseenReport[] = [], wrote: UnseenReport[] = [];
    let answered = 0;
    let whole = rows.data.complete && unaddressed === 0;
    lists.forEach((list, i) => {
      const computer = ids[i];
      if (computer === undefined || list.isError || !list.data) return;
      answered++;
      if (list.data.hasMore) whole = false;
      for (const bot of list.data.items) {
        if (botServedElsewhere(bot) || !botIdOk(bot.id) || !botRealmOk(bot.realm)) continue;
        const key = botKeyOf(computer, bot.realm, bot.id);
        if (typeof bot.uid !== 'string' || !bot.uid.trim()) continue;
        const name = typeof bot.name === 'string' && bot.name.trim() ? bot.name : bot.id;
        const report = capable.has(computer) ? stillUnseen(key, bot.uid, botReportOf(bot)) : undefined;
        const message = report ? undefined : stillUnseen(key, bot.uid, botMessageOf(bot));
        if (report) found.push({ key, name, report });
        else if (message) wrote.push({ key, name, report: message });
      }
    });
    if (answered > 0) sig = JSON.stringify({ rows: found.sort(byReport), ...(wrote.length ? { wrote: wrote.sort(byReport) } : {}), atLeast: !(whole && answered === targets.length) } satisfies UnseenReports);
  }
  return useMemo(() => (sig ? (JSON.parse(sig) as UnseenReports) : undefined), [sig]);
}

/** One running computer's Bots by when they last did something. `at`: null for a Bot nobody wrote to yet, undefined where its
 *  row does not say. `waits`: it needs the person (botNeedsYou). `more`: there are Bots past the list's first page. */
export interface BotActivity {
  readonly computer: string;
  readonly state: 'loading' | 'failed' | 'ok';
  readonly bots: readonly { readonly key: string; readonly id: string; readonly realm: string; readonly name: string; readonly at: number | null | undefined; readonly waits: boolean }[];
  readonly more: boolean;
  /** Reads this computer's list again. */
  readonly again: () => void;
}
/** When the Bots of the running computers last did something, from the badge's own reads (none of its own): Home reads a
 *  Bot's log only when that is newer than the last visit. A computer whose agent asks for a password is 'failed': not known.
 *  A Bot another agent program serves is left out: its log is not here. undefined: no account, or no list of computers yet. */
export function useBotActivity(): readonly BotActivity[] | undefined {
  const { on, rows, targets, ids, lists } = useRunningBotLists();
  useSyncExternalStore(onPresses, pressCount, pressCount);
  if (!on || !rows.data) return undefined;
  return targets.map((t): BotActivity => {
    const computer = t.container.id;
    const list = lists[ids.indexOf(computer)];
    const again = () => { if (list) askSilent(computer, list); };
    if (!list || stillSilent(list, computer)) return { computer, state: 'failed', bots: [], more: false, again };
    if (!list.data) return { computer, state: 'loading', bots: [], more: false, again };
    const known = new Map(list.data.items.filter((b) => !botServedElsewhere(b)).map((b) => [`${String(b.realm)}~${String(b.id)}`, b] as const));
    return {
      computer,
      state: 'ok',
      bots: list.data.bots.flatMap((b) => {
        const raw = known.get(`${b.realm}~${b.id}`);
        return raw ? [{ key: botKeyOf(computer, b.realm, b.id), id: b.id, realm: b.realm, name: b.name, at: raw.last_activity === null ? null : isoTime(raw.last_activity), waits: botNeedsYou(raw) }] : [];
      }),
      more: list.data.hasMore,
      again,
    };
  });
}

/** A Bot as a dashboard's tiles name it. `waits`: it needs the person (botNeedsYou). */
export interface DashboardBot { readonly key: string; readonly name: string; readonly waits: boolean; /** What it waits for, in the Bot's own line. */ readonly asks?: string }
/** The line of the approval a Bot waits for, cut to a row's length; undefined where its row has none. */
const asksOf = (raw: unknown): string | undefined => {
  const line = rec(rec(raw)?.pending_gate)?.summary;
  return typeof line === 'string' && line.trim() !== '' ? line.trim().slice(0, 120) : undefined;
};
/** The Bots of the running computers for a dashboard, from the badge's own reads (none of its own). `part`: a running
 *  computer did not answer or was not read, so there may be more. With no answer at all it is loading or not known, never
 *  "no Bots". `off`: computers that do not run were left out: no Bot waits there, but there may be Bots on them. */
export function useDashboardBots(on: boolean): { read: Reading<readonly DashboardBot[]>; off: boolean; /** Reads again what failed. */ again: () => void } {
  const read = useRunningBotLists(undefined, false, on);
  useSyncExternalStore(onPresses, pressCount, pressCount);
  const again = () => {
    if (read.rows.isError) void read.rows.refetch();
    read.lists.forEach((q, i) => { const id = read.ids[i]; if (id !== undefined && silent(q)) askSilent(id, q); });
  };
  return { read: dashboardBots(on, read), off: read.rows.data !== undefined && read.rows.data.rows.length > read.targets.length + read.unaddressed, again };
}
function dashboardBots(on: boolean, read: ReturnType<typeof useRunningBotLists>): Reading<readonly DashboardBot[]> {
  if (!on || !read.on) return { s: 'loading' };
  const { rows, targets, unaddressed, ids, lists } = read;
  if (!rows.data) return rows.isError ? { s: 'no', why: { w: 'unreachable' } } : { s: 'loading' };
  const answered = lists.filter((l) => l.data !== undefined);
  if (lists.some((l, i) => l.data === undefined && !stillSilent(l, ids[i]))) return { s: 'loading' };
  if (targets.length + unaddressed > 0 && answered.length === 0) return { s: 'no', why: { w: 'unreachable' } };
  const out = new Map<string, DashboardBot>();
  for (const l of answered) {
    const needy = new Map(l.data!.items.filter(botNeedsYou).map((b) => [`${String(b.realm)}~${String(b.id)}`, asksOf(b)] as const));
    for (const b of l.data!.bots) {
      const key = botKeyOf(l.data!.computerId ?? '', b.realm, b.id);
      const asks = needy.get(`${b.realm}~${b.id}`);
      out.set(key, { key, name: b.name, waits: needy.has(`${b.realm}~${b.id}`), ...(asks ? { asks } : {}) });
    }
  }
  const whole = !rows.isError && rows.data.complete && unaddressed === 0 && answered.length === targets.length && lists.every((l) => !l.isError && l.data?.hasMore !== true);
  return { s: 'ok', v: [...out.values()], at: Math.min(...answered.map((l) => l.dataUpdatedAt), Date.now()), ...(whole ? {} : { part: true as const }) };
}

/** Stable key shared by the Bots page and Board tiles. */
export const botKeyOf = (computerId: string, realm: string, botId: string): string => `${computerId}~${realm}~${botId}`;
/** Accept global scope or a realm id. */
export const botRealmOk = (v: unknown): v is string => typeof v === 'string' && /^(?:global|[0-9a-f]{24})$/.test(v);
/** Keep separators and control characters out of Bot keys. */
export const botIdOk = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 64 && !/[~\s\u0000-\u001f\u007f-\u009f]/.test(v);

export interface ComputerBot {
  readonly id: string;
  readonly realm: string;
  readonly name: string;
  /** The agents this Bot's helpers may work as (the row's `allowed_agents`): empty means any agent. Not there: the row does not
   *  say, or says it in a shape this Hub does not read, so nothing is known about it (never "any", never "none"). */
  readonly allowedAgents?: readonly string[];
}
export interface BotList {
  readonly items: readonly Record<string, unknown>[];
  readonly bots: readonly ComputerBot[];
  readonly suspended: number;
  readonly hasMore: boolean;
  /** The answer carried both counts (its total and its suspended count, whole numbers from 0) and only row objects.
   *  False: `suspended` and `hasMore` may be defaults, so they prove nothing. */
  readonly counted: boolean;
  /** The computer the list was read from (set by computerBotsRead, the per-computer read; absent from a bare parse). */
  readonly computerId?: string;
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const isCount = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** A row's `allowed_agents`: a list of names, read whole or not at all (one entry that is no name makes it unknown). */
function allowedAgentsOf(v: unknown): readonly string[] | undefined {
  return Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim() !== '') ? [...(v as string[])] : undefined;
}

/** Preserve raw row objects but omit ambiguous keys from the picker. */
export function parseBotList(raw: unknown): BotList | null {
  const top = rec(raw);
  const list = top?.items;
  if (!top || !Array.isArray(list)) return null;
  const items: Record<string, unknown>[] = [];
  const rows: ComputerBot[] = [];
  for (const item of list) {
    const r = rec(item);
    if (!r) continue;
    items.push(r);
    if (!botIdOk(r.id) || !botRealmOk(r.realm)) continue;
    const name = typeof r.name === 'string' && r.name.trim() !== '' ? r.name.trim() : r.id;
    const allowedAgents = allowedAgentsOf(r.allowed_agents);
    rows.push({ id: r.id, realm: r.realm, name, ...(allowedAgents ? { allowedAgents } : {}) });
  }
  const seen = new Map<string, number>();
  for (const b of rows) seen.set(b.realm + '~' + b.id, (seen.get(b.realm + '~' + b.id) ?? 0) + 1);
  return { items, bots: rows.filter((b) => seen.get(b.realm + '~' + b.id) === 1), suspended: count(top.suspended_count), hasMore: count(rec(top.meta)?.total) > list.length, counted: isCount(top.suspended_count) && isCount(rec(top.meta)?.total) && items.length === list.length };
}

/** Return picker entries or null for an unreadable answer. */
export const parseComputerBots = (raw: unknown): ComputerBot[] | null => {
  const l = parseBotList(raw);
  return l ? [...l.bots] : null;
};

const botTargets = new Map<string, Target>();
/** Remembers the address of a computer whose Bots are read (the read's target, by computer id). */
export function noteBotTarget(t: Target): void {
  const was = botTargets.get(t.container.id);
  if (!was || was.project.id !== t.project.id || was.container.server_name !== t.container.server_name) botTargets.set(t.container.id, t);
}
/** Resolve the address recorded for this list before constructing its query. */
const botTargetOf = (computerId: string): Target => botTargets.get(computerId) ?? { project: { id: '' }, container: { id: computerId } };

/** The Bot reads' poll while their last answer, read without an error, shows a Bot waiting for a person (paceWhile): a
 *  decision made elsewhere (another tab or device) shows within this, not a whole poll later. 30 s and 15 s otherwise. The
 *  reads run only while the page is visible (enabled: visible) and signed in, except the Bot alert's (AWAY_POLL_MS). */
export const WAITING_POLL_MS = 10_000;
/** A hidden page's poll of a computer's Bot list, only for the Bot alert (useBotWaits away): about once a minute, and not at
 *  all while the computer has no Bot. Browsers let a page that has been hidden for some minutes run its timers only once a
 *  minute, at fixed moments; the poll is counted from the last answer, so a full minute would miss every second one. */
export const AWAY_POLL_MS = 57_000;
/** A listed Bot waits for a decision here: its own (a readable gate) or one of its tasks' (not served elsewhere). */
const rowWaits = (b: Record<string, unknown>): boolean =>
  (gateReadable(b) && evidenceOf(b, 0).waiting) || (!botServedElsewhere(b) && (botTasksWaiting(b) ?? 0) > 0);
/** A computer's list shows a Bot waiting for a person here. */
function listWaits(d: unknown): boolean {
  const items = (d as BotList | null)?.items;
  return Array.isArray(items) && items.some(rowWaits);
}
/** A computer's list shows this very Bot waiting for a person. */
function listShowsWaiting(d: unknown, realm: string, id: string): boolean {
  const items = (d as BotList | null)?.items;
  return Array.isArray(items) && items.some((b) => b.id === id && b.realm === realm && rowWaits(b));
}
export const computerBotsRead = {
  route: botsListRoute,
  input: (computerId: string) => ({ query: { limit: 100 }, target: botTargetOf(computerId) }),
  select: (raw: unknown, computerId: string): BotList => {
    const l = parseBotList(raw);
    if (!l) throw new Error('bots: not a list');
    return { ...l, computerId };
  },
  staleTime: 15_000,
  refetchMs: 15_000,
  waitAfterRefusal: true as const,
  restsWhenFailing: true as const,
  keepFailed: true as const,
  paceWhile: { ms: WAITING_POLL_MS, when: (d: unknown) => listWaits(d) },
  whileAway: { ms: AWAY_POLL_MS, when: (d: unknown) => ((d as BotList | null)?.items.length ?? 0) > 0 },
};
/** One computer's Bots of every realm this login serves, whichever realm is chosen: for what waits elsewhere (shell/waitingChats.ts). */
export const everyRealmBotsRead = {
  route: botsListRoute,
  input: (target: Target) => ({ query: { limit: 100 }, realm: 'all', target }),
  select: (raw: unknown): BotList => {
    const l = parseBotList(raw);
    if (!l) throw new Error('bots: not a list');
    return l;
  },
  waitAfterRefusal: true as const,
};
/** One Bot's approval state, read on its own (useBotsAwaitingDecision's watched Bots the lists do not show). */
interface BotGate { readonly waiting: boolean; readonly gate: string }
/** A Bot's pending_gate (a row of GET /bots, or GET /bots/:id) as the wire contract has it: present, and null (none waits)
 *  or a gate with its id (a non-empty string) and its generation (a whole number from 0). Anything else is unreadable: what
 *  waits on that Bot is unknown, never "nothing". */
function gateReadable(bot: Record<string, unknown>): boolean {
  if (!('pending_gate' in bot)) return false;
  const g = bot.pending_gate;
  if (g === null) return true;
  const r = rec(g);
  return !!r && typeof r.gate_id === 'string' && r.gate_id !== '' && typeof r.generation === 'number' && Number.isInteger(r.generation) && r.generation >= 0;
}
/** What one answer says of a Bot (a readable one, gateReadable), at the time it was read. */
interface Evidence { readonly waiting: boolean; readonly gate: string; readonly at: number }
const evidenceOf = (bot: Record<string, unknown>, at: number): Evidence => {
  const waiting = botWaiting(bot) && !botServedElsewhere(bot);
  return { waiting, gate: waiting ? botGateIdOf(bot) : '', at };
};
const botGateRead = {
  route: botGetRoute,
  input: (key: string) => {
    const [computer = '', realm = '', id = ''] = key.split('~');
    return { params: { id }, realm, target: botTargetOf(computer) };
  },
  // Only an answer about the Bot asked for (its id and realm) with a readable gate replaces the last one: anything else is
  // unreadable (a failed read, which keeps its last answer), never "not waiting" and never another Bot's gate.
  select: (raw: unknown, key: string): BotGate => {
    const b = rec(raw);
    const [, realm = '', id = ''] = key.split('~');
    if (!b || b.id !== id || b.realm !== realm) throw new Error('bots: not the Bot asked for');
    if (!gateReadable(b)) throw new Error('bots: unreadable gate');
    const e = evidenceOf(b, 0);
    return { waiting: e.waiting, gate: e.gate };
  },
  staleTime: 15_000,
  refetchMs: 30_000,
  waitAfterRefusal: true as const,
  keepFailed: true as const,
  paceWhile: { ms: WAITING_POLL_MS, when: (d: unknown) => (d as BotGate | null)?.waiting === true },
};
/** One Bot by its key, for its name alone (useBotNamed): a Bot another page names, which its computer's list did not. */
interface BotCard { readonly name: string; readonly uid: string }
const cardOf = (b: Record<string, unknown>): BotCard => ({
  name: typeof b.name === 'string' && b.name.trim() !== '' ? b.name.trim() : botServedElsewhere(b) ? '' : String(b.id),
  uid: typeof b.uid === 'string' ? b.uid : '',
});
const botCardRead = {
  route: botGetRoute,
  input: botGateRead.input,
  select: (raw: unknown, key: string): BotCard => {
    const b = rec(raw);
    const [, realm = '', id = ''] = key.split('~');
    if (!b || b.id !== id || b.realm !== realm) throw new Error('bots: not the Bot asked for');
    return cardOf(b);
  },
  staleTime: 60_000,
  waitAfterRefusal: true as const,
  keepFailed: true as const,
};
const botsSource = coreSource('bots', { reads: { computerBots: computerBotsRead, botGate: botGateRead, botCard: botCardRead } });

/** What is known of a Bot another page names: `name` is '' when another agent program serves it (its name is not told
 *  here). `gone`: it was deleted (one made again under its id is another Bot). `unsure`: a Bot is there under its id, and that it is
 *  this one can't be told (its answer has no uid). `unread`: nothing can be said now. */
export type BotNamed = { readonly k: 'reading' | 'gone' | 'unsure' | 'unread' } | { readonly k: 'found'; readonly name: string };

/** One Bot of a computer: its realm, its id and which instance of it (its uid). Found only when all three are that Bot's, as
 *  the chat list names one. From the computer's list, which the side bar's badge reads already, so it is mostly known at once;
 *  the Bot itself is asked when that list does not name it, or could not be read again (its old rows prove nothing then).
 *  Polls nothing. Without a Bot (or a uid) or a computer: 'reading', and nothing is asked. */
export function useBotNamed(target: Target | null, bot: { readonly realm: string; readonly id: string; readonly uid: string } | null): BotNamed {
  if (target) noteBotTarget(target);
  const computer = target?.container.id ?? '';
  const on = target !== null && bot !== null && bot.uid !== '' && botIdOk(bot.id) && botRealmOk(bot.realm);
  const key = on ? botKeyOf(computer, bot.realm, bot.id) : '';
  const list = botsSource.useQuery<BotList, string>('computerBots', computer, { enabled: on, refetchInterval: false });
  const row = on && !list.isError ? list.data?.items.find((b) => b.id === bot.id && b.realm === bot.realm) : undefined;
  const ask = on && !row && (list.isError || list.data !== undefined);
  const one = botsSource.useQuery<BotCard, string>('botCard', key, { enabled: ask, refetchInterval: false });
  const card = row ? cardOf(row) : ask && !one.isError ? one.data : undefined;
  const k = card ? (card.uid === '' ? 'unsure' : card.uid === bot?.uid ? 'found' : 'gone') : ask && one.isError ? (one.error.kind === 'not_found' ? 'gone' : 'unread') : 'reading';
  const name = card?.name ?? '';
  // What was known of this very Bot stands while it is asked again (its list failed a moment ago): the words do not go and come.
  const last = useRef<{ key: string; uid: string; is: BotNamed } | null>(null);
  const is = useMemo<BotNamed>(() => (k === 'found' ? { k, name } : { k }), [k, name]);
  const kept = last.current;
  if (k !== 'reading') last.current = { key, uid: bot?.uid ?? '', is };
  return k === 'reading' && on && kept?.key === key && kept.uid === bot.uid ? kept.is : is;
}

/** Observe one computer for the Board picker and expose an explicit retry. */
export function useComputerBots(target: Target | null): { bots: ComputerBot[] | undefined; failed: boolean; retry: () => void } {
  if (target) noteBotTarget(target);
  const q = botsSource.useQuery<BotList, string>('computerBots', target?.container.id ?? '', { enabled: target !== null });
  const { refetch } = q;
  const retry = useCallback(() => void refetch(), [refetch]);
  const bots = useMemo(() => (q.isError || !q.data ? undefined : [...q.data.bots]), [q.isError, q.data]);
  return { bots, failed: q.isError, retry };
}

/** How old an answer may be and still say what works now. */
const WORK_FRESH_MS = 60_000;
/** How long a question waits for its lists before it says that it can't tell: most answers come sooner, so no line comes and goes. */
const WORK_WAIT_MS = 1_000;

/** The names of the work in recent successful lists from this account, realm and computer. Sends no reads (useWorkAtRestart does).
 *  `chatName`: what the chat list calls a chat, which often has no name of its own; a working one is never left out for that. */
export function workAtRestart(id: string, chatName: (name: string, firstMessage: string) => string): string[] {
  const here = prefix(snapshot());
  const bots = sourceReads('bots', 'computerBots');
  const chats = sourceReads('ai', ['chats.sessions', 'chats.sessionsHere']);
  const names = new Map<string, string>();
  for (const { queryKey: k, state } of queryClient.getQueryCache().getAll()) {
    if (!here.every((part, i) => k[i] === part) || keyComputer(k)?.[1] !== id || state.status !== 'success' || state.isInvalidated || Date.now() - state.dataUpdatedAt > WORK_FRESH_MS) continue;
    const data = rec(state.data);
    const rows = bots(k) ? data?.items : chats(k) ? data?.sessions : undefined;
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const r = rec(row);
      if (!r || typeof r.id !== 'string' || typeof r.realm !== 'string') continue;
      const own = typeof r.name === 'string' ? r.name.trim() : '';
      const name = bots(k) ? own : chatName(own, typeof r.firstMessage === 'string' ? r.firstMessage : '');
      if (!name) continue;
      const working = bots(k) ? r.turn_running === true && !botServedElsewhere(r) && !botWaiting(r)
        : r.state === 'running' && r.agent !== 'bot' && !r.origin && !r.pendingGate;
      if (working) names.set(JSON.stringify([bots(k), r.realm, r.id]), name);
    }
  }
  return [...names.values()];
}

/** What works on a computer while its restart is asked about: both lists are read when the question opens, and again while it stays
 *  open. `unknown`: a list could not be read, or takes long, so no names doesn't mean that nothing works. An agent without such a
 *  list at all (404) has nothing of that kind. */
export function useWorkAtRestart(id: string, chatName: (name: string, firstMessage: string) => string): { names: string[]; unknown: boolean } {
  const shown = useRealms().selected;
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  useAgentBackoffRev();
  const target = botTargetOf(id);
  const on = target.project.id !== '' && !agentHeld(target);
  const place = chatPlace(target, shown);
  const { realm, here } = chatListRealm(place, shown);
  const bots = botsSource.useQuery<BotList, string>('computerBots', id, { enabled: on });
  const chats = listSource.useQuery<ChatSessionPage, ChatListIn>(here ? 'chats.sessionsHere' : 'chats.sessions', { target, realm, page: 1 }, { enabled: on, refetchInterval: 20_000 });
  const pinned = on && !here && shown === 'all' && chats.error?.code === 'realm_scope_unsupported';
  useEffect(() => { if (pinned) markPinned(place); }, [pinned, place]);
  // A list that failed before the question opened says nothing about now, and does not read itself again (keepFailed).
  const [opened] = useState(() => Date.now());
  const before = on && bots.isError && bots.errorUpdatedAt < opened;
  const { refetch } = bots;
  useEffect(() => { if (before) void refetch(); }, [before, refetch]);
  const botsNone = !before && bots.error?.kind === 'not_found';
  const chatsNone = chats.error?.kind === 'not_found';
  const fresh = (at: number): boolean => Date.now() - at <= WORK_FRESH_MS;
  const failed = !on || (bots.isError && !before && !botsNone) || (chats.isError && !chatsNone && !pinned);
  const told = !failed && (botsNone || (bots.isSuccess && fresh(bots.dataUpdatedAt))) && (chatsNone || (chats.isSuccess && fresh(chats.dataUpdatedAt)));
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (told) return undefined;
    const timer = setTimeout(() => setLate(true), WORK_WAIT_MS);
    return () => clearTimeout(timer);
  }, [told, id]);
  return { names: workAtRestart(id, chatName), unknown: failed || (!told && late) };
}

/** Only ask for capabilities where a list actually carries a report. */
export function useReportComputers(ids: readonly string[], lists: readonly { data?: BotList; isError: boolean }[]): Set<string> {
  const wanted = ids.filter((_, i) => !lists[i]?.isError && lists[i]?.data?.items.some((b) => !!botReportOf(b)));
  return useCapableComputers(wanted.map(botTargetOf), 'bot_unseen_report');
}
