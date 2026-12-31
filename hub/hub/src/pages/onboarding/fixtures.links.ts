// The sample Billing catalogue in API wire form, shared by Home and onboarding.
// Billing's page fixtures are pre-parsed. The arrival screens exercise the real catalogue parser.
import { answers, commerce, mailSummaryRoute, notificationListRoute, notificationSummaryRoute, reply, type FixtureRule } from '@core';
import { supportRoutes } from '../support/fixtures.links';
import { routes } from './routes';

/** The step words, for Home's test that its card and the list below it say a thing once. */
export { default as onboardingStrings } from './strings.en.json';

/** The buttons of the servers on offer (Billing's own words), for the tests of every page that shows them. */
export const OFFER = { plus: 'Get Plus', pro: 'Get Pro', metal: /^See \d+ machines?$/ } as const;

const term = (price: number, months: number, free = 0) => ({
  term_months: months,
  billed_months: months - free,
  free_months: free,
  discount_percent: 0,
  list_cents: price * months,
  charge_cents: price * (months - free),
  savings_cents: price * free,
  effective_cents_per_month: Math.floor((price * (months - free)) / months),
});
const plan = (id: string, family: string, title: string, cents: number, sort: number, cpu: number, ram: number, disk: number, computers: number) => ({
  id,
  family_id: family,
  price_cents_per_month: cents,
  hold_days: 7,
  sort_order: sort,
  ai_tier: sort === 1 ? 'plus' : 'pro',
  resources: { cpu_cores: cpu, ram_gb: ram, disk_limit_gb: disk, max_computers: computers, network_limit_mbps: sort === 1 ? 50 : 200, snapshots_per_computer: sort === 1 ? 25 : 100 },
  text: { title, type_label: 'Shared server', description: '' },
  billing_terms: [term(cents, 1), term(cents, 12, 2)],
});
/** The catalogue's answer. Pro is listed first: the page puts the cheapest first itself. */
export const PLANS = [
  plan('plan-pro-v2', 'fam-pro', 'Pro', 2500, 2, 6, 16, 200, 30),
  plan('plan-plus-v2', 'fam-plus', 'Plus', 1000, 1, 3, 6, 75, 12),
];
export const plansRule = (plans: readonly unknown[] = PLANS): FixtureRule => reply(commerce.commerceRoutes.plansRoute, answers.ok({ data: { plans } }));

// The bare metal market in wire form: two machines in stock and one pre-order.
const hexId = (n: number): string => n.toString(16).padStart(24, 'd0');
const inStock = (n: number, price: string, cpu: { model: string; cores: number; threads: number }, ram: number, [diskGb, disks]: [number, string], at: { country: string; city: string }) => ({
  id: hexId(n),
  name: `metal-${n}`,
  ...at,
  is_vm: false,
  specs: { cpu, ram: { capacity_gb: ram }, disks: { total_gb: diskGb, summary: disks }, network: { bandwidth_mbps: 1000, traffic_unlimited: true } },
  pricing: { price_tiers: { 30: { price, total_first_payment: price, hold_days: 3 } } },
});
export const STOCK = [
  inStock(2, '64.00', { model: 'AMD Ryzen 7 3700X', cores: 8, threads: 16 }, 64, [2000, '2x 1 TB NVMe'], { country: 'DE', city: 'Falkenstein' }),
  inStock(1, '29.90', { model: 'Intel Xeon E3-1245 v5', cores: 4, threads: 8 }, 32, [960, '2x 480 GB SSD'], { country: 'CA', city: 'Beauharnois' }),
];
export const PRE_ORDERS = [{
  id: hexId(3), name: 'metal-3', country: 'FR', city: 'Gravelines', cpu_model: 'Intel Xeon E5-1650 v4', cpu_cores: 6, cpu_threads: 12, ram_gb: 64,
  disks: [{ type: 'ssd', capacity_gb: 480, count: 2 }], stock: 4, delivery_hours: 48, setup_fee_cents: 0, pricing_rules: { 30: 4900 }, hold_rules: { 30: 3 },
}];
export const marketRules = (stock: readonly unknown[] = STOCK, preOrders: readonly unknown[] = PRE_ORDERS): FixtureRule[] => [
  reply(commerce.commerceRoutes.stockRoute, answers.ok({ data: stock })),
  reply(commerce.commerceRoutes.offersRoute, answers.ok({ data: preOrders })),
];

// What every screen of an account with no computer reads: the account's options, the plans and the market. Tests can put
// a zero allowance, another catalogue or a failed read before them. Such an account is a new one: nothing in the bell, in Email
// or in Support, so the menu carries no number.
export const optionRules: FixtureRule[] = [
  reply(notificationSummaryRoute, answers.ok({ data: { unread_count: 0, is_capped: false, latest_id: null, latest_created_at: null, poll_interval_seconds: 300 } })),
  reply(notificationListRoute, { status: 200, body: { data: [], pagination: { total: 0, totalPages: 0 } } }),
  reply(mailSummaryRoute, answers.ok({ data: { mailboxes: [], unread_total: 0, sending_state: 'ok', forwarding_paused: false, domains_failing: 0, poll_seconds: 60 } })),
  reply(supportRoutes.list, answers.ok({ data: { tickets: [], next_cursor: null } })),
  plansRule(),
  ...marketRules(),
  reply(routes.mail, answers.ok({ data: { items: [{ key: 'max_mailboxes', kind: 'count', used: 0, max: 2 }] } })),
  reply(routes.domains, answers.ok({ data: { domains_held: { used: 1, max: 5 }, dns_writes_enabled: true, purchase_enabled: false } })),
];
