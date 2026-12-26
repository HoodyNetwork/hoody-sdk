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
//     the place judges for itself (it reads again once the computer is back).
//   - An answer proves a restart only after the computer was away, or after the server said the restart is done and a minute of
//     answers passed. Until then "too old" may still be the old agent talking.
//   - `old` is said only for a restart that is proven. It never offers another one.
//   - Another browser, or another person, can restart the computer too, and nothing tells this page. A place that names what it waits
//     for therefore looks again by itself (`offerRestart`): when the page comes to the front, and at a calm pace while it is in view.
//     The person's press looks once more before anything is sent. An agent that can do it by now is not restarted again.
//   - The only sign of that is what the agent can do. `started_at` of the computer's stats is none: the server takes it from its own
//     /proc entry of the computer, and that time moves on by itself.
import { api, type HubError } from './api';
import { heldChanges, sendingChanges, subscribeChanges } from './changes';
import { capture, type Ctx, type Target } from './ctx';
import { edgeNoAnswer, edgeSays } from './edgeCodes';
import { hostEnv } from './host-env';
import { versionRoute } from './kit-io';
import { computerLifecycle, lifecycleLock } from './power';
import { invalidateAfterChange } from './query';
import { onAuthPurge } from './realm';
import { refreshComputerLists } from './server-refresh';
import { isRecord } from './shape';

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
export const RESTART_ASK_MS = 3_000;
/** About five minutes: after that the page says what it knows and stops asking. */
export const RESTART_ASKS = 100;
/** So many answers in a row, with no silence before them, stand for a restart too short to be seen: about a minute. */
export const RESTART_STEADY = 20;
/** So many asks in a row that were answered in the computer's place ("it does not answer") are a computer that is down. An ask with
 *  no answer at all can be the person's own connection: it proves nothing, however often it happens. */
export const RESTART_DOWN = 2;
/** So many old answers after the silence: an agent that has just come up may not name everything at once. */
export const RESTART_OLD = 3;

export type RestartOp = 'start' | 'restart';
export type RestartView =
  | { readonly at: 'idle' }
  /** `elsewhere`: somebody else started it, or it was sent before this page was loaded. */
  | { readonly at: 'working'; readonly op: RestartOp; readonly doing: 'restarting' | 'starting' | 'checking'; readonly elsewhere: boolean }
  /** It is back and can do it (or the place has to see for itself). `n` counts the times. */
  | { readonly at: 'ready'; readonly n: number }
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

interface Job {
  view: RestartView;
  readonly target: Target;
  readonly ctx: Ctx;
  /** Not this page's press (RestartView `elsewhere`): kept over a "Check again". */
  elsewhere: boolean;
  needs: string | null;
  op: RestartOp;
  /** The server said that it is done. */
  done: boolean;
  /** The computer gave no answer since. */
  away: boolean;
  asks: number;
  /** Asks in a row that said it is down (RESTART_DOWN). */
  silent: number;
  steady: number;
  /** It is back; only the lists are still being read. */
  ended: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
}

const OLD: RestartView = Object.freeze({ at: 'old' });
/** For so long a proven restart speaks for every place of that computer: what is still too old then is the server. */
export const RESTART_COUNTS_MS = 10 * 60_000;
/** A page has so long to take a computer over that is back. */
const TAKE_MS = 20_000;
/** The computer lists are read before the page opens, so that no list on the screen still says "stopped"; not longer than this. */
const LISTS_MS = 4_000;

const jobs = new Map<string, Job>();
/** When a restart of each computer was last proven. */
const proven = new Map<string, number>();
const listeners = new Set<() => void>();
let readyCount = 0;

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

/** Forgets every journey (another account, tests). Nothing is sent and no held change is freed. */
export function resetRestarts(): void {
  for (const j of jobs.values()) clearTimeout(j.timer);
  jobs.clear();
  proven.clear();
  offers.clear();
  stopLooking();
  tell();
}
onAuthPurge(resetRestarts);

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

/** Whether a restart of this computer was proven after that moment: what was said before it (a launch that failed) is past then. */
export function restartedSince(id: string, at: number): boolean {
  const proof = proven.get(keyOf(id));
  return proof !== undefined && proof > at;
}

/** A start or restart of this computer that is on its way or may have gone through, whoever sent it (another page, another tab). */
export function restartHeld(id: string): RestartOp | null {
  for (const h of [...sendingChanges(lifecycleLock.lock), ...heldChanges(lifecycleLock.lock)]) {
    const x = h.identity as { computer?: unknown; op?: unknown } | null;
    if (x?.computer === id && UP.includes(x.op)) return x.op === 'restart' ? 'restart' : 'start';
  }
  return null;
}

/** Whether the agent answers and what it says. 'down': something in front of it says that it does not answer. null: nothing is known
 *  (no answer at all, or an access setting in between). An agent without a list of what it can do is an old one. */
async function canDo(j: Pick<Job, 'target' | 'needs'>): Promise<boolean | 'down' | null> {
  try {
    const v = await api(versionRoute, { target: j.target });
    if (j.needs === null) return true;
    const caps = isRecord(v) && Array.isArray(v.capabilities) ? v.capabilities.slice(0, 512) : [];
    return caps.some((c) => isRecord(c) && c.name === j.needs && c.supported === true && c.available === true);
  } catch (e) {
    const { status, code } = (e ?? {}) as Partial<HubError>;
    // The agent itself has no such route. A 404 of the proxy in front of it is no answer.
    if (status === 404 && edgeSays(code) === null) return j.needs === null;
    return edgeNoAnswer(code) || (status !== undefined && status >= 500) ? 'down' : null;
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

async function back(j: Job, view: RestartView): Promise<void> {
  clearTimeout(j.timer);
  j.ended = true;
  proven.set(keyOf(j.target.container.id), Date.now());
  void settle(j).catch(() => undefined);
  const lists = refreshComputerLists(j.ctx.account ?? null, Date.now() + 1).catch(() => undefined);
  await Promise.race([lists, new Promise((done) => { setTimeout(done, LISTS_MS); })]);
  if (jobs.get(keyOf(j.target.container.id)) !== j) return;
  readAgain(j);
  if (view.at === 'old') { drop(j); return; }
  show(j, view);
  j.timer = setTimeout(() => { if (jobs.get(keyOf(j.target.container.id)) === j) drop(j); }, TAKE_MS);
}

function end(j: Job, view: RestartView): void {
  clearTimeout(j.timer);
  if (view.at === 'ready' || view.at === 'old') { void back(j, view); return; }
  show(j, view);
  if (view.at !== 'slow') return;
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

function next(j: Job): void {
  clearTimeout(j.timer);
  j.timer = setTimeout(() => void ask(j), RESTART_ASK_MS);
}

async function ask(j: Job): Promise<void> {
  const mine = (): boolean => jobs.get(keyOf(j.target.container.id)) === j && j.view.at === 'working' && !j.ended;
  if (!ours(j)) { drop(j); return; }
  const can = await canDo(j);
  if (!mine()) return;
  if (!ours(j)) { drop(j); return; }
  j.asks++;
  const was = j.view as Extract<RestartView, { at: 'working' }>;
  if (can === 'down') {
    j.steady = 0;
    if (++j.silent >= RESTART_DOWN) {
      j.away = true;
      if (was.doing !== 'starting') show(j, { ...was, doing: 'starting' });
    }
  } else if (can !== null) {
    j.silent = 0;
    j.steady++;
    const sure = j.away || (j.done && j.steady >= RESTART_STEADY);
    // A place that named a capability knows it at once: the old agent could never say so.
    if (can && (j.needs !== null || sure)) { end(j, { at: 'ready', n: ++readyCount }); return; }
    if (!can && sure && j.steady >= RESTART_OLD) { end(j, OLD); return; }
    // It goes on answering as before: there is no restart to be seen. One that somebody else sent and that nobody holds any more was
    // refused there, or the list was behind: the place speaks for itself again.
    if (!j.away && !j.done && j.steady >= RESTART_STEADY) {
      if (j.elsewhere && restartHeld(j.target.container.id) === null) { readAgain(j); drop(j); } else end(j, { at: 'slow' });
      return;
    }
    if (j.away && was.doing !== 'checking') show(j, { ...was, doing: 'checking' });
  }
  if (j.asks >= RESTART_ASKS) { end(j, { at: 'slow' }); return; }
  next(j);
}

function drop(j: Job): void {
  clearTimeout(j.timer);
  const key = [...jobs].find(([, x]) => x === j)?.[0];
  if (key !== undefined) jobs.delete(key);
  tell();
}

function make(target: Target, op: RestartOp, needs: string | null, elsewhere: boolean): Job {
  const key = keyOf(target.container.id);
  clearTimeout(jobs.get(key)?.timer);
  // A start that this page sent was for a stopped computer. Somebody else's "start" can be a restart that is only beginning: the
  // list says "starting" for both, and the old agent may still answer.
  const j: Job = { view: { at: 'working', op, doing: op === 'start' ? 'starting' : 'restarting', elsewhere }, target, ctx: capture(), elsewhere, needs, op, done: false, away: op === 'start' && !elsewhere, asks: 0, silent: 0, steady: 0, ended: false, timer: undefined };
  jobs.set(key, j);
  tell();
  return j;
}

/** The person's press. One that is on its way already, here or anywhere else, is followed and never sent twice. */
export async function beginRestart(target: Target, op: RestartOp, needs: string | null): Promise<void> {
  const id = target.container.id;
  if (restartView(id).at === 'working') return;
  const held = restartHeld(id);
  if (held) { followRestart(target, held, needs); return; }
  const j = make(target, op, needs, false);
  if (op === 'restart' && needs !== null) {
    // Somebody may have restarted it since the place said "too old": then there is nothing to stop a second time.
    const can = await soon(canDo(j));
    if (jobs.get(keyOf(id)) !== j) return;
    if (!ours(j)) { drop(j); return; }
    if (can === true) { await cameBack(j); return; }
  }
  const r = await lifecycle.run({ id, op });
  if (jobs.get(keyOf(id)) !== j) return;
  if (r.outcome === 'done') j.done = true;
  else if (r.outcome === 'stale') {
    // Another account: it is over here. Another realm: it may be on its way, so it is watched; that sends nothing.
    if (!ours(j)) { drop(j); return; }
  } else if (r.outcome !== 'pending') {
    // Somebody else's change of this computer came first: that one is followed.
    const other = restartHeld(id);
    if (!other) { end(j, { at: 'refused', error: r.error }); return; }
    j.op = other;
    j.elsewhere = true;
    show(j, { at: 'working', op: other, doing: other === 'start' ? 'starting' : 'restarting', elsewhere: true });
  }
  next(j);
}

/** Watches a start or restart that was sent elsewhere. Sends nothing. */
export function followRestart(target: Target, op: RestartOp, needs: string | null): void {
  if (restartView(target.container.id).at === 'working') return;
  next(make(target, op, needs, true));
}

/** The look, or null when it takes too long: neither a press nor the next computer waits for a server that does not answer. */
const soon = <T>(look: Promise<T>): Promise<T | null> => Promise.race([look, new Promise<null>((done) => { setTimeout(() => done(null), LOOK_WAIT_MS); })]);

/** It was restarted elsewhere and is up: the same way on as after a restart of this page's own. */
function cameBack(j: Job): Promise<void> {
  j.elsewhere = true;
  j.away = true;
  show(j, { at: 'working', op: j.op, doing: 'checking', elsewhere: true });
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
  if (!old || old.view.at === 'working') return;
  if (old.view.at === 'refused') {
    old.needs = needs;
    const can = await canDo(old);
    if (jobs.get(keyOf(id)) !== old || old.view.at !== 'refused') return;
    if (can === true && needs !== null) end(old, { at: 'ready', n: ++readyCount });
    else drop(old);
    return;
  }
  const j = make(target, old.op, needs, old.elsewhere);
  // What is proven stays proven.
  j.away = old.away;
  j.done = old.done;
  await ask(j);
}

/** The place is done with it: it opened what the person wanted, or it read again and is still too old. From here on a frame of this
 *  computer that still says "too old" speaks about its server, and offers no other restart (restartView: `old`). */
export function restartTaken(id: string): void {
  const j = jobs.get(keyOf(id));
  if (j?.view.at === 'ready') drop(j);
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

