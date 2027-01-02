// Public hrefs of Billing and of Plans, the page of its own that this folder draws as well (pages/plans): the only file other
// pages may import from this folder. Billing has the wallet and the documents (`?view=wallet|documents`, none is the wallet), and
// in the terminal the machines for rent (`?view=servers`; on the web they stand under the plans). Plans is '/plans'; its old
// addresses lead there (@kit/plansAddress). A checkout is addressed by what it buys: a plan (version or family id), a
// subscription by its short handle, or by its whole id where the person picked one server (the Plans columns: an ending may be
// shared), a bare-metal listing by its opaque id. `view` is what stands behind the drawer, and `from` the page the drawer
// returns to (that view when the link names none).
import { PLANS_PATH } from '@kit/plansAddress';

export type CheckoutKind = 'buy' | 'pay' | 'upgrade' | 'rent' | 'reserve';

export interface CheckoutLink {
  plan?: string | null;
  sub?: string | null;
  item?: string | null;
  days?: number | null;
  from?: string | null;
  /** What the checkout opens over (none: the plans for buying one, else the wallet). */
  view?: BillingView | null;
  check?: boolean;
  /** `plan` is a version id that must open that version or none (a Plans column's link), never an entry whose family
   *  has that name (logic.ts planByHandle). */
  exact?: boolean;
  /** The plan (family id) an exact link's version belongs to: once a discount code came or went, the version on sale for
   *  that plan opens instead of "gone" (logic.ts planByHandle). */
  family?: string | null;
  /** The price pressed was a discount code's: a checkout that opens at the normal price says so. */
  sale?: boolean;
  /** Buy a plan: the billing term (months) the checkout opens on, while the plan sells it; none or 1 is monthly. */
  term?: number | null;
  /** Buy a plan: the location (region code) the checkout opens on, while there is room. Only for a choice already made. */
  region?: string | null;
}

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== false && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** What this folder draws: the page Plans, and the views of Billing. */
export type BillingView = 'plans' | 'servers' | 'wallet' | 'documents';

/** A drawer's own return: the link's `from` when it is a path on this Hub, else none. */
export function returnPath(from: unknown): string | null {
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : null;
}

/** The view an address of Billing shows: its `view`, else the wallet. */
export function viewOf(view: unknown): BillingView {
  return view === 'plans' || view === 'servers' || view === 'documents' ? view : 'wallet';
}

/** An address of the page Plans, or of one view of Billing. */
const at = (view: BillingView | null | undefined, params: Parameters<typeof query>[0]): string =>
  view === 'plans' ? PLANS_PATH + query(params) : `/billing${query({ view, ...params })}`;

const onPlans = (address: string): boolean => /^\/plans(?:[?#]|$)/.test(address);
const onBilling = (address: string): boolean => /^\/billing(?:[?#]|$)/.test(address);

/** The page of a billing address: its view, what it shows there, and how its tables stand. Never a window, a drawer or an
 *  opened row: none of those opens a second time behind the window of Add funds. */
function placeOf(address: string): Record<string, string> {
  const { searchParams } = new URL(address, 'http://hub');
  const place: Record<string, string> = {};
  for (const [k, v] of searchParams) if (k === 'show' || /^(mv|dock|docs(?!el)|docp|buyp)/.test(k)) place[k] = v;
  return { view: viewOf(searchParams.get('view')), ...place };
}

/** What stands behind the page's drawer. An address of Add funds that names no view (old links, the search, other pages)
 *  stands over the page it came from when that is one of these, else over the wallet. */
export function behind(q: { view?: unknown; show?: unknown; sheet?: unknown; from?: unknown }): { view?: unknown; show?: unknown } {
  if (q.view || q.sheet !== 'funds') return q;
  const from = returnPath(q.from);
  return placeOf(from && onBilling(from) ? from : '/billing');
}

/** The Bare metal view: a selected listing, the reservations list, a country filter. */
export interface ServersLink {
  sel?: string | null;
  /** The For rent | Your reservations switch, `?tab=` (ListDetailPage owns `?list=`, its list pane). */
  tab?: 'rent' | 'reservations' | null;
  country?: string | null;
}

/** Every URL key of the Bare metal view (servers/View.tsx): the listings table (search, sort, page, selection, one key
 * per filter), the inspector's term, the For rent | Your reservations switch, and the reservations table (`r` keys).
 * An old /market link carries these and nothing else (market/view.tsx). */
export const serversKeys = [
  'sel', 'days', 'tab', 'q', 'sort', 'page',
  'kind', 'country', 'cores', 'ram', 'disk', 'ramType', 'diskType', 'bandwidth', 'traffic', 'unlimited', 'price',
  'rsel', 'rq', 'rsort', 'rpage', 'rstate',
] as const;

/** The page Plans' hand-off keys: a plan marked "Suggested for you", the paid server the plans speak about, and the
 *  billing term the prices are shown for (`term`, months; none: the shortest on sale). */
export const plansKeys = ['plan', 'sub', 'term'] as const;

/** Every URL key of the Documents view (documents/DocumentsView.tsx): the documents table (`doc` keys: sort, page, the
 *  open document, the kind and status filters; its number search never reaches the URL), Past purchases (`buy`
 *  keys: its page) and the billing details drawer (`details`). */
export const documentsKeys = ['docsort', 'docpage', 'docsel', 'dockind', 'docstatus', 'buypage', 'details'] as const;

/** Plus, Pro and Bare metal in their short form, for another page: loaded when it is drawn (lineup/Brief.tsx). */
export const loadBrief = () => import('./lineup/Brief');

const PLANS = `${PLANS_PATH}#plans`;

export const links = {
  billing: '/billing',
  subscriptions: '/billing?view=wallet#subscriptions',
  /** One domain on the page Domains. */
  domain: (name: string) => `/domains/${encodeURIComponent(name)}`,
  /** Wallet & usage with one of its servers open (its whole subscription id); one it does not have opens nothing more. */
  walletOf: (sub: string) => `/billing${query({ view: 'wallet', server: sub })}`,
  /** What each server used of its AI allowance: a page of its own on the web, a section of the wallet in the terminal. */
  usage: '/billing?view=wallet&show=usage#usage',
  /** Every payment in and out of the wallet, a page behind Wallet & usage. */
  movements: '/billing?view=wallet&show=movements',
  /** The account's discount codes, a page behind Wallet & usage. */
  codes: '/billing?view=wallet&show=codes',
  questions: '/billing?view=wallet#faq',
  /** What Free has and has not: the question that says it all, opened. */
  freeDetails: (plan: string | null, sub: string | null, term: string | null) =>
    `${at('plans', { plan, sub, term })}#faq-planFree`,
  // #plans: the page treats the hand-off as a landing and moves focus to the plans heading (view.tsx wantsPlans).
  plans: PLANS,
  /** The machines for rent, under the plans. */
  machines: `${PLANS_PATH}#machines`,
  /** The page Plans or one view of Billing, with nothing else in its address (the terminal's view bar). */
  view: (v: BillingView) => at(v, {}),
  /** The plans, with one plan (version or family id) marked "Suggested for you". An empty plan is the plain plans link
   *  (#plans included, so focus lands on the plans heading). */
  plansFor: (plan: string) => (plan ? at('plans', { plan }) : PLANS),
  /** The plans for one of the account's paid servers (its whole subscription id; a link may still carry an ending that
   *  names one server only): its Upgrade buttons, Upgrade a server chosen with it picked. */
  plansOn: (sub: string) => at('plans', { sub }),
  /** The Documents view: billing details, documents, Past purchases; `doc` opens one document (its whole id). */
  documents: (o: { doc?: string | null } = {}) => `/billing${query({ view: 'documents', docsel: o.doc })}`,
  /** The machines for rent: a view of Billing in the terminal. On the web the address leads on to the plans. */
  servers: (o: ServersLink = {}) => `/billing${query({ view: 'servers', sel: o.sel, tab: o.tab === 'rent' ? null : o.tab, country: o.country })}`,
  /** A server, asked for in general: the page Plans, no window (virtual machines need a whole machine: the ones for rent). With
   *  `sub`, a paid server to make larger (its whole subscription id): the "Get a server" window over Plans. It closes to Plans;
   *  a finished purchase returns to `from`. */
  getServer: (need: 'room' | 'servers' | 'ai' | 'vm' = 'servers', o: { from?: string | null; sub?: string | null } = {}) =>
    o.sub ? at('plans', { get: need, gsub: o.sub, from: o.from }) : need === 'vm' ? `${PLANS_PATH}#machines` : PLANS,
  /** Add funds drawer. `from` brings the person back after the provider's page. From Plans or a page of Billing it opens over
   *  that very page: the address names it, so the page behind and the menu stand still. */
  funds: (from?: string) => from && onPlans(from) ? at('plans', { sheet: 'funds', from })
    : `/billing${query({ ...(from && onBilling(from) ? placeOf(from) : {}), sheet: 'funds', from })}`,
  /** A website buy link and the market's purchase panel land here: the Checkout drawer, opened. */
  checkout: (kind: CheckoutKind, o: CheckoutLink = {}) =>
    at(o.view ?? (kind === 'buy' ? 'plans' : null), { checkout: kind, plan: o.plan, sub: o.sub, item: o.item, days: o.days, term: kind === 'buy' && o.term && o.term > 1 ? o.term : null, region: kind === 'buy' ? o.region : null, from: o.from, check: o.check, exact: o.exact, family: o.exact ? o.family : null, sale: kind === 'buy' && o.sale }),
  /** The plans with their prices shown for one billing term (months; null: the shortest on sale, no key), keeping the
   *  plan marked "Suggested for you" when there is one. */
  plansTerm: (term: number | null, o: { plan?: string | null } = {}) => at('plans', { plan: o.plan, term }),
  /** The Change billing term dialog of one subscription (its whole id), over Wallet & usage; `from`: where it closes to
   *  (a path on this Hub), else the subscriptions. */
  termSwitch: (sub: string, o: { from?: string | null } = {}) => `/billing${query({ view: 'wallet', termSwitch: sub, from: o.from })}`,
  /** Extend rental of one of the account's bare-metal rentals (the rental's whole id), over Wallet & usage; `from`: where
   *  it closes to (a path on this Hub), else Wallet & usage. */
  extend: (rental: string, o: { from?: string | null } = {}) => `/billing${query({ view: 'wallet', extend: rental, from: o.from })}`,
  checkoutFor: (
    t: {
      kind: string;
      item: string | null;
      sub: string | null;
      days: number | null;
    },
    // `held`: the kept request's fingerprint (heldRef), so the drawer opens that request and no other.
    o: { check?: boolean; view?: BillingView | null; held?: string | null } = {},
  ) =>
    at(o.view ?? (t.kind === 'buy' ? 'plans' : null), { checkout: t.kind, sub: t.sub, [t.kind === 'rent' || t.kind === 'reserve' ? 'item' : 'plan']: t.item, days: t.days, check: o.check, held: o.held }),
  /** The bare-metal purchase panel's buttons: the machines stay behind the drawer. */
  rent: (listing: string, days: number, from?: string) => `/billing${query({ view: 'servers', checkout: 'rent', item: listing, days, from })}`,
  reserve: (offer: string, days: number, from?: string) => `/billing${query({ view: 'servers', checkout: 'reserve', item: offer, days, from })}`,
} as const;

// The market's rules the first-run offers read it by (pages/onboarding/offers.ts): one row rule and one "cheapest month"
// for the whole Hub, so the price a new account sees is the one this page names.
export { listingsOf } from './servers/listing';
export { cheapestMonth, delivery, splitTerm, type Listing } from './servers/logic';

export const availabilityLinks = {
  plans: links.plans, servers: links.servers(),
  subscriptions: links.subscriptions, reservations: links.servers({ tab: 'reservations' }),
};
