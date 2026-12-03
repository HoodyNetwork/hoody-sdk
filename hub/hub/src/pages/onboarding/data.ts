// The onboarding page's data: reads only, all through @core. The computer list (the shell's own read, one cache
// entry), while that list is empty the account's setup state, and while the person waits in line for a free server
// the plans on sale (core's plans route, the one Billing reads). The page sends nothing: every action that changes
// something lives on Home, Computers or Billing (the purchase is Billing's checkout).
import { commerce, commerceRules, computerHandle, computersPage, coreSource, pickComputer, realmSetOf, useCan, useCurrentComputer, useRealms, useSetupState } from '@core';
import { maskId } from '@kit';
import { useShellData } from '@kit/hooks';
import { useCallback, useMemo } from 'react';
import { firstName, phaseOf, workOf, type Reads, type Row } from './logic';

interface RawComputer {
  id?: unknown;
  name?: unknown;
  status?: unknown;
  project_id?: unknown;
  realm_ids?: unknown;
  server?: unknown;
  server_name?: unknown;
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' && v.length <= 80 ? v.trim() : undefined);

/** Where a list row runs: its server's city, country (a two-letter code only) and name, each when the row says it. */
export function placeOf(x: RawComputer): Row['place'] {
  const server = x.server && typeof x.server === 'object' && !Array.isArray(x.server) ? (x.server as Record<string, unknown>) : undefined;
  const city = text(server?.city);
  const country = text(server?.country);
  const flag = country && /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : undefined;
  const name = text(server?.name) ?? text(x.server_name);
  // A name that is a whole id never shows: it is masked as every id is.
  const shown = name && /^[0-9a-f]{24}$/i.test(name) ? maskId(name) : name;
  if (!city && !flag && !shown) return undefined;
  return { ...(city ? { city } : {}), ...(flag ? { flag } : {}), ...(shown ? { server: shown } : {}) };
}

/** A list row this page can show: an object with a non-empty string id. Anything else proves no computer. */
export function rowOf(r: unknown): Row | null {
  if (!r || typeof r !== 'object') return null;
  const x = r as RawComputer;
  if (typeof x.id !== 'string' || !x.id) return null;
  const named = typeof x.name === 'string' && x.name.trim() !== '';
  // The handle is built as Home and Computers build it; a computer without a name is shown by its masked id.
  const handle = computerHandle({ id: x.id, name: named ? (x.name as string) : x.id.slice(0, 8) });
  const phase = phaseOf(x.status);
  const place = placeOf(x);
  return { id: x.id, name: named ? (x.name as string) : maskId(x.id), handle, phase, ...(phase === 'making' ? { work: workOf(x.status) } : {}), ...(place ? { place } : {}) };
}

/**
 * The rows of the selected realm. The list answer can be the whole account's: core's one rule decides (pickComputer
 * answers a row asked for by its own id only when the realm holds it), as Home and the shell's picker do.
 */
export function inRealm(rows: readonly unknown[], realm: string): unknown[] {
  return rows.filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const x = r as RawComputer;
    if (typeof x.id !== 'string' || !x.id) return false;
    const c = { id: x.id, status: x.status, project_id: typeof x.project_id === 'string' ? x.project_id : '', realm_ids: realmSetOf(x.realm_ids) ?? [] };
    return pickComputer([c], { realm, remembered: x.id }) === c;
  });
}

export interface Onboarding {
  reads: Reads;
  /** The person's first name, in an account session. */
  name?: string;
  /** The rejection of the read that failed (the list's first read, or the setup state's), for the error's details. */
  error: unknown;
  /** A read again failed while an earlier answer is kept: the page shows that answer as old, with Check again. */
  stale: boolean;
  /** That read's rejection, for the band's details. */
  staleError: unknown;
  /** Reads the list (and the setup state while it is read) again. */
  reread: () => void;
}

type Refetch = (o: { cancelRefetch: false }) => unknown;
/** Reads again without cancelling a read still under way: a poll that cancelled a slow read would never see its answer. */
export function rereadAll(list: Refetch, setup: Refetch, readSetup: boolean): void {
  void list({ cancelRefetch: false });
  if (readSetup) void setup({ cancelRefetch: false });
}

/** Whether a read again failed over a kept answer (a first read that failed keeps none: that is the error band). */
export function staleRead(...reads: Array<{ isRefetchError: boolean; data: unknown }>): boolean {
  return reads.some((r) => r.isRefetchError && r.data !== undefined);
}

export function useOnboarding(): Onboarding {
  const account = useCan('account');
  const shell = useShellData();
  const current = useCurrentComputer();
  const list = computersPage.use(undefined);
  const realm = useRealms().selected;
  const rows = useMemo(() => (list.data ? inRealm(list.data.rows, realm).map(rowOf).filter((x): x is Row => x !== null) : undefined), [list.data, realm]);
  const whole = list.data?.complete === true;
  const empty = !!rows && rows.length === 0 && whole;
  // Read only while the account has no computer here: it says why (a claimed server, an invite wall, no room).
  const setup = useSetupState({ enabled: account && empty });
  const listRefetch = list.refetch;
  const setupRefetch = setup.refetch;
  const reread = useCallback(() => rereadAll(listRefetch, setupRefetch, account && empty), [listRefetch, setupRefetch, account, empty]);
  const reads: Reads = {
    // A failed refetch keeps the last rows (core restores them): only a first read that fails has none.
    rows: rows ?? (list.isError ? null : undefined),
    whole,
    setup: !empty || !account ? undefined : (setup.data ?? (setup.isError ? null : undefined)),
    account,
    currentId: current?.container.id,
  };
  // The rejection behind an 'unread' stage: the list's first read, or the setup read while the list is empty.
  const error = !rows ? list.error : empty && account && !setup.data && setup.isError ? setup.error : null;
  const kept = [list, ...(account && empty ? [setup] : [])];
  const stale = staleRead(...kept);
  const staleError = kept.find((r) => r.isRefetchError && r.data !== undefined)?.error ?? null;
  return { reads, name: account ? firstName(shell.account?.name) : undefined, error, stale, staleError, reread };
}

/** The plans read's language: the Hub's, in the API's codes (as Billing asks it). */
const planLocale = () => ({ zht: 'zh-TW', br: 'pt-BR' })[commerceRules.lang()] ?? commerceRules.lang();

/** A catalogue row with its billing terms parsed at the boundary (core's parser; malformed and repeated terms dropped),
 *  the raw list left behind. Anything that is not an object stays as it was (planOffers' validPlan drops it). */
export function withTerms(p: unknown): unknown {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return p;
  const { billing_terms: raw, ...rest } = p as Record<string, unknown>;
  return { ...rest, terms: commerceRules.parsePlanBillingTerms(raw) };
}

/** The plans read's answer: its `data.plans` list, terms parsed; an answer without that list is a failed read (never
 *  "nothing on sale" on a guess). */
export function selectPlans(r: unknown): unknown[] {
  const d = r && typeof r === 'object' ? (r as { data?: unknown }).data : undefined;
  const plans = d && typeof d === 'object' ? (d as { plans?: unknown }).plans : undefined;
  if (!Array.isArray(plans)) throw new Error('BAD_LIST');
  return plans.map(withTerms);
}

const source = coreSource('onboarding', {
  reads: {
    plans: { route: commerce.commerceRoutes.plansRoute, input: () => ({ query: { locale: planLocale() } }), select: selectPlans },
  },
});

/** The plans on sale (core's plans route, as Billing reads it). Read only while `enabled`: the choice is shown. */
export const usePlans = (enabled: boolean) => source.useQuery<unknown[]>('plans', undefined, { enabled });
