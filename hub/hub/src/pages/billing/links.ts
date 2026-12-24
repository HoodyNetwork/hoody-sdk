// Public hrefs of the billing page ("Plans & billing"): the only file other pages may import from this folder.
// The page has four views (`?view=plans|servers|wallet|documents`; none or an unknown one is Plans, and a bare #subscriptions or
// #usage opens the wallet). A checkout is addressed by what it buys: a plan (version or family id), a subscription by its
// short handle, or by its whole id where the person picked one server (the Plans columns: an ending may be shared), a
// bare-metal listing by its opaque id. `view` is the view drawn behind the drawer, and `from` the page the drawer returns
// to (that view when the link names none).
export type CheckoutKind = 'buy' | 'pay' | 'upgrade' | 'rent' | 'reserve';

export interface CheckoutLink {
  plan?: string | null;
  sub?: string | null;
  item?: string | null;
  days?: number | null;
  from?: string | null;
  /** The view the checkout opens over (none: Plans). */
  view?: BillingView | null;
  check?: boolean;
  /** `plan` is a version id that must open that version or none (a Plans column's link), never an entry whose family
   *  has that name (logic.ts planByHandle). */
  exact?: boolean;
  /** Buy a plan: the billing term (months) the checkout opens on, while the plan sells it; none or 1 is monthly. */
  term?: number | null;
}

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== false && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** The page's views (the layout's view bar, `views`). */
export type BillingView = 'plans' | 'servers' | 'wallet' | 'documents';

/** The view a URL shows: its `view`, else a bare #subscriptions or #usage opens the wallet, else the plans. */
/** A drawer's own return: the link's `from` when it is a path on this Hub, else none. */
export function returnPath(from: unknown): string | null {
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : null;
}
/** What a checkout that hands on to another checkout (an upgrade's Pay now) keeps of the link it opened with: the
 *  view behind the drawer and the return destination, so the next drawer closes where this one would have. */
export function carriedReturn(q: { view?: unknown; from?: unknown }): Pick<CheckoutLink, 'view' | 'from'> {
  const from = returnPath(q.from);
  return { ...(q.view ? { view: viewOf(q.view, '') } : {}), ...(from ? { from } : {}) };
}

export function viewOf(view: unknown, hash: string): BillingView {
  if (view === 'plans' || view === 'servers' || view === 'wallet' || view === 'documents') return view;
  return hash.endsWith('#subscriptions') || hash.endsWith('#usage') ? 'wallet' : 'plans';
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

/** The Plans view's hand-off keys: a plan marked "Suggested for you", the paid server the plans speak about, and the
 *  billing term the prices are shown for (`term`, months; none: the shortest on sale). */
export const plansKeys = ['plan', 'sub', 'term'] as const;

/** Every URL key of the Documents view (documents/DocumentsView.tsx): the documents table (`doc` keys: sort, page, the
 *  open document, the kind and status filters; its number search never reaches the URL), Past purchases (`buy`
 *  keys: its page) and the billing details drawer (`details`). */
export const documentsKeys = ['docsort', 'docpage', 'docsel', 'dockind', 'docstatus', 'buypage', 'details'] as const;

const PLANS = '/billing?view=plans#plans';

export const links = {
  billing: '/billing',
  subscriptions: '/billing?view=wallet#subscriptions',
  usage: '/billing?view=wallet#usage',
  questions: '/billing?view=wallet#faq',
  freeDetails: (plan: string | null, sub: string | null, term: string | null) =>
    `/billing${query({ view: 'plans', plan, sub, term })}#faq-freeServer`,
  // #plans: the page treats the hand-off as a landing and moves focus to the plans heading (view.tsx wantsPlans).
  plans: PLANS,
  /** One view of the page, with nothing else in its address (the view bar). */
  view: (v: BillingView) => `/billing${query({ view: v })}`,
  /** The plans, with one plan (version or family id) marked "Suggested for you"; an empty plan is `plans`. */
  /** An empty plan is the plain plans link (#plans included, so focus lands on the plans heading). */
  plansFor: (plan: string) => (plan ? `/billing${query({ view: 'plans', plan })}` : PLANS),
  /** The plans for one of the account's paid servers (its whole subscription id; a link may still carry an ending that
   *  names one server only): its Upgrade buttons, Upgrade a server chosen with it picked. */
  plansOn: (sub: string) => `/billing${query({ view: 'plans', sub })}`,
  /** The Documents view: billing details, documents, Past purchases; `doc` opens one document (its whole id). */
  documents: (o: { doc?: string | null } = {}) => `/billing${query({ view: 'documents', docsel: o.doc })}`,
  /** The Bare metal view. */
  servers: (o: ServersLink = {}) => `/billing${query({ view: 'servers', sel: o.sel, tab: o.tab === 'rent' ? null : o.tab, country: o.country })}`,
  /** Add funds drawer. `from` brings the person back after the provider's page. */
  funds: (from?: string) => `/billing${query({ sheet: 'funds', from })}`,
  /** A website buy link and the market's purchase panel land here: the Checkout drawer, opened. */
  checkout: (kind: CheckoutKind, o: CheckoutLink = {}) =>
    `/billing${query({ view: o.view, checkout: kind, plan: o.plan, sub: o.sub, item: o.item, days: o.days, term: kind === 'buy' && o.term && o.term > 1 ? o.term : null, from: o.from, check: o.check, exact: o.exact })}`,
  /** The Plans view with its prices shown for one billing term (months; null: the shortest on sale, no key), keeping the
   *  plan marked "Suggested for you" when there is one. */
  plansTerm: (term: number | null, o: { plan?: string | null } = {}) => `/billing${query({ view: 'plans', plan: o.plan, term })}`,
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
    `/billing${query({ view: o.view, checkout: t.kind, sub: t.sub, [t.kind === 'rent' || t.kind === 'reserve' ? 'item' : 'plan']: t.item, days: t.days, check: o.check, held: o.held })}`,
  /** The bare-metal purchase panel's buttons: the Bare metal view stays behind the drawer. */
  rent: (listing: string, days: number, from?: string) => `/billing${query({ view: 'servers', checkout: 'rent', item: listing, days, from })}`,
  reserve: (offer: string, days: number, from?: string) => `/billing${query({ view: 'servers', checkout: 'reserve', item: offer, days, from })}`,
} as const;

// The market's rules the first-run offers read it by (pages/onboarding/offers.ts): one row rule and one "cheapest month"
// for the whole Hub, so the price a new account sees is the one this page names.
export { listingsOf } from './servers/listing';
export { cheapestMonth, delivery, splitTerm, type Listing } from './servers/logic';

export const availabilityLinks = {
  plans: links.plans, servers: links.servers(), funds: links.funds(),
  subscriptions: links.subscriptions, reservations: links.servers({ tab: 'reservations' }),
};
