// The words of free addresses: an address's state and its plain note, what it opens, and each refusal's sentence.
import { computerPresentation, computersMore, useComputersAll, useOthersProject } from '@core';
import { formatDateTime, useComputerChoice, useNow, useStrings, type Tone, type Translate } from '@kit';
import { useMemo } from 'react';
import type { WriteResult } from '../data';
import { countryOf } from '../parts/ComputerChoice';
import { useAddressLimits } from './limits';
import { shownOf, waitUntil, type Address, type AddressDomain, type AddressLimits, type AddressTarget, type Shown } from './logic';
import strings from './strings.en.json';

export type T = Translate<typeof strings>;

export const STATE_TONE: Readonly<Record<Shown, Tone>> = {
  live: 'ok', getting_ready: 'info', moving: 'info', off: 'neutral', detached: 'warn', frozen: 'danger', suspended: 'warn', other: 'neutral',
};

const isHex = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{24}$/.test(v);
const colorOf = (c: object): string | null => ('color' in c && typeof c.color === 'string' ? c.color : null);
export interface ComputerRow { readonly id: string; readonly name: string; readonly running: boolean; /** Known not to run; false too while its state was not read. */ readonly off: boolean; readonly project: string; readonly server: string | undefined; /** Its colour, for the square beside its name. */ readonly color: string | null }

/** The account's computers for the picker, and their names. A computer not listed here is "Another computer". */
export function useComputers() {
  const t = useStrings(strings);
  const all = useComputersAll();
  const choice = useComputerChoice();
  const { isOthers, reading: ownersReading } = useOthersProject();
  const rows = useMemo(() => (all.rows ?? []).filter((c) => isHex(c.id) && typeof c.name === 'string'), [all.rows]);
  const choices = useMemo(
    () => rows.map((c) => {
      const placement = computerPresentation(c);
      return {
        ...choice(
          { id: c.id as string, name: c.name as string, status: c.status, placement, ...(typeof c.server_name === 'string' ? { server_name: c.server_name } : {}) },
          // In a project shared with this account: only its owner can put an address on it.
          typeof c.project_id === 'string' && isOthers(c.project_id) ? { disabledReason: t('refusal.ADDRESS_OWNER_ONLY') } : undefined,
        ),
        // The place's flag, beside its city in the dropdown.
        ...countryOf(c),
      };
    }),
    [rows, choice, isOthers, t],
  );
  const byId = useMemo(() => new Map<string, ComputerRow>(rows.map((c, i) => [c.id as string, {
    id: c.id as string, name: c.name as string, running: choices[i]?.running === true, off: typeof c.status === 'string' && c.status !== 'running',
    project: typeof c.project_id === 'string' ? c.project_id : '', server: typeof c.server_name === 'string' ? c.server_name : undefined, color: colorOf(c),
  }])), [rows, choices]);
  return { choices, byId, loading: all.loading, more: computersMore(all), ownersReading, failed: all.failed, error: all.error, retry: all.retry };
}
export type Computers = ReturnType<typeof useComputers>;

export const nameOf = (t: T, byId: Computers['byId'], id: string | null): string => (id ? byId.get(id)?.name : undefined) ?? t('computer.other');

/** "Take off atlas". A computer that is not in the list (another realm, still loading) has no name to say here, and it need not
 *  be the one the page shows: then it is "its computer". */
export const detachText = (t: T, name: string | undefined): string => (name ? t('act.detach', { name }) : t('manage.detach'));

/** What an address opens: the app by its name when it is known, its port as the detail; a script by its path. */
export function opensText(t: T, x: AddressTarget, app?: string | null): string {
  if (x.protocol === 'exec') return t('opens.script', { path: x.path });
  return app ? t('opens.app', { app, port: x.port }) : t('opens.port', { port: x.port });
}

/** The computer an address is published on, when that is known not to run: nobody can open the address then. */
export const asleepOn = (a: Address, byId: Computers['byId']): ComputerRow | null => {
  const c = shownOf(a) === 'live' && a.computerId ? byId.get(a.computerId) : undefined;
  return c?.off ? c : null;
};
/** An address's state as every place says it: "Online" only while its computer isn't known to be stopped. */
export function saysOf(t: T, a: Address, byId: Computers['byId']): { readonly word: string; readonly tone: Tone } {
  const c = asleepOn(a, byId);
  if (c) return { word: t('state.asleepOn', { name: c.name }), tone: 'warn' };
  const shown = shownOf(a);
  return { word: t(`state.${shown}`), tone: STATE_TONE[shown] };
}

/** The one plain sentence under an address that needs one; null: it is live and nothing is on its way. */
export function noteOf(t: T, a: Address, byId: Computers['byId']): string | null {
  const shown = shownOf(a);
  const asleep = asleepOn(a, byId);
  if (asleep) return t('note.asleep', { name: asleep.name });
  // A move of an address that does not open now goes on, and keeps other changes waiting.
  const movePending = a.move?.phase === 'preparing' ? ` ${t('note.movePending')}` : '';
  switch (shown) {
    case 'getting_ready': return t('note.getting_ready');
    case 'off': return `${a.domainOff ? `${t('note.domainOff', { domain: a.domain })}${a.enabled ? '' : ` ${t('note.staysOff')}`}` : t('note.off')}${movePending}`;
    // Turned off by its owner: what it waits for does not open it again.
    case 'detached': return a.enabled ? t('note.detached') : `${t('note.detached')} ${t('note.staysOff')}`;
    case 'frozen': return a.frozenReason ? t('note.frozen', { reason: a.frozenReason }) : t('note.frozenPlain');
    case 'suspended': return `${a.enabled ? t('note.suspended') : `${t('note.suspendedOff')} ${t('note.staysOff')}`}${movePending}`;
    case 'moving': {
      // A computer outside the open realm has no id here, and one not in the list has no name: said without names then.
      const from = a.move?.from ? byId.get(a.move.from)?.name : undefined;
      const to = a.move?.to ? byId.get(a.move.to)?.name : undefined;
      if (a.move?.phase === 'preparing') return from && to ? t('note.moving', { from, to }) : t('note.movingOther');
      return to ? t('note.finishing', { to }) : t('note.finishingOther');
    }
    default:
      if (a.move?.phase !== 'cancelled') return null;
      return t(a.move.reason === 'timed_out' ? 'note.timedOut' : a.move.reason === 'computer_lost' ? 'note.lost' : 'note.moveEnded', { name: nameOf(t, byId, a.computerId) });
  }
}

/** The limits with the clock read into them. */
export interface LimitsNow {
  readonly limits: AddressLimits | null;
  /** No change is left: when the next one is possible. */
  readonly changeAt: string | null;
  /** Changes are left, but there were many in a short time: when the next new address is possible, or one can be put on a
   *  computer again. Turning on, another app and a move are not held back here: only the API knows whether they must wait. */
  readonly soonAt: string | null;
  /** When the next new name is possible; null: now. */
  readonly nameAt: string | null;
  /** A wait of these numbers that is over: they are old now. */
  readonly passed: string | null;
  /** Every address of the plan is in use. */
  readonly full: boolean;
}
export function useLimitsNow(): LimitsNow {
  const limits = useAddressLimits();
  // The clock runs only while a wait is ahead, so a control comes back by itself when it ends.
  const waiting = Boolean(limits?.nextChangeAt || limits?.nextNewNameAt);
  const now = useNow(waiting, 5_000);
  const next = waitUntil(limits?.nextChangeAt, now);
  return {
    limits,
    changeAt: limits?.changesLeft === 0 ? next : null, soonAt: limits?.changesLeft === 0 ? null : next,
    nameAt: waitUntil(limits?.nextNewNameAt, now),
    passed: [limits?.nextChangeAt, limits?.nextNewNameAt].find((v) => v && waitUntil(v, now) === null) ?? null,
    full: limits !== null && limits.used !== null && limits.used >= limits.total,
  };
}
/** Turning an address off, taking it off its computer or deleting it uses the last change for now (or none is left). */
export const lastChange = (l: LimitsNow): boolean => l.changeAt !== null || l.limits?.changesLeft === 1 || l.limits?.changesLeft === 0;
export const at = (iso: string): string => formatDateTime(iso);
/** A larger plan is what every domain asks for. */
export const needsPlan = (domains: readonly AddressDomain[]): boolean => domains.length > 0 && domains.every((d) => !d.usable && d.reason === 'plan');
/** Why no domain takes a new address; undefined: one does. Only a plan too small for all of them is said as that. */
export const noDomainText = (t: T, domains: readonly AddressDomain[]): string | undefined =>
  domains.some((d) => d.usable) ? undefined : t(needsPlan(domains) ? 'need.noDomain' : 'need.domainsFull');
/** Why no address can be created now; undefined: one can. No domain comes first: a larger plan or a wait would not help then. */
export function createOffText(t: T, l: LimitsNow): string | undefined {
  const noDomain = noDomainText(t, l.limits?.domains ?? []);
  if (noDomain) return noDomain;
  if (l.full) return t('limit.full', { total: l.limits?.total ?? 0 });
  return l.changeAt ? t('limit.wait', { at: at(l.changeAt) }) : l.soonAt ? t('limit.soon', { at: at(l.soonAt) }) : undefined;
}

/** Every refusal code with a sentence of its own (refusal.<CODE>). */
const SAID = new Set([
  'ADDRESS_LIMIT_REACHED', 'ADDRESS_PLAN_REQUIRED', 'ADDRESS_NAME_INVALID', 'ADDRESS_NAME_TAKEN', 'ADDRESS_NAME_RESERVED', 'ADDRESS_PORT_RESERVED', 'ADDRESS_TARGET_NOT_ALLOWED', 'ADDRESS_OWNER_ONLY', 'ADDRESS_FROZEN',
  'ADDRESS_DOMAIN_UNAVAILABLE', 'ADDRESS_DOMAIN_FULL', 'ADDRESS_COMPUTER_NOT_READY', 'COMPUTER_NOT_FOUND', 'SUBSERVER_DORMANT', 'ADDRESS_NOT_FOUND', 'ADDRESS_MOVE_IN_PROGRESS',
  'ADDRESS_MOVE_NOT_CANCELLABLE', 'ADDRESS_NAME_GENERATION_FAILED', 'ADDRESSES_DISABLED', 'ADDRESS_DELETED', 'IDEMPOTENCY_KEY_REUSED', 'RATE_LIMIT_EXCEEDED', 'READ_BACK_FIRST', 'HELD_BY_OTHER', 'BUSY',
]);
const DELETING = new Set(['PROJECT_DELETION_IN_PROGRESS', 'ACCOUNT_DELETION_IN_PROGRESS', 'SERVER_DELETION_IN_PROGRESS']);
/** The sentence for a refusal, or null (what was tried is said then, with the kit's Details). */
export function refusalText(t: T, r: Pick<WriteResult, 'refusalData'> & { readonly code?: string }): string | null {
  if (r.code === 'ADDRESS_CHANGE_LIMIT') {
    const when = r.refusalData?.retry_at?.[0];
    if (!when) return t('refusal.ADDRESS_CHANGE_LIMIT');
    const which = r.refusalData?.limit?.[0];
    if (which === 'hour' || which === 'minute') return t('limit.soon', { at: at(when) });
    return t(which === 'move' ? 'refusal.move_at' : which === 'new_names' ? 'refusal.names_at' : 'refusal.ADDRESS_CHANGE_LIMIT_at', { at: at(when) });
  }
  if (r.code && DELETING.has(r.code)) return t('refusal.DELETION');
  // The API's brake on many writes of any kind, not this feature's own limit.
  if (r.code === 'WRITE_SLOWDOWN') return t('refusal.RATE_LIMIT_EXCEEDED');
  return r.code && SAID.has(r.code) ? t(`refusal.${r.code}` as never) : null;
}
