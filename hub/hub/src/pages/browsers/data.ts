import { alive, api, capture, computerStatsRoute, fixtureModeActive, isoTime, defineRoute, download, isRecord, onAuthPurge, onBump, outcomeOf, save, useCore, type RouteSpec } from '@core';
import { useMemo, useSyncExternalStore } from 'react';
import { useAtWork } from './agent/working';
import { byServer, filesOf, keptId, memoryOf, siteOf, generationOf, keyOf, metadataOf, natural, recordingOf, requireShape, statusOf, tabsOf, targetOf, usedSince, validIndex, type Address, type Machine, type Memory, type Proxy, type Session, type Tab } from './logic';
import { USUAL, begin, launch, type More } from './inside/start';
import { startedOf, type StartedWith } from './inside/started';

const base = { scope: 'kit', kit: 'browser', index: validIndex, secret: true } as const;
const passive = { ...base, method: 'GET', framed: false } as const;
/** The most a page, picture, recording or sign-in file may hold. Without it a route stops at 1 MiB, and save() refuses. */
export const MOST = 64 * 1024 * 1024;
const pinned = ['start', 'instanceGeneration'];
const guard: RouteSpec['guard'] = ({ query }) => query.start === 'false' && generationOf(query.instanceGeneration);
const change = (path: string, keys: string[]) => defineRoute<unknown, Record<string, unknown>>({
  ...base, method: 'POST', path, query: ['start'], body: ['instanceGeneration', ...keys], codes: ['STALE_SNAPSHOT'],
  guard: ({ body, query }) => query.start === 'false' && isRecord(body) && generationOf(body.instanceGeneration),
});
const lifecycle = (path: string) => defineRoute({
  ...passive, path, change: true, query: ['start', 'expectedGeneration'], timeoutMs: 660_000,
  guard: ({ query }) => query.start === 'false' && generationOf(query.expectedGeneration),
});

export const routes = {
  status: defineRoute({ ...passive, path: '/api/v1/browser/status', query: ['start'], guard: ({ query }) => query.start === 'false' }),
  tabs: defineRoute({ ...passive, path: '/api/v1/browser/tabs', query: pinned, guard }),
  metadata: defineRoute({ ...passive, path: '/api/v1/browser/metadata', query: pinned, guard }),
  stop: lifecycle('/api/v1/browser/stop'),
  restart: lifecycle('/api/v1/browser/restart'),
  open: change('/api/v1/browser/tab/new', ['url', 'active']),
  activate: change('/api/v1/browser/tab/activate', ['tabId']),
  close: change('/api/v1/browser/tab/close', ['tabId']),
  visit: change('/api/v1/browser/browse', ['url', 'tabId', 'waitUntil']),
  move: defineRoute<unknown, Record<string, unknown>>({
    ...base, method: 'POST', path: '/api/v1/browser/navigate', body: ['instanceGeneration', 'direction', 'tabId', 'waitUntil'],
    guard: ({ body }) => isRecord(body) && generationOf(body.instanceGeneration),
  }),
  take: change('/api/v1/browser/handoff', ['reason', 'private']),
  give: change('/api/v1/browser/handoff/complete', ['handoffId']),
  handoff: defineRoute({ ...passive, path: '/api/v1/browser/handoff', query: pinned, guard }),
  record: change('/api/v1/browser/recordings', ['mode']),
  snapshot: defineRoute({ ...passive, path: '/api/v1/browser/snapshot', query: pinned, guard, maxBytes: MOST }),
  finish: change('/api/v1/browser/recordings/:id/stop', []),
  recording: defineRoute({ ...passive, path: '/api/v1/browser/recordings/:id', query: pinned, guard }),
  picture: defineRoute({ ...passive, path: '/api/v1/browser/screenshot', query: pinned, guard, maxBytes: MOST }),
  files: defineRoute({ ...passive, path: '/api/v1/browser/artifacts', query: pinned, guard }),
  file: defineRoute({ ...passive, path: '/api/v1/browser/artifacts/:id/content', query: pinned, guard, maxBytes: MOST }),
  clear: defineRoute({ ...base, method: 'DELETE', path: '/api/v1/browser/cookies', query: pinned, guard }),
  storage: defineRoute({ ...passive, path: '/api/v1/browser/storage-state', query: pinned, guard, maxBytes: MOST }),
  copy: change('/api/v1/browser/storage-state', ['cookies', 'origins']),
  history: defineRoute({ ...passive, path: '/api/v1/browser/history', query: ['start', 'limit'] }),
  console: defineRoute({ ...passive, path: '/api/v1/browser/console', query: [...pinned, 'limit'], guard }),
};
/** Moves in a tab. Asking twice does no harm, so an unknown outcome is an error to read, never a held change. */
const moves = ['back', 'forward', 'reload'] as const;
export type Move = typeof moves[number];
export type Action = 'open' | 'activate' | 'close' | 'stop' | 'restart' | 'take' | 'give' | 'clear' | 'record' | 'finish' | 'copy' | 'visit' | Move;
const isMove = (action: Action): action is Move => moves.some(move => move === action);
export interface Attempt { at: Address; action: Action; generation: string; tab?: number; handoff?: string; recording?: string }
export type Recording = ReturnType<typeof recordingOf>;
export interface Entry extends Address {
  session?: Session;
  tabs?: Tab[];
  name?: string;
  checkpoint?: boolean;
  proxy?: Proxy;
  version?: string | undefined;
  /** What was chosen when it started. Undefined: not asked yet, or an older program that does not say. */
  started?: StartedWith | undefined;
  checked?: number;
  /** When somebody else last called it. Who it was, the browser does not say. */
  used?: number;
  reading?: boolean;
  error?: unknown;
  partial?: unknown;
  hold?: Attempt;
  busy?: boolean;
  sending?: Attempt;
  recording?: Recording;
}

const aboutOf = (value: unknown, generation: string) => ({ ...metadataOf(value, generation), started: startedOf(value) });

type Shelf = ReadonlyMap<string, Entry>;
const empty: Shelf = new Map();
const listeners = new Set<() => void>();
let shelf: Shelf = empty;
const scopeOf = ({ account, realm }: { account: string | null; realm: string }) => JSON.stringify([account, realm]);
// Set by the first read: the sample data imports this file before anyone is signed in.
let scope = '';
const held = new Map<string, Shelf>();
function publish(next: Shelf) {
  shelf = next;
  for (const listener of listeners) listener();
}
// On return to a realm only the outstanding changes remain. Re-read the browser before showing its display.
onBump(reason => {
  if (reason === 'switch' || reason === 'fallback') {
    const pending = new Map<string, Entry>();
    for (const [key, entry] of shelf) {
      const hold = entry.hold ?? entry.sending;
      if (hold) pending.set(key, { ...hold.at, hold });
    }
    held.set(scope, pending);
  } else held.clear();
  scope = scopeOf(capture());
  publish(held.get(scope) ?? empty);
  held.delete(scope);
});
onAuthPurge(() => { held.clear(); publish(empty); });
function put(entry: Entry) {
  const current = scopeOf(capture());
  if (scope !== current) { scope = current; shelf = empty; }
  const next = new Map(shelf);
  next.delete(keyOf(entry));
  next.set(keyOf(entry), entry);
  publish(next);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useShelf() {
  const core = useCore();
  const entries = useSyncExternalStore(subscribe, () => shelf);
  const now = !core.loggingOut && scopeOf(core) === scope ? entries : empty;
  const list = useMemo(() => [...now.values()], [now]);
  const work = useAtWork(list);
  // A new map when an agent starts or ends, so that whoever reads it says so (logic.ts doingOf); the entries stay the same ones.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `work` is asked by doingOf
  return useMemo(() => new Map(now), [now, work]);
}
export const input = (at: Address, generation?: string) => ({
  target: targetOf(at), index: at.index, query: { start: false, ...(generation ? { instanceGeneration: generation } : {}) },
});
/** To be asked before this page's own calls to it: those count as use and hide who came before them. */
function usedBy(key: string, session: Session, old: Entry | undefined): Pick<Entry, 'used'> {
  const now = Date.now(), unused = session.use?.unused;
  if (typeof unused === 'number' && usedSince(unused, now, ours.get(key) ?? 0)) return { used: now - unused * 1000 };
  return old?.used !== undefined && old.session?.generation === session.generation ? { used: old.used } : {};
}
export async function check(at: Address) {
  if (at.computer.status !== 'running' || !validIndex(at.index)) return;
  if (scope !== scopeOf(capture())) { scope = scopeOf(capture()); publish(empty); }
  const old = shelf.get(keyOf(at));
  if (old?.busy || old?.reading) return;
  const current: Entry = { ...old, computer: at.computer, index: at.index, reading: true };
  put(current);
  const ctx = capture(targetOf(at));
  const still = () => alive(ctx) && shelf.get(keyOf(at)) === current;
  try {
    const session = statusOf(await api(routes.status, input(at)), at.index);
    if (!still()) return;
    const next: Entry = { computer: at.computer, index: at.index, session, checked: Date.now(), ...usedBy(keyOf(at), session, old) };
    const generation = session.generation;
    if (old?.hold) next.hold = old.hold;
    if (old?.recording && old.session?.generation === generation) next.recording = old.recording;
    // One run keeps its proxy, also while the person has the browser and nothing more is asked.
    if (old && old.session?.generation === generation) Object.assign(next, { proxy: old.proxy, version: old.version, started: old.started });
    if (session.state === 'running' && generation && !session.attached && !session.handoff) {
      const opts = input(at, generation);
      const [tabs, meta] = await Promise.allSettled([api(routes.tabs, opts).then(tabsOf), api(routes.metadata, opts).then(v => aboutOf(v, generation))]);
      ours.set(keyOf(at), Date.now());
      if (tabs.status === 'fulfilled') next.tabs = tabs.value;
      else next.partial = tabs.reason;
      if (meta.status === 'fulfilled') Object.assign(next, meta.value);
      else next.partial = meta.reason;
    }
    if (!still()) return;
    put(next);
    return next;
  } catch (error) {
    if (still()) put({ ...current, reading: false, error });
    return undefined;
  }
}

/** Browsers whose state is being read, or whose picture is being taken (stills.ts): one of the two at a time. */
export const looking = new Set<string>();
/** When this page last asked a browser something that counts as use there: only a later use is somebody else's. */
export const ours = new Map<string, number>();
/** Set while several are started: a sign-in copy needs its source unchanged. */
let paused = 0;
/** Reads the state alone. Tabs and name are asked once a run and again after somebody else used the browser, and only of one in use:
 *  asking them counts as use, and would keep a forgotten browser from ever stopping by itself. */
export async function glance(at: Address): Promise<void> {
  if (at.computer.status !== 'running' || !validIndex(at.index) || paused) return;
  if (scope !== scopeOf(capture())) { scope = scopeOf(capture()); publish(empty); }
  const key = keyOf(at);
  const old = shelf.get(key);
  if (old?.busy || old?.reading || old?.hold || looking.has(key)) return;
  looking.add(key);
  const ctx = capture(targetOf(at));
  const still = () => alive(ctx) && shelf.get(key) === old;
  try {
    const session = statusOf(await api(routes.status, input(at)), at.index);
    if (!still()) return;
    const same = !!session.generation && old?.session?.generation === session.generation;
    const next: Entry = { ...(same && old ? old : {}), computer: at.computer, index: at.index, session, checked: Date.now(), ...usedBy(key, session, old) };
    delete next.error;
    const known = same && !!old?.tabs && !usedSince(session.use?.unused ?? 0, Date.now(), ours.get(key) ?? 0);
    if (session.state === 'running' && session.generation && !session.attached && !session.handoff && !known && (session.use?.unused ?? 0) < 60) {
      const opts = input(at, session.generation);
      const [tabs, meta] = await Promise.allSettled([api(routes.tabs, opts).then(tabsOf), api(routes.metadata, opts).then(v => aboutOf(v, session.generation ?? ''))]);
      ours.set(key, Date.now());
      if (tabs.status === 'fulfilled') next.tabs = tabs.value;
      if (meta.status === 'fulfilled') Object.assign(next, meta.value);
    }
    if (still()) put(next);
  } catch (error) {
    // One missed look at a browser that was fine is not a fault to show: the next look says.
    if (still() && !old?.session) put({ computer: at.computer, index: at.index, error });
  } finally {
    looking.delete(key);
  }
}

/** The tabs as they were read for a picture (stills.ts), so that the name changes with it. */
export function keepTabs(at: Address, generation: string, tabs: Tab[]) {
  const entry = shelf.get(keyOf(at));
  if (!entry || entry.busy || entry.reading || entry.session?.generation !== generation || JSON.stringify(entry.tabs) === JSON.stringify(tabs)) return;
  put({ ...entry, tabs });
}
/** Another page was opened in it: somebody uses it, also where our own requests hide that in its state. */
export function noteUse(at: Address) {
  const entry = shelf.get(keyOf(at));
  if (entry && !entry.busy && !entry.reading) put({ ...entry, used: Date.now() });
}

/** Reads several addresses, four at a time. Nothing is started. A change of realm or account ends it. */
async function each(list: readonly Address[], read: (at: Address) => Promise<unknown>) {
  const ctx = capture();
  const queue = list.values();
  async function worker() {
    for (const at of queue) {
      if (!alive(ctx)) return;
      await read(at);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
}
export const checkAll = (list: readonly Address[]) => each(list, check);
export const glanceAll = (list: readonly Address[]) => each(list, glance);

/** Stops browsers one after the other, each only if it is still the one that was shown. How many stopped. */
export async function stopAll(list: readonly Entry[]) {
  let done = 0;
  for (const shown of list) {
    const now = shelf.get(keyOf(shown));
    if (!now || now.session?.generation !== shown.session?.generation) continue;
    if (await send(now, 'stop').catch(() => false)) done++;
  }
  return done;
}

export interface Plan { computer: Machine; count: number }
export type Started = { computer: Machine; index?: number; result: 'started' | 'partly' | 'unknown' | 'failed' | 'skipped'; error?: unknown };
/** The next number after `index` where nothing runs, or null when there is none or the page moved on. */
async function freeAfter(computer: Machine, index: number, ctx: ReturnType<typeof capture>): Promise<number | null> {
  for (let next = index + 1; alive(ctx) && validIndex(next); next++) {
    // The sample answers every number of a computer alike: there a number the page doesn't know is a free one.
    if (fixtureModeActive()) {
      if (shelf.has(keyOf({ computer, index: next }))) continue;
      return next;
    }
    const seen = statusOf(await api(routes.status, input({ computer, index: next })), next);
    if (seen.state === 'stopped' && !seen.attached) return next;
  }
  return null;
}

/** Starts browsers on several computers, one after the other on each server, on numbers where nothing runs. The addresses
 *  are dealt out evenly, the first of each browser in its first tab. Gives back the addresses that were not opened.
 *  `partly`: it runs, but sign-ins or addresses did not arrive. A lost answer is never sent again. */
export async function startMany(plans: readonly Plan[], options: { name?: string; urls: readonly string[]; source?: string; more?: More }, told: (row: Started) => void): Promise<string[]> {
  const ctx = capture();
  const total = plans.reduce((sum, plan) => sum + plan.count, 0);
  const opened = new Set<string>();
  paused++;
  try {
    /** One computer's browsers, one after the other. False: a start there failed or gave no answer. */
    const fill = async ({ computer, count }: Plan, before: number): Promise<boolean> => {
      let index = 0;
      for (let made = 0; made < count; made++) {
        try {
          const next = await freeAfter(computer, index, ctx);
          if (next === null) return true;
          index = next;
        } catch (error) { told({ computer, result: 'failed', error }); return false; }
        const answer = await begin({ computer, index }, options.more ?? USUAL, options.name ? options.name + (total > 1 ? '-' + index : '') : '');
        if (!alive(ctx)) return true;
        if (answer !== 'started') {
          told({ computer, index, result: 'pending' in answer ? 'unknown' : 'failed', ...('cause' in answer ? { error: answer.cause } : {}) });
          // The next one would most likely fail the same way (no room, no display).
          return false;
        }
        const at = { computer, index };
        ours.set(keyOf(at), Date.now());
        let whole = true;
        await check(at);
        const source = options.source ? shelf.get(options.source) : undefined;
        const fresh = shelf.get(keyOf(at));
        if (options.source) whole = !!source && !!fresh && await send(fresh, 'copy', { source }).then(ok => ok === true, () => false);
        const mine = options.urls.filter((_, i) => i % total === before + made);
        for (const [i, url] of mine.entries()) {
          const now = shelf.get(keyOf(at));
          const tab = now?.tabs?.find(row => row.active)?.id;
          const there = !!now && (i > 0 ? await send(now, 'open', { url }).then(ok => ok === true, () => false)
            : !!tab && await send(now, 'visit', { url, tab }).then(ok => ok === true, () => false));
          if (there) opened.add(url); else whole = false;
        }
        told({ computer, index, result: whole ? 'started' : 'partly' });
      }
      return true;
    };
    // Never two starts at once on one server, and four at most over all of them: on hoody.com a server stopped answering right
    // after four at once (29 December). Where one goes wrong, that server gets no more.
    await byServer(plans, async (plan, before) => !alive(ctx) || await fill(plan, before), plan => told({ computer: plan.computer, result: 'skipped' }));
  } finally { paused--; }
  return options.urls.filter(url => !opened.has(url));
}

/** Starts one browser whose sign-ins stay under a name, at the page where the person signs in. Its address, or null when the
 *  page moved on. */
export async function startKept(computer: Machine, { name, url, more = USUAL, keep }: { name: string; url: string; more?: More; /** Off where the computer keeps none: they end with the browser. */ keep: boolean }): Promise<Address | null> {
  const ctx = capture();
  // The sample may be shown without https, where the browser has no digest.
  const checkpointId = !keep ? undefined : fixtureModeActive() ? 'cp_' + 'e'.repeat(32) : await keptId(name);
  paused++;
  try {
    const index = await freeAfter(computer, 0, ctx);
    if (index === null) return null;
    const at = { computer, index };
    // The person signs in in the live picture, so this one always has a display.
    await launch(at, { ...more, display: true }, name, checkpointId);
    if (!alive(ctx)) return null;
    const entry = await check(at);
    const tab = entry?.tabs?.find(row => row.active)?.id;
    // It runs in any case. Where the address did not arrive, the person types it into the browser that opens.
    if (entry && tab) await send(entry, 'visit', { url, tab }).catch(() => undefined);
    return alive(ctx) ? at : null;
  } finally { paused--; }
}

/** How much memory each computer has in use, asked once when a window that starts browsers opens. */
export async function memoryUse(ids: readonly string[], told: (id: string, memory: Memory | null) => void) {
  const ctx = capture();
  const queue = ids.values();
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (const id of queue) {
      const memory = await api(computerStatsRoute, { params: { id } }).then(memoryOf, () => null);
      if (!alive(ctx)) return;
      told(id, memory);
    }
  }));
}

export function dismiss(attempt: Attempt) {
  const entry = shelf.get(keyOf(attempt.at));
  if (scope !== scopeOf(capture()) || !entry || entry.hold !== attempt || entry.busy || entry.reading) return;
  put({ ...entry, hold: undefined });
}

export async function verify(attempt: Attempt) {
  const { at, action, generation, tab, handoff, recording } = attempt;
  const fresh = await check(at);
  if (fresh?.hold !== attempt || !fresh.session) return;
  const s = fresh.session;
  if (action === 'stop' && s.state === 'stopped') return dismiss(attempt);
  if (s.generation !== generation) return;
  if (action === 'activate' && fresh.tabs?.some(t => t.active && t.id === tab)) return dismiss(attempt);
  if (action === 'close' && fresh.tabs && fresh.tabs.length > 0 && fresh.tabs.every(t => t.id !== tab)) return dismiss(attempt);
  if (action === 'give' && handoff) {
    const result = await api(routes.handoff, input(at, generation));
    if (isRecord(result) && result.instanceGeneration === generation && result.handoffId === handoff && result.state === 'completed') dismiss(attempt);
  }
  if (action === 'finish' && recording) {
    const result = recordingOf(await api(routes.recording, { ...input(at, generation), params: { id: recording } }), generation);
    if (result.id === recording && result.state === 'stopped' && shelf.get(keyOf(at)) === fresh) {
      put({ ...fresh, recording: result });
      dismiss(attempt);
    }
  }
}

// The source state stays within this call. No cookie or storage value enters React, the address or the attempt.
async function transfer(source: Entry, destination: Entry, ctx: ReturnType<typeof capture>) {
  const gen = source.session?.generation;
  requireShape(gen && source.session?.state === 'running' && !source.session.handoff && !source.busy && !source.hold && !source.error && !source.reading);
  const state = await api(routes.storage, { ...input(source, gen), ctx });
  requireShape(isRecord(state) && Array.isArray(state.cookies) && Array.isArray(state.origins));
  requireShape(alive(ctx) && shelf.get(keyOf(source)) === source && shelf.get(keyOf(destination)) === destination);
  return { cookies: state.cookies, origins: state.origins };
}
export async function send(entry: Entry, action: Action, options: { tab?: number; url?: string; source?: Entry } = {}) {
  const session = entry.session;
  const generation = session?.generation;
  if (scope !== scopeOf(capture()) || !session || !generation || session.state !== 'running' || entry.busy || entry.reading || entry.error || entry.hold || shelf.get(keyOf(entry)) !== entry) return;
  const at = { computer: entry.computer, index: entry.index };
  const ctx = capture(targetOf(at));
  const attempt: Attempt = { at, action, generation, ...(options.tab ? { tab: options.tab } : {}),
    ...(session.handoff ? { handoff: session.handoff.id } : {}), ...(entry.recording ? { recording: entry.recording.id } : {}) };
  const pending = { ...entry, busy: true, sending: attempt };
  put(pending);
  const opts = { target: targetOf(at), ctx, index: at.index, recovers: true };
  let unknown = false;
  let updated = entry;
  try {
    let result: unknown;
    if (action === 'stop' || action === 'restart') {
      result = await api(routes[action], { ...opts, query: { start: false, expectedGeneration: generation } });
      unknown = !isRecord(result) || !isRecord(result.meta) || !generationOf(result.meta.instanceGeneration) ||
        (action === 'stop' ? result.meta.instanceGeneration !== generation : result.meta.instanceGeneration === generation);
    } else if (action === 'clear') {
      result = await api(routes.clear, { ...opts, ...input(at, generation) });
      unknown = !isRecord(result) || result.cleared !== true;
    } else if (action === 'visit' || isMove(action)) {
      result = action === 'visit'
        ? await api(routes.visit, { ...opts, query: { start: false }, body: { instanceGeneration: generation, url: options.url, tabId: options.tab, waitUntil: 'commit' } })
        : await api(routes.move, { ...opts, body: { instanceGeneration: generation, direction: action, tabId: options.tab, waitUntil: 'commit' } });
      requireShape(isRecord(result) && result.instanceGeneration === generation && result.tabId === options.tab);
    } else {
      const body: Record<string, unknown> = { instanceGeneration: generation };
      if (action === 'take') Object.assign(body, { private: true, reason: 'verification' });
      if (action === 'give') body.handoffId = session.handoff?.id;
      if (action === 'open') Object.assign(body, { active: true, ...(options.url ? { url: options.url } : {}) });
      if (action === 'activate' || action === 'close') body.tabId = options.tab;
      if (action === 'record') {
        body.mode = 'events';
        // After a take over the program refuses to record until the page was read afresh (409 STALE_SNAPSHOT). The answer is
        // not kept. When it fails, the recording itself says why.
        await api(routes.snapshot, input(at, generation)).catch(() => undefined);
      }
      if (action === 'copy') {
        requireShape(options.source);
        Object.assign(body, await transfer(options.source, pending, ctx));
      }
      const go = () => api(routes[action], { ...opts, query: { start: false }, body, ...(action === 'finish' && entry.recording ? { params: { id: entry.recording.id } } : {}) });
      // After giving back, the program refuses the next take over too, until the page was read once. Refused means nothing was done.
      result = action !== 'take' ? await go() : await go().catch(async (error: unknown) => {
        if (!(error && typeof error === 'object' && 'code' in error && error.code === 'STALE_SNAPSHOT')) throw error;
        await api(routes.snapshot, input(at, generation));
        return go();
      });
      unknown = true;
      if (isRecord(result)) {
        const same = result.instanceGeneration === generation;
        if (action === 'open') unknown = !(same && natural(result.tabId) && result.tabId > 0 && result.created === true);
        if (action === 'close') unknown = result.closed !== options.tab || !natural(result.remaining);
        if (action === 'activate') unknown = !same || result.tabId !== options.tab || result.isActive !== true;
        if (action === 'give') unknown = !same || result.state !== 'completed' || result.handoffId !== session.handoff?.id;
        if (action === 'take') unknown = !same || result.state !== 'ready' || result.private !== true || typeof result.handoffId !== 'string' || !/^hof_[0-9a-f]{48}$/.test(result.handoffId);
        if (action === 'copy') unknown = !natural(result.cookiesAdded) || !natural(result.originsWritten) || !natural(result.localStorageItemsWritten);
        if (action === 'record' || action === 'finish') {
          const rec = recordingOf(result, generation);
          unknown = action === 'finish' ? rec.id !== entry.recording?.id || rec.state !== 'stopped' : rec.state !== 'active';
          if (!unknown) updated = { ...entry, recording: rec };
        }
      }
    }
  } catch (error) {
    const outcome = outcomeOf(error, true);
    if ((!unknown && outcome !== 'pending' && outcome !== 'stale') || action === 'visit' || isMove(action)) throw error;
    unknown = true;
  } finally {
    ours.set(keyOf(at), Date.now());
    if (alive(ctx) && shelf.get(keyOf(at)) === pending) {
      put(unknown ? { ...updated, hold: attempt } : updated);
      await check(at);
    }
  }
  return !unknown && alive(ctx);
}

export async function saveFile(entry: Entry, file: ReturnType<typeof filesOf>[number]) {
  const generation = entry.session?.generation;
  requireShape(generation && shelf.get(keyOf(entry)) === entry);
  const result = await download(routes.file, { ...input(entry, generation), params: { id: file.id }, maxBytes: Math.max(1, file.size) });
  requireShape(result.bytes === file.size);
  const saved = save(file.name, result.parts, { maxBytes: MOST });
  if ('refused' in saved) throw { code: saved.refused };
}

export type Collection = 'files' | 'history' | 'console';
export interface ActivityRow {
  id: string;
  time: number;
  site?: string;
  kind?: string;
  text?: string;
  file?: ReturnType<typeof filesOf>[number];
}
/** `words`: console messages with their text, which can hold account details: only after the person asked for it. */
export async function activity(entry: Entry, kind: Collection, words = false): Promise<ActivityRow[]> {
  const gen = entry.session?.generation;
  requireShape(gen && !entry.session?.handoff && shelf.get(keyOf(entry)) === entry);
  if (kind === 'files') {
    const files = filesOf(await api(routes.files, input(entry, gen)), gen);
    return files.map(file => ({ id: file.id, time: file.expires, file }));
  }
  const opts = input(entry, kind === 'history' ? undefined : gen);
  const result = await api(routes[kind], { ...opts, query: { ...opts.query, limit: 50 } });
  requireShape(isRecord(result));
  const rows = kind === 'history' ? result.entries : result.logs;
  requireShape(Array.isArray(rows));
  return rows.map((row, i) => {
    requireShape(isRecord(row));
    const time = isoTime(row.timestamp);
    requireShape(time !== undefined);
    const id = String(i);
    if (kind === 'console') {
      requireShape(typeof row.type === 'string' && /^[a-zA-Z-]{1,32}$/.test(row.type));
      return { id, time, kind: row.type, ...(words && typeof row.text === 'string' ? { text: row.text.slice(0, 500) } : {}) };
    }
    return { id, time, site: siteOf(row.url), ...(typeof row.title === 'string' && row.title ? { text: row.title } : {}) };
  });
}

export async function picture(entry: Entry) {
  const generation = entry.session?.generation;
  requireShape(generation && shelf.get(keyOf(entry)) === entry);
  const result = await download(routes.picture, { ...input(entry, generation), maxBytes: MOST });
  const saved = save('browser-' + entry.index + '.png', result.parts, { maxBytes: MOST, type: 'image/png' });
  if ('refused' in saved) throw { code: saved.refused };
}

/** Opens the page of a tab (without one: of the open tab) once more in the same tab. After a take over the program keeps everybody from
 *  reading a page until an address is opened in its tab; a reload does not lift that (tried on hoody.com, 12-29). What was typed on the
 *  page and not sent is lost. False: the tab is gone or shows no web page, and nothing was opened. */
export async function openAgain(at: Address, generation: string, tab?: number): Promise<boolean> {
  const ctx = capture(targetOf(at));
  const rows = await api(routes.tabs, input(at, generation));
  tabsOf(rows);
  const row = (rows as Record<string, unknown>[]).find(x => (tab === undefined ? x.isActive === true : x.id === tab));
  if (!alive(ctx) || !row || typeof row.url !== 'string' || !/^https?:/i.test(row.url)) return false;
  // After giving back the program may take no change until the page was looked at once. A page kept from everybody refuses the look,
  // and opening it goes all the same.
  await api(routes.snapshot, input(at, generation)).catch(() => undefined);
  if (!alive(ctx)) return false;
  const result = await api(routes.visit, { target: targetOf(at), ctx, index: at.index, query: { start: false }, body: { instanceGeneration: generation, url: row.url, tabId: row.id, waitUntil: 'commit' } });
  requireShape(isRecord(result) && result.instanceGeneration === generation && result.tabId === row.id);
  ours.set(keyOf(at), Date.now());
  return true;
}

export async function refreshRecording(entry: Entry) {
  const generation = entry.session?.generation;
  const id = entry.recording?.id;
  requireShape(generation && id && shelf.get(keyOf(entry)) === entry);
  const value = await api(routes.recording, { ...input(entry, generation), params: { id } });
  const recording = recordingOf(value, generation);
  requireShape(recording.id === id);
  if (shelf.get(keyOf(entry)) === entry) put({ ...entry, recording });
}
