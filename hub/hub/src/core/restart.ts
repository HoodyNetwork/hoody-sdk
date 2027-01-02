// restart.ts: one computer restarted (or started) because its programs are too old for something the person wants, followed until
// it answers again. A computer takes its server's programs when it starts, so this is all most of them need.
//
// Contract, in plain words:
//   - The change is core's one lifecycle change (power.ts) and nothing else: its lock, its idempotency key and its refusals
//     count here. It is sent as the Computers page, so an answer that got lost can be checked and dismissed there.
//   - Nothing is sent without `begin`, which only a person's press calls. `follow` sends nothing: it watches a restart that
//     somebody else started (another page, another tab).
//   - The journey is kept here, by account and computer, never in a component: while the computer is down the page that asked
//     may be replaced by "atlas is stopped" and back.
//   - The agent's own GET /version says what it can do now. `needs` is the capability the person's place waits for. Without one
//     the server names the update still waiting after a silence. After a send the place reads again for itself.
//   - An answer proves a restart only after the computer was away, or after the server said the restart is done and either names a
//     later start of the computer or a minute of answers passed. Until then "too old" may still be the old agent talking.
//   - `old` is said only for a restart that is proven. It never offers another one.
//   - Another browser, or another person, can restart the computer too, and nothing tells this page. A place that names what it waits
//     for therefore looks again by itself (`offerRestart`): when the page comes to the front, and at a calm pace while it is in view.
//     The person's press looks once more before anything is sent. An agent that can do it by now is not restarted again.
//   - An agent that is down at the press may be coming up from somebody else's restart, and a second one would cut its programs
//     again. Wait for the agent, then send only if the original place is still open and a fresh answer still calls for it.
//   - The proxy can hold a request to a starting agent for seconds. A look taking longer than LOOK_WAIT_MS counts as down too.
//   - A press can wait for the lock between this browser's tabs (a tab that hangs holds it). Not sent within RESTART_FIRST_MS, or its
//     place closed meanwhile: it is withdrawn, so it can't go out once nobody expects it any more.
//   - A new version that only an earlier visit knows of (newVersion.ts `kept`) restarts nothing by itself: a press to update first waits for the
//     computer's own answer, REMEMBERED_WAIT_MS at most. Nothing newer: nothing is sent. No answer: it says so, and the person decides.
//     One that waited longer than LOOK_WAIT_MS for it looks at the start time before it leaves: restarted since the press, nothing is
//     sent, and it is followed as a restart from elsewhere (`restarted`).
//   - "Another operation on this computer is running" (409) is no "nothing changed": it is watched too.
//   - Only started_at_exact makes started_at a start time. It does not prove that the agent is back or what it can do.
import { computerReadRoute } from './agent-signin';
import { exactStart, forgetVersion, knownVersion, recheckVersion, versionComing, versionPrograms, versionRemembered } from './newVersion';
import { api, type HubError } from './api';
import { heldChanges, sendingChanges, subscribeChanges, type Leave } from './changes';
import { computerStanding, type ComputerStanding } from './computer';
import { alive, capture, type Ctx, type Target } from './ctx';
import { edgeNoAnswer, edgeSays } from './edgeCodes';
import { hostEnv } from './host-env';
import { versionRoute } from './kit-io';
import { computerLifecycle, lifecycleLock } from './power';
import { invalidateAfterChange } from './query';
import { onAuthPurge } from './realm';
import { routingOf } from './routing';
import { awaitComputers, refreshComputerLists } from './server-refresh';
import { computerStatsRoute } from './sharedReads';
import { isRecord } from './shape';
import { startingPoll } from './starting-poll';
import { can as allowed } from './token';

/** Each computer that a place calls too old is looked at so often while the page is in view. */
export const RESTART_LOOK_MS = 60_000;
/** Looks at all computers together, in turn, are never closer than this. */
const LOOK_GAP_MS = 10_000;
/** So many computers are looked at right away, when they come and when the page comes to the front; the others wait for their turn. */
const LOOK_NOW = 5;
/** Coming to the front looks again, but not at a computer whose last look is less than this ago. */
const LOOK_FRESH_MS = 5_000;
/** The person's press, and the next computer in turn, wait no longer than this for a look. */
const LOOK_WAIT_MS = 4_000;
/** A press that only a remembered version speaks for waits so long for the computer's own word. */
export const REMEMBERED_WAIT_MS = 10_000;
export const RESTART_ASK_MS = 3_000;
/** By the clock, from the send: after that the page says what it knows and stops asking, also while an ask, or the press's own call,
 *  has no answer yet. So many asks fit in when each is answered at once. */
export const RESTART_ASKS = 100;
export const RESTART_ENDS_MS = RESTART_ASKS * RESTART_ASK_MS;
/** By the clock, from the send: no longer is what opens a program of the computer off. Somebody whose agent does not come up needs the
 *  terminal most then. */
export const RESTART_OFF_MS = 60_000;
/** So many answers in a row, with no silence before them, stand for a restart too short to be seen: about a minute. */
export const RESTART_STEADY = 20;
/** So many asks in a row that were answered in the computer's place ("it does not answer") are a computer that is down. An ask with
 *  no answer at all can be the person's own connection: it proves nothing, however often it happens. */
export const RESTART_DOWN = 2;
/** So many old answers after the silence: an agent that has just come up may not name everything at once. */
export const RESTART_OLD = 3;
/** So long a press that found the agent down waits for it, and so long one waits for the lock between the tabs. By the clock, not by
 *  asks: each ask can be held for seconds too. */
export const RESTART_FIRST_MS = 2 * 60_000;
/** A change that core has held for longer than this is no restart that is going on: nobody saw it end. */
export const RESTART_HELD_MS = 5 * 60_000;
/** The API's word that something else is being done with this computer right now. It does not say what. */
const IN_PROGRESS = 'COMPUTER_OPERATION_IN_PROGRESS';

export type RestartOp = 'start' | 'restart';
export type RestartView =
  | { readonly at: 'idle' }
  /** `elsewhere`: somebody else started it, or it was sent before this page was loaded. `restarted`: that restart is over already, and
   *  this press sent none. */
  | { readonly at: 'working'; readonly op: RestartOp; readonly doing: 'looking' | 'waiting' | 'busy' | 'restarting' | 'starting' | 'checking'; readonly elsewhere: boolean; readonly restarted?: true }
  /** It is back and can do it (or the place has to see for itself). `n` counts the times. `op`: what brought it back. `current`: this
   *  press only waited for it, and it needs no restart any more. */
  | { readonly at: 'ready'; readonly op: RestartOp; readonly n: number; readonly current?: true; readonly restarted?: true }
  /** The press waited in vain: nothing went out. */
  /** `other`: the server took none because something else was being done with the computer, and nobody knows what became of that. */
  | { readonly at: 'notSent'; readonly other?: true }
  /** Restarted, and still too old. */
  | { readonly at: 'old' }
  /** No answer for long, or no proof that it restarted. */
  | { readonly at: 'slow' }
  /** The change was refused: nothing happened. */
  | { readonly at: 'refused'; readonly error: HubError | undefined };

const IDLE: RestartView = Object.freeze({ at: 'idle' });
/** Not `resume`: a paused computer goes on with the programs it had. */
const UP: readonly unknown[] = ['start', 'restart'];
/** The Computers page's sender: the only page that can dismiss a restart whose answer was lost. */
const lifecycle = computerLifecycle.forPage('computers');

interface Start { readonly at: number; readonly known: boolean }

interface Job {
  view: RestartView;
  readonly target: Target;
  readonly ctx: Ctx;
  /** Not this page's press (RestartView `elsewhere`): kept over a "Check again". */
  elsewhere: boolean;
  needs: string | null;
  op: RestartOp;
  /** When it was pressed (or, for one sent elsewhere, when this page began to follow it). */
  pressedAt: number;
  /** When it left from here; null while it still waits for the lock between the tabs. */
  sentAt: number | null;
  /** Only taken to have been away (cameBack): nobody saw it, so its answer proves no restart. */
  assumed?: boolean;
  /** Pressed to bring a new version: it has no purpose once none waits. */
  update: boolean;
  /** The server said that it is done. */
  done: boolean;
  /** The computer was down and then answered again: that proves it as well. */
  again: boolean;
  /** The start known when it was sent, by the server's clock; without one (`known` false), that moment. Null: this server names no
   *  exact start. */
  before: Start | null;
  /** The computer gave no answer since. */
  away: boolean;
  /** What opens its programs: 'off' while it is down, 'silent' once that has lasted RESTART_OFF_MS (they can be tried), 'on' when it
   *  answers again. */
  programs: 'off' | 'silent' | 'on';
  /** Asks in a row that said it is down (RESTART_DOWN). */
  silent: number;
  steady: number;
  /** It is back; only the lists are still being read. */
  ended: boolean;
  /** The lists called it a start since it is followed. */
  listed: boolean;
  /** When it last held back for the person (holdsBack; 0: never). */
  heldAt: number;
  /** The press sent nothing, because the agent was down or busy: it is waited for, and nobody knows of a restart. */
  unsent: boolean;
  /** Takes back what a press that has not left yet listens to. */
  release?: () => void;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** Ends the waiting of a press that nothing was sent for (RESTART_FIRST_MS), also while an ask still hangs. */
  giveUp: ReturnType<typeof setTimeout> | undefined;
  /** RESTART_OFF_MS and RESTART_ENDS_MS, both from the send. */
  clocks: ReturnType<typeof setTimeout>[];
}

const OLD: RestartView = Object.freeze({ at: 'old' });
/** For so long a proven restart speaks for every place of that computer: what is still too old then is the server. */
export const RESTART_COUNTS_MS = 10 * 60_000;
/** A page has so long to take a computer over that is back. */
const TAKE_MS = 20_000;
/** The computer lists are read before the page opens, so that no list on the screen still says "stopped"; not longer than this. */
const LISTS_MS = 4_000;
/** So long after a computer is back the reads that found nobody there are sent again. */
const LATE_MS = [2_000, 5_000, 10_000, 20_000] as const;
const late = new Set<ReturnType<typeof setTimeout>>();

const jobs = new Map<string, Job>();
/** When a restart of each computer was last proven. */
const proven = new Map<string, number>();
/** When a press waited for each computer in vain (`unsent`): the next press sends. */
const waited = new Map<string, number>();
/** When a computer that has no server to ask its agent on was last seen to run again. */
const came = new Map<string, number>();
/** Starts sent elsewhere, by computer: since when this page has followed each, and when it last began to. */
const longStarts = new Map<string, { since: number; last: number }>();
/** Longer than from one following of the same start to the next: after that it is another start. */
const SAME_START_MS = 2 * RESTART_COUNTS_MS;
/** So long one that held back for the person has to ask, once they are done: enough for one that runs by then to count as back. */
const HELD_MS = 100_000;
const listeners = new Set<() => void>();
let readyCount = 0;
/** Whether the person is in the middle of something that a page changing by itself would take away. The shell knows it. */
let personBusy = (): boolean => false;

/** A computer that places call too old right now. */
interface Offer {
  readonly target: Target;
  /** What each of its places waits for. */
  readonly places: Map<symbol, string>;
  /** When it was last looked at (0: not yet). */
  at: number;
}
/** By account and computer. */
const offers = new Map<string, Offer>();
let lookTimer: ReturnType<typeof setTimeout> | undefined;
let offFront: (() => void) | undefined;
/** One look after the other. */
let turn: Promise<void> = Promise.resolve();

const keyOf = (id: string): string => JSON.stringify([capture().account ?? null, id]);
/** The same account is shown. Another realm of it changes nothing: the computer restarts all the same (another account: onAuthPurge). */
const ours = (j: Job): boolean => (capture().account ?? null) === (j.ctx.account ?? null);
const tell = (): void => { for (const l of listeners) l(); };
const show = (j: Job, view: RestartView): void => { j.view = view; tell(); };
function stop(j: Job | undefined): void {
  if (!j) return;
  j.release?.();
  delete j.release;
  clearTimeout(j.timer);
  clearTimeout(j.giveUp);
  j.clocks.forEach(clearTimeout);
}

/** Forgets every journey (another account, tests). Nothing is sent and no held change is freed. */
export function resetRestarts(): void {
  for (const j of jobs.values()) stop(j);
  jobs.clear();
  proven.clear();
  waited.clear();
  came.clear();
  longStarts.clear();
  endedAt.clear();
  late.forEach(clearTimeout);
  late.clear();
  offers.clear();
  stopLooking();
  tell();
}
onAuthPurge(resetRestarts);

/** The shell says how to tell that the person is busy (shell/personBusy.ts). Returns the way to take it back. */
export function restartsWaitWhile(busy: () => boolean): () => void {
  personBusy = busy;
  return () => { if (personBusy === busy) personBusy = () => false; };
}
/** A page that only waits for somebody else's start asks nothing in a hidden tab, under an open dialog or over typed text: it would
 *  change under the person. It asks on once they are done, and its time does not run out before that (make). */
const holdsBack = (j: Job): boolean => {
  const held = j.elsewhere && j.op === 'start' && (!inView() || personBusy());
  if (held) j.heldAt = Date.now();
  return held;
};

/** Also tells of a change held by core (another tab's restart). */
export function subscribeRestart(l: () => void): () => void {
  listeners.add(l);
  const off = subscribeChanges(l);
  return () => { listeners.delete(l); off(); };
}

export function restartView(id: string): RestartView {
  const key = keyOf(id);
  const at = proven.get(key);
  return jobs.get(key)?.view ?? (at !== undefined && Date.now() - at < RESTART_COUNTS_MS ? OLD : IDLE);
}

/** The start or restart pressed here for which this computer is down right now: nothing on it opens. Null: a press can go through. */
export function restartOff(id: string): RestartOp | null {
  const j = jobs.get(keyOf(id));
  return j?.view.at === 'working' && !j.view.elsewhere && j.programs === 'off' ? j.view.op : null;
}

/** Pressed here, and the computer has been silent for so long that its programs can be tried again: while it goes on, and once it is
 *  'slow' for that reason (not because no restart was to be seen). */
export function restartSilent(id: string): boolean {
  const j = jobs.get(keyOf(id));
  return !!j && !j.elsewhere && j.programs === 'silent' && (j.view.at === 'working' || j.view.at === 'slow');
}

/** When the start or restart that goes on was pressed here; "Check again" keeps it. Null: nothing goes on, or it was sent elsewhere and
 *  nobody here knows since when. */
export function restartPressedAt(id: string): number | null {
  const j = jobs.get(keyOf(id));
  return j?.view.at === 'working' && !j.elsewhere ? j.pressedAt : null;
}

/** When it went out to the server; null while nothing was sent, and for one sent elsewhere. */
export function restartSentAt(id: string): number | null {
  const j = jobs.get(keyOf(id));
  return j?.view.at === 'working' && !j.elsewhere ? j.sentAt : null;
}

/** It is proven that the computer is on again (the server said so, or it was down and answered): from then on, until its agent can do
 *  what it should, its programs are starting. Also of one that then took too long. */
export function restartServed(id: string): boolean {
  const j = jobs.get(keyOf(id));
  return !!j && ['working', 'slow', 'ready'].includes(j.view.at) && !j.unsent && (j.done || j.again || (j.ended && j.sentAt !== null));
}

/** Whether what goes on, or how it ended, is a start and not a restart. */
export function restartStarts(id: string): boolean {
  return jobs.get(keyOf(id))?.op === 'start';
}

/** Whether a restart of this computer was proven after that moment: what was said before it (a launch that failed) is past then. */
export function restartedSince(id: string, at: number): boolean {
  const proof = proven.get(keyOf(id));
  return proof !== undefined && proof > at;
}

/** For so long after a computer is back some of its programs may not answer yet. */
const FRESH_MS = 60_000;
/** Whether this computer is starting, or was a moment ago: a program that does not answer is then still coming up, not broken. */
export function justStarted(id: string): boolean {
  const at = restartView(id).at;
  const since = Date.now() - FRESH_MS;
  return at === 'working' || at === 'ready' || restartedSince(id, since) || (came.get(keyOf(id)) ?? 0) > since;
}

/** The start or restart that a change of core's is about, when it is one of this computer. */
function opOf(h: { readonly identity: unknown }, id: string): RestartOp | null {
  const x = h.identity as { computer?: unknown; op?: unknown } | null;
  return x?.computer === id && UP.includes(x.op) ? (x.op === 'restart' ? 'restart' : 'start') : null;
}

/** A start or restart of this computer that is on its way or may have gone through, whoever sent it (another page, another tab). */
export function restartHeld(id: string): RestartOp | null {
  for (const h of [...sendingChanges(lifecycleLock.lock), ...heldChanges(lifecycleLock.lock)]) {
    const op = opOf(h, id);
    if (op) return op;
  }
  return null;
}

/** Only its lost answer is left of it: nothing is on its way, and what core holds is older than any restart takes. */
function longHeld(id: string): boolean {
  if (sendingChanges(lifecycleLock.lock).some((h) => opOf(h, id))) return false;
  const held = heldChanges(lifecycleLock.lock).filter((h) => opOf(h, id));
  return held.length > 0 && held.every((h) => Date.now() - h.at > RESTART_HELD_MS);
}

/** Where the agent is asked: on the server that the newest list names (a stopped computer may get one only when it starts), and
 *  without such a list on the one that came with the press. Null: no server is known, and a request to it would never be sent. */
function addressed({ project, container }: Target): Target | null {
  const server_name = routingOf(container.id) ?? container.server_name;
  return server_name ? { project, container: { id: container.id, server_name } } : null;
}

/** Whether the agent answers and what it says. 'down': something in front of it says that it does not answer. 'fails': an error of a
 *  server, which can be the agent's own. It counts as down while a restart is watched, but it holds no press back: a restart may be
 *  what mends it. null: nothing is known (no answer at all, no server to ask it on, or an access setting in between). An agent without
 *  a list of what it can do is an old one. */
async function canDo(j: Pick<Job, 'target' | 'needs'>): Promise<boolean | 'down' | 'fails' | null> {
  const target = addressed(j.target);
  if (!target) return null;
  try {
    const v = await api(versionRoute, { target });
    if (!isRecord(v) || (v.capabilities !== undefined && !Array.isArray(v.capabilities))) return null;
    if (j.needs === null) return true;
    const caps = Array.isArray(v.capabilities) ? v.capabilities.slice(0, 512) : [];
    return caps.some((c) => isRecord(c) && c.name === j.needs && c.supported === true && c.available === true);
  } catch (e) {
    const { status, code } = (e ?? {}) as Partial<HubError>;
    // The agent itself has no such route. A 404 of the proxy in front of it is no answer.
    if (status === 404 && edgeSays(code) === null) return j.needs === null;
    if (edgeNoAnswer(code) || status === 502 || status === 503 || status === 504) return 'down';
    return status !== undefined && status >= 500 ? 'fails' : null;
  }
}

/** A restart that is proven frees its own held change: nobody has to check it on the Computers page any more. */
async function settle(j: Job): Promise<void> {
  const vars = { id: j.target.container.id, op: j.op };
  const hold = await lifecycle.holdOf(vars);
  if (hold !== undefined) await lifecycle.complete(vars, hold);
}

/** A restart can bring new programs, so what this computer's programs say is read again: on the screen now, elsewhere when it is opened. */
function readAgain(j: Job): void {
  const { id } = j.target.container;
  void invalidateAfterChange(({ queryKey: k }) => k[0] === 'hub' && k[1] === j.ctx.account && JSON.stringify(k).includes(id));
}

/** The agent answers before some of the other programs do. A read of this computer that found nobody there is sent again by itself for
 *  a while, so that no page keeps saying it could not be loaded; what fails for another reason, or still fails then, stays as it is. */
function readLate(j: Job): void {
  readAgain(j);
  const { id } = j.target.container;
  for (const ms of LATE_MS) {
    const timer = setTimeout(() => {
      late.delete(timer);
      if (!ours(j)) return;
      void invalidateAfterChange(({ queryKey: k, state }) => {
        if (state.status !== 'error' || k[0] !== 'hub' || k[1] !== j.ctx.account || !JSON.stringify(k).includes(id)) return false;
        const { status, code } = (state.error ?? {}) as Partial<HubError>;
        return edgeNoAnswer(code) || status === 502 || status === 503 || status === 504;
      }).catch(() => undefined);
    }, ms);
    late.add(timer);
  }
}

async function back(j: Job, view: RestartView): Promise<void> {
  j.ended = true;
  j.programs = 'on';
  tell();
  // An agent this page only waits for proves a restart by what it can do; being down for a while proves none.
  if (!j.unsent || j.needs !== null) proven.set(keyOf(j.target.container.id), Date.now());
  if (!j.unsent) void settle(j).catch(() => undefined);
  const lists = refreshComputerLists(j.ctx.account ?? null, Date.now() + 1).catch(() => undefined);
  await Promise.race([lists, new Promise((done) => { j.timer = setTimeout(done, LISTS_MS); })]);
  if (jobs.get(keyOf(j.target.container.id)) !== j) return;
  clearTimeout(j.timer);
  if (j.needs !== null || view.at !== 'ready' || !view.current) forgetVersion(j.target.container.id);
  readLate(j);
  if (view.at === 'old') { drop(j); return; }
  j.timer = setTimeout(() => { if (jobs.get(keyOf(j.target.container.id)) === j) drop(j); }, TAKE_MS);
  show(j, view);
}

function end(j: Job, view: RestartView): void {
  stop(j);
  if (view.at === 'ready' || view.at === 'old') { void back(j, view); return; }
  show(j, view);
  if (view.at !== 'slow' || jobs.get(keyOf(j.target.container.id)) !== j) return;
  // It may have restarted all the same: what the server says about its version now counts, not what it said before.
  forgetVersion(j.target.container.id);
  // The lists may still hold "starting" from the middle of it: the top bar and the page say what the server says now.
  void refreshComputerLists(j.ctx.account ?? null, Date.now() + 1).catch(() => undefined);
  // Nobody asks any more, so "hasn't come back yet" is not said for ever: after a while the place speaks for itself again. While
  // core still holds the change, that would only begin to watch it once more ("already restarting"): then it stands until the
  // change is dismissed on the Computers page, and Restart is there again at once.
  const { id } = j.target.container;
  const held = restartHeld(id) !== null;
  let left = RESTART_COUNTS_MS / RESTART_ASK_MS;
  const look = (): void => {
    if (j.view.at !== 'slow') return;
    left--;
    if (held ? restartHeld(id) === null : left <= 0) drop(j);
    else j.timer = setTimeout(look, RESTART_ASK_MS);
  };
  j.timer = setTimeout(look, RESTART_ASK_MS);
}

/** The next ask, unless the clock has ended it meanwhile. */
function next(j: Job): void {
  if (j.view.at !== 'working' || jobs.get(keyOf(j.target.container.id)) !== j) return;
  clearTimeout(j.timer);
  j.timer = setTimeout(() => void ask(j), RESTART_ASK_MS);
}

/** How the computer stands by the account's own answer, read now. Null: no answer, which says nothing. */
async function standsNow(id: string): Promise<ComputerStanding | null> {
  try {
    const v = await api(computerReadRoute, { params: { id } });
    return isRecord(v) && isRecord(v.data) ? computerStanding(v.data) : null;
  } catch { return null; }
}
/** Whether it runs: all there is to go by while no server is known to ask its agent on. */
async function runs(id: string): Promise<boolean | null> {
  const standing = await standsNow(id);
  return standing === null ? null : standing === 'running';
}

async function ask(j: Job): Promise<void> {
  const mine = (): boolean => jobs.get(keyOf(j.target.container.id)) === j && j.view.at === 'working' && !j.ended;
  if (!ours(j)) { drop(j); return; }
  if (holdsBack(j)) { next(j); return; }
  await seeStart(j);
  if (!mine()) return;
  if (!ours(j)) { drop(j); return; }
  if (!addressed(j.target)) {
    const up = await runs(j.target.container.id);
    if (!mine()) return;
    if (!ours(j)) { drop(j); return; }
    if (holdsBack(j)) { next(j); return; }
    // A computer that was started here runs only after that. One that is restarted can still be running from before, also after the
    // server took the restart: it counts once it was seen not running, or when a minute has passed. Then the lists speak for it
    // again; what its agent can do stays unknown.
    if (up === false) { j.away = true; j.steady = 0; }
    if (up && (j.away || ++j.steady >= RESTART_STEADY)) await letGo(j, j.away);
    else next(j);
    return;
  }
  const can = await canDo(j);
  if (!mine()) return;
  if (!ours(j)) { drop(j); return; }
  if (holdsBack(j)) { next(j); return; }
  const was = j.view as Extract<RestartView, { at: 'working' }>;
  if (can === 'down' || can === 'fails') {
    j.steady = 0;
    if (++j.silent >= RESTART_DOWN) {
      j.away = true;
      j.assumed = false;
      if (!j.unsent && was.doing !== 'starting') show(j, { ...was, doing: 'starting' });
    }
  } else if (can !== null) {
    j.silent = 0;
    j.steady++;
    if (j.away && !j.assumed && !j.unsent && !j.again) {
      // The server's own answer got lost: what is known of the version can be from before the restart, so it is read again as after that answer.
      if (!j.done) recheckVersion(j.target.container.id);
      j.again = true;
      tell();
    }
    // Nothing may say any longer that it does not answer, however this ends.
    if (j.programs === 'silent') { j.programs = 'on'; tell(); }
    const sure = j.away || (j.done && j.steady >= RESTART_STEADY);
    // A place that named a capability knows it at once: the old agent could never say so.
    if (can && (j.needs !== null || sure)) {
      end(j, { at: 'ready', op: j.op, n: ++readyCount, ...(was.restarted ? { restarted: true } : {}) });
      return;
    }
    // A 409 names no particular operation. Once the agent is steady, let the place judge again.
    if (j.unsent && j.steady >= RESTART_OLD) { recheckVersion(j.target.container.id); readAgain(j); drop(j); return; }
    if (!can && sure && j.steady >= RESTART_OLD) { end(j, OLD); return; }
    // It goes on answering as before: there is no restart to be seen. One that somebody else sent and that nobody holds any more was
    // refused there, or the list was behind: the place speaks for itself again.
    if (!j.away && !j.done && j.steady >= RESTART_STEADY) {
      if (j.elsewhere && restartHeld(j.target.container.id) === null) { recheckVersion(j.target.container.id); readAgain(j); drop(j); } else end(j, { at: 'slow' });
      return;
    }
    // It answers, and not only the old agent's last words: its programs open again, though the restart is not proven yet.
    if (j.programs !== 'on' && (j.away || (j.done && j.steady >= RESTART_OLD))) { j.programs = 'on'; tell(); }
    if (!j.unsent && j.away && was.doing !== 'checking') show(j, { ...was, doing: 'checking' });
  }
  next(j);
}

/** It runs, and nobody can ask its agent: the lists are read first, so that none on the screen still says "starting", then it is over. */
async function letGo(j: Job, sure: boolean): Promise<void> {
  j.ended = true;
  // Seen to come back: its programs may still be starting (justStarted). Its agent was never asked, so nothing is said of that one.
  if (sure) came.set(keyOf(j.target.container.id), Date.now());
  if (!j.unsent) void settle(j).catch(() => undefined);
  const lists = refreshComputerLists(j.ctx.account ?? null, Date.now() + 1).catch(() => undefined);
  await Promise.race([lists, new Promise((done) => { setTimeout(done, LISTS_MS); })]);
  if (jobs.get(keyOf(j.target.container.id)) !== j) return;
  readLate(j);
  drop(j);
}

/** Only the place that pressed owns the wait. A second place can subscribe but cannot extend it. */
interface Place {
  signal?: AbortSignal;
  open?: () => boolean;
  /** Pressed to bring a new version. Any other Restart (of a computer that failed, for one) is never held up by a remembered version. */
  update?: boolean;
}

function here(j: Job, place: Place): boolean {
  if (!alive(j.ctx) || j.ctx.vgen !== capture().vgen || place.signal?.aborted ||
      !allowed(`computers.actions.${j.op}`) || place.open?.() === false) {
    drop(j);
    return false;
  }
  return true;
}

/** Read this answer directly. The last good version can still be on screen after a failed read. */
async function stats(j: Job): Promise<Record<string, unknown> | undefined> {
  const id = j.target.container.id;
  const raw = await api(computerStatsRoute, { params: { id }, ctx: j.ctx }).catch(() => null);
  const row = isRecord(raw) ? raw.data : null;
  if (!isRecord(row) || (row.id !== undefined && row.id !== id)) return undefined;
  return row;
}
/** The start known right now, by the server's clock; without one, this moment. */
const startOf = (id: string): Start => {
  const at = Date.parse(knownVersion(id)?.started ?? '');
  return at ? { at, known: true } : { at: Date.now(), known: false };
};
/** Whether that answer names a later start. Whole seconds: two readings can differ by one. */
const startedAfter = (row: Record<string, unknown>, before: Start): boolean => Date.parse(exactStart(row) ?? '') - before.at > 2_000;
/** A computer can be away for less than the time between two asks. Once the server says that the restart is done, the start time tells
 *  that it was: an answer of its agent after that is the new one's. */
async function seeStart(j: Job): Promise<void> {
  if (!j.done || j.away || j.op !== 'restart' || j.before === null) return;
  const { before } = j;
  const row = await soon(stats(j));
  if (!isRecord(row)) return;
  if (startedAfter(row, before)) { j.away = true; j.steady = 0; }
  // This server names no exact start: only the answers tell. One that named it before the restart can't for a moment, and is asked again.
  else if (!before.known && row.started_at && row.started_at_exact !== true) j.before = null;
}
const updateReady = async (j: Job): Promise<boolean | undefined> => versionPrograms((await stats(j))?.hoody_programs)?.ready;
/** The same for a computer that has not said its version itself. The question before the press may have asked already: that answer
 *  counts. When it says nothing, or takes long, the computer is asked once more. */
async function firstReady(j: Job): Promise<boolean | undefined> {
  const { id } = j.target.container, until = Date.now() + LOOK_WAIT_MS;
  for (let coming = versionComing(id); coming && Date.now() < until; coming = versionComing(id)) {
    await soon(coming, undefined, until - Date.now());
    if (!alive(j.ctx) || jobs.get(keyOf(id)) !== j || j.view.at !== 'working') return undefined;
  }
  return knownVersion(id)?.programs?.ready ?? updateReady(j);
}

/** Nothing went out for this press. The next one goes straight through. */
function endNotSent(j: Job, other = false): void {
  const id = j.target.container.id;
  const key = keyOf(id);
  waited.set(key, Date.now());
  end(j, { at: 'notSent', ...(other ? { other } : {}) });
  // Once the retry no longer goes straight through, ask for confirmation again.
  if (jobs.get(key) !== j) return;
  j.timer = setTimeout(() => drop(j), RESTART_COUNTS_MS);
  // What is only remembered goes with the computer's own answer: until then the person can try again.
  if (!versionRemembered(id)) recheckVersion(id);
  readAgain(j);
}

/** A down agent may be coming up. A 409, on the other hand, is only watched, never resent. */
function waitFirst(j: Job, place?: Place): void {
  const id = j.target.container.id;
  const key = keyOf(id);
  const waiting = () => jobs.get(key) === j && j.view.at === 'working' && !j.ended;
  const notSent = () => {
    if (!waiting() || (place && !here(j, place))) return;
    endNotSent(j, !place);
  };
  j.unsent = true;
  j.programs = 'on';
  j.giveUp = setTimeout(notSent, RESTART_FIRST_MS);
  if (!place) {
    j.elsewhere = true;
    show(j, { at: 'working', op: j.op, doing: 'busy', elsewhere: true });
    next(j);
    return;
  }
  const look = async () => {
    if (!waiting() || !here(j, place)) return;
    const has = await canDo(j);
    if (!waiting() || !here(j, place)) return;
    // Down still, or this look failed (the person's own connection): the next look tells, until `giveUp`.
    if (typeof has !== 'boolean') { j.timer = setTimeout(look, RESTART_ASK_MS); return; }
    const needed = j.needs === null ? await updateReady(j) : !has;
    if (!waiting()) return;
    if (needed === undefined) { notSent(); return; }
    if (needed) { await sendRestart(j, place); return; }
    end(j, { at: 'ready', op: j.op, n: ++readyCount, current: true });
  };
  j.timer = setTimeout(look, RESTART_ASK_MS);
  show(j, { at: 'working', op: j.op, doing: 'waiting', elsewhere: false });
}

function drop(j: Job): void {
  stop(j);
  const key = [...jobs].find(([, x]) => x === j)?.[0];
  if (key !== undefined) jobs.delete(key);
  tell();
}

function make(target: Target, op: RestartOp, needs: string | null, elsewhere: boolean, programs: Job['programs'] = 'off', looking = false): Job {
  const key = keyOf(target.container.id);
  stop(jobs.get(key));
  // A start that this page sent was for a stopped computer. Somebody else's "start" can be a restart that is only beginning: the
  // list says "starting" for both, and the old agent may still answer.
  const j: Job = { view: { at: 'working', op, doing: looking ? 'looking' : op === 'start' ? 'starting' : 'restarting', elsewhere }, target, ctx: capture(), elsewhere, needs, op, pressedAt: Date.now(), sentAt: null, update: false, done: false, again: false, before: startOf(target.container.id), away: op === 'start' && !elsewhere, programs, silent: 0, steady: 0, ended: false, listed: false, heldAt: 0, unsent: false, giveUp: undefined, timer: undefined, clocks: [] };
  jobs.set(key, j);
  tell();
  return j;
}
awaitComputers(() => [...jobs.values()].flatMap((j) => (j.view.at === 'working' ? [[j.ctx.account ?? null, j.target.container.id] as const] : [])));

function startClocks(j: Job): void {
  const key = keyOf(j.target.container.id);
  const goesOn = (): boolean => jobs.get(key) === j && j.view.at === 'working' && !j.ended;
  // While it held back for the person, and for a moment after, its time does not run out: it could not ask.
  const over = (): void => {
    if (!goesOn()) return;
    if (holdsBack(j) || Date.now() - j.heldAt < HELD_MS) j.clocks.push(setTimeout(over, RESTART_ASK_MS));
    else end(j, { at: 'slow' });
  };
  j.clocks.push(
    // One that answers all the time (the restart never reached it) is not called silent.
    setTimeout(() => { if (goesOn() && j.programs === 'off') { j.programs = j.steady > 0 ? 'on' : 'silent'; tell(); } }, RESTART_OFF_MS),
    setTimeout(over, RESTART_ENDS_MS),
  );
}

/** The person's press. One that is on its way already, here or anywhere else, is followed and never sent twice. */
export async function beginRestart(target: Target, op: RestartOp, needs: string | null, place: Place = {}): Promise<void> {
  const id = target.container.id;
  if (restartView(id).at === 'working') return;
  const held = restartHeld(id);
  if (held) { followRestart(target, held, needs); return; }
  const j = make(target, op, needs, false, 'on', op === 'restart');
  j.update = place.update === true && needs === null;
  const leave = () => drop(j);
  place.signal?.addEventListener('abort', leave);
  // A change can appear under the lifecycle lock during either read, and finish before the next poll.
  const off = subscribeChanges(() => {
    const other = restartHeld(id);
    if (other && jobs.get(keyOf(id)) === j) followRestart(target, other, needs);
  });
  j.release = () => { off(); place.signal?.removeEventListener('abort', leave); };
  if (!here(j, place)) return;
  if (op === 'restart') {
    const pressed = Date.now(), unsaid = place.update === true && needs === null && !knownVersion(id)?.programs;
    /** The computer has said itself by now that nothing newer waits there. */
    const upToDate = (): boolean => unsaid && knownVersion(id)?.programs?.ready === false;
    const sendsNone = (): void => { j.unsent = true; end(j, { at: 'ready', op, n: ++readyCount, current: true }); };
    // Somebody may have restarted it since the place said "too old": then there is nothing to stop a second time.
    const can = await soon(canDo(j), j);
    if (jobs.get(keyOf(id)) !== j) return;
    if (upToDate()) { sendsNone(); return; }
    if (!here(j, place)) return;
    if (can === true && needs !== null) { await cameBack(j); return; }
    // Or is restarting it right now. The list of computers does not tell: it can say "running" while the agent still starts.
    const recent = Date.now() - (waited.get(keyOf(id)) ?? -Infinity) < RESTART_COUNTS_MS;
    if ((can === 'down' || can === 'late') && !recent) {
      // One that is coming up is not stopped again. One that failed does not come up by itself: nothing is there to wait for. Its own
      // answer decides, not the list on the screen, which may be older than somebody else's restart.
      const standing = await soon(standsNow(id), j);
      if (jobs.get(keyOf(id)) !== j || !here(j, place)) return;
      if (standing !== 'failed') { waitFirst(j, place); return; }
    }
    if (unsaid && knownVersion(id)?.programs?.ready !== true) {
      // Only an earlier visit knows of a new version, also when that memory has ended while the question stood open: the computer's own
      // answer decides. Without one nothing goes out, and the person can press again: that press asks anew, as the read before it may
      // hang, but is not held up by silence.
      const ready = await soon(recent ? updateReady(j) : firstReady(j), j, recent ? LOOK_WAIT_MS : pressed + REMEMBERED_WAIT_MS - Date.now());
      if (jobs.get(keyOf(id)) !== j) return;
      if (ready === false) { sendsNone(); return; }
      if (!here(j, place)) return;
      if (ready !== true && !recent) { endNotSent(j); return; }
    }
  }
  await sendRestart(j, place);
}

/** The person takes back a press that still waits for the computer: nothing went out, and nothing will. */
export function cancelRestart(id: string): void {
  const j = jobs.get(keyOf(id));
  if (j?.view.at === 'working' && j.view.doing === 'waiting') drop(j);
}

async function sendRestart(j: Job, place: Place): Promise<void> {
  const { target, op, needs } = j;
  const id = target.container.id;
  const held = restartHeld(id);
  if (held) { followRestart(target, held, needs); return; }
  if (!here(j, place)) return;
  stop(j);
  waited.delete(keyOf(id));
  j.unsent = false;
  j.programs = 'off';
  const pressed = Date.now();
  const before = startOf(id);
  j.before = before;
  let restarted = false, left = false, timed = false;
  const leave: Leave = {
    // Until then it can still be taken back, nobody may be told that it goes on without this page, and its time does not run.
    get left() { return left; },
    set left(out) {
      left = out;
      if (!out || timed || jobs.get(keyOf(id)) !== j || j.view.at !== 'working') return;
      timed = true;
      j.sentAt = Date.now();
      startClocks(j);
    },
    still: async () => {
      if (op !== 'restart' || Date.now() - pressed < LOOK_WAIT_MS) return true;
      const row = await soon(stats(j));
      restarted = isRecord(row) && startedAfter(row, before);
      // A computer that slept, or a tab that was frozen: the clocks stood still too, and nobody expects this press any more.
      if (!restarted && Date.now() - pressed >= RESTART_FIRST_MS) { takeBack(endNotSent); return false; }
      return !restarted;
    },
  };
  const takeBack = (then: (j: Job) => void): void => {
    if (leave.left || leave.withdrawn) return;
    leave.withdrawn = true;
    then(j);
  };
  const closed = (): void => takeBack(drop);
  place.signal?.addEventListener('abort', closed);
  // Dropped, or another account, before it left: it must not go out either.
  const release = (): void => { place.signal?.removeEventListener('abort', closed); if (!leave.left) leave.withdrawn = true; };
  j.release = release;
  j.giveUp = setTimeout(() => takeBack(endNotSent), RESTART_FIRST_MS);
  const sending = lifecycle.run({ id, op }, leave);
  show(j, { at: 'working', op, doing: op === 'start' ? 'starting' : 'restarting', elsewhere: false });
  const r = await sending;
  if (jobs.get(keyOf(id)) !== j || j.view.at !== 'working') return;
  // Answered or refused: from here on it is watched, also when it is another tab's restart that came first.
  clearTimeout(j.giveUp);
  release();
  delete j.release;
  if (restarted) { stop(j); await cameBack(j, true); return; }
  if (r.outcome === 'done') {
    j.done = true;
    tell();
    // The version comes from the server, not from the agent: it may be known long before the agent answers.
    recheckVersion(id);
  } else if (r.outcome === 'stale') {
    // Another account: it is over here. Another realm: it may be on its way, so it is watched; that sends nothing.
    if (!ours(j)) { drop(j); return; }
  } else if (r.outcome !== 'pending') {
    // Somebody else's change of this computer came first: that one is followed.
    const other = restartHeld(id);
    // Another person's: only the API knows of it.
    if (!other && r.error?.code === IN_PROGRESS) { stop(j); j.sentAt = null; waitFirst(j); return; }
    // An earlier press of this page, withdrawn, still waits for the tabs' lock: this one didn't go out either.
    if (!other && r.error?.notSent && r.error.code === 'BUSY') { endNotSent(j); return; }
    // It went out and nothing came of it: no later "it is back" is this press's doing.
    if (!other) { j.sentAt = null; end(j, { at: 'refused', error: r.error }); return; }
    j.op = other;
    j.elsewhere = true;
    if (j.view.at === 'working') show(j, { at: 'working', op: other, doing: other === 'start' ? 'starting' : 'restarting', elsewhere: true });
  }
  // Nobody said that it left (somebody else's, or an answer that got lost before): watched from here on.
  if (!timed) startClocks(j);
  next(j);
}

/** One that only looks or waits here sent nothing yet: a restart that is known to be on its way takes its place. */
function alreadySent(id: string): boolean {
  const view = restartView(id);
  return view.at === 'working' && view.doing !== 'waiting' && view.doing !== 'looking';
}

/** Watches a start or restart that was sent elsewhere. Sends nothing. A start that the lists call one for an hour is not followed
 *  any more, as the shell stops asking then: the page asks to come back. One whose answer was lost long ago (a reload finds it held) is
 *  no longer "already restarting": it starts where the watching ended. */
export function followRestart(target: Target, op: RestartOp, needs: string | null): void {
  const id = target.container.id;
  if (alreadySent(id)) return;
  if (op === 'start' && restartHeld(id) === null) {
    const now = Date.now();
    const was = longStarts.get(keyOf(id));
    const since = was && now - was.last < SAME_START_MS ? was.since : now;
    longStarts.set(keyOf(id), { since, last: now });
    if (now - since >= startingPoll.untilMs) return;
  }
  const j = make(target, op, needs, true);
  // Nobody holds it, so it is the list that calls it a start.
  j.listed = op === 'start' && restartHeld(id) === null;
  if (longHeld(id)) { end(j, { at: 'slow' }); return; }
  startClocks(j);
  next(j);
}

/** What the lists say of a computer whose start is followed here. Somebody else's start that they called one, and that ended with the
 *  computer off, paused or failed, is over: nothing comes back by itself, and the page says what is. */
export function restartListed(id: string, standing: ComputerStanding | undefined): void {
  const j = jobs.get(keyOf(id));
  if (standing === undefined) return;
  if (standing === 'starting') { if (j) j.listed = true; return; }
  longStarts.delete(keyOf(id));
  // One that runs is asked itself. A change that core still holds is not judged by a list that may be behind it.
  if (standing === 'running' || !j || !j.listed || !j.elsewhere || j.op !== 'start' || j.ended || restartHeld(id) !== null) return;
  if (j.view.at !== 'working' && j.view.at !== 'slow') return;
  readAgain(j);
  drop(j);
}

/** A restart that the computer's own menu is about to send with its own change (its banner says a refusal): followed from the press as
 *  this page's own. Sends nothing. The caller says whether the send was done; anything else its banner says, and nothing is followed. */
export function watchRestart(target: Target, sending?: Sending): (done: boolean) => void {
  const id = target.container.id;
  if (alreadySent(id)) return () => undefined;
  const j = make(target, 'restart', null, false);
  // Its time runs from when it left, which can be long after the press: another tab's change goes first.
  const left = (): void => {
    if (j.sentAt !== null || jobs.get(keyOf(id)) !== j) return;
    j.sentAt = Date.now();
    startClocks(j);
    tell();
  };
  if (sending) sending.onLeft = left; else left();
  return (done) => {
    if (jobs.get(keyOf(id)) !== j) return;
    if (!done) { drop(j); return; }
    left();
    j.done = true;
    tell();
    next(j);
  };
}

/** A send that tells when it leaves. */
type Sending = Leave & { onLeft?: () => void };

/** For a restart that the computer's own menu sends with its own change: the press can wait for another tab's lock. It is taken back
 *  when `signal` says that its page is closed, and after two minutes; what has left is not. `end` once it is answered. */
export function restartLeave(signal: AbortSignal): { readonly leave: Sending; readonly end: () => void } {
  const pressed = Date.now();
  let left = false;
  const leave: Sending = {
    get left() { return left; },
    set left(out) { left = out; if (out) leave.onLeft?.(); },
    // The clocks of a computer that slept stood still too: the time is looked at again right before it leaves.
    still: async () => Date.now() - pressed < RESTART_FIRST_MS,
  };
  const takeBack = (): void => { if (!leave.left) leave.withdrawn = true; };
  if (signal.aborted) takeBack();
  signal.addEventListener('abort', takeBack);
  const timer = setTimeout(takeBack, RESTART_FIRST_MS);
  return { leave, end: () => { clearTimeout(timer); signal.removeEventListener('abort', takeBack); } };
}

/** The look, or 'late' when it takes too long: neither a press nor the next computer waits for a server that does not answer. */
async function soon<T>(look: Promise<T>, j?: Job, ms = LOOK_WAIT_MS): Promise<T | 'late'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>((done) => { timer = setTimeout(() => done('late'), ms); });
  if (j) j.timer = timer;
  try { return await Promise.race([look, late]); } finally { clearTimeout(timer); }
}

/** It was restarted elsewhere and is up: the same way on as after a restart of this page's own. */
function cameBack(j: Job, restarted = false): Promise<void> {
  j.elsewhere = true;
  j.away = true;
  // The server's own start time says that it was restarted.
  if (restarted) j.done = true; else j.assumed = true;
  startClocks(j);
  show(j, { at: 'working', op: j.op, doing: 'checking', elsewhere: true, ...(restarted ? { restarted } : {}) });
  return ask(j);
}

/** A page without a document (a terminal) is always in view. */
const inView = (): boolean => { try { return hostEnv().visible(); } catch { return true; } };

function stopLooking(): void {
  clearTimeout(lookTimer);
  lookTimer = undefined;
  offFront?.();
  offFront = undefined;
}

/** Looks at one computer when its turn comes, if a place still offers its restart then. */
function lookInTurn(o: Offer): void {
  const key = keyOf(o.target.container.id);
  const { id } = o.target.container;
  const there = (): boolean => offers.get(key) === o && keyOf(id) === key && restartView(id).at === 'idle';
  turn = turn.then(async () => {
    if (!there()) return;
    o.at = Date.now();
    const [needs] = o.places.values();
    if (needs === undefined || (await soon(canDo({ target: o.target, needs }))) !== true || !there()) return;
    await cameBack(make(o.target, 'restart', needs, true));
  }).catch(() => undefined);
}

/** The next one is the computer that was not looked at for the longest time. Nothing is asked while the page is not in view. */
function lookOn(): void {
  clearTimeout(lookTimer);
  lookTimer = undefined;
  if (offers.size === 0 || !inView()) return;
  lookTimer = setTimeout(() => {
    const oldest = [...offers.values()].sort((a, b) => a.at - b.at)[0];
    if (oldest && inView()) lookInTurn(oldest);
    lookOn();
  }, Math.max(LOOK_GAP_MS, RESTART_LOOK_MS / offers.size));
}

function toFront(): void {
  if (inView()) for (const o of [...offers.values()].filter((x) => Date.now() - x.at > LOOK_FRESH_MS).slice(0, LOOK_NOW)) lookInTurn(o);
  lookOn();
}

/** A place says from now on that this computer is too old for `needs`; the answer takes it back. Until then the page looks by itself
 *  whether the agent can do it by now (restarted elsewhere), and goes on as after its own restart. Never sends one. */
export function offerRestart(target: Target, needs: string): () => void {
  const key = keyOf(target.container.id);
  let o = offers.get(key);
  if (!o) {
    o = { target, places: new Map(), at: 0 };
    offers.set(key, o);
    offFront ??= hostEnv().onVisibilityChange(toFront);
    if (offers.size <= LOOK_NOW && inView()) lookInTurn(o);
    lookOn();
  }
  const mine = o;
  const place = Symbol('place');
  mine.places.set(place, needs);
  return () => {
    mine.places.delete(place);
    if (mine.places.size > 0 || offers.get(key) !== mine) return;
    offers.delete(key);
    if (offers.size === 0) stopLooking(); else lookOn();
  };
}

/** The person's "Check again": it is asked at once, and watched on. After a refusal one answer is enough. */
export async function checkRestart(target: Target, needs: string | null): Promise<void> {
  const id = target.container.id;
  const old = jobs.get(keyOf(id));
  if (!old || old.view.at === 'working' || old.view.at === 'notSent') return;
  if (old.view.at === 'refused') {
    old.needs = needs;
    const can = await canDo(old);
    if (jobs.get(keyOf(id)) !== old || old.view.at !== 'refused') return;
    if (can === true && needs !== null) end(old, { at: 'ready', op: old.op, n: ++readyCount });
    else drop(old);
    return;
  }
  // The clock begins again. Its programs stay open to a press, and only one that was silent is still called so.
  const j = make(target, old.op, needs, old.elsewhere, old.programs === 'on' ? 'on' : 'silent');
  startClocks(j);
  // What is proven stays proven.
  j.away = old.away;
  if (old.assumed) j.assumed = true;
  j.done = old.done;
  j.again = old.again;
  j.before = old.before;
  j.pressedAt = old.pressedAt;
  j.sentAt = old.sentAt;
  tell();
  if (longHeld(id)) show(j, { at: 'working', op: j.op, doing: 'checking', elsewhere: j.elsewhere });
  await ask(j);
}

/** The place is done with it: it opened what the person wanted, or it read again and is still too old. From here on a frame of this
 *  computer that still says "too old" speaks about its server, and offers no other restart (restartView: `old`). */
export function restartTaken(id: string): void {
  const j = jobs.get(keyOf(id));
  if (j?.view.at === 'ready') drop(j);
}

/** No new version waits there any more: a press for one that nothing was sent for has nothing to try again. One that was pressed for
 *  something else (a capability) stays. */
export function restartNotNeeded(id: string): void {
  const j = jobs.get(keyOf(id));
  if (j?.view.at !== 'notSent' || !j.update) return;
  waited.delete(keyOf(id));
  drop(j);
}

/** How many places of each computer are reading again now that it is back. */
const taking = new Map<string, number>();
/** One place reads again. The answer ends it (the place opened, or went away): the computer is taken once the last one has ended, so
 *  a place that is faster never makes the others say "still too old" while they read. */
export function restartTaking(id: string): () => void {
  taking.set(id, (taking.get(id) ?? 0) + 1);
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    const left = (taking.get(id) ?? 1) - 1;
    if (left > 0) { taking.set(id, left); return; }
    taking.delete(id);
    restartTaken(id);
  };
}


export type GroupSkip = 'busy' | 'unavailable' | { id: string; step: 'slow' | 'refused' | 'notSent' };
export type GroupStep = 'waiting' | 'looking' | 'down' | 'busy' | 'notSent' | 'current' | 'restarting' | 'returned' | 'slow' | 'skipped' | 'refused';

/** Report transitions from the shared job, including the look before anything goes out. */
async function restartOne(target: Target, place: Place, progress: (step: GroupStep) => void): Promise<'returned' | 'current' | 'notSent' | 'slow' | 'refused' | 'skipped'> {
  const id = target.container.id;
  const sent = beginRestart(target, 'restart', null, place);
  return new Promise((resolve, reject) => {
    let other = false;
    let last: GroupStep | undefined;
    const check = () => {
      const view = restartView(id);
      if (view.at === 'working') {
        other ||= view.elsewhere;
        const step = view.doing === 'waiting' ? 'down' : view.doing === 'looking' || view.doing === 'busy' ? view.doing : 'restarting';
        if (step !== last) { last = step; progress(step); }
        return;
      }
      const { at } = view;
      off();
      if (at === 'refused' || at === 'notSent' || at === 'slow') resolve(at);
      else if (at === 'ready' && view.current) resolve('current');
      else resolve(at === 'ready' && (!other || view.restarted) ? 'returned' : 'skipped');
    };
    const off = subscribeRestart(check);
    sent.catch((error) => { off(); reject(error); });
    check();
  });
}

/** So long a computer that is back has its realm to itself: its agent first brings the realm's skills up to date, and one that goes down
 *  meanwhile can lose the newest ones. */
export const RESTART_REALM_MS = 60_000;
/** When a group's restart of each computer ended, for the next one of its realm. */
const endedAt = new Map<string, number>();

/** The realms of a computer, by its id; undefined: they can't be read. */
export type RealmsOf = (id: string) => readonly string[] | undefined;

/** One of them can be in the other's realm: they share one, or it is not known. */
function mayShareRealm(a: string, b: string, realmsOf: RealmsOf): boolean {
  const mine = realmsOf(a), other = realmsOf(b);
  return !mine || !other || mine.some((r) => other.includes(r));
}

/** These two never restart at the same time: they stand on one server, or can share a realm. */
export function restartsApart(a: Target, b: Target, realmsOf: RealmsOf): boolean {
  return a.container.server_name === b.container.server_name || mayShareRealm(a.container.id, b.container.id, realmsOf);
}

/** Until the time is over, or the place that asked is closed. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) { resolve(); return; }
    const end = () => { clearTimeout(timer); signal?.removeEventListener('abort', end); resolve(); };
    const timer = setTimeout(end, ms);
    signal?.addEventListener('abort', end);
  });
}

/** The group confirmation or an explicit retry. Computers of one server or one realm go one after the other, also where only a third one
 *  joins them; all others go side by side. */
export async function restartGroup(targets: readonly Target[], allowed: (target: Target) => boolean, showStep: (id: string, step: GroupStep, reason?: GroupSkip) => void, signal?: AbortSignal, realmsOf: RealmsOf = () => []): Promise<void> {
  const ctx = capture();
  let queues: Target[][] = [];
  for (const target of targets) {
    if (!target.container.server_name) { showStep(target.container.id, 'skipped', 'unavailable'); continue; }
    const joined = queues.filter((q) => q.some((t) => restartsApart(t, target, realmsOf)));
    queues = [...queues.filter((q) => !joined.includes(q)), [...joined.flat(), target].sort((a, b) => targets.indexOf(a) - targets.indexOf(b))];
  }
  const working = () => [...jobs.values()].filter((j) => ours(j) && j.view.at === 'working').map((j) => j.target);
  await Promise.all(queues.map(async (queue) => {
    // Closing and reopening the dialog does not end the restart already running on one of these servers or in one of these realms.
    const before = working().filter((w) => queue.some((t) => restartsApart(w, t, realmsOf)));
    const stopped: { by: Target; step: 'slow' | 'refused' | 'notSent' }[] = [];
    const why = (target: Target): GroupSkip | undefined => {
      const { id, server_name } = target.container;
      const others = before.length ? before : working().filter((w) => w.container.id !== id && restartsApart(w, target, realmsOf));
      // The words for "busy" speak of the same server.
      if (others.length) return others.some((w) => w.container.server_name === server_name) ? 'busy' : 'unavailable';
      const stop = stopped.find((s) => restartsApart(s.by, target, realmsOf));
      if (stop) return { id: stop.by.container.id, step: stop.step };
      return signal?.aborted || ctx.vgen !== capture().vgen || !alive(ctx) || !allowed(target) || restartHeld(id) || restartView(id).at === 'working' ? 'unavailable' : undefined;
    };
    for (const target of queue) {
      const id = target.container.id;
      let skip = why(target);
      // Another group can end one meanwhile (a retry), so the time is looked at again after each wait.
      while (!skip) {
        const left = realmLeft(id, realmsOf);
        if (left <= 0) break;
        showStep(id, 'waiting');
        await pause(left, signal);
        skip = why(target);
      }
      if (skip) { showStep(id, 'skipped', skip); continue; }
      const place: Place = { open: () => allowed(target), update: true, ...(signal ? { signal } : {}) };
      const step = await restartOne(target, place, (s) => showStep(id, s)).catch(() => 'slow' as const);
      if (step === 'slow' || step === 'refused' || step === 'notSent') stopped.push({ by: target, step });
      else endedAt.set(keyOf(id), Date.now());
      if (step === 'skipped') showStep(id, step, 'unavailable'); else showStep(id, step);
    }
  }));
}

/** How long this one still waits for another of its realm that has just come back. A clock that was set never makes that longer. */
function realmLeft(id: string, realmsOf: RealmsOf): number {
  const whose = capture().account ?? null;
  return Math.max(0, ...[...endedAt].map(([key, at]) => {
    const [account, other] = JSON.parse(key) as [string | null, string];
    return account === whose && other !== id && mayShareRealm(id, other, realmsOf) ? RESTART_REALM_MS - Math.abs(Date.now() - at) : 0;
  }));
}
