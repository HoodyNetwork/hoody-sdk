// What the Hub knows of a server without asking for it: its kind, size, disk and the end of what is paid, as the row of any
// computer on it says them; and its paid plan, once any part of the Hub has read the plans (the menu does): the title, whether
// something is due, and the next date with its price. Every card and line that names a server draws from here (kit/thing
// serverThing). What is not known is absent, never 0.
import { useCallback, useSyncExternalStore } from 'react';
import { observeRead } from './api';
import { centsText, owesPayment, parseSubTerms, stopAhead } from './commerce-pure';
import { commerceRoutes } from './commerce';
import { alive, capture } from './ctx';
import { paidNotes, usePaidNotes, type PaidNotes } from './paid';
import { computerPresentation, rentalPresentation, serverCores, subscriptionPresentation, type ServerPresentation } from './server-display';
import { serversRoute } from './setup';
import { isRecord, recordOrEmpty } from './shape';

export interface ServerFacts {
  /** The server's id, to find its plan and its disk. Never shown. */
  readonly id?: string;
  readonly kind: NonNullable<ServerPresentation['kind']>;
  readonly cpu?: number;
  readonly ram?: number;
  /** GB. */
  readonly disk?: number;
  /** The speed of a whole machine's network; a shared server's is its plan's and no fact of its row. */
  readonly mbps?: number;
  /** The end of what is paid (ISO); none for a free server. */
  readonly until?: string;
  /** It ended or was set up anew: nothing on it can be started. */
  readonly ended?: true;
}

/** How a plan stands, where that is not simply "paid". `stops`: not renewed, its computers still run until then. */
export type PlanTrouble = 'unpaid' | 'stopping' | 'stops' | 'held' | 'start' | 'resuming' | 'setup' | 'stuck' | 'ending';
/** The one date to say of it. `price`: what is charged then. */
export interface PlanDate { readonly what: 'renews' | 'until' | 'was' | 'stops' | 'deleted'; readonly at: string; readonly price?: string }
export interface ServerPlan { readonly title?: string; readonly cpu?: number; readonly ram?: number; readonly disk?: number; readonly trouble?: PlanTrouble; readonly date?: PlanDate; /** Just upgraded: its size is not known until it is read again. */ readonly changed?: true }

const some = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : undefined);
const day = (x: unknown): string | undefined => (typeof x === 'string' && Date.parse(x) > 0 ? x : undefined);
/** The fields that are known. */
const known = <T extends object>(o: { readonly [K in keyof T]: T[K] | undefined }): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** A listed computer's server; undefined where the row says nothing about one. */
export function computerServerFacts(row: unknown): ServerFacts | undefined {
  const c = recordOrEmpty(row), s = recordOrEmpty(c.server), p = computerPresentation(row);
  if (!p.id && !isRecord(c.server)) return undefined;
  return known<ServerFacts>({
    id: p.id, kind: p.kind ?? 'server', cpu: some(p.cpu), ram: some(p.ram), disk: some(recordOrEmpty(s.specs).disk_gb),
    until: p.kind === 'free' ? undefined : day(s.expires_at), ended: c.server_expired === true ? true : undefined,
  });
}

/** One plan's row as the API sends it. */
export function planOf(row: unknown, now = Date.now()): ServerPlan {
  const s = recordOrEmpty(row), p = subscriptionPresentation(row), busy = !!s.active_operation_id;
  const paid = day(s.paid_through), gone = day(s.delete_at), ahead = stopAhead(s);
  const price = parseSubTerms(row)?.renewal?.chargeCents;
  let trouble: PlanTrouble | undefined, date: PlanDate | undefined;
  if (ahead) {
    trouble = 'stops';
    date = { what: ahead.deletes ? 'deleted' : 'stops', at: ahead.at };
  } else if (s.state === 'past_due') {
    trouble = busy ? 'stopping' : 'unpaid';
    date = paid ? { what: 'was', at: paid } : undefined;
  } else if (s.state === 'held') {
    trouble = owesPayment(s) ? 'held' : busy ? 'resuming' : 'start';
    const at = owesPayment(s) ? gone : paid;
    date = at ? { what: owesPayment(s) ? 'deleted' : 'until', at } : undefined;
  } else if (s.state === 'provisioning') trouble = 'setup';
  else if (s.state === 'active' && paid) {
    date = Date.parse(paid) < now ? { what: 'was', at: paid } : s.auto_renew === false ? { what: 'until', at: paid }
      : { what: 'renews', at: paid, ...(price === undefined ? {} : { price: centsText(price) }) };
  } else if (s.state === 'wiping') trouble = 'ending';
  else if (s.state === 'change_stuck') trouble = 'stuck';
  return known<ServerPlan>({ title: p.plan || undefined, cpu: some(p.cpu), ram: some(p.ram), disk: some(recordOrEmpty(recordOrEmpty(s.plan).resources).disk_limit_gb), trouble, date });
}

interface Read { readonly at: number; readonly row: Readonly<Record<string, unknown>> }
let of: string | null = null;
/** When the last answer that was the whole list was asked for. */
let wholeAt = 0;
/** By the plan's own id: a server's name can come back on another server. */
let rows: ReadonlyMap<string, Read> = new Map();
const seen = new Set<() => void>();
const subscribe = (f: () => void) => { seen.add(f); return () => void seen.delete(f); };
const NONE: ReadonlyMap<string, Read> = new Map();
const snapshot = () => (of === capture().account ? rows : NONE);

/** One page of the plans, whoever asked for it. A page that is the whole list replaces what was known. */
export function keepPlans(answer: unknown, account: string | null, at: number): void {
  const x = recordOrEmpty(answer);
  if (!Array.isArray(x.data)) return;
  const got = x.data.filter((r): r is Record<string, unknown> => isRecord(r) && typeof r.id === 'string');
  // An older read that answers after a whole newer list changes nothing.
  if (of === account && at < wholeAt) return;
  const whole = typeof x.total === 'number' && x.total <= got.length;
  if (whole || of !== account) wholeAt = whole ? at : 0;
  const next = new Map(whole || of !== account ? [] : rows);
  for (const row of got) {
    const had = of === account ? rows.get(String(row.id)) : undefined;
    next.set(String(row.id), had && had.at > at ? had : { at, row });
  }
  of = account;
  rows = next;
  for (const f of [...seen]) f();
}
observeRead(commerceRoutes.subsListRoute, (input) => {
  const ctx = input.ctx ?? capture(), at = Date.now();
  return (answer, failed) => { if (!failed && alive(ctx)) keepPlans(answer, ctx.account, at); };
});
export function resetServerFacts(): void { of = null; wholeAt = 0; rows = NONE; sizesOf = null; sizes = UNREAD; }

/** A server's size by its own row in the list of servers, the one its page draws. A computer's row says no disk of a whole machine. */
export type ServerOwnSize = Pick<ServerFacts, 'cpu' | 'ram' | 'disk' | 'mbps'>;
const UNREAD: ReadonlyMap<string, { readonly at: number; readonly size: ServerOwnSize }> = new Map();
let sizesOf: string | null = null;
let sizes = UNREAD;
const sizesNow = () => (sizesOf === capture().account ? sizes : UNREAD);

/** The list of servers, whoever asked for it, and when. A server that a realm's list leaves out keeps what was known; an answer
 *  asked for before the one that is kept changes nothing. */
export function keepServerSizes(answer: unknown, account: string | null, at: number): void {
  const list = recordOrEmpty(answer).data;
  if (!Array.isArray(list)) return;
  const next = new Map(sizesOf === account ? sizes : UNREAD);
  for (const row of list as unknown[]) {
    const r = recordOrEmpty(row), p = rentalPresentation(row), specs = recordOrEmpty(recordOrEmpty(r.server).specs);
    // The list keeps ended rentals too.
    if (!p.id || r.status === 'expired' || r.status === 'terminated' || (next.get(p.id)?.at ?? at) > at) continue;
    next.set(p.id, { at, size: known<ServerOwnSize>({ cpu: some(p.cpu), ram: some(p.ram), disk: some(recordOrEmpty(specs.disks).total_gb) ?? some(specs.disk_gb), mbps: p.kind === 'dedicated' ? some(recordOrEmpty(specs.network).bandwidth_mbps) : undefined }) });
  }
  sizesOf = account;
  sizes = next;
  for (const f of [...seen]) f();
}
/** For a part that reads the list of servers by a route of its own (the top bar's Free badge): its answers count too. */
export function hearServerSizes(route: Parameters<typeof observeRead>[0]): void {
  observeRead(route, (input) => {
    const ctx = input.ctx ?? capture(), at = Date.now();
    return (answer, failed) => { if (!failed && alive(ctx)) keepServerSizes(answer, ctx.account, at); };
  });
}
hearServerSizes(serversRoute);

/** A computer's server with the size its own page says, once any part of the Hub has read the servers; it sends nothing. */
export function useServerFacts(): (f: ServerFacts) => ServerFacts {
  const from = useSyncExternalStore(subscribe, sizesNow, sizesNow);
  return useCallback((f) => (f.id ? { ...f, ...from.get(f.id)?.size } : f), [from]);
}

/** Closed plans: they pay for no server any more. */
const CLOSED: ReadonlySet<unknown> = new Set(['host_wiped', 'terminated', 'delivery_failed']);

/** The plan that pays for a server, by the server's id. One paid after it was read is starting again, one upgraded since has
 *  another size: the old date and the old size are not said again, and the new ones are not known yet. */
export function serverPlan(id: string | undefined, from: ReadonlyMap<string, Read> = snapshot(), notes: PaidNotes = paidNotes()): ServerPlan | undefined {
  if (!id) return undefined;
  for (const [sub, r] of from) {
    if (r.row.server_id !== id || CLOSED.has(r.row.state)) continue;
    const note = Object.hasOwn(notes, sub) ? notes[sub] : undefined, plan = planOf(r.row);
    if (!note || r.at >= note.at) return plan;
    if (note.kind === 'upgrade') return { changed: true };
    const { date: _date, trouble, ...rest } = plan;
    return trouble ? { ...rest, trouble: 'resuming' } : rest;
  }
  return undefined;
}

/** Finds a server's plan among those the Hub has read; it sends nothing. */
export function useServerPlans(): (id: string | undefined) => ServerPlan | undefined {
  const from = useSyncExternalStore(subscribe, snapshot, snapshot), notes = usePaidNotes();
  return useCallback((id) => serverPlan(id, from, notes), [from, notes]);
}

/** Its size: the processor in words, memory and disk in GB. The plan's own figures count for a shared server. */
export const serverSize = (f: Pick<ServerFacts, 'kind' | 'cpu' | 'ram' | 'disk'>, plan?: ServerPlan) => {
  if (plan?.changed) return { cores: '', ram: undefined, disk: undefined };
  // A row that does not say its kind, with a plan that pays for it: a paid server.
  const kind = f.kind === 'server' && plan ? 'paid' : f.kind;
  const from = kind === 'paid' ? { ...f, ...known<ServerPlan>({ cpu: plan?.cpu, ram: plan?.ram, disk: plan?.disk }) } : f;
  return { cores: from.cpu ? serverCores(kind, from.cpu) : '', ram: from.ram, disk: from.disk };
};
