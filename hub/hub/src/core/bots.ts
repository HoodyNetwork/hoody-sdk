// One Bot list per computer serves the shell badge, Bots page and Board picker.
// The badge skips held computers and failed reads. A partial count is a lower
// bound. Zero requires a complete list and an answer from every running computer.
import { useCallback, useMemo } from 'react';
import { agentHeld, useAgentBackoffRev } from './agent-backoff';
import { useVisible } from './chat-attention.web';
import { computerState } from './computer';
import type { Target } from './ctx';
import { routingNode } from './hosts';
import { computersPage, type ComputerWire } from './power';
import { useCore } from './query';
import { coreSource } from './source';
import { defineRoute } from './routes';
import { useCan } from './token';

/** GET /bots on one computer (agent; realm kind 'list'). */
export const botsListRoute = defineRoute<unknown>({ method: 'GET', path: '/bots', scope: 'agent', realm: 'list', query: ['page', 'limit'] });

const rec = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);

/** True when this Bot (a row of GET /bots) waits for a person: a pending gate with a gate id. */
export function botWaiting(raw: unknown): boolean {
  const g = rec(rec(raw)?.pending_gate);
  return !!g && typeof g.gate_id === 'string' && g.gate_id !== '';
}

/** True when this Bot (a row of GET /bots) needs a person: it waits (botWaiting), or a group asks one of its chat apps to be let
 * in. A paused app asks nothing (pages/bots chatsWaitingOf's rule). */
export function botNeedsYou(raw: unknown): boolean {
  if (botWaiting(raw)) return true;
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

/** Share each computer's list with the page and refresh the visible badge every 30 seconds. */
export function useBotsWaitingRead(): BotsWaitingRead | undefined {
  const core = useCore();
  const readable = useCan('computers.read');
  const visible = useVisible();
  const on = core.account !== null && !core.loggingOut && readable;
  const rows = computersPage.use(undefined, { enabled: on && visible });
  const computers = on && !rows.isError ? rows.data?.rows : undefined;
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
    enabled: visible,
    refetchInterval: 30_000,
  });
  if (!on || !rows.data || rows.isError) return undefined;

  let answered = 0;
  let total = 0;
  let whole = rows.data.complete && unaddressed === 0;
  for (const list of lists) {
    if (list.isError) continue; // A failed refetch can retain old data.
    if (!list.data) return undefined;
    answered++;
    if (list.data.hasMore) whole = false;
    for (const bot of list.data.items) if (botNeedsYou(bot)) total++;
  }
  // Zero requires the complete fleet and a complete answer from every running computer.
  if (answered !== targets.length) whole = false;
  return total === 0 && !whole ? undefined : { count: total, atLeast: !whole };
}

/** Stable key shared by the Bots page and Board tiles. */
export const botKeyOf = (computerId: string, realm: string, botId: string): string => `${computerId}~${realm}~${botId}`;
/** Accept global scope or a realm id. */
export const botRealmOk = (v: unknown): v is string => typeof v === 'string' && /^(?:global|[0-9a-f]{24})$/.test(v);
/** Keep separators and control characters out of Bot keys. */
export const botIdOk = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 64 && !/[~\s\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(v);

export interface ComputerBot { readonly id: string; readonly realm: string; readonly name: string }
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
    rows.push({ id: r.id, realm: r.realm, name });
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
  keepFailed: true as const,
};
const botsSource = coreSource('bots', { reads: { computerBots: computerBotsRead } });

/** Observe one computer for the Board picker and expose an explicit retry. */
export function useComputerBots(target: Target | null): { bots: ComputerBot[] | undefined; failed: boolean; retry: () => void } {
  if (target) noteBotTarget(target);
  const q = botsSource.useQuery<BotList, string>('computerBots', target?.container.id ?? '', { enabled: target !== null });
  const { refetch } = q;
  const retry = useCallback(() => void refetch(), [refetch]);
  const bots = useMemo(() => (q.isError || !q.data ? undefined : [...q.data.bots]), [q.isError, q.data]);
  return { bots, failed: q.isError, retry };
}
