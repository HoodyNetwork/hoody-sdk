// The sample Billing catalogue in API wire form, shared by Home and onboarding.
// Billing's page fixtures are pre-parsed. The arrival screens exercise the real catalogue parser.
import { answers, commerce, reply, type FixtureRule } from '@core';
import { routes } from './routes';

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

// Account-level options. Tests can substitute a zero allowance or a failed read.
export const optionRules = [
  reply(routes.mail, answers.ok({ data: { items: [{ key: 'max_mailboxes', kind: 'count', used: 0, max: 2 }] } })),
  reply(routes.domains, answers.ok({ data: { domains_held: { used: 1, max: 5 }, dns_writes_enabled: true, purchase_enabled: false } })),
];
