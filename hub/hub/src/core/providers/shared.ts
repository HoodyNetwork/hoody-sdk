// A credential change invalidates both pending answers and the last displayed pair.
import { alive, onBump, type Ctx } from '../ctx';
import { GONE } from './api';
import type { Part, Snapshot } from './read';
import type { Settled } from './types';

interface Entry<T> {
  start: number;
  at?: number;
  result: Promise<T>;
}
interface Computer {
  held?: Snapshot;
  signedIn?: boolean;
  ready?: Entry<Settled<unknown>>;
  readers: Set<(floor: number) => void>;
  pair?: Entry<Part<Snapshot>> & { answered?: boolean };
  revision: number;
  lists: Map<string, Entry<Settled<unknown>>>;
}
const computers = new Map<string, Computer>();
let order = 0;
export const modelReadFloor = () => ++order;
export function clearModelLists() {
  computers.clear();
}
onBump(clearModelLists);

function computerKey(ctx: Ctx) {
  const t = ctx.target;
  return JSON.stringify([ctx.account, ctx.realm, ctx.gen, t?.project.id, t?.container.id, t?.container.server_name]);
}

function computer(ctx: Ctx): Computer {
  const key = computerKey(ctx);
  let c = computers.get(key);
  if (!c) {
    c = { revision: 0, lists: new Map(), readers: new Set() };
    computers.set(key, c);
  }
  return c;
}

export function watchConnections(ctx: Ctx, read: (floor: number) => void) {
  const readers = computer(ctx).readers;
  readers.add(read);
  return () => { readers.delete(read); };
}

export function connectedModels(ctx: Ctx, openAI: boolean) {
  if (!alive(ctx)) return;
  // A verified login can also follow a lost job answer.
  if (openAI && !computer(ctx).signedIn) invalidateModels(ctx, true);
  const floor = modelReadFloor();
  for (const read of computer(ctx).readers) read(floor);
}

export function invalidateModels(ctx: Ctx, openAI = false) {
  if (!alive(ctx)) return;
  const c = computer(ctx);
  c.pair = undefined;
  c.held = undefined;
  c.ready = undefined;
  c.signedIn = openAI;
  c.revision++;
  c.lists.clear();
}

/** Sends a change after which the lists are others. Dropped before and after: a read sent meanwhile may still answer the old. */
export async function changingModels<T>(ctx: Ctx, send: () => Promise<T>): Promise<T> {
  invalidateModels(ctx);
  try {
    return await send();
  } finally {
    invalidateModels(ctx);
  }
}

export function heldCatalogue(ctx: Ctx) {
  return alive(ctx) ? computers.get(computerKey(ctx))?.held : undefined;
}

export function catalogueAnswered(ctx: Ctx) {
  return computers.get(computerKey(ctx))?.pair?.answered === true;
}

function reusable<T>(entry: Entry<T> | undefined, floor = 0): entry is Entry<T> {
  return !!entry && entry.start > floor && (entry.at === undefined || Date.now() - entry.at < 300_000);
}

// The first ready request discovers the account's models. Concurrent requests get defaults.
const DISCOVERY_MS = 30_000;
export function sharedReady(ctx: Ctx, send: () => Promise<Settled<unknown>>): Promise<Settled<unknown>> | undefined {
  if (!alive(ctx)) return Promise.resolve({ ok: false, err: GONE });
  const c = computer(ctx);
  if (!c.signedIn) return undefined;
  if (c.ready && (c.ready.at === undefined || Date.now() - c.ready.at < DISCOVERY_MS)) return c.ready.result;
  const entry: Entry<Settled<unknown>> = { start: ++order, result: send() };
  c.ready = entry;
  entry.result = entry.result.then(r => {
    if (c.ready !== entry || !alive(ctx)) return { ok: false, err: GONE };
    if (r.ok) entry.at = Date.now();
    else c.ready = undefined;
    return r;
  });
  return entry.result;
}

export async function sharedCatalogue(ctx: Ctx, floor: number, send: (answered: () => void) => Promise<Part<Snapshot>>): Promise<Part<Snapshot>> {
  const stale = { state: 'failed', err: GONE } as const;
  if (!alive(ctx)) return stale;
  const c = computer(ctx);
  // Fresh reads from setup and chat settings share the first pair after sign-in.
  if (c.signedIn && c.pair?.at !== undefined && Date.now() - c.pair.at >= DISCOVERY_MS) {
    c.signedIn = false;
    c.ready = undefined;
    c.pair = undefined;
  }
  if (!reusable(c.pair, c.signedIn ? 0 : floor)) {
    const revision = c.revision;
    const entry: NonNullable<Computer['pair']> = { start: ++order, result: send(() => { entry.answered = true; }) };
    c.pair = entry;
    entry.result = entry.result.then((part) => {
      if (revision !== c.revision || !alive(ctx)) return stale;
      if (c.pair !== entry) return part;
      if (part.state !== 'ok' || part.value.ready === 'failed') {
        c.pair = undefined;
        return part;
      }
      entry.at = Date.now();
      c.held = { ...part.value, at: entry.at, cat: { ...part.value.cat, readAt: entry.at } };
      // Legacy probes depend on the caller's wanted models.
      if (part.value.ready === 'legacy') c.pair = undefined;
      return { state: 'ok', value: c.held };
    });
  }
  return c.pair.result;
}

export async function sharedModels(ctx: Ctx, key: string, send: () => Promise<Settled<unknown>>, fresh = false): Promise<Settled<unknown>> {
  if (!alive(ctx)) return { ok: false, err: GONE };
  const lists = computer(ctx).lists;
  const prev = lists.get(key);
  if (!fresh && reusable(prev)) return prev.result;
  const entry: Entry<Settled<unknown>> = { start: ++order, result: send() };
  lists.set(key, entry);
  entry.result = entry.result.then((r) => {
    if (lists.get(key) !== entry || !alive(ctx)) return { ok: false, err: GONE };
    if (r.ok) entry.at = Date.now();
    else lists.delete(key);
    return r;
  });
  return entry.result;
}
