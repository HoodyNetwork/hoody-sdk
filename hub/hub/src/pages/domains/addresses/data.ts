// The free addresses' reads and changes, one sender for every page that shows them.
//
// Locks: every change of one address (its app, its computer, on or off, taking a move back, deleting it) shares
// 'addresses.change' keyed by the address: while one may have gone through, no other is sent. A create is
// 'addresses.add' keyed by its press, so the same create (the same key and body) can be sent again while its first try
// is held: the API then answers the address the first try made.
//
// Proofs of a lost answer (Check again only reads), from any list page and any address read since:
//   - a create: a list has an address of that name (the form always sends a name, a random one too);
//   - a change: the address shows everything that was sent; a move taken back: no move, on the computer it came from;
//   - a delete: the account's whole list, read to its end, no longer has it (never one computer's list).
// A list too long to be read to its end, or one that moved meanwhile, proves too little: Check again then asks for the one
// address.
import { coreSource, defineQuery, errorInfo, useChangesVersion, type HeldRow, type SourceTable } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WriteResult } from '../data';
import { uniqueById, walkBreak } from '../walk';
import { addressLimits } from './limits';
import { addressAnswer, busy, nameCheckOf, pageOf, suggestionOf, targetKey, type Address, type AddressPage, type AddressTarget, type NameCheck } from './logic';
import { addressRoutes as routes } from './routes';

/** While something is on its way, and otherwise (Hoody may change an address by itself). */
export const BUSY_POLL_MS = 5_000;
const POLL_MS = 60_000;
/** The API's largest page, and the most pages read in a row: past it the list says it shows only the first ones. */
const PAGE = 100;
export const PAGES_MAX = 5;

interface ListParams {
  /** null: every address of the account. */
  readonly computer: string | null;
  readonly cursor: string | null;
}
/** A page with what it was asked for: a proof reads only pages of the whole list. */
interface ListPage extends AddressPage, ListParams {}

// ── Changes ──
export interface CreateVars {
  readonly computerId: string;
  readonly target: AddressTarget;
  readonly domain: string;
  readonly label: string;
  /** The Idempotency-Key: a held try's own when this press repeats it, else a new one. */
  readonly key: string;
  readonly press: string;
}
export interface UpdateVars {
  readonly id: string;
  readonly host: string;
  /** Only what changes. computerId null takes the address off its computer. */
  readonly set: { readonly target?: AddressTarget; readonly enabled?: boolean; readonly computerId?: string | null };
}
export interface CancelVars { readonly id: string; readonly host: string; readonly from: string | null }
export interface RemoveVars { readonly id: string; readonly host: string }

/** What a held create keeps: its press (what its lock is named by) and everything it sent, so it can be sent again as it was. */
export interface CreateIdent { readonly op: 'add'; readonly p: string;readonly d: string; readonly l: string; readonly c: string; readonly pr: AddressTarget['protocol']; readonly at: number | string }
type ChangeIdent = { readonly a: string; readonly h: string } & (
  | { readonly op: 'set'; readonly t?: string; readonly on?: boolean; readonly c?: string | null }
  | { readonly op: 'cancel'; readonly from: string | null }
  | { readonly op: 'remove' }
);
export type Ident = CreateIdent | ChangeIdent;

const targetBody = (x: AddressTarget) => (x.protocol === 'exec' ? { protocol: x.protocol, path: x.path } : { protocol: x.protocol, port: x.port });
/** The target a held create sent. */
export const identTarget = (i: CreateIdent): AddressTarget => (i.pr === 'exec' ? { protocol: 'exec', path: String(i.at) } : { protocol: i.pr, port: Number(i.at) });

/** Whether these fresh pages hold the account's list from its start to its end. */
function readToTheEnd(pages: readonly ListPage[]): boolean {
  const whole = pages.filter((p) => p.computer === null);
  let at: string | null = null;
  for (let i = 0; i <= whole.length; i++) {
    const page = whole.find((p) => p.cursor === at);
    if (!page) break;
    if (page.nextCursor === null) return true;
    at = page.nextCursor;
  }
  return false;
}
/** Whether an address, as it reads now, shows the change; null: it is gone. */
function shows(i: ChangeIdent, a: Address | null): boolean {
  if (i.op === 'remove') return a === null;
  if (a?.id !== i.a) return false;
  if (i.op === 'cancel') return i.from !== null && a.move === null && a.computerId === i.from;
  return (i.t === undefined || targetKey(a.target) === i.t) && (i.on === undefined || a.enabled === i.on) && (i.c === undefined || a.computerId === i.c);
}
export function proves(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = identity as Ident | undefined;
  if (!i) return undefined;
  const pages = (answers[0] ?? []).filter((p): p is ListPage => Boolean(p));
  // An address read by itself that is gone answers null, without its id: only Check again knows which one that was.
  const rows = [...pages.flatMap((p) => p.items), ...(answers[1] ?? []).filter((a): a is Address => Boolean(a))];
  const yes = i.op === 'add' ? rows.some((r) => r.domain === i.d && r.label === i.l)
    : i.op === 'remove' ? readToTheEnd(pages) && !rows.some((r) => r.id === i.a)
      : rows.some((r) => shows(i, r));
  return yes ? 'applied' : undefined;
}

const change = { reads: ['list', 'one'], coreReads: [addressLimits], lock: 'addresses.change', proves } as const;
export const table = {
  reads: {
    list: {
      route: routes.list,
      input: (p: ListParams) => ({ query: { limit: PAGE, ...(p.computer ? { computer_id: p.computer } : {}), ...(p.cursor ? { cursor: p.cursor } : {}) } }),
      select: (raw: unknown, p: ListParams): ListPage => ({ ...pageOf(raw), computer: p.computer, cursor: p.cursor }),
      refetchMs: POLL_MS,
      paceWhile: { ms: BUSY_POLL_MS, when: (d: unknown) => (d as ListPage).items.some(busy) },
    },
    one: {
      route: routes.one,
      input: (id: string) => ({ params: { id } }),
      select: (raw: unknown, id: string): Address => {
        const a = addressAnswer(raw);
        if (a.id !== id) throw new Error('addresses: another address answered');
        return a;
      },
      absentOn: ['ADDRESS_NOT_FOUND'],
      refetchMs: POLL_MS,
      paceWhile: { ms: BUSY_POLL_MS, when: (d: unknown) => d !== null && busy(d as Address) },
    },
    name: { route: routes.availability, input: (p: NameParams) => ({ query: { label: p.label, domain: p.domain } }), select: nameCheckOf, staleTime: 30_000 },
    // `turn` is not sent: each press of Random name is a read of its own.
    suggest: { route: routes.suggest, input: (p: SuggestParams) => ({ query: { domain: p.domain } }), select: suggestionOf, staleTime: Number.POSITIVE_INFINITY },
  },
  changes: {
    create: {
      route: routes.create,
      input: (v: CreateVars) => ({ idem: v.key, body: { computer_id: v.computerId, target: targetBody(v.target), domain: v.domain, label: v.label } }),
      select: addressAnswer,
      reads: ['list'],
      coreReads: [addressLimits],
      lock: 'addresses.add',
      lockKey: (v: CreateVars) => ({ p: v.press }),
      identity: (v: CreateVars): CreateIdent => ({ op: 'add', p: v.press, d: v.domain, l: v.label, c: v.computerId, pr: v.target.protocol, at: v.target.protocol === 'exec' ? v.target.path : v.target.port }),
      proves,
    },
    update: {
      ...change,
      route: routes.update,
      input: (v: UpdateVars) => ({
        params: { id: v.id },
        body: {
          ...(v.set.target ? { target: targetBody(v.set.target) } : {}),
          ...(v.set.enabled !== undefined ? { enabled: v.set.enabled } : {}),
          ...(v.set.computerId !== undefined ? { computer_id: v.set.computerId } : {}),
        },
      }),
      select: addressAnswer,
      lockKey: (v: UpdateVars) => ({ a: v.id }),
      identity: (v: UpdateVars): ChangeIdent => ({
        op: 'set', a: v.id, h: v.host,
        ...(v.set.target ? { t: targetKey(v.set.target) } : {}), ...(v.set.enabled !== undefined ? { on: v.set.enabled } : {}), ...(v.set.computerId !== undefined ? { c: v.set.computerId } : {}),
      }),
    },
    cancelMove: {
      ...change,
      route: routes.cancelMove,
      input: (v: CancelVars) => ({ params: { id: v.id }, body: {} }),
      select: addressAnswer,
      lockKey: (v: CancelVars) => ({ a: v.id }),
      identity: (v: CancelVars): ChangeIdent => ({ op: 'cancel', a: v.id, h: v.host, from: v.from }),
    },
    remove: {
      ...change,
      route: routes.remove,
      input: (v: RemoveVars) => ({ params: { id: v.id } }),
      lockKey: (v: RemoveVars) => ({ a: v.id }),
      identity: (v: RemoveVars): ChangeIdent => ({ op: 'remove', a: v.id, h: v.host }),
    },
  },
} satisfies SourceTable;

export interface NameParams { readonly label: string; readonly domain: string }
export interface SuggestParams { readonly domain: string; readonly turn: number }

const source = coreSource('addresses', table);

// ── Reads ──
export interface AddressList {
  readonly data: readonly Address[] | undefined;
  readonly error: unknown;
  readonly isPending: boolean;
  readonly isFetching: boolean;
  /** The bound was reached and the list goes on. */
  readonly capped: boolean;
  readonly refetch: () => void;
}
/** The addresses of one computer, or of the account (null), newest first: every page, one cursor after the other. */
export function useAddresses(computer: string | null, enabled = true): AddressList {
  const first = source.useQuery<ListPage, ListParams>('list', { computer, cursor: null }, { enabled });
  const [cursors, setCursors] = useState<readonly string[]>([]);
  const more = source.useQueries<ListPage, ListParams>('list', cursors.map((cursor) => ({ computer, cursor })), { enabled });
  const pages = [first, ...more];
  const nexts = pages.map((q) => (q.data ? q.data.nextCursor : undefined));
  const key = nexts.map((n) => (n === undefined ? '?' : n ?? '-')).join('|');
  useEffect(() => {
    // A page that grew or shrank moves where every later page starts: the walk is cut there and goes on from its fresh next.
    const cut = walkBreak(cursors, nexts);
    if (cut !== null) return setCursors([...cursors.slice(0, cut), ...(nexts[cut] ? [nexts[cut]!] : [])]);
    const next = nexts[nexts.length - 1];
    if (next && pages.length < PAGES_MAX && !cursors.includes(next)) setCursors([...cursors, next]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for nexts (a new array every render)
  }, [key, cursors]);
  const error = first.error ?? more.find((q) => q.error)?.error ?? null;
  const last = pages[pages.length - 1]!;
  return {
    data: pages.some((q) => !q.data) ? undefined : uniqueById(pages.flatMap((q) => q.data!.items)),
    error,
    isPending: enabled && !error && pages.some((q) => q.isPending),
    isFetching: pages.some((q) => q.isFetching),
    capped: pages.length >= PAGES_MAX && Boolean(last.data?.nextCursor),
    refetch: () => void source.invalidate(['list']),
  };
}
/** One address, read again while it is on its way; null: it is gone. */
export const useAddress = (id: string | null) => source.useQuery<Address | null, string>('one', id ?? '', { enabled: id !== null });
export const useNameCheck = (p: NameParams | null) => source.useQuery<NameCheck, NameParams>('name', p ?? { label: '', domain: '' }, { enabled: p !== null });
export const useSuggestion = (p: SuggestParams | null) => source.useQuery<{ domain: string; label: string }, SuggestParams>('suggest', p ?? { domain: '', turn: 0 }, { enabled: p !== null });
/** The numbers and the lists again: what a refusal said about them is newer than what is shown. */
export const readAgain = (): void => {
  void addressLimits.invalidate();
  void source.invalidate(['list', 'one', 'name']);
};

// ── Writes ──
export type ChangeKey = keyof typeof table.changes;
/** Refusals of a repeated create after which its first try is over and no further repeat can be taken: that one made an
 *  address (since deleted, no longer visible, or with other choices), or it made none and never will. The API looks for the
 *  key's own address before it refuses anything the account, the computer or the name stands in the way of. */
export const REPEAT_OVER: ReadonlySet<string> = new Set([
  'ADDRESS_DELETED', 'ADDRESS_NOT_FOUND', 'IDEMPOTENCY_KEY_REUSED', 'IDEMPOTENCY_KEY_INVALID',
  'ADDRESS_NAME_TAKEN', 'ADDRESS_NAME_RESERVED', 'ADDRESS_NAME_INVALID', 'ADDRESS_FROZEN',
  'ADDRESS_FIELD_INVALID', 'ADDRESS_PORT_RESERVED', 'ADDRESS_TARGET_NOT_ALLOWED',
  'COMPUTER_NOT_FOUND', 'ADDRESS_OWNER_ONLY', 'PROJECT_DELETION_IN_PROGRESS', 'ACCOUNT_DELETION_IN_PROGRESS', 'SERVER_DELETION_IN_PROGRESS',
  'ADDRESS_PLAN_REQUIRED', 'ADDRESS_DOMAIN_UNAVAILABLE',
]);
/** A second press while the first one is out: nothing was sent, and there is nothing to say. */
export const pressedTwice = (r: WriteResult): boolean => r.outcome === 'not_sent' && r.code === undefined;

export interface Write<V> {
  run(vars: V): Promise<WriteResult<Address>>;
  readonly running: boolean;
  readonly held: readonly HeldRow[];
  readonly checking: boolean;
  /** Reads only; true when the read proved the held send and freed it. */
  check(row: HeldRow): Promise<boolean>;
  /** The person's warned Stop tracking. */
  stop(row: HeldRow): Promise<void>;
}
/** What names a held send to core again: its lock's name is made of these alone. */
const varsOf = (h: HeldRow): unknown => {
  const i = h.identity as Ident;
  return i.op === 'add' ? { press: i.p } : { id: i.a, host: i.h };
};
const oneNow = defineQuery<unknown, Address, string>(routes.one, { input: (id) => ({ params: { id } }), select: addressAnswer });
/** One address as it is now; null: gone; undefined: not read. */
async function readNow(id: string): Promise<Address | null | undefined> {
  try {
    const a = await oneNow.fetch(id);
    return a.id === id ? a : undefined;
  } catch (e) {
    return errorInfo(e).code === 'ADDRESS_NOT_FOUND' ? null : undefined;
  }
}

export function useWrite<V>(key: ChangeKey): Write<V> {
  const m = source.useMutation<Address, V>(key);
  useChangesVersion();
  const ref = useRef(m);
  ref.current = m;
  // Read at the press: two presses in one moment both see `running` false.
  const out = useRef(false);
  const [running, setRunning] = useState(false);
  const [checking, setChecking] = useState(false);
  // Each try of a create has a lock of its own, and a released one keeps its key stored for good: no later press has its
  // name. So the tries of a create that is over, or that a newer try stands for, are dropped with their keys.
  const endTries = useCallback(async (create: HeldRow['key'], but?: string) => {
    if (key !== 'create' || !create) return;
    for (const h of ref.current.held()) if (h.key === create && h.hold !== but) await ref.current.discard(varsOf(h) as V, h.hold);
  }, [key]);
  const run = useCallback(async (vars: V): Promise<WriteResult<Address>> => {
    if (out.current) return { outcome: 'not_sent' };
    out.current = true;
    setRunning(true);
    try {
      const r = await ref.current.mutateAsync(vars);
      const code = errorInfo(r).code ?? undefined;
      if (key === 'create') {
        const sent = (vars as CreateVars).key;
        if (r.outcome === 'done' || (r.outcome === 'failed' && code !== undefined && REPEAT_OVER.has(code))) await endTries(sent);
        else if (r.outcome === 'pending' && r.hold !== undefined) await endTries(sent, r.hold);
      }
      return { ...r, ...(code !== undefined ? { code } : {}) };
    } catch {
      // Core answered no outcome: it may have gone through, never "failed".
      return { outcome: 'pending' };
    } finally {
      out.current = false;
      setRunning(false);
    }
  }, [key, endTries]);
  const check = useCallback(async (row: HeldRow) => {
    setChecking(true);
    try {
      const i = row.identity as Ident;
      let proved = await ref.current.readBack({ hold: row.hold });
      if (!proved && i.op !== 'add') {
        const now = await readNow(i.a);
        proved = now !== undefined && shows(i, now) && (await ref.current.complete(varsOf(row) as V, row.hold));
        if (proved) void source.invalidate(['list', 'one']);
      }
      if (proved) await endTries(row.key);
      return proved;
    } finally {
      setChecking(false);
    }
  }, [endTries]);
  const stop = useCallback(async (row: HeldRow) => {
    await ref.current.dismissHeld(row);
    if (key !== 'create') return;
    await ref.current.discard(varsOf(row) as V, row.hold);
    await endTries(row.key);
  }, [key, endTries]);
  // One create is one notice, whatever became of its earlier tries: the newest stands for it. Only a create has a key.
  const held = m.held();
  return { run, running, held: held.filter((h, n) => !h.key || !held.slice(n + 1).some((x) => x.key === h.key)), checking, check, stop };
}
