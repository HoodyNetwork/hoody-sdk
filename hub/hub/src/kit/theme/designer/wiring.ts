// The designer's wiring: what the Settings → Theme entry gets from the Hub. This half is
// light: core's seams (context, account epoch, the target/realm/account watch, the computer Ask would use, the scoped
// model catalogue, core's start). The heavy half (client, route, v3 adapter and its catalogue) is wiring.live.ts,
// loaded with import() when the person opens the panel, so the Account page never carries it. pages/account/view.tsx
// passes designerWiring() to ThemeDesignerEntry behind __HUB_DESIGNER__.
import { alive, capture, computerDisplayState, computerLifecycle, computersList, computersPageOf, identityEpoch, providers, queryClient, type ComputerWire, type Ctx } from '@core';
import { snapshot, subscribe } from '@core/ctx';
import type { ModelRow } from './client';
import type { Wire } from './jsonSchema';
import type { DesignerWiring } from './Entry';
import type { ComputerChoice, DesignerSession, MessageOutcome, StartOutcome } from './session';
import type * as Live from './wiring.live';

type LiveModule = typeof Live;

/** Core as the designer uses it (wiring.live.ts CoreSeams, plus core's start). Tests pass fakes. */
export interface WiringCore extends Live.CoreSeams {
  start(computerId: string): Promise<StartOutcome>;
}

/** The names `providers.list` gives a row the catalogue does not name: only Hoody AI's rows use them, and the designer
 *  hides those (client.ts HIDDEN_PREFIX), so none is ever shown. */
const NO_NAMES: providers.Names = { model: '', provider: '' };

/** The core shown context the watch follows: account (and how many times it changed: A, then B, then A again is a
 *  change), realm, generation and the target computer with its project (not the view), as the shell names a target. */
const watchKey = (): string => {
  const s = snapshot();
  return JSON.stringify([s.account, identityEpoch(), s.realm, s.gen, s.target?.project.id ?? null, s.target?.container.id ?? null]);
};

/** The computer Ask would send to now: core's target (the dock's slot computer, ask/AskPanel.tsx useCurrentComputer),
 *  with its name and state from the shell's own computer list (computersList, read from the cache, never fetched). */
export function nowComputer(): ComputerChoice | null {
  const t = capture().target;
  if (!t) return null;
  // A cached list of any shape never throws here: a malformed list or row reads as no row (not running, so nothing is
  // sent). Only the first cached page is read (OPEN: a target beyond it reads as not running until core has a reader
  // of one computer).
  let row: ComputerWire | null = null;
  let state: ReturnType<typeof computerDisplayState> | null = null;
  try {
    const raw = queryClient.getQueryData(computersList.key(undefined));
    const rows: unknown = raw === undefined ? [] : computersPageOf(raw).rows;
    const found = Array.isArray(rows) ? rows.find((r: unknown) => typeof r === 'object' && r !== null && (r as { id?: unknown }).id === t.container.id) : undefined;
    if (found) {
      row = found as ComputerWire;
      state = computerDisplayState(row.status);
    }
  } catch {
    row = null;
    state = null;
  }
  return {
    id: t.container.id,
    name: row && typeof row.name === 'string' ? row.name : '',
    running: state === 'running',
    startable: state === 'stopped',
  };
}

/** The 'explain' rows of the computer's scoped catalogue, read fresh under `ctx`, with each row's price from the same
 *  GET /models answer (null when the row lists none: the estimate says "Price not listed") and its wire from the
 *  provider (wireOf). `signal` (the session's scope) aborts the reads when that scope ends. */
export async function explainRows(ctx: Ctx, signal: AbortSignal = new AbortController().signal): Promise<readonly ModelRow[]> {
  if (!ctx.target) return [];
  const base = providers.boundReader({ ctx, signal });
  // The catalogue keeps no price: the same GET /models answer the bundle reads (not a second request) is kept here
  // and its cost_in / cost_out joined by spec, as the Logs explain picker reads them (pages/logs/explain.ts rowsOf).
  let rawModels: unknown = null;
  const reader = {
    ...base,
    models: async (q?: { ready?: boolean }) => {
      const r = await base.models(q);
      if (r.ok && !q?.ready) rawModels = r.body;
      return r;
    },
  };
  const bundle = await providers.readBundle(reader);
  const prices = pricesOf(rawModels);
  return providers.list(bundle.snap.cat, 'explain', null, NO_NAMES)
    .map((m) => ({ spec: m.spec, label: m.label, price: prices.get(m.spec) ?? null, wire: wireOf(m.providerId) }));
}

/** The wire a provider's models speak, as far as the schema trim needs it: only provider `anthropic` counts as
 *  Messages here (the agent sends a json_schema for no other provider, formats.ts). */
export const wireOf = (providerId: string): Wire => (providerId === 'anthropic' ? 'messages' : 'default');

/** spec → USD per million tokens, from a GET /models body ({items} or {models}). A row without two finite non-negative
 *  numbers has no price (never a certain zero). */
export function pricesOf(body: unknown): Map<string, { in: number; out: number }> {
  const out = new Map<string, { in: number; out: number }>();
  for (const r of providers.rows(body, 'models')) {
    if (!r || typeof r !== 'object') continue;
    const row = r as Record<string, unknown>;
    const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    if (typeof row.spec === 'string' && ok(row.cost_in) && ok(row.cost_out)) out.set(row.spec, { in: row.cost_in, out: row.cost_out });
  }
  return out;
}

type LifecycleRun = (v: { id: string; op: 'start' }) => ReturnType<typeof computerLifecycle.run>;

/** Core's one lifecycle change, op start (`run`: computerLifecycle.run; tests pass a fake, core's object is frozen).
 *  A refusal that only says another change holds the computer is 'busy'. */
export async function startComputer(id: string, run: LifecycleRun = (v) => computerLifecycle.run(v)): Promise<StartOutcome> {
  const r = await run({ id, op: 'start' });
  if (r.outcome === 'done' || r.outcome === 'pending') return 'sent';
  const code = r.error?.code;
  if (r.outcome === 'not_sent' && (code === 'BUSY' || code === 'READ_BACK_FIRST' || code === 'HELD_BY_OTHER')) return 'busy';
  return 'failed';
}

/** The real core seams. */
export const realCore: WiringCore = {
  captureCtx: () => capture(),
  alive,
  identityEpoch,
  watch(changed) {
    let last = watchKey();
    return subscribe(() => {
      const k = watchKey();
      if (k === last) return;
      last = k;
      changed();
    });
  },
  explainRows,
  nowComputer,
  today: () => new Date().toISOString().slice(0, 10),
  start: (id) => startComputer(id),
};

const UNREAD: MessageOutcome = { k: 'end', why: 'modelsUnread', text: { key: 'end.modelsUnread' }, usage: { lines: [] } };

/** A session at once, its live half loading behind it. Until it loads: the computer comes from core, there is no
 *  estimate, and a send waits for it (cancel, changed and close made meanwhile drop that send). A load that fails makes
 *  models() reject (the panel says the models couldn't be loaded). */
export function lazySession(loading: Promise<LiveModule>, core: WiringCore): DesignerSession {
  let inner: DesignerSession | null = null;
  let closed = false;
  let seq = 0;
  const scopeListeners = new Set<() => void>();
  // The scope (target, realm, account) is watched from the start, not from when the live half has loaded: a change
  // while it loads drops a send that is waiting for it, and the panel hears of it as of any other change.
  let scopeSeq = 0;
  let unwatch: (() => void) | null = core.watch(() => {
    seq++;
    scopeSeq++;
    for (const l of [...scopeListeners]) l();
  });
  const ready = loading.then((m) => {
    const s = m.openLive(core);
    inner = s;
    if (closed) s.close();
    return s;
  });
  ready.catch(() => undefined);
  const computer = (): ComputerChoice | null => (inner ? inner.computer() : core.nowComputer());
  return {
    // A read asked for before the live half loaded starts only if its scope is still the one on screen and the
    // session is open; otherwise it answers nothing (the panel reads again for the new scope).
    models: async () => {
      const at = scopeSeq;
      const s = await ready;
      if (closed || at !== scopeSeq) return [];
      return s.models();
    },
    computer,
    estimate: (spec, wish) => (inner ? inner.estimate(spec, wish) : { key: 'estimate.agent', vars: { name: computer()?.name ?? '' } }),
    async send(wish, spec, level) {
      // The account, realm and computer are the ones on screen when the person pressed Send: taken now, before the
      // wait, and checked again after it, so a wish never goes to a scope it was not written in.
      const mine = ++seq;
      const epoch = core.identityEpoch();
      const ctx = core.captureCtx();
      const same = (): boolean => mine === seq && !closed && core.identityEpoch() === epoch && core.alive(ctx);
      let s: DesignerSession;
      try {
        s = await ready;
      } catch {
        return same() ? UNREAD : { k: 'stale' };
      }
      if (!same()) return { k: 'stale' };
      return s.send(wish, spec, level);
    },
    onScope(changed) {
      scopeListeners.add(changed);
      return () => scopeListeners.delete(changed);
    },
    cancel() {
      seq++;
      inner?.cancel();
    },
    changed() {
      seq++;
      inner?.changed();
    },
    startOver() {
      seq++;
      inner?.startOver();
    },
    close() {
      closed = true;
      seq++;
      unwatch?.();
      unwatch = null;
      scopeListeners.clear();
      inner?.close();
    },
    async start() {
      const c = computer();
      return c ? core.start(c.id) : 'failed';
    },
    chat: () => inner?.chat?.() ?? null,
    onChat(changed) {
      let off: (() => void) | undefined;
      let on = true;
      ready.then((s) => { if (on) off = s.onChat?.(changed); }, () => undefined);
      return () => { on = false; off?.(); };
    },
    async resume() {
      const mine = seq;
      const s = await ready;
      return mine === seq && !closed ? (await s.resume?.()) ?? null : null;
    },
    look: (doc) => inner?.look?.(doc),
  };
}

/** The wiring over `core` (default: the real one); `load` imports the live half (tests pass their own). */
export function makeWiring(core: WiringCore, load: () => Promise<LiveModule>): DesignerWiring {
  let live: LiveModule | null = null;
  const loaded = (): Promise<LiveModule> => {
    const p = load();
    void p.then((m) => { live = m; }, () => undefined);
    return p;
  };
  return {
    open: () => lazySession(loaded(), core),
    // A card exists only after its session loaded the live half, so `live` is set by then.
    preview: (doc, onEnded) => (live ? live.previewLive(doc, onEnded) : null),
    // Through core's theme apply seam (apply.ts); 'failed' while no shell has registered one.
    keep: (doc) => (live ? live.keepLive(doc) : Promise.resolve('failed')),
  };
}

let wiring: DesignerWiring | null = null;
/** The designer's real wiring (one per page load). */
export function designerWiring(): DesignerWiring {
  wiring ??= makeWiring(realCore, () => import('./wiring.live'));
  return wiring;
}
