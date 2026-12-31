// The fake transport for hub:dev, hub:shots, page specs and Vitest.
//
// Each page's fixtures.ts default-exports defineFixtures({ default, states }); a state maps the
// keys its data.ts reads to canned answers. The current state comes from the URL (?fx=<state>,
// ?fxl=<latency>) or the dev toolbar. Production builds compile none of this: the glob below sits
// behind __HUB_FIXTURES__, which the build defines false.
//
// Two fixture formats: core's transport (fixtures mode) is booted by app/core-boot.ts with the core-format rules
// of the visible pages (loadCoreRules), including a table state's `rules` key. Page data.ts files
// that read through fixtureSource() from here use keyed answers; both
// formats work.
import { useMutation, useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import type { FixtureAnswer, FixtureRule } from '@core';
import type { OutcomeKind } from '@kit/outcome';
import { hostEnv } from '@core/host-env';
import { installFixtureSeam } from '@core/fixture-seam';
import { SAMPLE_START } from '@core/sampleStart';
import type { FallbackSource } from '@core/source';
import kitGallery from '@kit/gallery/page';
import demoPage from '../pages/demo/page';
import { installDevPages } from './pages';
import { samplePower } from './samplePower';
import { configureAppLock, LOCK_CHANNEL } from '@core/applock';
import { shared } from '@core/session';

// "Lock now" locks the other open tabs too, as the live shared.js does (postHubLock); the sample's shared.js has no such call.
configureAppLock({ post: (uid) => {
  const live = shared().postHubLock;
  if (live) return live(uid);
  const ch = new BroadcastChannel(LOCK_CHANNEL); ch.postMessage({ t: 'lock', uid }); ch.close();
} });

export type FixtureErrorKind = 'server' | 'network' | 'forbidden' | 'not_found' | 'bad_request';

export type QueryAnswer =
  | { data: unknown; delayMs?: number }
  | { error: FixtureErrorKind; delayMs?: number }
  | { pending: true };

/** `details`: a refusal's own reason (the agent's error details), as a live change gives it. */
export type MutationAnswer = { outcome: OutcomeKind; data?: unknown; code?: string; details?: Readonly<Record<string, unknown>>; delayMs?: number };

/**
 * An old-format state: keyed answers for fixtureSource. `rules` (optional) adds core-format rules
 * to the same state, e.g. core's lifecycleFixtures, so one state can feed both transports.
 */
export type FixtureState = {
  readonly rules?: readonly FixtureRule[];
  readonly [key: string]: QueryAnswer | MutationAnswer | readonly FixtureRule[] | undefined;
};

export interface Fixtures<S extends Readonly<Record<string, FixtureState>> = Readonly<Record<string, FixtureState>>> {
  default: keyof S & string;
  states: S;
}

/**
 * Where a fixture state is seen when that is not the page's first screen in the world the fixtures boot. A page's
 * fixtures.ts may export `stateOpens` (state name to this): the terminal page gate draws the state there
 * (scripts/term/goldens.ts), so its frame is the state and not the page's default screen.
 */
export interface StateOpen {
  /** Appended to the page path, as a shot's `path`: '/projects', '?sel=item-02'. */
  readonly path?: string;
  /** 'all' or a realm id of the fixture world (default Personal). */
  readonly realm?: string;
  /** false: no current computer. */
  readonly computer?: false;
  /** Text the state's screen shows once drawn, waited for as a shot's `waitForText`: for a screen behind a page's own
   *  lazy view, whose loading fallback the gate's settle does not see. */
  readonly waitForText?: string;
}

/** Declares the fixture responses for a page. */
export function defineFixtures<const S extends Readonly<Record<string, FixtureState>>>(fixtures: Fixtures<S>): Fixtures<S> {
  if (!(fixtures.default in fixtures.states)) throw new Error(`defineFixtures: default "${fixtures.default}" is not a state`);
  return fixtures;
}

// ── Current state (URL + dev toolbar) ───────────────────────────────────────────────

export type Latency = 'instant' | 'normal' | 'slow' | 'late';
export const LATENCY_MS: Record<Latency, number> = { instant: 0, normal: 180, slow: 2500, late: 8000 };

interface FxState {
  state: string | null;
  latency: Latency;
}

function initial(): FxState {
  let state: string | null = null;
  let latency: Latency = 'normal';
  // The page's own address only where the Hub is a page (hostEnv; never `window` itself): the terminal starts in the
  // default state and its runner picks the state (bootTermFixtures({ fx })).
  const at = hostEnv().browserPage ? hostEnv().pageAddress : null;
  if (!at) return { state, latency };
  try {
    const q = new URLSearchParams(at.search);
    state = q.get('fx');
    const l = q.get('fxl');
    if (l === 'instant' || l === 'normal' || l === 'slow' || l === 'late') latency = l;
  } catch {
    /* not a browser */
  }
  return { state, latency };
}

let current: FxState = initial();
const listeners = new Set<() => void>();

export const fixtureStore = {
  get: (): FxState => current,
  set(next: Partial<FxState>): void {
    current = { ...current, ...next };
    for (const l of listeners) l();
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** Reads the selected fixture state in a preview. */
export function useFixtureState(): FxState {
  return useSyncExternalStore(fixtureStore.subscribe, fixtureStore.get, fixtureStore.get);
}

// ── Loading a page's fixtures ───────────────────────────────────────────────────────

const loaders: Record<string, () => Promise<{ default: Fixtures }>> = __HUB_FIXTURES__
  ? import.meta.glob<{ default: Fixtures }>('../pages/*/fixtures.ts')
  : {};

/** Each page's fixtures load once: the import is cached anyway, this keeps every later call (one per fixture answer) off the
 *  loader. A load that fails is not kept, so the next call tries again. */
const loaded = new Map<string, Promise<Fixtures | null>>();

/** The state a page starts in when none is named: its own first one, or in the joined sample the one that tells of the shared world. */
function firstState(pageId: string, fx: Fixtures): string {
  if (!SAMPLE_START.joined) return fx.default;
  if (pageId === 'ai' && 'allComputers' in fx.states) return 'allComputers'; // every computer has chats of its own there
  return 'world' in fx.states ? 'world' : fx.default;
}

/** Loads the requested fixture modules for the app. */
export async function loadFixtures(pageId: string): Promise<Fixtures | null> {
  let fx = loaded.get(pageId);
  if (!fx) {
    const load = loaders[`../pages/${pageId}/fixtures.ts`];
    const p: Promise<Fixtures | null> = load ? load().then((m) => ({ ...m.default, default: firstState(pageId, m.default) })) : Promise.resolve(null);
    p.catch(() => { if (loaded.get(pageId) === p) loaded.delete(pageId); });
    loaded.set(pageId, p);
    fx = p;
  }
  return fx;
}

/**
 * A page's fixtures may keep a fake server's memory for the session (notices marked read, entries made): a module that
 * does exports `resetFixtureServer()`. On the web a session is a page load, so the memory starts empty by itself. A host
 * that boots fixtures more than once in one process (the terminal: every test render, every golden shot) calls this at
 * each boot, so a notice one shot marks read is unread again in the next shot.
 */
export async function resetFixtureServers(pageIds: readonly string[]): Promise<void> {
  for (const id of pageIds) {
    const load = loaders[`../pages/${id}/fixtures.ts`] as unknown as (() => Promise<{ resetFixtureServer?: () => void }>) | undefined;
    if (load) (await load()).resetFixtureServer?.();
  }
}

/**
 * Page ids in the order their rules load: the page the URL hash names first, the rest as given. The
 * whole-Hub run shows every page and core takes the first matching rule, so another page's default
 * (Home's and Guide's answer GET /computers for one realm) must not shadow the page being opened.
 * Decided once at boot: a later in-app move to another page keeps the order it booted with. The joined
 * sample has one order for all (JOINED_ORDER), so a thing reads the same whichever page was opened first.
 */
export function bootPageOrder(pageIds: readonly string[], hash: string): string[] {
  if (SAMPLE_START.joined) return [...JOINED_ORDER.filter((id) => pageIds.includes(id)), ...pageIds.filter((id) => !JOINED_ORDER.includes(id))];
  const here = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
  return pageIds.includes(here) ? [here, ...pageIds.filter((id) => id !== here)] : [...pageIds];
}

/** The page a thing belongs to answers for it first; pages that only show others' things come last. */
const JOINED_ORDER: readonly string[] = [
  'computers', 'bots', 'files', 'ai', 'notifications', 'mail', 'billing', 'notes', 'domains', 'programs', 'browsers', 'schedules',
  'scripts', 'keys', 'vault', 'vms', 'account', 'api', 'referrals', 'support', 'logs', 'tunnels', 'feed', 'board',
];

/**
 * The core-format rules (core's defineFixtures: a state is a list of reply() rules) of these pages
 * for one fixture state; a page without that state gives its default. Old-format fixtures (keyed
 * answers for fixtureSource) give nothing here: fixtureSource still answers them. Both formats live
 * side by side until every data.ts uses core's defineQuery.
 */
export async function loadCoreRules(pageIds: readonly string[], state: string | null): Promise<FixtureRule[]> {
  // Pages that have the asked state put their rules first: core takes the first matching rule, so
  // another visible page's default (the whole-Hub run shows every page) never shadows that state.
  const named: FixtureRule[] = [];
  const rest: FixtureRule[] = [];
  for (const id of pageIds) {
    const fx = (await loadFixtures(id)) as unknown as { default: string; states: Record<string, unknown> } | null;
    if (!fx) continue;
    const has = state !== null && state in fx.states;
    (has ? named : rest).push(...stateRules(has ? fx.states[state] : fx.states[fx.default]));
  }
  const all = state === null ? [...abilities(rest), ...withTunnel(rest), ...anyFolder(rest), ...rest] : [...named, ...rest];
  return samplePower([...all, ...await alsoForAway(all)]);
}
// A sample rule answers only its own route object. "While you were away" reads schedules and Bot logs by routes of its own: the same answers for them.
async function alsoForAway(rules: readonly FixtureRule[]): Promise<FixtureRule[]> {
  const { awayRoutes } = await import('../pages/home/away/routes');
  return [awayRoutes.entries, awayRoutes.log].flatMap((route) => {
    const twins = rules.filter((r) => (r.route as unknown) !== route && r.route.method === route.method && r.route.path === route.path && r.route.scope === route.scope && !r.times && !r.socket);
    if (!twins.length) return [];
    return [{ ...twins[0]!, route, when: undefined, answer: async (req) => {
      const r = twins.find((x) => !x.when || x.when(req));
      return !r ? { status: 404, body: { error: 'NOT_FOUND' } } : typeof r.answer === 'function' ? await r.answer(req) : r.answer;
    } } as FixtureRule];
  });
}
function abilities(rules: readonly FixtureRule[]): FixtureRule[] {
  const all = rules.filter((r) => r.route.path === '/version' && r.route.scope === 'agent' && !r.times && !r.socket);
  if (all.length < 2) return [];
  return [{ ...all[0]!, when: undefined, answer: async (req) => {
    const said = [];
    for (const r of all) if (!r.when || r.when(req)) said.push(typeof r.answer === 'function' ? await r.answer(req) : r.answer);
    const good = said.filter((a) => (a.status ?? 200) === 200).map((a) => a.body as { capabilities?: { name: string }[] });
    if (!good.length) return said[0] ?? { status: 404, body: {} };
    const can = new Map(good.flatMap((b) => b.capabilities ?? []).reverse().map((c) => [c.name, c]));
    // the real agent offers it, and the shell counts "working" from it on every page
    if (!can.has('chat_card_status')) can.set('chat_card_status', { name: 'chat_card_status', supported: true, available: true } as { name: string });
    return { status: 200, body: { ...Object.assign({}, ...[...good].reverse()), capabilities: [...can.values()] } };
  } } as FixtureRule];
}
// The computer's programs as the Computers page tells them, and the tunnel program with them: only the Tunnels page's sample has it.
function withTunnel(rules: readonly FixtureRule[]): FixtureRule[] {
  type Body = { programs?: { name: string }[] };
  const all = rules.filter((r) => r.route.path.endsWith('/programs/overview') && r.route.scope === 'kit' && !r.times && !r.socket);
  if (all.length < 2) return [];
  return [{ ...all[0]!, when: undefined, answer: async (req) => {
    const said = [];
    for (const r of all) if (!r.when || r.when(req)) said.push(typeof r.answer === 'function' ? await r.answer(req) : r.answer);
    const told = said[0] ?? { status: 404, body: {} }, on = req.target?.container.id;
    if ((told.status ?? 200) !== 200 || !(told.body as Body | undefined)?.programs) return told;
    // A program that was added in this visit stands in the list whichever page tells it.
    const { withAdded } = await import('../pages/programs/fixtures.links');
    const first = on ? { ...told, body: withAdded(told.body as Parameters<typeof withAdded>[0], on) } : told, own = (first.body as Body).programs ?? [];
    if (own.some((p) => p.name === 'hoody-tunnel')) return first;
    const tunnel = said.flatMap((a) => (a.body as Body | undefined)?.programs ?? []).find((p) => p.name === 'hoody-tunnel');
    return tunnel ? { ...first, body: { ...(first.body as Body), programs: [...own, tunnel] } } : first;
  } } as FixtureRule];
}

// Several pages hold sample folders and files of the same computers. A path one of them does not have is asked of the next: the first
// one's "not there" hid every file of the others (a chat's file beside the talk said it can't be read).
function anyFolder(rules: readonly FixtureRule[]): FixtureRule[] {
  const all = rules.filter((r) => r.route.path === '/api/v1/files/*parts' && r.route.method === 'GET' && r.route.scope === 'kit' && !r.times && !r.socket);
  return [...new Set(all.map((r) => r.route))].flatMap((route) => {
    const same = all.filter((r) => r.route === route);
    if (same.length < 2) return [];
    return [{ ...same[0]!, when: undefined, answer: async (req) => {
      let none: FixtureAnswer = { status: 404, body: { error: 'NOT_FOUND' } };
      for (const r of same) {
        if (r.when && !r.when(req)) continue;
        const said = typeof r.answer === 'function' ? await r.answer(req) : r.answer;
        if (!('status' in said) || said.status !== 404) return said;
        none = said;
      }
      return none;
    } } as FixtureRule];
  });
}

/** The core-format rules of one state: a core-format state is its rules; a table state's are its `rules` key. */
export function stateRules(state: unknown): FixtureRule[] {
  if (Array.isArray(state)) return state as FixtureRule[];
  const rules = (state as { rules?: unknown } | null | undefined)?.rules;
  return Array.isArray(rules) ? (rules as FixtureRule[]) : [];
}

/** The keyed answer of a table state; the `rules` key is core's, never an answer. */
export function stateAnswer(state: FixtureState | undefined, key: string): QueryAnswer | MutationAnswer | undefined {
  if (key === 'rules') return undefined;
  const ans = state?.[key];
  return ans === undefined || Array.isArray(ans) ? undefined : (ans as QueryAnswer | MutationAnswer);
}

export class FixtureError extends Error {
  constructor(readonly kind: FixtureErrorKind | 'missing') {
    super(`fixture ${kind}`);
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ms <= 0) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(signal.reason);
    });
  });
}

function never(signal?: AbortSignal): Promise<never> {
  return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason)));
}

async function answer(pageId: string, key: string, fx: FxState): Promise<QueryAnswer | MutationAnswer> {
  const fixtures = await loadFixtures(pageId);
  if (!fixtures) throw new FixtureError('missing');
  const state = fixtures.states[fx.state ?? ''] ?? fixtures.states[fixtures.default];
  const ans = stateAnswer(state, key);
  if (!ans) throw new FixtureError('missing');
  return ans;
}

/** Results of a fixture mutation: the change outcome and the optional answer body. */
export interface FixtureMutationResult<T> {
  outcome: OutcomeKind;
  data?: T;
  code?: string;
  details?: Readonly<Record<string, unknown>>;
}

/**
 * The data source of one page. `useQuery(key)` answers from the current state's `key` entry;
 * `useMutation(key)` resolves with that entry's outcome and never retries.
 */
export function fixtureSource(pageId: string) {
  return {
    useQuery<T>(key: string): UseQueryResult<T, FixtureError> {
      const fx = useFixtureState();
      return useQuery<T, FixtureError>({
        queryKey: ['fx', pageId, key, fx.state, fx.latency],
        retry: false,
        queryFn: async ({ signal }) => {
          const ans = await answer(pageId, key, fx);
          if ('pending' in ans) return never(signal);
          await sleep(ans.delayMs ?? LATENCY_MS[fx.latency], signal);
          if ('error' in ans) throw new FixtureError(ans.error);
          if ('data' in ans) return ans.data as T;
          throw new FixtureError('missing');
        },
      });
    },
    useMutation<T, V = void>(key: string): UseMutationResult<FixtureMutationResult<T>, FixtureError, V> {
      const fx = useFixtureState();
      return useMutation<FixtureMutationResult<T>, FixtureError, V>({
        retry: false,
        mutationFn: async () => {
          const ans = await answer(pageId, key, fx);
          if (!('outcome' in ans)) throw new FixtureError('missing');
          await sleep(ans.delayMs ?? LATENCY_MS[fx.latency]);
          const result: FixtureMutationResult<T> = { outcome: ans.outcome };
          if (ans.data !== undefined) result.data = ans.data as T;
          if (ans.code !== undefined) result.code = ans.code;
          if (ans.details !== undefined) result.details = ans.details;
          return result;
        },
      });
    },
  };
}

// Gated on the build constant so a web build (fixtures off) folds the calls and keeps neither dev page.
if (__HUB_FIXTURES__) {
  // The dev-only pages (demo, kit gallery): app/pages.ts lists them only once this fixture module loaded.
  installDevPages({ demo: demoPage, gallery: kitGallery });
  // Page data modules reach fixtureSource through the seam (pageFixtures), never by importing this fixture module.
  installFixtureSeam({
    page: (pageId) => fixtureSource(pageId) as unknown as FallbackSource,
    errorKind: (e) => (e instanceof FixtureError ? e.kind : null),
    latency: () => fixtureStore.get().latency,
  });
}
