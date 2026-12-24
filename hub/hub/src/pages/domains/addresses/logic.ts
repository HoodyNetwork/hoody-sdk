// Free addresses: the page's shapes and the one parser of each answer. An answer that does not parse, or that contradicts
// itself, is a failed read (it throws), never a guess. No limit number lives here or in a text: they come from the limits read.
import { recordOrUndefined as rec } from '@core';

const BAD = { kind: 'unavailable', status: 0, code: 'BAD_ANSWER' } as const;
const HEX = /^[0-9a-f]{24}$/;
const ID = /^ad_[0-9a-f]{24}$/;

export type AddressTarget = { readonly protocol: 'http' | 'https'; readonly port: number } | { readonly protocol: 'exec'; readonly path: string };
export type AddressState = 'getting_ready' | 'live' | 'off' | 'detached' | 'frozen' | 'suspended';
const STATES: readonly AddressState[] = ['getting_ready', 'live', 'off', 'detached', 'frozen', 'suspended'];
export type MovePhase = 'preparing' | 'switching' | 'grace' | 'closing' | 'cancelled';
const PHASES: readonly MovePhase[] = ['preparing', 'switching', 'grace', 'closing', 'cancelled'];
export interface AddressMove {
  readonly phase: MovePhase;
  readonly from: string | null;
  readonly to: string | null;
  readonly canCancel: boolean;
  /** Why a move ended by itself (phase cancelled). */
  readonly reason: 'timed_out' | 'computer_lost' | null;
}
export interface Address {
  readonly id: string;
  readonly url: string;
  /** The host name, as people write it. */
  readonly host: string;
  readonly domain: string;
  readonly label: string;
  /** 'other': a state this Hub does not know. */
  readonly state: AddressState | 'other';
  /** The whole address domain is off (state off), not the owner's switch. */
  readonly domainOff: boolean;
  readonly frozenReason: string | null;
  /** The owner's switch; it stays as set while the address is detached, frozen or suspended. */
  readonly enabled: boolean;
  readonly target: AddressTarget;
  /** null: on no computer. During a move, the new computer. */
  readonly computerId: string | null;
  readonly move: AddressMove | null;
  readonly createdAt: string;
}

const text = (v: unknown): string => {
  if (typeof v !== 'string' || v === '') throw BAD;
  return v;
};
const hexOrNull = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' || !HEX.test(v)) throw BAD;
  return v;
};
export const isPort = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 65535;

function targetOf(v: unknown): AddressTarget {
  const x = rec(v);
  if (x?.protocol === 'exec' && typeof x.path === 'string' && x.path.startsWith('/')) return { protocol: 'exec', path: x.path };
  if ((x?.protocol === 'http' || x?.protocol === 'https') && isPort(x.port)) return { protocol: x.protocol, port: x.port };
  throw BAD;
}
function moveOf(v: unknown): AddressMove | null {
  if (v === null || v === undefined) return null;
  const x = rec(v);
  const phase = PHASES.find((p) => p === x?.phase);
  if (!x || !phase) throw BAD;
  return {
    phase, from: hexOrNull(x.from_computer_id), to: hexOrNull(x.to_computer_id),
    // Only a move still being prepared can be taken back, whatever the flag says.
    canCancel: phase === 'preparing' && x.can_cancel === true,
    reason: x.reason === 'timed_out' || x.reason === 'computer_lost' ? x.reason : null,
  };
}

/** One address of an answer. Its url must be the https address of its own name. */
export function addressOf(v: unknown): Address {
  const x = rec(v);
  if (!x || typeof x.id !== 'string' || !ID.test(x.id) || typeof x.enabled !== 'boolean') throw BAD;
  const label = text(x.label);
  const domain = text(x.domain);
  const host = `${label}.${domain}`;
  if (x.url !== `https://${host}/`) throw BAD;
  const state = STATES.find((s) => s === x.state) ?? 'other';
  const computerId = hexOrNull(x.computer_id);
  if ((state === 'live' || state === 'getting_ready') && computerId === null) throw BAD;
  return {
    id: x.id, url: x.url, host, domain, label, state,
    domainOff: state === 'off' && x.state_reason === 'domain_off',
    frozenReason: state === 'frozen' && typeof x.frozen_reason === 'string' && x.frozen_reason.trim() !== '' ? x.frozen_reason : null,
    enabled: x.enabled, target: targetOf(x.target), computerId, move: moveOf(x.move), createdAt: text(x.created_at),
  };
}
/** The address of a one-address answer ({data: {...}}). */
export const addressAnswer = (raw: unknown): Address => addressOf(rec(raw)?.data);

export interface AddressPage {
  readonly items: readonly Address[];
  readonly nextCursor: string | null;
}
export function pageOf(raw: unknown): AddressPage {
  const d = rec(rec(raw)?.data);
  const next = d?.next_cursor;
  if (!Array.isArray(d?.addresses) || !(next === null || next === undefined || (typeof next === 'string' && next !== ''))) throw BAD;
  return { items: d.addresses.map(addressOf), nextCursor: next ?? null };
}

export type AddressPlan = 'free' | 'plus' | 'pro' | 'bare_metal';
const PLANS: readonly AddressPlan[] = ['free', 'plus', 'pro', 'bare_metal'];
/** Why a domain takes no new address: a larger plan is needed, or none for now ('other': a reason this Hub does not know). */
export type DomainReason = 'plan' | 'full' | 'unavailable' | 'other';
const DOMAIN_REASONS: readonly DomainReason[] = ['plan', 'full', 'unavailable'];
export interface AddressDomain {
  readonly name: string;
  readonly usable: boolean;
  /** null: usable. */
  readonly reason: DomainReason | null;
  readonly minPlan: AddressPlan | null;
}
export interface AddressLimits {
  /** Some domain takes new addresses. False says nothing about the addresses there: they keep opening. */
  readonly enabled: boolean;
  readonly domains: readonly AddressDomain[];
  readonly plan: AddressPlan | null;
  readonly total: number;
  /** null: not said (an access key limited to realms gets no account-wide numbers); so are the four below. */
  readonly used: number | null;
  readonly changesPerDay: number;
  readonly changesLeft: number | null;
  /** When the next change of every kind is possible; null: now, or not said. With changes left it is only the pace of new
   *  addresses and moves (so many an hour, so many a minute): turning on and another app don't wait for it. */
  readonly nextChangeAt: string | null;
  readonly newNamesPerMonth: number;
  readonly newNamesLeft: number | null;
  readonly nextNewNameAt: string | null;
}
export function limitsOf(raw: unknown): AddressLimits {
  const d = rec(rec(raw)?.data);
  const count = (v: unknown): number => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) throw BAD;
    return v;
  };
  const countOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : count(v));
  const time = (v: unknown): string | null => {
    if (v === null || v === undefined) return null;
    if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) throw BAD;
    return v;
  };
  const plan = (v: unknown): AddressPlan | null => PLANS.find((p) => p === v) ?? null;
  if (!d || typeof d.enabled !== 'boolean' || !Array.isArray(d.domains)) throw BAD;
  return {
    enabled: d.enabled,
    domains: d.domains.map((v: unknown) => {
      const x = rec(v);
      const usable = x?.usable === true;
      return { name: text(x?.name), usable, reason: usable ? null : DOMAIN_REASONS.find((r) => r === x?.reason) ?? 'other', minPlan: plan(x?.min_plan) };
    }),
    plan: plan(d.plan),
    total: count(d.total), used: countOrNull(d.used),
    changesPerDay: count(d.changes_per_day), changesLeft: countOrNull(d.changes_left), nextChangeAt: time(d.next_change_at),
    newNamesPerMonth: count(d.new_names_per_month), newNamesLeft: countOrNull(d.new_names_left), nextNewNameAt: time(d.next_new_name_at),
  };
}

export type NameReason = 'invalid' | 'reserved' | 'taken' | 'yours' | 'yours_deleted' | 'frozen';
const REASONS: readonly NameReason[] = ['invalid', 'reserved', 'taken', 'yours', 'yours_deleted', 'frozen'];
export interface NameCheck {
  readonly domain: string;
  readonly label: string;
  readonly available: boolean;
  /** 'other': a reason this Hub does not know. */
  readonly reason: NameReason | 'other' | null;
}
export function nameCheckOf(raw: unknown): NameCheck {
  const d = rec(rec(raw)?.data);
  if (!d || typeof d.available !== 'boolean') throw BAD;
  const reason = d.reason === null || d.reason === undefined ? null : REASONS.find((r) => r === d.reason) ?? 'other';
  // Free with a reason against it, or refused with none, says nothing.
  if (d.available ? reason !== null && reason !== 'yours_deleted' : reason === null || reason === 'yours_deleted') throw BAD;
  return { domain: text(d.domain), label: text(d.label), available: d.available, reason };
}
export function suggestionOf(raw: unknown): { readonly domain: string; readonly label: string } {
  const d = rec(rec(raw)?.data);
  return { domain: text(d?.domain), label: text(d?.label) };
}

/** A name's shape as the API takes it: 6 to 48 of a-z, 0-9 and single hyphens, a letter first, no hyphen last. */
export const labelOk = (v: string): boolean => v.length >= 6 && v.length <= 48 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(v);
/** A script's path as the API takes it: rooted, plain characters (no %, query or fragment), no empty, "." or ".." part. */
export const pathOk = (v: string): boolean =>
  v.length <= 512 && /^\/[a-zA-Z0-9/\-_.!~*'():@&=+$,;[\]]*$/.test(v) && !v.includes('//') && !v.split('/').some((p) => /^\.\.?(?:;|$)/.test(p));

/** Ports the computer's built-in programs use: the API refuses an address to one, also while the person's own app is on it.
 *  Only to say so before sending; the API decides. */
const RESERVED: readonly (readonly [from: number, to: number])[] = [
  [4, 5], [44, 46], [48, 48], [50, 50], [55, 55], [59, 62], [74, 78], [500, 500], [3971, 3971], [3998, 4099], [4501, 4550], [5601, 5650], [8501, 8550],
  [12001, 13999], [23333, 23333], [30000, 39999], [60001, 65535],
];
export const portReserved = (port: number): boolean => RESERVED.some(([from, to]) => port >= from && port <= to);
export const targetReserved = (x: AddressTarget | null): boolean => x !== null && x.protocol !== 'exec' && portReserved(x.port);

/** One target as one word, for comparing. */
export const targetKey = (x: AddressTarget): string => (x.protocol === 'exec' ? `exec:${x.path}` : `${x.protocol}:${x.port}`);

/** A move that is still under way (a move that ended by itself is only a note). */
export const moving = (a: Pick<Address, 'move'>): boolean => a.move !== null && a.move.phase !== 'cancelled';
/** Something about the address is on its way: read it again every few seconds. */
export const busy = (a: Address): boolean => a.state === 'getting_ready' || moving(a);
/** The one state a person sees: a stop first, then a move, then getting ready or live. */
export type Shown = AddressState | 'moving' | 'other';
export const shownOf = (a: Address): Shown => ((a.state === 'live' || a.state === 'getting_ready') && moving(a) ? 'moving' : a.state);

/** When the next change is possible, while that is still ahead of `now`; null: now (or not known). */
export const waitUntil = (at: string | null | undefined, now: number): string | null => (at && Date.parse(at) > now ? at : null);
