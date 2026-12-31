// The onboarding page's data: reads only, all through @core. The computer list (the shell's own read, one cache
// entry), while that list is empty the account's setup state, and while the person waits in line for a free server
// the plans on sale (core's plans route, the one Billing reads). This file sends nothing: every action that changes
// something lives on Home, Computers or Billing (the purchase is Billing's checkout; Start of a stopped computer is
// Computers' own part, view.tsx).
import { computerPresentation, serverDisplay, commerce, commerceRules, computerSel, computersPage, coreSource, pickComputer, realmSetOf, useCan, useCurrentComputer, useRealms, useSetupState } from '@core';
import { routes } from './routes';
import { maskId } from '@kit';
import { useShellData } from '@kit/hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { listingsOf, type Listing } from '../billing/links';
import { firstName, phaseOf, planOffers, workOf, type Reads, type Row } from './logic';
import { metalOffer, sharedOffer, type MetalOffer, type OfferRead, type SharedOffer } from './offers';

interface RawComputer {
  id?: unknown;
  name?: unknown;
  status?: unknown;
  project_id?: unknown;
  realm_ids?: unknown;
  server?: unknown;
  server_name?: unknown;
  server_expired?: unknown;
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' && v.length <= 80 ? v.trim() : undefined);

/** Where a list row runs: its server's city, country (a two-letter code only) and name, each when the row says it. */
export function placeOf(x: RawComputer): Row['place'] {
  const server = x.server && typeof x.server === 'object' && !Array.isArray(x.server) ? (x.server as Record<string, unknown>) : undefined;
  const facts = computerPresentation(x);
  const city = facts.city;
  const country = text(server?.country);
  const flag = country && /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : undefined;
  if (!city && !flag && !facts.display && !facts.id && !server?.name && !x.server_name && !facts.cpu && !facts.ram) return undefined;
  const label = serverDisplay(facts);
  const shown = label.label;
  return { ...(city && !label.includesCity ? { city } : {}), ...(flag ? { flag } : {}), ...(shown ? { server: shown } : {}) };
}

/** A list row this page can show: an object with a non-empty string id. Anything else proves no computer. */
export function rowOf(r: unknown): Row | null {
  if (!r || typeof r !== 'object') return null;
  const x = r as RawComputer;
  if (typeof x.id !== 'string' || !x.id) return null;
  const named = typeof x.name === 'string' && x.name.trim() !== '';
  // The handle names this one computer in a link (core computerSel); a computer without a name is shown by its masked id.
  const handle = computerSel({ id: x.id, name: named ? (x.name as string) : x.id.slice(0, 8) });
  const phase = phaseOf(x.status);
  const place = placeOf(x);
  return { id: x.id, name: named ? (/^[a-f0-9]{24}$/i.test(x.name as string) ? maskId(x.name as string) : x.name as string) : maskId(x.id), handle, phase, ...(phase === 'making' ? { work: workOf(x.status) } : {}), ...(phase === 'stopped' && String(x.status).toLowerCase() === 'paused' ? { paused: true as const } : {}), ...(x.server_expired === true ? { expired: true as const } : {}), ...(place ? { place } : {}) };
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
    // The last answer first: a failed background read keeps it; only a read with no answer at all is unread (null).
    setup: !empty || !account ? undefined : setup.data ?? (setup.isError ? null : undefined),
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
  const { billing_terms: raw, sale, ...rest } = p as Record<string, unknown>;
  return { ...rest, terms: commerceRules.parsePlanBillingTerms(raw), ...(sale ? { sale: commerceRules.parsePlanSale(p) } : {}) };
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

// The bare-metal market, by Billing's own row rule. Both rails: the cheapest machine can be on either.
const market = coreSource('onboarding-market', {
  reads: {
    stock: { route: commerce.commerceRoutes.stockRoute, select: (r) => listingsOf('stock', r) },
    offers: { route: commerce.commerceRoutes.offersRoute, select: (r) => listingsOf('offer', r) },
  },
});

/** The two offers a new account is shown (Offers.tsx), each from its own read; a read that failed over an earlier
 *  answer counts as failed, so no old price is shown. `shared` and `metal`: which of the two this session may buy. */
export function useOffers(shared: boolean, metal: boolean): { shared: OfferRead<SharedOffer>; metal: OfferRead<MetalOffer> } {
  const plans = usePlans(shared);
  const stock = market.useQuery<Listing[]>('stock', undefined, { enabled: metal });
  const offers = market.useQuery<Listing[]>('offers', undefined, { enabled: metal });
  const list = useMemo(() => (plans.data ? planOffers(plans.data) : undefined), [plans.data]);
  const sharedRead = useMemo(() => sharedOffer({ data: list, isError: plans.isError }), [list, plans.isError]);
  const metalRead = useMemo(() => metalOffer({ data: stock.data, isError: stock.isError }, { data: offers.data, isError: offers.isError }), [stock.data, stock.isError, offers.data, offers.isError]);
  return { shared: sharedRead, metal: metalRead };
}

// The destination pages own the forms. Read just the evidence that their setup links are useful here.
// A missing count, a conflicting row or an unreadable flag is never permission to make an offer.
function object(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  return undefined;
}
function count(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
}

export function mailAvailable(raw: unknown): boolean {
  const items = object(object(raw)?.data)?.items;
  if (!Array.isArray(items)) return false;
  const rows = items.map(object).filter((x) => x?.key === 'max_mailboxes');
  const slots = rows[0];
  return rows.length === 1 && slots?.kind === 'count' && count(slots.max) && count(slots.used) && slots.used < slots.max;
}

export function domainOption(raw: unknown): 'manage' | 'find' | null {
  const limits = object(object(raw)?.data);
  const slots = object(limits?.domains_held);
  if (!limits || !slots || !count(slots.used) || !count(slots.max) || slots.max === 0) return null;
  if (slots.used > 0 && limits.dns_writes_enabled === true) return 'manage';
  const daily = object(limits.registrations_day);
  return limits.purchase_enabled === true && slots.used < slots.max && daily && count(daily.used) && count(daily.max) && daily.used < daily.max ? 'find' : null;
}

const options = coreSource('onboarding-options', {
  reads: {
    mail: { route: routes.mail, select: mailAvailable },
    domains: { route: routes.domains, select: domainOption },
  },
});

/** How long the list of first steps waits for the reads below: most of its steps need neither. */
export const OPTIONS_WAIT_MS = 3000;

/** What the account may set up. `waiting`: a first answer is still out (a read that failed once is not waited for, and
 *  no read longer than OPTIONS_WAIT_MS: its row then joins the list when it answers). */
export function useOptions(mail: boolean, domains: boolean) {
  const m = options.useQuery<boolean>('mail', undefined, { enabled: mail });
  const d = options.useQuery<ReturnType<typeof domainOption>>('domains', undefined, { enabled: domains });
  const out = (mail && m.isLoading && m.failureCount === 0) || (domains && d.isLoading && d.failureCount === 0);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!out) return;
    const timer = setTimeout(() => setLate(true), OPTIONS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [out]);
  return {
    mailbox: mail && !m.isError && m.data === true,
    domain: domains && !d.isError ? d.data : null,
    waiting: out && !late,
  };
}
