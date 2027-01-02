import { buyerFixtures, freeCountriesFixture } from '@core';
// Fake-API states of the billing page for hub:dev, hub:shots, tests and specs.
// State names are the shots' and tests' vocabulary: ?fx=<state>. Every state starts from `base` and overrides keys.
import { defineFixtures, type FixtureState } from '@app/fixtures';
import { SAMPLE_FACTS, accountContainersRoute, answers, commerce, fixtureSession, fixtureWorld, listingRules, queryClient, reply, setupFixtures, type FixtureRule } from '@core';
import type { CheckoutQuote, ListingPrices } from './checkout-logic';
import { type Availability, type Balance, type Identity, type Listing, SAMPLE_SPENT, resetUnknownCheckouts, withPlanTerms, withSubTerms } from './data';
import { rentalServers } from './inventory';
import { metalRenewRoute, rentalRoute } from './renew.data';
import { day, isolate } from './logic';
import { type MailPlans, parseMailPlans } from './mail-plans';
import type { PaidRegion } from './plans-regions';
import type { RawPlan, RawSub, RawUsage, ReturnState, SubsRead } from './types';
import { drivesKnown } from './order/drives.pure';
import servers, { codedRows, METAL_CODE, resetFixtureServer as resetServers } from './servers/fixtures';
import { type DocsFx, docRules, resetDocsFixture } from './documents/fixtures';
import { movementRules } from './movements/fixtures';
import { CODES, lowered, plain } from './codes/fixtures';
import { domainRules } from './domains.fixtures';
import * as money from './parts/have/world.money';

const DAY = 86_400_000;
const iso = (days: number) => new Date(Date.now() + days * DAY).toISOString();
/** `months` calendar months after `from` (an ISO date, else now): the API's month math, never 30-day blocks. */
const isoMonths = (months: number, from?: string | null) => {
  const d = from ? new Date(from) : new Date();
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString();
};
/** A quote line's values with its date read from an ISO moment through the page's own date format, when the line is
 *  drawn (a getter: the shot's language is set by then), so a fixture never shows a date in another style or the past.
 *  Its amounts go through the page's own isolate for the same reason: "$10.00" stays "$10.00" in an Arabic sentence. */
const dated = <V extends Record<string, string | number>>(at: () => string, v: V): V & { date: string } => {
  const out = Object.defineProperty({ ...v }, 'date', { enumerable: true, get: () => day(at()) ?? '' }) as V & { date: string };
  for (const [k, x] of Object.entries(v)) if (typeof x === 'string' && x.startsWith('$')) Object.defineProperty(out, k, { enumerable: true, get: () => isolate(x) });
  return out;
};

const S_N12 = '6612aa0b0c0d0e0f10111213';
const S_FRA = '6612aa0b0c0d0e0f10111214';
const S_SIN = '6612aa0b0c0d0e0f10111215';
const S_NEW = '6612aa0b0c0d0e0f10111216';
const S_FREE = '6612aa0b0c0d0e0f10111217';
const S_RENT = '6612aa0b0c0d0e0f10111218';

// ── Plans ───────────────────────────────────────────────────────────────────────────

const plan = (
  id: string,
  family: string,
  title: string,
  cents: number,
  o: Partial<RawPlan> & {
    cpu: number;
    ram: number;
    disk: number;
    mult: number;
    tier: string;
    computers: number;
    sort: number;
    res?: Partial<NonNullable<RawPlan['resources']>>;
  },
): RawPlan => ({
  id,
  family_id: family,
  price_cents_per_month: cents,
  hold_days: 7,
  ai_tier: o.tier,
  sort_order: o.sort,
  max_proxy_aliases: o.max_proxy_aliases ?? o.computers * 2,
  max_bot_urls: o.max_bot_urls ?? o.computers,
  resources: {
    cpu_cores: o.cpu,
    ram_gb: o.ram,
    disk_limit_gb: o.disk,
    disk_io_read_mib: 200 * o.cpu,
    disk_io_write_mib: 100 * o.cpu,
    network_limit_mbps: 250 * o.cpu,
    max_computers: o.computers,
    snapshots_per_computer: 3,
    ai_multiplier: o.mult,
    ...o.res,
  },
  text: {
    title,
    type_label: o.text?.type_label ?? 'Shared server',
    description: o.text?.description ?? '',
  },
});

// The real catalogue (the website's pricing page): Plus and Pro.
const PLANS: RawPlan[] = [
  plan('plan-plus-v2', 'fam-plus', 'Plus', 1000, {
    cpu: 3,
    ram: 6,
    disk: 75,
    computers: 12,
    mult: 2,
    tier: 'plus',
    sort: 1,
    max_proxy_aliases: 50,
    max_bot_urls: 25,
    res: { disk_io_read_mib: 400, disk_io_write_mib: 400, network_limit_mbps: 50, snapshots_per_computer: 25 },
  }),
  plan('plan-pro-v2', 'fam-pro', 'Pro', 2500, {
    cpu: 6,
    ram: 16,
    disk: 200,
    computers: 30,
    mult: 5,
    tier: 'pro',
    sort: 2,
    max_proxy_aliases: 250,
    max_bot_urls: 250,
    res: { disk_io_read_mib: 800, disk_io_write_mib: 800, network_limit_mbps: 200, snapshots_per_computer: 100 },
  }),
];
const TWO_PROS: RawPlan[] = [...PLANS, { ...PLANS[1]!, id: 'plan-pro-v3', price_cents_per_month: 3100 }];
// A plan no longer sold: one server still runs on it (usage-bare-next).
const RETIRED_MAX = plan('plan-max-v1', 'fam-max', 'Large', 5900, { cpu: 8, ram: 16, disk: 320, computers: 16, mult: 20, tier: 'pro', sort: 3 });

const terms = (p: RawPlan) => ({
  family_id: p.family_id,
  title: p.text?.title,
  price_cents_per_month: p.price_cents_per_month,
  hold_days: p.hold_days,
  resources: p.resources,
  max_proxy_aliases: p.max_proxy_aliases,
  max_bot_urls: p.max_bot_urls,
  ai_tier: p.ai_tier,
});

const [PLUS, PRO] = PLANS as [RawPlan, RawPlan];

// ── Subscriptions ───────────────────────────────────────────────────────────────────

const SUBS: RawSub[] = [
  {
    id: 'a1b2c3d4e5f60718293a4b01',
    state: 'active',
    server_id: S_N12,
    server_name: 'n12', server_display_name: 'Swift Otter',
    country: 'SG',
    region: { region: 'sg-sin', country: 'SG', city: 'Singapore' },
    plan_id: PLUS.id,
    plan: terms(PLUS),
    paid_through: iso(11),
    auto_renew: true,
    active_operation_id: null,
  },
  {
    id: 'a1b2c3d4e5f60718293a4b02',
    state: 'held',
    server_id: S_FRA,
    server_name: 'fra-7', server_display_name: 'Bright Lynx',
    country: 'DE',
    region: { region: 'de-fra', country: 'DE', city: 'Frankfurt' },
    plan_id: PRO.id,
    plan: terms(PRO),
    paid_through: iso(-22),
    delete_at: iso(6),
    auto_renew: false,
    active_operation_id: null,
  },
  {
    id: 'a1b2c3d4e5f60718293a4b03',
    state: 'active',
    server_id: S_SIN,
    server_name: 'Singapore M', server_display_name: 'Calm Falcon',
    country: 'SG',
    region: { region: 'sg-sin', country: 'SG', city: 'Singapore' },
    plan_id: PRO.id,
    plan: terms(PRO),
    paid_through: iso(24),
    auto_renew: false,
    active_operation_id: null,
  },
  {
    id: 'a1b2c3d4e5f60718293a4b04',
    state: 'provisioning',
    server_id: S_NEW,
    server_name: 'paid-6612aa0b0c0d0e0f10111216',
    plan_id: PLUS.id,
    plan: terms(PLUS),
    paid_through: iso(30),
    auto_renew: true,
    active_operation_id: 'op-1',
  },
];

const subs: SubsRead = { subs: SUBS, partial: null };
const clashSubs = () => ['a', 'b'].map((c, i) => ({ ...SUBS[1]!, id: `${c.repeat(16)}deadbeef`, server_name: `clash-${i + 1}`, server_display_name: `Build ${i + 1}` }));
// Two upgradeable servers whose ids share the last 8 characters: only the whole id tells them apart.
const TWIN = (c: string, i: number): RawSub => ({ ...SUBS[0]!, id: `${c.repeat(16)}0a0b0c0d`, server_id: `srv-twin-${i}`, server_name: `twin-${i}`, server_display_name: `Development ${i}` });
const twinSubs = () => [TWIN('c', 1), TWIN('d', 2), ...SUBS.slice(1)];
// twin-2's server as the usage read names it (a 24-hex server id).
const TWIN2_SRV = '7712aa0b0c0d0e0f10111299';
const heldSubs = (n: number) => Array.from({ length: n }, (_, i) => ({ ...SUBS[1]!, id: `a1b2c3d4e5f6071829${String(i).padStart(6, '0')}`, server_name: `held-${i + 1}`, server_display_name: `Workshop ${i + 1}` }));

/** As many servers as asked for: the four of SUBS (renews, on hold, ends, being set up), then others that renew or not. */
const ownSubs = (n: number): RawSub[] => [...SUBS, ...Array.from({ length: Math.max(0, n - SUBS.length) }, (_, i) => ({
  ...SUBS[i % 2 ? 0 : 2]!, id: `a1b2c3d4e5f6071830${String(i).padStart(6, '0')}`, server_id: `6612aa0b0c0d0e0f2011${String(i).padStart(4, '0')}`,
  server_name: `own-${i + 1}`, server_display_name: `Staging ${i + 1}`, paid_through: iso(12 + i),
}))];

// ── Email per plan (GET /mail/plans, the API's example answer, parsed) ─────────────

/** GET /mail/plans `data` as the API answers it (the keys the cards read, at the API's own values). */
const MAIL_PLANS_DATA = {
  tiers: {
    no_server: { max_mailboxes: 1, custom_domains_allowed: false, max_custom_domains: 0, sending_mode: 'none', sends_per_account_per_day: 0, storage_per_mailbox_mb: 100, retention_days_max: 30, forwarding_allowed: false, send_ramp_start: null },
    free: { max_mailboxes: 2, custom_domains_allowed: false, max_custom_domains: 0, sending_mode: 'full', sends_per_account_per_day: 5, storage_per_mailbox_mb: 500, retention_days_max: 180, forwarding_allowed: false, send_ramp_start: null },
    paid: { max_mailboxes: 5, custom_domains_allowed: true, max_custom_domains: 1, sending_mode: 'full', sends_per_account_per_day: 50, storage_per_mailbox_mb: 2048, retention_days_max: 'none', forwarding_allowed: true, send_ramp_start: 50 },
    bare_metal: { max_mailboxes: 100, custom_domains_allowed: true, max_custom_domains: 50, sending_mode: 'full', sends_per_account_per_day: 2000, storage_per_mailbox_mb: 10240, retention_days_max: 'none', forwarding_allowed: true, send_ramp_start: 100 },
  },
  plans: [
    { kind: 'no_server', tier: 'no_server' }, { kind: 'free_server', tier: 'free' },
    { kind: 'subserver_plan', tier: 'paid' }, { kind: 'server_rental', tier: 'bare_metal' },
  ],
  // Each paid plan's own limits (by the plan's ai_tier); tiers.paid above is Plus's, the floor.
  paid_plans: {
    plus: { max_mailboxes: 5, custom_domains_allowed: true, max_custom_domains: 1, sending_mode: 'full', sends_per_account_per_day: 50, storage_per_mailbox_mb: 2048, retention_days_max: 'none', forwarding_allowed: true, send_ramp_start: 50 },
    pro: { max_mailboxes: 10, custom_domains_allowed: true, max_custom_domains: 3, sending_mode: 'full', sends_per_account_per_day: 250, storage_per_mailbox_mb: 2048, retention_days_max: 'none', forwarding_allowed: true, send_ramp_start: 50 },
  },
};
/** What the page reads of it (data.ts mailPlans). */
export const MAIL_PLANS: MailPlans = parseMailPlans(MAIL_PLANS_DATA);

// ── AI usage ────────────────────────────────────────────────────────────────────────

const lane = (pct: number, hours = 2) => ({
  status: 'ok',
  percent_used: pct,
  resets_at: new Date(Date.now() + hours * 3_600_000).toISOString(),
});
const usage: RawUsage = {
  servers: [
    {
      server: { id: S_N12, name: 'n12', display_name: 'Swift Otter' },
      status: 'ok',
      as_of: iso(0),
      lanes: {
        chat: lane(40),
        decisions: lane(10),
        search: lane(0),
        speech: { status: 'off' },
        transcription: lane(80, 5),
      },
    },
    {
      server: { id: S_SIN, name: 'Singapore M', display_name: 'Calm Falcon' },
      status: 'ok',
      as_of: iso(0),
      lanes: {
        chat: lane(100, 3),
        decisions: lane(30),
        search: lane(70),
        speech: lane(0),
        transcription: lane(0),
      },
    },
    {
      server: { id: S_FRA, name: 'fra-7', display_name: 'Bright Lynx' },
      status: 'ok',
      as_of: iso(0),
      lanes: {
        chat: lane(20),
        decisions: lane(0),
        search: lane(0),
        speech: { status: 'off' },
        transcription: { status: 'off' },
      },
    },
    {
      server: { id: S_FREE, name: 'ash-3', display_name: 'Vivid Hawk' },
      status: 'ok',
      as_of: iso(0),
      lanes: {
        chat: lane(60, 1),
        decisions: lane(20),
        search: lane(10),
        speech: lane(0),
        transcription: lane(0),
      },
    },
    {
      server: { id: S_RENT, name: 'Tokyo M', display_name: 'Tokyo Workshop' },
      status: 'ok',
      as_of: iso(0),
      lanes: {
        chat: lane(30, 4),
        decisions: lane(10),
        search: lane(20),
        speech: lane(0),
        transcription: lane(10),
      },
    },
  ],
  truncated: false,
};
/** The same list while one server does not answer: its row says so and the others stay ('usage-unread'). */
const usageUnread: RawUsage = {
  ...usage,
  servers: usage.servers!.map((r) => (r.server?.id === S_RENT ? { ...r, status: 'unavailable', lanes: {} } : r)),
};

// 'usage-bare-next': a server on Large, the biggest plan, and its AI usage row.
const S_BIG = '6612aa0b0c0d0e0f10111219';
const BIG_SUB: RawSub = {
  id: 'a1b2c3d4e5f60718293a4b05',
  state: 'active',
  server_id: S_BIG,
  server_name: 'osa-9', server_display_name: 'Winter Fox',
  country: 'JP',
  plan_id: RETIRED_MAX.id,
  plan: terms(RETIRED_MAX),
  paid_through: iso(18),
  auto_renew: true,
  active_operation_id: null,
};
const BIG_USAGE: NonNullable<RawUsage['servers']>[number] = {
  server: { id: S_BIG, name: 'osa-9', display_name: 'Winter Fox' },
  status: 'ok',
  as_of: iso(0),
  lanes: { chat: lane(90), decisions: lane(50), search: lane(30), speech: lane(0), transcription: lane(0) },
};

// ── Wallet ──────────────────────────────────────────────────────────────────────────

const balance: Balance = { general: '42.50', referral: '0.00', owed: '0.00' };
const availability: Availability = {
  methods: [
    { key: 'card', min: 5, max: 10_000 },
    { key: 'crypto', min: 10, max: 5_000 },
  ],
};
const identity: Identity = { banned: false };

// ── Quotes (what each checkout shows) ───────────────────────────────────────────────

const q = (o: Partial<CheckoutQuote> & Pick<CheckoutQuote, 'chargeCents' | 'lines'>): CheckoutQuote => ({
  balanceCents: 4250,
  notes: [],
  blocked: null,
  warnings: [],
  ...o,
});

const quoteBuy = q({
  chargeCents: 1000,
  lines: [
    { label: 'co.plan', cents: 1000 },
    { label: 'buy.chargeNow', cents: 1000, strong: true },
    { label: 'buy.wallet', cents: 4250 },
  ],
  // As checkout-live.ts makes them from the API's answer (its charge and paid_through), and nothing it does not say.
  notes: [{ k: 'co.newServer' }, { k: 'co.renewsFromWallet', v: dated(() => isoMonths(1), { price: '$10.00' }) }],
});

const quotePay = q({
  chargeCents: 2500,
  lines: [
    { label: 'co.plan', cents: 2500 },
    { label: 'buy.chargeNow', cents: 2500, strong: true },
    { label: 'buy.wallet', cents: 4250 },
  ],
  notes: [{ k: 'subs.payLine', v: dated(() => isoMonths(1), {}) }],
});

// Swift Otter goes from Plus ($10.00) to Pro ($25.00) with 11 of 30 days left: $5.50 now, then the plan's own price.
const quoteUpgrade = q({
  chargeCents: 550,
  lines: [
    { label: 'co.upgradeDifference', cents: 550 },
    { label: 'buy.chargeNow', cents: 550, strong: true },
    { label: 'buy.wallet', cents: 4250 },
  ],
  notes: [{ k: 'up.until', v: dated(() => iso(11), { price: '$25.00' }) }],
  warnings: [
    { k: 'up.downtime', v: { server: 'Swift Otter' } },
    { k: 'up.oneWay', v: { server: 'Swift Otter' } },
  ],
});

const quoteRent = q({
  chargeCents: 3900,
  lines: [
    { label: 'mkt.bdRental', cents: 3900 },
    { label: 'mkt.bdSetup', cents: 0 },
    { label: 'mkt.bdTotal', cents: 3900, strong: true },
    { label: 'buy.wallet', cents: 4250 },
  ],
  notes: [{ k: 'co.ceiling', v: { amount: '$39.00' } }, { k: 'mkt.noRefunds' }],
});

const quoteReserve = q({
  chargeCents: 3900,
  lines: [
    { label: 'mkt.bdRental', cents: 3500 },
    { label: 'mkt.bdSetup', cents: 400 },
    { label: 'mkt.bdTotal', cents: 3900, strong: true },
    { label: 'buy.wallet', cents: 4250 },
  ],
  notes: [{ k: 'co.ceiling', v: { amount: '$39.00' } }, { k: 'mkt.preorderProtect' }],
});

/** The market's term prices in cents (rental, one-time setup), by `kind:id` then days: what its rows quote. */
const listingPrices: ListingPrices = {
  'buy:plan-pro-v2': { '1': [2500, 0] },
  'rent:mkt_sin_m': { '30': [3900, 0], '90': [10900, 0], '180': [19900, 0] },
  'reserve:mkt_sin_m': { '30': [3500, 400], '90': [9900, 400], '180': [18900, 400] },
  'rent:l01': { '30': [6900, 0], '90': [18900, 0], '365': [69000, 0] },
  'rent:l02': { '30': [3900, 0], '90': [10500, 0], '365': [38000, 0] },
  'rent:l03': { '30': [17900, 4900], '90': [49900, 0] },
  'rent:l04': { '30': [8900, 0], '90': [24900, 0] },
  'rent:l05': { '30': [7900, 0], '90': [21900, 0], '180': [41900, 0] },
  'rent:l06': { '30': [2990, 0], '90': [7900, 0] },
  'rent:l07': { '30': [11900, 0], '90': [32900, 0], '365': [119000, 0] },
  'rent:l08': { '30': [3400, 0], '90': [9400, 0] },
  'reserve:o01': { '30': [14900, 2900], '90': [41900, 0] },
  'reserve:o02': { '30': [29900, 5900], '90': [84900, 0] },
  'reserve:o03': { '30': [6400, 1900] },
};

/** Where a paid plan's server can be placed (the regions read, the same list for every plan here): three locations
 *  with room and one that is full right now. */
export const REGIONS: PaidRegion[] = [
  { region: 'de-fra', country: 'DE', city: 'Frankfurt', available: true },
  { region: 'fi-hel', country: 'FI', city: 'Helsinki', available: true },
  { region: 'sg-sin', country: 'SG', city: 'Singapore', available: true },
  { region: 'us-nyc', country: 'US', city: 'New York', available: false },
];
const MANY_REGIONS: PaidRegion[] = [
  ...REGIONS,
  { region: 'ae-dxb', country: 'AE', city: 'Dubai', available: true },
  { region: 'au-syd', country: 'AU', city: 'Sydney', available: true },
  { region: 'ba-sjj', country: 'BA', city: 'Sarajevo', available: true },
  { region: 'br-sao', country: 'BR', city: 'São Paulo', available: false },
  { region: 'ca-bhs', country: 'CA', city: 'Beauharnois', available: true },
  { region: 'gb-lon', country: 'GB', city: 'London', available: true },
  { region: 'in-bom', country: 'IN', city: 'Mumbai', available: true },
  { region: 'jp-tyo', country: 'JP', city: 'Tokyo', available: true },
];

const quotes: FixtureState = {
  prices: { data: listingPrices },
  regions: { data: REGIONS },
  'quote.buy': { data: quoteBuy },
  'quote.pay': { data: quotePay },
  'quote.upgrade': { data: quoteUpgrade },
  'quote.rent': { data: quoteRent },
  'quote.reserve': { data: quoteReserve },
};

/** The market's own listings (the ids its rows link to): a checkout opened for one item prices that item, never another. */
/**
 * A listing's facts are the Market's own: built from the Market fixture row's facts input with the same kind and id (core's
 * SAMPLE_FACTS, pinned to the Market rows by the Market's tests; unknowns kept), so the checkout can never say anything the Market's inspector does not. An id the Market does not
 * list has no facts (no section), never invented ones.
 */
const marketFacts = (kind: Listing['kind'], id: string): Listing['facts'] => {
  const input = SAMPLE_FACTS[`${kind === 'rent' ? 'stock' : 'offer'}:${id}`];
  return input ? listingRules.listingFacts(input) : [];
};
/** The same row's disk layout and machine words (the RAID 1 ticket), from the same facts input. */
const marketDisks = (kind: Listing['kind'], id: string): Pick<Listing, 'layout' | 'machine' | 'drivesKnown'> => {
  const input = SAMPLE_FACTS[`${kind === 'rent' ? 'stock' : 'offer'}:${id}`];
  // The sample machine the Market does not list has one drive; `drives-unknown` is the machine whose drives nobody can read.
  return input ? { layout: listingRules.diskLayout(input), machine: listingRules.machineLine(input), drivesKnown: drivesKnown(input) } : { drivesKnown: true };
};
const lst = (kind: Listing['kind'], id: string, name: string, city: string, country: string, terms: number[]): Listing => ({
  kind,
  id,
  name,
  place: `${city}, ${country}`,
  terms,
  facts: marketFacts(kind, id),
  instant: kind === 'rent',
  ...marketDisks(kind, id),
});
export const listings: Listing[] = [
  lst('rent', 'mkt_sin_m', 'Singapore M', 'Singapore', 'SG', [30, 90, 180]),
  lst('rent', 'l01', 'Falkenstein L', 'Falkenstein', 'DE', [30, 90, 365]),
  lst('rent', 'l02', 'Falkenstein M', 'Falkenstein', 'DE', [30, 90, 365]),
  lst('rent', 'l03', 'Tokyo L', 'Tokyo', 'JP', [30, 90]),
  lst('rent', 'l04', 'Singapore M', 'Singapore', 'SG', [30, 90]),
  lst('rent', 'l05', 'Ashburn M', 'Ashburn', 'US', [30, 90, 180]),
  lst('rent', 'l06', 'Singapore S', 'Singapore', 'SG', [30, 90]),
  lst('rent', 'l07', 'Tokyo M', 'Tokyo', 'JP', [30, 90, 365]),
  lst('rent', 'l08', 'Falkenstein S', 'Falkenstein', 'DE', [30, 90]),
  lst('rent', 'u01', 'Ashburn S', 'Ashburn', 'US', []),
  lst('reserve', 'mkt_sin_m', 'Singapore M', 'Singapore', 'SG', [30, 90, 180]),
  lst('reserve', 'o01', 'Frankfurt XL', 'Frankfurt', 'DE', [30, 90]),
  lst('reserve', 'o02', 'Ashburn XL', 'Ashburn', 'US', [30, 90]),
  lst('reserve', 'o03', 'Singapore XL', 'Singapore', 'SG', [30]),
];

// Extend rental: GET /rentals and POST /rentals/{id}/extend on the fixture API (core's rules: the dialog's source has no
// keyed answers, so its held change, Check again and Stop tracking run as they do live). n12 is a whole bare-metal machine
// with its own price list (a month at $35.00, which the base wallet covers, and a quarter at $99.00, which it does not); ash-3 the free slice (nothing to extend). The rental's id is what the
// dialog's link names (?extend=<id>). A done extension moves n12's end, as the API does; `lostApplied` moves it and loses
// the answer (Check again then reads it moved). `extendSent` records every body sent (a test empties it with
// resetExtendFixture).
export const EXT_N12 = '7e0000000000000000000012';
const EXT_ASH = '5e0000000000000000000003';
export const extendSent: unknown[] = [];
export const EXT_TOKYO = '7e0000000000000000000018';
const tokyoEnd = iso(3);
const extStore = { end: null as string | null, tokyo: null as string | null };
// Dedicated auto-renew (PUT /rentals/{id}/auto-renew): a state that sets `renew` answers as an API that has the
// feature (the rental reads carry its fields); without it the API is one without the feature (no field, no switch).
// The switch's sends land in renewStore by rental, so the rows read again show them, as the API does. A turn-off
// clears the agreed price, so the next turn-on accepts the current one (auto_renew_needs_confirm goes).
interface RenewFx {
  on?: boolean;
  /** The quote went above the agreed price: the rental waits for the new price to be accepted. */
  needsConfirm?: boolean;
  /** The quote in cents (default the term's price: $35.00 for 30 days, $99.00 for 90; $39.00 with a new price); null:
   *  no price readable. */
  price?: number | null;
  /** The renewal term in days (default 30): the last term bought, which the API previews while it is off. */
  term?: number;
  /** On, but its term has no price now: nothing is scheduled (renewal is paused). */
  paused?: boolean;
  /** How the switch's send is answered (default done); `rate` refuses turning on only, as the API's limiter does. */
  mode?: 'done' | 'pending' | 'rate' | 'refused';
  /** The quote (cents) the API offers once a send has reached it (the quote moved meanwhile): what a turn-off answers. */
  movedPrice?: number;
}
export const renewSent: unknown[] = [];
const renewStore: Record<string, { on: boolean; agreed: boolean }> = {};
/** A quote (cents) every read reports from here on (tests: the price moves while a dialog is open). */
let renewQuote: number | null = null;
export function setRenewQuote(cents: number | null): void {
  renewQuote = cents;
}
/** A send whose answer was lost lands late (tests): the rental holds that value from here on, as the API would. */
export function landRenew(on: boolean): void {
  renewStore[EXT_TOKYO] = { on, agreed: !on || (renewStore[EXT_TOKYO]?.agreed ?? false) };
}
function renewFields(id: string, end: string, r: RenewFx) {
  const kept = renewStore[id];
  const on = kept ? kept.on : r.on === true;
  const confirm = on && r.needsConfirm === true && !(kept?.agreed ?? false);
  const at = new Date(Date.parse(end) - DAY).toISOString();
  const term = r.term ?? 30;
  const base = r.paused && on ? null : r.price !== undefined ? r.price : r.needsConfirm ? 3900 : term === 90 ? 9900 : 3500;
  const price = renewQuote !== null ? renewQuote : kept && r.movedPrice !== undefined ? r.movedPrice : base;
  return {
    auto_renew: on,
    auto_renew_term_days: term,
    auto_renew_price_cents: price,
    auto_renew_needs_confirm: confirm,
    next_renewal_at: on && !confirm && !(r.paused && on) ? at : null,
  };
}
const tokyo = (renew?: RenewFx) => {
  const end = extStore.tokyo ?? tokyoEnd;
  return {
    id: EXT_TOKYO, server_id: S_RENT, status: 'active', is_free_tier: false, rental_end: end,
    renewal_pricing_frozen: { '30': 3500, '90': 9900 },
    ...(renew ? renewFields(EXT_TOKYO, end, renew) : {}),
    server: { id: S_RENT, name: 'Tokyo M', display_name: 'Tokyo Workshop', city: 'Tokyo', country: 'JP', is_vm: false },
  };
};
const freeServer = {
  server_id: S_FREE, status: 'active', is_free_tier: true,
  server: { id: S_FREE, name: 'ash-3', display_name: 'Vivid Hawk', city: 'Ashburn', country: 'US', is_vm: true, computer_capacity: { max: 3 } },
};
// A dedicated server and a free server can be the entire account. Keep the
// long names identical on the list, usage cards and rental confirmation.
const pair = () => [
  { ...tokyo(), server: { ...tokyo().server, name: 'amber-hound-dee-sg', display_name: 'Swift Hound', city: 'Singapore', country: 'SG' } },
  { ...freeServer, server: { ...freeServer.server, name: 'free-coral-macaw-ace-de-015', display_name: 'Neon Jackal', city: 'Frankfurt', country: 'DE' } },
];
const accountRentals = (ids: string[], renew?: RenewFx) => ({
  get data() {
    return rentalServers({ data: [tokyo(renew), freeServer].filter((r) => ids.includes(r.server_id)) });
  },
});
export function resetExtendFixture(): void {
  extendSent.length = 0;
  extStore.end = null;
  extStore.tokyo = null;
  renewSent.length = 0;
  for (const k of Object.keys(renewStore)) delete renewStore[k];
  renewQuote = null;
}
/** A send whose answer was lost lands late (tests): the last body sent moves n12's end as the API would have. */
export function landLastExtend(): void {
  const b = extendSent[extendSent.length - 1] as { additional_days?: number; expected_rental_end?: string } | undefined;
  if (!b?.expected_rental_end) return;
  const moved = new Date(Date.parse(b.expected_rental_end));
  moved.setUTCDate(moved.getUTCDate() + (b.additional_days ?? 0));
  extStore.end = moved.toISOString();
}
type ExtendMode = 'done' | 'pending' | 'refused' | 'lostApplied';
interface ExtendFx {
  pairOnly?: boolean;
  status?: 'active' | 'hold' | 'expired';
  /** Days from now to the rental's end (negative: it passed). */
  endDays?: number;
  /** The price list as the API sends it (days → cents); null: none fixed; undefined: the field left out. */
  tiers?: Record<string, number> | null;
  mode?: ExtendMode;
  /** The days the server is held after its rental ends (default 7); null: the API does not say. */
  holdDays?: number | null;
  /** The API has dedicated auto-renew, with this state (RenewFx). */
  renew?: RenewFx;
}
function extendRules(o: ExtendFx = {}): FixtureRule[] {
  const { rentalsRoute, extendRoute } = commerce.commerceRoutes;
  const first = iso(o.endDays ?? 1);
  const endNow = () => extStore.end ?? first;
  const tiers = o.tiers === undefined ? { '30': 3500, '90': 9900 } : o.tiers;
  const n12 = () => ({
    id: EXT_N12,
    rental_start: iso(-29),
    rental_end: endNow(),
    status: extStore.end ? 'active' : (o.status ?? 'active'),
    amount: '80.00',
    remaining_days: Math.max(0, Math.ceil((Date.parse(endNow()) - Date.now()) / DAY)),
    server_id: '5e0000000000000000000012',
    is_free_tier: false,
    ...(o.tiers === undefined && 'tiers' in o ? {} : { renewal_pricing_frozen: tiers }),
    server: { id: '5e0000000000000000000012', name: 'n12', display_name: 'Swift Otter', city: 'Singapore', country: 'SG', is_vm: false },
  });
  const ash = { id: EXT_ASH, rental_end: iso(3650), status: 'active', server_id: EXT_ASH, is_free_tier: true, server: { id: EXT_ASH, name: 'ash-3', display_name: 'Vivid Hawk', city: 'Ashburn', country: 'US', is_vm: true } };
  return [
    reply(rentalsRoute, () => answers.ok({ statusCode: 200, data: o.pairOnly ? pair() : [n12(), ash, tokyo(o.renew)] })),
    // One rental by its id: the only answer that says how long the server is held after the end (`holdDays`; null: an
    // API that does not say).
    reply(rentalRoute, (req) => {
      const row = [n12(), ash, tokyo(o.renew)].find((r) => req.path.endsWith('/' + r.id));
      return row ? answers.ok({ statusCode: 200, data: { ...row, ...(o.holdDays === null ? {} : { hold_days: o.holdDays ?? 7 }) } }) : answers.refused(404, 'RENTAL_NOT_FOUND');
    }),
    reply(metalRenewRoute, (req) => {
      renewSent.push(req.body);
      const r = o.renew ?? {};
      const on = (req.body as { auto_renew?: unknown } | null)?.auto_renew === true;
      const mode = r.mode ?? 'done';
      if (mode === 'rate' && on) return answers.refused(429, 'RATE_LIMIT_EXCEEDED');
      if (mode === 'refused') return answers.refused(409, 'RENTAL_NOT_RENEWABLE');
      if (!req.path.endsWith('/' + EXT_TOKYO + '/auto-renew')) return answers.refused(404, 'RENTAL_NOT_FOUND');
      // Not committed and no answer: a read shows the old value, so the send stays held (Check again, Stop tracking).
      if (mode === 'pending') return answers.pending5xx();
      const was = renewStore[EXT_TOKYO];
      // A turn-off clears the agreed price; a turn-on after one accepts the current quote.
      renewStore[EXT_TOKYO] = { on, agreed: on ? (was?.agreed ?? false) : true };
      return answers.ok({ statusCode: 200, message: 'Auto-renew updated', data: { id: EXT_TOKYO, ...renewFields(EXT_TOKYO, tokyo().rental_end, r) } });
    }),
    reply(extendRoute, (req) => {
      extendSent.push(req.body);
      const b = (req.body ?? {}) as { additional_days?: number; expected_rental_end?: string };
      const mode = o.mode ?? 'done';
      if (mode === 'refused') return answers.refused(409, 'CHARGE_EXCEEDS_MAX');
      if (mode === 'pending') return answers.pending5xx();
      const isTokyo = req.path.endsWith('/' + EXT_TOKYO + '/extend');
      const end = isTokyo ? tokyo().rental_end : endNow();
      if (b.expected_rental_end !== end) return answers.refused(409, 'EXTENSION_ALREADY_APPLIED');
      const moved = new Date(Date.parse(end));
      moved.setUTCDate(moved.getUTCDate() + (b.additional_days ?? 0));
      if (isTokyo) extStore.tokyo = moved.toISOString();
      else extStore.end = moved.toISOString();
      if (mode === 'lostApplied') return answers.lost();
      const cents = Number(tiers?.[String(b.additional_days)] ?? 0);
      return answers.ok({
        statusCode: 200,
        message: 'Rental extended successfully',
        data: { rental: { id: isTokyo ? EXT_TOKYO : EXT_N12, rental_end: moved.toISOString(), status: 'active', amount: '115.00', remaining_days: 31 }, transaction: { id: '7e00000000000000000000aa', amount: cents / 100, currency: 'USD' } },
      });
    }),
  ];
}

// ── Base ────────────────────────────────────────────────────────────────────────────

const done = {
  outcome: 'done',
  // Paid until: the quote's own date (a calendar month), as the API answers both.
  // The server it made is the one of the list that is still being set up.
  data: { chargedCents: 1000, at: iso(0), until: isoMonths(1), readyBy: iso(1), sub: 'a1b2c3d4e5f60718293a4b04', serverId: S_NEW },
} as const;

const base: FixtureState = {
  subs: { data: subs },
  plans: { data: PLANS },
  usage: { data: usage },
  planCodes: { data: [] },
  mailPlans: { data: MAIL_PLANS },
  balance: { data: balance },
  identity: { data: identity },
  kinds: accountRentals([S_RENT, S_FREE]),
  availability: { data: availability },
  return: { data: null },
  resume: { data: { kind: 'buy', plan: 'fam-plus' } },
  listings: { data: listings },
  ...quotes,
  autoRenew: { outcome: 'done' },
  billingTerm: { outcome: 'done' },
  // Extend rental, then Documents (documents/fixtures.ts: billing details, documents, Past purchases).
  rules: [...extendRules(), ...movementRules(), ...docRules()],
  topup: {
    outcome: 'done',
    data: { url: 'https://checkout.stripe.com/c/pay/cs_live_a1b2c3d4e5' },
  },
  confirm: done,
  check: done,
};

const only = (over: FixtureState): FixtureState => ({ ...base, ...over });

/** The Documents view's states: the base page with its documents server in another mode. */
export const DOCS_STATES: Readonly<Record<string, DocsFx>> = {
  'documents-none': { noProfile: true },
  'documents-denied': { denied: true },
  'documents-error': { listFails: true },
  'documents-empty': { empty: true, noProfile: true },
  'documents-save-unknown': { save: 'lostApplied' },
  'documents-conflict': { save: 'conflict' },
  'documents-generate-unknown': { generate: 'lostApplied' },
  'documents-reissue-unknown': { reissue: 'lostApplied' },
  'documents-pdf-unavailable': { pdf: 'unavailable' },
  'documents-sheets': { sheets: true },
};
function docsStates(): Record<string, FixtureState> {
  return Object.fromEntries(Object.entries(DOCS_STATES).map(([k, o]) => [k, only({ rules: [...extendRules(), ...movementRules({ empty: !!o.empty, fails: !!o.listFails }), ...docRules(o)] })]));
}

// A quote's Wallet balance line reads the same balance the quote answers with (balanceCents).
const walletAt = (lines: CheckoutQuote['lines'], cents: number): CheckoutQuote['lines'] =>
  lines.map((l) => (l.label === 'buy.wallet' ? { ...l, cents } : l));

/** Every sample quote with this much in the wallet. */
const quotesAt = (c: number): FixtureState => Object.fromEntries(
  Object.entries({ buy: quoteBuy, pay: quotePay, upgrade: quoteUpgrade, rent: quoteRent, reserve: quoteReserve })
    .map(([k, x]) => [`quote.${k}`, { data: { ...x, balanceCents: c, lines: walletAt(x.lines, c) } }]),
);

const SEND_FAIL = (code: string, data?: Record<string, unknown>) => only({ confirm: { outcome: 'failed', code, ...(data ? { data } : {}) } });

// ── Billing terms ───────────────────────────────────────────────────────────────────
// The API's own shapes (a priced billing term, the subscription view's term fields, the buy, switch and upgrade quote
// answers), built from a monthly price and a rule as the API builds them, then parsed by the page's own boundary parsers (withPlanTerms, withSubTerms, core's quote parsers): the
// fixtures carry exactly what a live read would hand the page.
type TermRule = readonly [months: number, free?: number, off?: number];
const termView = (price: number, [m, free = 0, off = 0]: TermRule) => {
  const list = price * m;
  const subtotal = price * (m - free);
  const charge = off > 0 ? Math.max(1, Math.floor((subtotal * (100 - off)) / 100)) : subtotal;
  return {
    term_months: m,
    billed_months: m - free,
    free_months: free,
    discount_percent: off,
    list_cents: list,
    charge_cents: charge,
    savings_cents: list - charge,
    effective_cents_per_month: Math.floor(charge / m),
  };
};
const termed = (p: RawPlan, rules: readonly TermRule[]): RawPlan => withPlanTerms({ ...p, billing_terms: rules.map((r) => termView(p.price_cents_per_month, r)) }) as RawPlan;
const [P_PLUS, P_PRO] = PLANS as [RawPlan, RawPlan];
/** Two plans, two offers: Plus yearly with 2 months free, Pro also quarterly at 5% off; the retired Large monthly only. */
const RULES: Record<string, readonly TermRule[]> = {
  [P_PLUS.id]: [[1], [12, 2]],
  [P_PRO.id]: [[1], [3, 0, 5], [12, 2]],
  [RETIRED_MAX.id]: [[1]],
};
const TERM_PLANS: RawPlan[] = PLANS.map((p) => termed(p, RULES[p.id] ?? [[1]]));
/** Every plan sells yearly with the same 2 months free (the term row's help states that offer). */
const SAME_PLANS: RawPlan[] = PLANS.map((p) => termed(p, [[1], [12, 2]]));
/** One term on sale, yearly with 2 months free: no term row anywhere, every card on that term. (A catalogue of monthly
 *  billing only draws exactly as the page's default state does.) */
const ONE_PLANS: RawPlan[] = PLANS.map((p) => termed(p, [[12, 2]]));
/** The terms hoody.com sells for both plans, and what each costs in the order. */
const SOLD_TERMS: readonly TermRule[] = [[1], [6, 0, 5], [12, 0, 10]];
const termPrices = (price: number) => Object.fromEntries(SOLD_TERMS.map((r) => [String(r[0]), [termView(price, r).charge_cents, 0] as [number, number]]));
const rulesOf = (planId: string | null | undefined) => RULES[planId ?? ''] ?? [[1]];

/** The terms an account's own plan renews at: those on sale, but the retired plan monthly only. */
const renewsAt = (planId: string | null | undefined): readonly TermRule[] => (planId === P_PLUS.id || planId === P_PRO.id ? SOLD_TERMS : [[1]]);
/** A subscription row with its term fields as the API sends them (renewal: the scheduled or running term while it is
 *  sold, else monthly at list), parsed by the page's withSubTerms. */
const termSub = (sub: RawSub, term: number, next: number | null = null, sold?: readonly TermRule[]): RawSub => {
  const rules = sold ?? renewsAt(sub.plan_id);
  const price = sub.plan?.price_cents_per_month ?? 0;
  const want = next ?? term;
  const rule = rules.find((r) => r[0] === want);
  const renewal = rule ? { ...termView(price, rule), falls_back_to_monthly: false } : { ...termView(price, [1]), falls_back_to_monthly: want > 1 };
  return withSubTerms({
    ...sub,
    billing_term_months: term,
    next_billing_term_months: next,
    renewal: ['terminated', 'host_wiped', 'wiping', 'delivery_failed'].includes(sub.state) ? null : renewal,
    plan: { ...sub.plan, billing_terms: rules.map((r) => termView(price, r)) },
  } as RawSub);
};
/** The subscriptions with terms: n12 yearly, fra-7 (held) monthly, Singapore M monthly with a switch to yearly
 *  scheduled, the new one monthly. */
const TERM_SUBS: RawSub[] = [termSub(SUBS[0]!, 12), termSub(SUBS[1]!, 1), termSub({ ...SUBS[2]!, auto_renew: true }, 1, 12), termSub(SUBS[3]!, 1)];
/** n12 on yearly billing whose plan no longer sells it: the next renewal falls back to monthly. */
const FALLBACK_SUBS: RawSub[] = [termSub(SUBS[0]!, 12, null, [[1]]), ...TERM_SUBS.slice(1)];

/** The API's buy quote for one plan, term and price (GET /subserver-plans/quote): what quote.buyTerms holds. */
const buyQuoteRaw = (p: RawPlan, rule: TermRule) => {
  const v = termView(p.price_cents_per_month, rule);
  return {
    action: 'purchase',
    plan_id: p.id,
    price_cents_per_month: p.price_cents_per_month,
    ...v,
    paid_through: isoMonths(rule[0]),
    cap: null,
    available: true,
    region: { region: 'de-fra', country: 'DE', city: 'Frankfurt' },
  };
};
const buyTerms = (p: RawPlan) => Object.fromEntries(rulesOf(p.id).map((r) => [String(r[0]), buyQuoteRaw(p, r)]));
/** The same for several plans, each term by `<plan>:<months>`; by the months alone it is the first plan's. */
const soldQuotes = (plans: readonly RawPlan[]) => Object.fromEntries([...plans].reverse().flatMap((p) => SOLD_TERMS.flatMap((r) => [[`${p.id}:${r[0]}`, buyQuoteRaw(p, r)], [String(r[0]), buyQuoteRaw(p, r)]])));
/** A state in which both plans are sold for 1, 6 and 12 months, each with its price in the order. */
const atSoldTerms = (st: FixtureState): FixtureState => ({
  ...st,
  plans: { data: PLANS.map((p) => termed(p, SOLD_TERMS)) },
  prices: { data: { ...(st.prices as { data: ListingPrices }).data, ...Object.fromEntries(PLANS.map((p) => [`buy:${p.id}`, termPrices(p.price_cents_per_month)])) } },
  'quote.buyTerms': { data: soldQuotes(PLANS) },
});
/** n12 (auto-renew on) and Singapore M (off), not renewed six hours ago: they stop in eighteen hours. */
const STOP_SOON_SUBS: RawSub[] = TERM_SUBS.map((x, i) =>
  i === 0 || i === 2 ? { ...x, auto_renew: i === 0, paid_through: iso(-0.25), hold_stop_at: iso(0.75), delete_at: iso(29.75) } : x,
);
/** The API's switch quotes for one subscription, by term (GET/subserver-subscriptions/:id/quote?action=switch). */
const switchQuotes = (sub: RawSub) => {
  const price = sub.plan?.price_cents_per_month ?? 0;
  const terms = [1, ...renewsAt(sub.plan_id).map((r) => r[0])];
  return Object.fromEntries(
    [...new Set(terms)].map((m) => {
      const { charge_cents: renewal, ...v } = termView(price, renewsAt(sub.plan_id).find((r) => r[0] === m) ?? [m]);
      return [
        String(m),
        {
          action: 'switch',
          subscription_id: sub.id,
          plan_id: sub.plan_id,
          ...v,
          charge_cents: 0,
          renewal_charge_cents: renewal,
          price_cents_per_month: price,
          paid_through: sub.paid_through,
          next_paid_through: sub.paid_through ? isoMonths(m, sub.paid_through) : null,
        },
      ];
    }),
  );
};
/** The states of the billing-term shots and tests: the plans with terms, the subscriptions with terms, and the quotes. */
const termsState = (over: FixtureState = {}): FixtureState =>
  only({
    plans: { data: TERM_PLANS },
    subs: { data: { subs: TERM_SUBS, partial: null } },
    'quote.buyTerms': { data: buyTerms(P_PLUS) },
    switchQuotes: { data: switchQuotes(TERM_SUBS[0]!) },
    ...over,
  });

// The wallet and usage share server identities, including a free server and a
// dedicated machine with no subscription. Only the latter can be extended.
const walletAccount = (ids: string[], plans: RawSub[] = [], general = '120.00', over: FixtureState = {}) =>
  termsState({
    subs: { data: { subs: plans, partial: null } },
    kinds: accountRentals(ids),
    balance: { data: { general, referral: '0.00', owed: '0.00' } },
    usage: { data: { ...usage, servers: usage.servers?.filter((r) => ids.includes(r.server?.id ?? '')) } },
    resume: { data: null },
    ...over,
  });
const due = (on: boolean) => termSub({ ...SUBS[0]!, auto_renew: on, paid_through: iso(2) }, 1);

const retStates: Record<string, ReturnState | null> = {
  'return-received': { state: 'received' },
  'return-processing': { state: 'processing' },
  'return-review': { state: 'review', credited: false },
  'return-failed': { state: 'failed' },
  'return-cancelled': { state: 'cancelled' },
  'return-unverified': { state: 'unverified' },
};

// A wallet that does not cover any of the checkouts: each quote answers with the same short balance.
const walletShort: FixtureState = {
  balance: { data: { ...balance, general: '8.80' } },
  'quote.buy': {
    data: q({
      chargeCents: 1000,
      balanceCents: 880,
      lines: walletAt(quoteBuy.lines, 880),
      notes: quoteBuy.notes,
    }),
  },
  'quote.pay': {
    data: q({
      chargeCents: 2500,
      balanceCents: 880,
      lines: walletAt(quotePay.lines, 880),
      notes: quotePay.notes,
    }),
  },
  'quote.upgrade': {
    data: q({
      chargeCents: 1710,
      balanceCents: 880,
      lines: walletAt(quoteUpgrade.lines, 880),
      notes: quoteUpgrade.notes,
      warnings: quoteUpgrade.warnings,
    }),
  },
  'quote.rent': {
    data: q({
      chargeCents: 3900,
      balanceCents: 880,
      lines: walletAt(quoteRent.lines, 880),
      notes: quoteRent.notes,
    }),
  },
};

/**
 * The Bare metal view answers from the same state as the rest of the page: its keyed answers
 * ride every Billing state under `servers.` names (servers/data.ts reads them so), its default's with the Billing
 * states, and each of its own states becomes a Billing state `servers-<state>` over Billing's default. Its core rules
 * (the reservations) come first, so a rule of its own wins over a Billing one for the same route.
 */
/** The computers on the sample servers: Swift Otter is full, Calm Falcon and Vivid Hawk have room. */
const ON_SERVERS: Readonly<Record<string, readonly string[]>> = {
  [S_N12]: ['atlas', 'granite', 'api-staging', 'crawler', 'nightly-builds', 'preview-1', 'preview-2', 'preview-3', 'load-test', 'docs-site', 'webhooks', 'model-lab'],
  [S_FRA]: ['borealis', 'ember'],
  [S_SIN]: ['release-bot', 'browser-farm', 'e2e-tests', 'game-world'],
  [S_FREE]: ['harbor'],
  [S_RENT]: ['fjord', 'dune', 'gpu-queue', 'cedar', 'archive'],
};
const worldComputers = (): FixtureRule => reply(accountContainersRoute, answers.ok({ data: { computers: fixtureWorld.computers.map(({ id, name, status, server_id }) => ({ id, name, status, server_id: name === 'cedar' ? FALCON.id : server_id })) } }));
const computersRule = (): FixtureRule => reply(accountContainersRoute, answers.ok({ data: { computers: Object.entries(ON_SERVERS).flatMap(([server_id, names], s) =>
  names.map((name, i) => ({ id: `c0a71500000000000000${String(s * 100 + i).padStart(4, '0')}`, name, status: 'running', server_id }))) } }));
function withServers(own: Readonly<Record<string, FixtureState>>, ownDefault: string): Record<string, FixtureState> {
  const keyed = (st: FixtureState): FixtureState => Object.fromEntries(Object.entries(st).filter(([k]) => k !== 'rules').map(([k, v]) => [`servers.${k}`, v]));
  // One identity read serves both views (servers.account): a Billing state's own identity answers it, unless the Bare
  // metal state sets its account itself.
  const join = (page: FixtureState, sv: FixtureState, svOwnAccount: boolean, computers = computersRule()): FixtureState => {
    const { identity, ...rest } = page;
    const out = { ...rest, ...keyed(sv), rules: [...(sv.rules ?? []), ...(page.rules ?? []), computers, freeCountriesFixture()] } as FixtureState & Record<string, unknown>;
    if (identity !== undefined && !svOwnAccount) out['servers.account'] = identity;
    return out;
  };
  const svDefault = servers.states[servers.default] as FixtureState;
  const out: Record<string, FixtureState> = {};
  for (const [k, st] of Object.entries(own)) out[k] = join(st, k === 'metal-code' ? servers.states.coded as FixtureState : ['buyer', 'buyerWidgets', 'eligibleWidgets', 'unreadWidgets', 'eligible', 'availabilityUnread', 'provisioning', 'newAccount', 'calm', ...NEWCOMER].includes(k) ? { ...servers.states['res-empty'] as FixtureState, balance: { data: { general: 0, referral: 0, cents: 0 } } } : k === 'world' ? worldServersOf({ ...svDefault, rules: servers.states['res-empty']!.rules! }) : k === 'world-ordered' ? worldServersOf(svDefault) : svDefault, false, k.startsWith('world') ? worldComputers() : undefined);
  for (const [k, st] of Object.entries(servers.states)) out[`servers-${k}`] = join(own[ownDefault] as FixtureState, st as FixtureState, (st as FixtureState & { account?: unknown }).account !== svDefault.account);
  return out;
}

const emptyWallet = only({ subs: { data: { subs: [], partial: null } }, kinds: accountRentals([]),
      usage: { data: { servers: [], truncated: false } }, balance: { data: { ...balance, general: '0.00' } } });
/** A person without a server, and the plans at the terms hoody.com sells (the short cards on Home and Get started). */
const newcomer = only({ subs: { data: { subs: [], partial: null } }, kinds: accountRentals([]),
  usage: { data: { servers: [], truncated: false } }, balance: { data: { ...balance, general: '0.00' } },
  plans: { data: PLANS.map((p) => termed(p, SOLD_TERMS)) },
  prices: { data: { ...listingPrices, ...Object.fromEntries(PLANS.map((p) => [`buy:${p.id}`, termPrices(p.price_cents_per_month)])) } },
  // In the whole Hub these rules answer before Home's own: a rented server or a computer here, and Home says "Your server is there".
  rules: [reply(commerce.commerceRoutes.rentalsRoute, answers.ok({ statusCode: 200, data: [] })), reply(accountContainersRoute, answers.ok({ data: { computers: [] } })), ...(base.rules ?? [])] });
/** The states of Home and Get started in which the account has no server yet. */
const NEWCOMER = ['waiting', 'waitingMixed', 'heldClaim', 'held', 'invite', 'inviteFailed', 'capacity', 'review', 'reviewDenied', 'emailChange', 'mailbox',
  'checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReady', 'checkReview', 'checkRefused', 'offersNone'] as const;

// ── The one sample world ────────────────────────────────────────────────────────────
// The joined Hub opens on this state: the servers, computers and AI readings of core/world.ts, as Computers, Home and the menu show
// them. Swift Otter is a whole machine, Bright Lynx is on Plus and unpaid for six hours (its computers stop
// a day after its paid time ended, and it is deleted after seven), Vivid Hawk is Free and full.
const [OTTER, LYNX, HAWK] = ['n12', 'fra-7', 'ash-3'].map((name) => fixtureWorld.server(name)) as [Srv, Srv, Srv];
type Srv = ReturnType<typeof fixtureWorld.server>;
const named = ({ id, name, display_name }: Srv) => ({ id, name, display_name });
/** The eight regions hoody.com names for Plus and Pro. The API lists the regions of the hosts that sell plans, so the live number can
 *  differ; the two cities of the US are the sample's own. */
const EIGHT: PaidRegion[] = ([
  ['fr', 'FR', ''], ['de-fra', 'DE', 'Frankfurt'], ['fi-hel', 'FI', 'Helsinki'], ['sg-sin', 'SG', 'Singapore'],
  ['in-bom', 'IN', 'Mumbai'], ['ca', 'CA', ''], ['us-east', 'US', 'Ashburn'], ['us-west', 'US', 'Hillsboro'],
] as const).map(([region, country, city]) => ({ region, country, city, available: true }));
/** The rental terms of hoody.com/pricing: 30, 180 (5% less) and 365 days (10% less). Read from its price list: 69.90, 398.43, 754.92. */
const siteDays = (month: number): readonly (readonly [number, number])[] => [[30, month], [180, Math.round(month * 6 * 0.95)], [365, Math.round(month * 12 * 0.9)]];
type ServerRows = { data: readonly { terms: readonly { days: number; priceCents: number; feeCents: number | null; totalCents: number; holdDays: number | null }[] }[] };
const siteRows = (rail: unknown) => ({ data: (rail as ServerRows).data.map((x) => {
  const month = x.terms.find((y) => y.days === 30);
  return month ? { ...x, terms: siteDays(month.priceCents).map(([days, priceCents]) => (days === 30 ? month : { ...month, days, priceCents, feeCents: null, totalCents: priceCents })) } : x;
}) });
/** The Bare metal answers of the world: the default's machines at those terms. */
const worldServersOf = (sv: FixtureState): FixtureState => ({ ...sv, stock: siteRows(sv.stock), offers: siteRows(sv.offers) } as FixtureState);
/** The fourth server: a running Plus that can be upgraded. The Computers page's `world` has the same one, with cedar on it. */
const FALCON = { id: '5e0000000000000000000021', name: 'hel-21', display_name: 'Calm Falcon' };
/** After a payment plan and wallet are read again at once; a price only when its window opens the next time. */
function moneyMoved(): void {
  const key = (q: { queryKey: readonly unknown[] }) => (q.queryKey[0] === 'fx' && q.queryKey[1] === 'billing' ? String(q.queryKey[2]) : '');
  void queryClient.invalidateQueries({ predicate: (q) => ['subs', 'balance', 'switchQuotes'].includes(key(q)) });
  void queryClient.invalidateQueries({ predicate: (q) => key(q).startsWith('quote.'), refetchType: 'none' });
  // The page Computers shows the same servers: it reads them again too (['hub', …, 'src', <page>, <read>] in core/source.ts).
  const computers = ['servers', 'subscriptions', 'computers', 'accountComputers'];
  void queryClient.invalidateQueries({ predicate: ({ queryKey: k }) => k[0] === 'hub' && k[4] === 'src' && k[5] === 'computers' && computers.includes(String(k[6])) });
}
/** A quote at this price, against what the wallet holds now. */
const worldQuote = (o: CheckoutQuote, chargeCents: number): CheckoutQuote => ({
  ...o, chargeCents, balanceCents: money.walletCents(),
  lines: walletAt(o.lines.map((l) => (l.cents === o.chargeCents ? { ...l, cents: chargeCents } : l)), money.walletCents()),
});
/** What the changes that are out now were sent with. */
const sentNow = () => queryClient.getMutationCache().getAll().filter((x) => x.state.status === 'pending').map((x) => (x.state.variables ?? {}) as Record<string, unknown>);
/** The usual sample keeps what is pressed in it, until its reads are cleared: a payment leaves the wallet, and the
 *  auto-renew switch stays where it was put. */
const SAMPLE_RENEW = ['billing-sample', 'renew'] as const;
const keepsPresses = (st: FixtureState): FixtureState => {
  const spent = () => queryClient.getQueryData<number>(SAMPLE_SPENT) ?? 0;
  const whole = Math.round(Number(balance.general) * 100);
  const quoted = Object.fromEntries((['buy', 'pay', 'upgrade', 'rent', 'reserve'] as const).map((kind) => {
    const { data } = st[`quote.${kind}`] as { data: CheckoutQuote };
    return [`quote.${kind}`, { get data(): CheckoutQuote {
      if (!spent() || data.balanceCents === null) return data;
      return { ...data, balanceCents: data.balanceCents - spent(), lines: walletAt(data.lines, whole - spent()) };
    } }];
  }));
  return {
    ...st,
    ...quoted,
    subs: { get data(): SubsRead {
      const put = queryClient.getQueryData<Record<string, boolean>>(SAMPLE_RENEW);
      const { data } = st.subs as { data: SubsRead };
      return put ? { ...data, subs: data.subs.map((x) => (x.id in put ? { ...x, auto_renew: put[x.id] } : x)) } : data;
    } },
    balance: { get data(): Balance { return spent() ? { ...balance, general: ((whole - spent()) / 100).toFixed(2) } : balance; } },
    autoRenew: { get outcome() {
      for (const v of sentNow()) if (typeof v.id === 'string' && typeof v.auto_renew === 'boolean') {
        const { id, auto_renew: on } = v as { id: string; auto_renew: boolean };
        queryClient.setQueryData<Record<string, boolean>>(SAMPLE_RENEW, (was) => ({ ...was, [id]: on }));
      }
      return 'done' as const;
    } },
  };
};
/** A payment that is accepted, and a wallet that does not answer after it. */
const walletGoneAfterPay = (): FixtureState => {
  let paid = false;
  return {
    confirm: { get outcome() { if (sentNow().length) paid = true; return 'done' as const; }, data: done.data },
    balance: { get data() { if (paid) throw new Error('sample: no answer after the payment'); return balance; } },
  };
};
const worldState = (): FixtureState => { const world: FixtureState = {
  ...base,
  listings: { data: listings.map((x) => (x.terms.length ? { ...x, terms: [30, 180, 365] } : x)) },
  prices: { data: Object.fromEntries(Object.entries(listingPrices).map(([k, v]) => {
    const month = v?.['30'];
    return [k, month ? Object.fromEntries(siteDays(month[0]).map(([days, cents]) => [String(days), [cents, days === 30 ? month[1] : 0]])) : v];
  })) as ListingPrices },
  regions: { data: EIGHT },
  // What is renewed, or upgraded in the payment window, stays so in this tab (parts/have/world.money.ts): plan, wallet and forecast follow.
  subs: {
    get data() {
      const dates = money.lynxDates();
      const { delete_at: _hold, ...lynx } = SUBS[1]!;
      const falcon = money.falconUpgraded() ? PRO : PLUS;
      const billed = (x: RawSub) => termSub(x, 1, money.nextTerm(x.id));
      return { subs: [
        billed({ ...lynx, server_id: LYNX.id, plan_id: PLUS.id, plan: terms(PLUS), state: 'active', auto_renew: money.autoRenews(money.LYNX_SUB), paid_through: dates.paid, ...(dates.stops ? { hold_stop_at: dates.stops, delete_at: dates.deleted } : {}) }),
        billed({ ...SUBS[0]!, id: money.FALCON_SUB, server_id: FALCON.id, server_name: FALCON.name, server_display_name: FALCON.display_name, country: 'FI', region: { region: 'fi-hel', country: 'FI', city: 'Helsinki' }, plan_id: falcon.id, plan: terms(falcon), auto_renew: money.autoRenews(money.FALCON_SUB), paid_through: money.falconPaidUntil() }),
      ], partial: null };
    },
  },
  balance: { get data() { return { ...balance, general: (money.walletCents() / 100).toFixed(2) }; } },
  confirm: {
    get outcome() { if (money.upgrading()) { money.upgraded(); moneyMoved(); } return done.outcome; },
    get data() { return money.upgrading() ? { ...done.data, until: money.falconPaidUntil() } : done.data; },
  },
  // Turned on for Bright Lynx, its renewal is charged by itself. What was pressed is read from the change that is out now.
  autoRenew: { get outcome() { if (sentNow().map((v) => money.setAutoRenew(v.id, v.auto_renew)).some(Boolean)) moneyMoved(); return 'done' as const; } },
  // Another billing term starts at the next renewal.
  billingTerm: { get outcome() { if (sentNow().map((v) => money.setNextTerm(v.id, v.term_months)).some(Boolean)) moneyMoved(); return 'done' as const; } },
  switchQuotes: { get data() { return Object.fromEntries((world.subs as { data: SubsRead }).data.subs.map((x) => [x.id, switchQuotes(x)])); } },
  kinds: {
    get data() {
      return rentalServers({ data: [
        { id: EXT_N12, server_id: OTTER.id, status: 'active', is_free_tier: false, rental_end: extStore.end ?? iso(18), renewal_pricing_frozen: { '30': 3900, '180': 22230, '365': 42120 },
          auto_renew: true, auto_renew_term_days: 30, auto_renew_price_cents: 3900, auto_renew_needs_confirm: false, next_renewal_at: iso(17), server: { ...named(OTTER), city: OTTER.city, country: OTTER.country, is_vm: false,
            // The same size as in core/world.ts and on the page Computers.
            specs: { cpu: { cores: OTTER.cpu, threads: 32 }, ram: { capacity_gb: OTTER.ram }, disks: { total_gb: OTTER.disk }, network: { bandwidth_mbps: 1000 } } } },
        { ...freeServer, server_id: HAWK.id, server: { ...freeServer.server, id: HAWK.id, specs: { cpu_cores: HAWK.cpu, ram_gb: HAWK.ram, disk_gb: HAWK.disk } } },
      ] });
    },
  },
  usage: { data: { truncated: false, servers: [
    { server: named(OTTER), status: 'error', as_of: iso(0), lanes: {} },
    { server: named(LYNX), status: 'ok', as_of: iso(0), lanes: { chat: lane(100, 5), decisions: lane(85), search: lane(20), speech: lane(0), transcription: { status: 'off' } } },
    { server: FALCON, status: 'ok', as_of: iso(0), lanes: { chat: lane(12, 5), decisions: lane(4), search: lane(0), speech: lane(0), transcription: { status: 'off' } } },
    { server: named(HAWK), status: 'ok', as_of: iso(0), lanes: { chat: lane(43, 5), decisions: lane(0), search: lane(90), speech: { status: 'off' } } },
  ] } },
  'quote.buy': { get data() { return worldQuote(quoteBuy, quoteBuy.chargeCents); } },
  'quote.rent': { get data() { return worldQuote(quoteRent, quoteRent.chargeCents); } },
  'quote.reserve': { get data() { return worldQuote(quoteReserve, quoteReserve.chargeCents); } },
  'quote.pay': { get data() { return worldQuote(quotePay, 1000); } },
  'quote.upgrade': {
    get data() {
      const named = (quoteUpgrade.warnings ?? []).map((n) => ({ ...n, v: { ...n.v, server: FALCON.display_name } }));
      return { ...worldQuote(quoteUpgrade, money.UPGRADE_CENTS), notes: [{ k: 'up.until', v: dated(() => money.falconPaidUntil(), { price: '$25.00' }) }], warnings: named };
    },
  },
  rules: [...domainRules(), ...extendRules({ endDays: 18, tiers: { '30': 3900, '180': 22230, '365': 42120 } }), ...movementRules({ world: true }), ...docRules()],
}; return world; };

/** What the samples' limited access key may read. */
const READS = ['computers.read', 'projects.read', 'financial.wallet.read', 'financial.billing.read', 'financial.server_rental.view_marketplace'] as const;

export default defineFixtures({
  default: 'many',
  states: withServers({
    buyerWidgets: emptyWallet,
    eligibleWidgets: emptyWallet,
    unreadWidgets: emptyWallet,
    // Home's samples of a person without a server: no plan, an empty wallet, nothing due.
    ...Object.fromEntries(NEWCOMER.map((k) => [k, newcomer])),
    // Home's first server and first computer: free ones, so nothing is due. On a calm day neither, with money in the wallet.
    provisioning: emptyWallet,
    newAccount: emptyWallet,
    calm: only({ subs: { data: { subs: [], partial: null } }, kinds: accountRentals([]), usage: { data: { servers: [], truncated: false } }, balance: { data: balance } }),
    buyer: only({
      plans: newcomer.plans, prices: newcomer.prices,
      subs: { data: { subs: [], partial: null } }, kinds: accountRentals([]),
      usage: { data: { servers: [], truncated: false } },
      balance: { data: { ...balance, general: '0.00' } }, rules: buyerFixtures('buyer'),
    }),
    // Not eligible for Free, but already renting bare metal: no "Free plan isn't available" banner anywhere.
    buyerRenting: only({
      subs: { data: { subs: [], partial: null } }, kinds: accountRentals([S_RENT]),
      usage: { data: { servers: [], truncated: false } },
      balance: { data: { ...balance, general: '0.00' } }, rules: buyerFixtures('buyer'),
    }),
    eligible: only({
      plans: newcomer.plans, prices: newcomer.prices,
      subs: { data: { subs: [], partial: null } }, kinds: accountRentals([]),
      usage: { data: { servers: [], truncated: false } },
      balance: { data: { ...balance, general: '0.00' } }, rules: buyerFixtures('eligible'),
    }),
    inLine: only({
      subs: { data: { subs: [], partial: null } }, kinds: accountRentals([]),
      usage: { data: { servers: [], truncated: false } },
      balance: { data: { ...balance, general: '0.00' } }, rules: buyerFixtures('inLine'),
    }),
    availabilityUnread: only({
      subs: { data: { subs: [], partial: null } }, kinds: accountRentals([]),
      usage: { data: { servers: [], truncated: false } },
      balance: { data: { ...balance, general: '0.00' } }, rules: buyerFixtures('availabilityUnread'),
    }),
    // The usual samples sell the terms hoody.com sells, so the pages show the choice of a term as people see it.
    many: keepsPresses(atSoldTerms(base)),
    world: atSoldTerms(worldState()),
    // The same with two whole machines ordered and still being set up.
    'world-ordered': atSoldTerms(worldState()),
    // Billing terms: the plans with a term row (offers that differ: the help counts the plans), the same offer on every
    // plan (the help states it), one term only (no row); the subscriptions' terms and renewals; Change billing term.
    'plans-terms': termsState(),
    'plans-terms-same': termsState({ plans: { data: SAME_PLANS } }),
    'plans-one-term': termsState({ plans: { data: ONE_PLANS } }),
    // Terms as Hoody sells them (GET /meta/subserver-plans): 1 month, 6 months at 5% off, 12 months at 10% off; and the
    // same with a code: the API takes the term's percentage off the reduced price.
    'plans-sold-terms': atSoldTerms(base),
    'plans-sold-terms-code': only({
      plans: { data: PLANS.map((p) => {
        const price = p.price_cents_per_month * 0.7;
        return withPlanTerms({
          ...p, id: `${p.id}-sale`, price_cents_per_month: price, billing_terms: SOLD_TERMS.map((r) => termView(price, r)),
          sale: { percent_off: 30, list_price_cents_per_month: p.price_cents_per_month, list_billing_terms: SOLD_TERMS.map((r) => termView(p.price_cents_per_month, r)), code: 'YE30-7KQ4-M9XR' },
        }) as RawPlan;
      }) },
      prices: { data: { ...listingPrices, ...Object.fromEntries(PLANS.map((p) => [`buy:${p.id}-sale`, termPrices(p.price_cents_per_month * 0.7)])) } },
      'quote.buyTerms': { data: soldQuotes(PLANS.map((p) => ({ ...p, id: `${p.id}-sale`, price_cents_per_month: p.price_cents_per_month * 0.7 }))) },
    }),
    // The offer of 40 % with a wallet that covers a year, and one that does not; the same small wallet without a code.
    ...Object.fromEntries((['500.00', '136.50'] as const).map((general, i) => [i ? 'receipt-short' : 'receipt-enough', only({
      balance: { data: { general, referral: '0.00', owed: '0.00' } },
      ...quotesAt(Number(general) * 100),
      plans: { data: PLANS.map((p) => {
        const price = p.price_cents_per_month * 0.6;
        return withPlanTerms({
          ...p, id: `${p.id}-sale`, price_cents_per_month: price, billing_terms: SOLD_TERMS.map((r) => termView(price, r)),
          sale: { percent_off: 40, list_price_cents_per_month: p.price_cents_per_month, list_billing_terms: SOLD_TERMS.map((r) => termView(p.price_cents_per_month, r)), code: 'NY40-7KQ4-M9XR' },
        }) as RawPlan;
      }) },
      prices: { data: { ...listingPrices, ...Object.fromEntries(PLANS.map((p) => [`buy:${p.id}-sale`, termPrices(p.price_cents_per_month * 0.6)])) } },
      'quote.buyTerms': { data: soldQuotes(PLANS.map((p) => ({ ...p, id: `${p.id}-sale`, price_cents_per_month: p.price_cents_per_month * 0.6 }))) },
    })])),
    'receipt-small': atSoldTerms(only({ balance: { data: { general: '4.80', referral: '0.00', owed: '0.00' } }, ...quotesAt(480) })),
    // What the plans are for: an account with its free server only (Upgrade a server waits for a paid one), and one with
    // one paid server that can upgrade (n12; fra-7 is held). plans-terms has two (n12 and Singapore M).
    'plans-free-only': walletAccount([S_FREE]),
    'wallet-dedicated': walletAccount([S_RENT]),
    // Dedicated auto-renew, as an API with the feature answers: off, on, a new price to accept, a send whose answer
    // was lost, and turn-ons refused by the request limiter.
    ...Object.fromEntries(([
      ['wallet-renew-off', { on: false }],
      ['wallet-renew-off-90', { on: false, term: 90 }],
      ['wallet-renew-on', { on: true }],
      ['wallet-renew-confirm', { on: true, needsConfirm: true }],
      ['wallet-renew-confirm-unread', { on: true, needsConfirm: true, price: null }],
      ['wallet-renew-confirm-rate', { on: true, needsConfirm: true, mode: 'rate' }],
      ['wallet-renew-confirm-moved', { on: true, needsConfirm: true, movedPrice: 7900 }],
      ['wallet-renew-paused', { on: true, paused: true }],
      ['wallet-renew-unknown', { on: false, mode: 'pending' }],
      ['wallet-renew-rate', { on: false, mode: 'rate' }],
    ] as const).map(([k, r]) => [k, walletAccount([S_RENT], [], '120.00', { kinds: accountRentals([S_RENT], r), rules: extendRules({ renew: r }) })])),
    'wallet-dedicated-free': walletAccount([S_RENT, S_FREE], [], '0.01', {
      kinds: { get data() { return rentalServers({ data: pair() }); } },
      rules: extendRules({ pairOnly: true }),
      usage: { data: { servers: pair().map(({ server }, i) => ({ ...usage.servers![i ? 3 : 0], server })), truncated: false } },
    }),
    'wallet-plan': walletAccount([S_N12], [TERM_SUBS[0]!]),
    'wallet-off-short': walletAccount([S_N12], [due(false)], '0.01'),
    'wallet-due': walletAccount([S_N12], [due(true)], '0.01'),
    'wallet-unpaid': walletAccount([S_FRA], [TERM_SUBS[1]!]),
    'wallet-rentals-error': walletAccount([S_RENT], [], '0.01', { kinds: { error: 'server' } }),
    // The wallet pays the domains too: one; three and one that ends; two on a day; no server at all; the list not read.
    'wallet-domain': only({ rules: [...base.rules!, ...domainRules({ one: true })] }),
    'wallet-domains': only({ rules: [...base.rules!, ...domainRules({ ends: true })] }),
    'wallet-domains-day': only({ rules: [...base.rules!, ...domainRules({ sameDay: true })] }),
    'wallet-domains-only': only({ subs: { data: { subs: [], partial: null } }, kinds: accountRentals([S_FREE]), rules: [...base.rules!, ...domainRules({ one: true })] }),
    'wallet-domains-unread': only({ rules: [...base.rules!, ...domainRules({ fails: true })] }),
    // $45.00 pays the server's $35.00 in two days, but not after the domain's $16.99 tomorrow.
    'wallet-domain-first': walletAccount([S_RENT], [], '45.00', { kinds: accountRentals([S_RENT], { on: true }), rules: [...extendRules({ renew: { on: true } }), ...domainRules({ one: true, soon: true })] }),
    'plans-one-server': termsState({ subs: { data: { subs: [TERM_SUBS[0]!, TERM_SUBS[1]!], partial: null } } }),
    'checkout-terms-medium': termsState({ 'quote.buyTerms': { data: buyTerms(P_PRO) } }),
    // A wallet that covers the yearly charge, so Confirm is open and the refusal is the confirm's own answer.
    'checkout-term-refused': termsState({
      'quote.buy': { data: q({ ...quoteBuy, balanceCents: 50000, lines: [...quoteBuy.lines.filter((l) => l.label !== 'buy.wallet'), { label: 'buy.wallet', cents: 50000 }] }) },
      confirm: { outcome: 'failed', code: 'BILLING_TERM_NOT_AVAILABLE' },
    }),
    // n12 (Small, yearly) upgrading to Large, which sells monthly billing only (Medium sells yearly, as its buy shots
    // show): the yearly rate runs to n12's paid-through date, then Large renews monthly at its own price.
    'checkout-upgrade-fallback': termsState({
      'quote.upgrade': {
        data: q({
          ...quoteUpgrade,
          chargeCents: 1720,
          lines: [
            { label: 'co.upgradeDifference', cents: 1720 },
            { label: 'buy.chargeNow', cents: 1720, strong: true },
            { label: 'buy.wallet', cents: 4250 },
          ],
          notes: [],
          // The fall back to monthly is a warning, first, in the place of the note on what is paid later (attemptQuote).
          warnings: [{ k: 'up.fallbackMonthlyYearly', v: dated(() => iso(11), { charge: '$25.00' }) }, ...quoteUpgrade.warnings],
        }),
      },
    }),
    'checkout-pay-term': termsState({
      subs: { data: { subs: [TERM_SUBS[0]!, termSub(SUBS[1]!, 12), ...TERM_SUBS.slice(2)], partial: null } },
      'quote.pay': { data: q({ ...quotePay, notes: [...quotePay.notes, { k: 'subs.payMonthly', v: { count: 12 } }] }) },
    }),
    'subs-terms': termsState({ plans: { data: PLANS.map((p) => termed(p, SOLD_TERMS)) } }),
    // Renewals that were not paid six hours ago: the computers still run and stop in eighteen hours (n12 with auto-renew
    // on, Singapore M with it off).
    'subs-stop-soon': termsState({
      subs: {
        data: {
          subs: STOP_SOON_SUBS,
          partial: null,
        },
      },
      // Quoted from the same dates: the next period runs from the end of the one that was paid.
      switchQuotes: { data: switchQuotes(STOP_SOON_SUBS[0]!) },
    }),
    'subs-terms-fallback': termsState({ subs: { data: { subs: FALLBACK_SUBS, partial: null } } }),
    'term-switch-scheduled': termsState({ switchQuotes: { data: switchQuotes(TERM_SUBS[2]!) } }),
    'term-switch-unknown': termsState({ billingTerm: { outcome: 'pending' } }),
    'term-switch-gone': termsState({ billingTerm: { outcome: 'failed', code: 'BILLING_TERM_NOT_AVAILABLE' } }),
    // Extend rental (n12, ?extend=<its rental>): a wallet that does not cover a month (Add funds); one that covers a quarter; the rental on hold (its
    // end passed two days ago, so a month still reaches past today); an answer that was lost (held, Check again); a
    // refusal (the price moved); no price list readable (nothing offered, Support).
    'extend-short': only({ balance: { data: { general: '12.00', referral: '0.00', owed: '0.00' } } }),
    'extend-funded': only({ balance: { data: { general: '250.00', referral: '0.00', owed: '0.00' } } }),
    'extend-hold': only({ rules: extendRules({ status: 'hold', endDays: -2 }) }),
    'extend-balance-loading': only({ balance: { pending: true } }),
    'extend-hold-funded': only({ balance: { data: { general: '250.00', referral: '0.00', owed: '0.00' } }, rules: extendRules({ status: 'hold', endDays: -2 }) }),
    // On hold for 40 days: a month from the old end is already past, so only the quarter is offered.
    'extend-hold-late': only({ rules: extendRules({ status: 'hold', endDays: -40 }) }),
    'extend-unknown': only({ rules: extendRules({ mode: 'pending' }) }),
    'extend-lost': only({ rules: extendRules({ mode: 'lostApplied' }) }),
    'extend-refused': only({ rules: extendRules({ mode: 'refused' }) }),
    'extend-noprice': only({ rules: extendRules({ tiers: null }) }),
    'extend-ended': only({ rules: extendRules({ status: 'expired', endDays: -20 }) }),
    // Documents (?view=documents): no billing details yet; a token that may not read them (the list still reads); a list
    // that fails; nothing at all; a save, an invoice and a replacement whose answers are lost; a revision conflict; a PDF
    // that cannot be made.
    ...docsStates(),
    // the page
    empty: only({
      subs: { data: { subs: [], partial: null } },
      kinds: accountRentals([]),
      usage: { data: { servers: [], truncated: false } },
    }),
    // An empty account that may not read AI usage: the plans and the rentals were read whole, so the list is empty.
    'empty-usage-forbidden': only({
      subs: { data: { subs: [], partial: null } },
      kinds: accountRentals([]),
      usage: { error: 'forbidden' },
    }),
    loading: only({
      kinds: { pending: true },
      subs: { pending: true },
      plans: { pending: true },
      usage: { pending: true },
      balance: { pending: true },
      identity: { pending: true },
    }),
    error: only({
      kinds: { error: 'server' },
      subs: { error: 'server' },
      plans: { error: 'server' },
      usage: { error: 'server' },
      balance: { error: 'server' },
    }),
    partial: only({
      subs: { data: { subs: SUBS, partial: { shown: 4, total: 9 } } },
    }),
    // A change in flight on three pill tones: an active server upgrading (ok), one being deleted and one on hold
    // with a change running (danger), one being set up (neutral ink). Their dots pulse; the words never do.
    'busy-tones': only({
      subs: {
        data: {
          subs: [
            { ...SUBS[0]!, active_operation_id: 'op-2' },
            { ...SUBS[1]!, id: 'a1b2c3d4e5f60718293a4b05', state: 'wiping', server_name: 'old-db', active_operation_id: null },
            { ...SUBS[1]!, active_operation_id: 'op-3' },
            SUBS[3]!,
          ],
          partial: null,
        },
      },
    }),
    // Held servers past the page's bands: 3 draw bands, the 4th and on are counted.
    'held-clash': only({ subs: { data: { subs: clashSubs(), partial: null } } }),
    // A verified credit with a payment waiting for clash-2 (core's resume holds its whole id): Continue opens clash-2's
    // payment by its whole id.
    'return-received-clash': only({
      subs: { data: { subs: clashSubs(), partial: null } },
      return: { data: { state: 'received' } },
      resume: { data: { kind: 'pay', sub: `${'b'.repeat(16)}deadbeef` } },
    }),
    // A verified credit with a payment waiting for a server no longer listed, whose every shorter ending another listed
    // server shares: Continue must never open that other server.
    'return-received-orphan': only({
      subs: { data: { subs: [{ ...SUBS[1]!, id: `b${'a'.repeat(15)}deadbeef`, server_name: 'other-1' }], partial: null } },
      return: { data: { state: 'received' } },
      resume: { data: { kind: 'pay', sub: `${'a'.repeat(16)}deadbeef` } },
    }),
    // The same, with a listed id one character longer that ends with the whole missing id: the whole id in
    // the link names only the subscription it is, never one it is the ending of.
    'return-received-orphan-long': only({
      subs: { data: { subs: [{ ...SUBS[1]!, id: `b${'a'.repeat(16)}deadbeef`, server_name: 'other-1' }], partial: null } },
      return: { data: { state: 'received' } },
      resume: { data: { kind: 'pay', sub: `${'a'.repeat(16)}deadbeef` } },
    }),
    // A verified credit after Add funds left from a domain's checkout: Continue goes back to that checkout.
    'return-received-domain': only({
      return: { data: { state: 'received' } },
      resume: { data: { kind: 'domain', path: '/domains/new?quote=ada-studio.com&co=1-1-new', title: 'ada-studio.com' } },
    }),
    'held-clash-gone': only({ subs: { data: { subs: clashSubs().slice(1), partial: null } } }),
    // Not renewed six hours ago, auto-renew off: its computers stop in 18 hours. The wallet covers it, and does not.
    'stops-soon': only({ subs: { data: { subs: [SUBS[0]!, { ...SUBS[1]!, state: 'active', plan_id: PLUS.id, plan: terms(PLUS), paid_through: iso(-0.25), hold_stop_at: iso(0.75), delete_at: iso(6.75) }, ...SUBS.slice(2)], partial: null } } }),
    'stops-soon-short': only({ balance: { data: { ...balance, general: '6.00' } }, subs: { data: { subs: [SUBS[0]!, { ...SUBS[1]!, state: 'active', plan_id: PLUS.id, plan: terms(PLUS), paid_through: iso(-0.25), hold_stop_at: iso(0.75), delete_at: iso(6.75) }, ...SUBS.slice(2)], partial: null } } }),
    // One server each whose sentence about money or deletion is another one than usual: kept for one day only; its last day while the
    // wallet can't be read; a yearly plan on hold, paid by the month; a setup that failed.
    'own-one-day': only({ subs: { data: { subs: [SUBS[0]!, { ...SUBS[1]!, state: 'active', plan_id: PLUS.id, plan: { ...terms(PLUS), hold_days: 1 }, paid_through: iso(-0.25), hold_stop_at: iso(0.75), delete_at: iso(0.75) }], partial: null } } }),
    'own-wallet-unread': only({ balance: { error: 'server' }, subs: { data: { subs: [SUBS[0]!, { ...SUBS[1]!, state: 'active', auto_renew: true, plan_id: PLUS.id, plan: terms(PLUS), paid_through: iso(-0.25), hold_stop_at: iso(0.75), delete_at: iso(6.75) }], partial: null } } }),
    'own-yearly-hold': only({ subs: { data: { subs: [SUBS[0]!, termSub(SUBS[1]!, 12)], partial: null } } }),
    'own-setup-failed': only({ subs: { data: { subs: [SUBS[0]!, { ...SUBS[3]!, state: 'delivery_failed' }], partial: null } } }),
    // The same without a rented machine that ends soon: nothing more urgent stands before the setup that failed.
    'own-setup-failed-only': only({ subs: { data: { subs: [SUBS[0]!, { ...SUBS[3]!, state: 'delivery_failed' }], partial: null } }, kinds: accountRentals([]),
      rules: [reply(commerce.commerceRoutes.rentalsRoute, answers.ok({ statusCode: 200, data: [] })), ...(base.rules ?? [])] }),
    'held-3': only({ subs: { data: { subs: heldSubs(3), partial: null } } }),
    'held-4': only({ subs: { data: { subs: heldSubs(4), partial: null } } }),
    'held-5': only({ subs: { data: { subs: heldSubs(5), partial: null } } }),
    'held-8': only({ subs: { data: { subs: heldSubs(8), partial: null } } }),
    // A held server that can be started again (no delete date, no change running): its action is Retry.
    retry: only({ subs: { data: { subs: [SUBS[0]!, { ...SUBS[1]!, delete_at: null }, ...SUBS.slice(2)], partial: null } } }),
    // The payment went through and its computers are being started: held, paid, with the change running.
    resuming: only({ subs: { data: { subs: [SUBS[0]!, { ...SUBS[1]!, delete_at: null, active_operation_id: 'op-4' }], partial: null } } }),
    'movements-world': only({ rules: [...extendRules(), ...movementRules({ world: true }), ...docRules()] }),
    // Wallet > Codes: a code that lowers the plans now, and an account that has none.
    codes: only({
      planCodes: { data: CODES }, plans: { data: lowered(PLANS) },
      'quote.upgrade': { data: q({ ...quoteUpgrade, toPlan: { id: PLANS[1]!.id, price_cents_per_month: 2500, resources: { ...PLANS[1]!.resources } } }) },
    }),
    // The permanent discount of 10 %: a sale without a code, which an upgrade has too.
    'member-upgrade': only({
      plans: { data: PLANS.map((p) => ({ ...p, price_cents_per_month: p.price_cents_per_month * 0.9, sale: { percentOff: 10, listCentsPerMonth: p.price_cents_per_month, listTerms: [], code: null } })) },
    }),
    // The same account with a code while the price of its upgrade can't be read.
    'codes-unquoted': only({ planCodes: { data: CODES }, plans: { data: lowered(PLANS) }, 'quote.upgrade': { error: 'server' } }),
    // n12 runs on an older Plus with fewer web addresses, no longer on sale.
    'upgrade-old-plan': only({
      subs: { data: { subs: [{ ...SUBS[0]!, plan_id: 'plan-plus-v1', plan: { ...terms(PLUS), price_cents_per_month: 800, max_proxy_aliases: 3 } }, ...SUBS.slice(1)], partial: null } },
      'quote.upgrade': { data: q({ ...quoteUpgrade, toPlan: { id: PLANS[1]!.id, price_cents_per_month: 2500, resources: { ...PLANS[1]!.resources } } }) },
    }),
    // n12 was bought with a code: it pays Plus and would pay Pro at that code's prices, as the API's quote says. The plans on
    // sale are lowered by another code, for a new server only.
    'codes-upgrade': only({
      planCodes: { data: CODES }, plans: { data: lowered(PLANS) },
      subs: { data: { subs: [{ ...SUBS[0]!, plan_id: 'plan-plus-code', plan: { ...terms(PLUS), price_cents_per_month: 600 } }, ...SUBS.slice(1)], partial: null } },
      'quote.upgrade': {
        data: q({
          ...quoteUpgrade, chargeCents: 330,
          lines: [{ label: 'co.upgradeDifference', cents: 330 }, { label: 'buy.chargeNow', cents: 330, strong: true }, { label: 'buy.wallet', cents: 4250 }],
          notes: [{ k: 'up.until', v: dated(() => iso(11), { price: '$15.00' }) }],
          toPlan: { id: 'plan-pro-code', price_cents_per_month: 1500, resources: { ...PLANS[1]!.resources }, max_proxy_aliases: 250, max_bot_urls: 250, ai_tier: 'pro' },
        }),
      },
    }),
    // Two codes that work: one lowers the plans, one the machines in stock (servers/fixtures.ts `coded`).
    'metal-code': only({
      planCodes: { data: [...CODES, METAL_CODE] }, plans: { data: lowered(PLANS) },
      prices: { data: { ...listingPrices, ...Object.fromEntries(codedRows.map((l) => [`rent:${l.id}`, Object.fromEntries(l.terms.map((x) => [String(x.days), [x.priceCents ?? 0, x.feeCents ?? 0]]))])) } as ListingPrices },
    }),
    'codes-none': only({ planCodes: { data: [] }, plans: { data: plain(PLANS) } }),
    'usage-forbidden': only({ usage: { error: 'forbidden' } }),
    'usage-throttled': only({ usage: { error: 'bad_request' } }),
    'usage-unread': only({ usage: { data: usageUnread } }),
    banned: only({ identity: { data: { banned: true } } }),
    // Signed in by a limited access key: it reads the prices and the wallet, and may buy nothing, or plans but no machines.
    'limited-key': { ...base, rules: [fixtureSession({ kind: 'token', caps: READS }), ...(base.rules ?? [])] },
    'limited-key-unread': { ...base, rules: [fixtureSession({ kind: 'token', caps: [] }), ...(base.rules ?? [])] },
    'limited-key-plans': { ...base, rules: [fixtureSession({ kind: 'token', caps: [...READS, 'financial.subscriptions.purchase'] }), ...(base.rules ?? [])] },
    // Plus at ×2 and Pro at ×5, with a catalogue description the plans
    // view does not show.
    'plans-live': only({
      plans: {
        data: [
          plan('plan-live-plus', 'fam-plus', 'Plus', 1000, { cpu: 3, ram: 6, disk: 75, computers: 12, mult: 2, tier: 'plus', sort: 1, max_proxy_aliases: 50, max_bot_urls: 25, res: { disk_io_read_mib: 400, disk_io_write_mib: 400, network_limit_mbps: 50, snapshots_per_computer: 25 }, text: { type_label: 'Standard', description: '3 vCPU, 6 GB RAM and 75 GB disk for your containers, billed monthly.' } }),
          plan('plan-live-pro', 'fam-pro', 'Pro', 2500, { cpu: 6, ram: 16, disk: 200, computers: 30, mult: 5, tier: 'pro', sort: 2, max_proxy_aliases: 250, max_bot_urls: 250, res: { disk_io_read_mib: 800, disk_io_write_mib: 800, network_limit_mbps: 200, snapshots_per_computer: 100 }, text: { type_label: 'Standard', description: '6 vCPU, 16 GB RAM and 200 GB disk for your containers, billed monthly.' } }),
        ],
      },
    }),
    // Plans: the ?sub= server's states and the catalogue's, one at a time.
    'plans-subs-pending': only({ subs: { pending: true } }),
    'plans-subs-error': only({ subs: { error: 'server' } }),
    // Paid servers, none of which can upgrade now (fra-7 is held, the new one is being set up).
    'plans-none-active': only({ subs: { data: { subs: [SUBS[1]!, SUBS[3]!], partial: null } } }),
    'plans-sub-held': only({ subs: { data: { subs: [{ ...SUBS[0]!, state: 'held', delete_at: iso(6) }, ...SUBS.slice(1)], partial: null } } }),
    // The link's server is held and no other server can upgrade: the way on is Buy a new server alone.
    // Swift Otter is a Plus server: its window asks for the $10.00 the page names, not the Pro price of the common sample.
    'plans-sub-held-only': only({
      subs: { data: { subs: [{ ...SUBS[0]!, state: 'held', delete_at: iso(6) }], partial: null } },
      'quote.pay': { data: { ...quotePay, chargeCents: 1000, lines: quotePay.lines.map((l) => (l.cents === quotePay.chargeCents ? { ...l, cents: 1000 } : l)) } },
    }),
    // Pay for Swift Otter here and the wallet can't be read after it: "Paid. This page couldn't be updated."
    'paid-unread': only({
      subs: { data: { subs: [{ ...SUBS[0]!, state: 'held', delete_at: iso(6) }], partial: null } },
      'quote.pay': { data: { ...quotePay, chargeCents: 1000, lines: quotePay.lines.map((l) => (l.cents === quotePay.chargeCents ? { ...l, cents: 1000 } : l)) } },
      ...walletGoneAfterPay(),
    }),
    // n12's own record says $10 while its catalogue version is $12: the columns use the catalogue's.
    'plans-own-terms': only({ subs: { data: { subs: [{ ...SUBS[0]!, plan: { ...terms(PLUS), price_cents_per_month: 1000 } }, ...SUBS.slice(1)], partial: null } } }),
    // n12's version is no longer on sale (its own record still has a price): no monthly difference is said.
    // Singapore M is on that version too, so the cards count 3 on Plus and 1 on Pro (2 and 2 in the default state).
    'plans-own-gone': only({ subs: { data: { subs: SUBS.map((x, i) => (i === 0 || i === 2 ? { ...x, plan_id: 'plan-plus-v1', plan: terms(PLUS) } : x)), partial: null } } }),
    // Long server names (hostLabel keeps 80 characters): the choice cards and the server choice stay inside 390 px.
    'plans-long-names': only({
      subs: {
        data: {
          subs: [
            { ...SUBS[0]!, server_display_name: 'Singapore production frontend and application' },
            SUBS[1]!,
            { ...SUBS[2]!, server_display_name: 'Singapore Medium build and staging for data' },
            SUBS[3]!,
          ],
          partial: null,
        },
      },
    }),
    // twin-1 and twin-2 share an id ending; -gone: twin-1 has left the list and twin-2 is still there.
    'plans-sub-twins': only({ subs: { data: { subs: twinSubs(), partial: null } } }),
    // twin-2's AI usage row: its Upgrade opens twin-2's upgrade by its whole id.
    'usage-twins': only({
      subs: { data: { subs: twinSubs().map((x) => (x.server_id === 'srv-twin-2' ? { ...x, server_id: TWIN2_SRV } : x)), partial: null } },
      usage: { data: { servers: [{ ...usage.servers![0]!, server: { id: TWIN2_SRV, name: 'twin-2' } }], truncated: false } },
    }),
    // A server already on the biggest plan (Large): no bigger plan, no suggestion, the market open, so its AI usage
    // action is the bare-metal one ("See bare metal").
    'usage-bare-next': only({
      subs: { data: { subs: [...SUBS, BIG_SUB], partial: null } },
      usage: { data: { servers: [...usage.servers!, BIG_USAGE], truncated: false } },
    }),
    'plans-sub-twins-gone': only({ subs: { data: { subs: twinSubs().slice(1), partial: null } } }),
    // Two versions of one family on sale: the checkout's lookup by family finds the first, Medium.
    'plans-two-versions': only({
      plans: {
        data: [...PLANS, plan('plan-pro-v3', 'fam-pro', 'Medium Plus', 3900, { cpu: 6, ram: 12, disk: 200, computers: 10, mult: 12, tier: 'pro', sort: 2 })],
      },
    }),
    // An entry whose family is Large's version id, listed first: Large's id names two
    // entries, so its column has no Get; a link that names plan-max-v1 still opens Large.
    'plans-handle-collision': only({
      plans: {
        data: [plan('plan-odd', 'plan-max-v1', 'Odd', 9900, { cpu: 12, ram: 24, disk: 400, computers: 20, mult: 20, tier: 'pro', sort: 4 }), ...PLANS, RETIRED_MAX],
      },
    }),
    // Large's version has left the catalogue and an entry of family plan-max-v1 has come:
    // a column's exact link to plan-max-v1 finds the plan gone.
    'plans-version-replaced': only({
      plans: {
        data: [plan('plan-odd', 'plan-max-v1', 'Odd', 9900, { cpu: 12, ram: 24, disk: 400, computers: 20, mult: 20, tier: 'pro', sort: 4 }), ...PLANS.filter((p) => p.id !== 'plan-max-v1')],
      },
    }),
    // An entry no column shows (price 0) whose family is n12's version id: the catalogue
    // reads plan-plus-v2 two ways, so no column says n12 is on it and no monthly difference is said.
    // n12 and Singapore M are on Pro's retired version plan-pro-v1 (same family as the plan-pro-v2 column): the card
    // counts every version of its plan, so 3 on Pro and 1 on Plus (2 and 2 in the default state).
    'plans-sub-retired': only({ subs: { data: { subs: SUBS.map((x, i) => (i === 0 || i === 2 ? { ...x, plan_id: 'plan-pro-v1', plan: terms(PRO) } : x)), partial: null } } }),
    'plans-own-hidden-family': only({
      plans: {
        data: [plan('plan-zero', 'plan-plus-v2', 'Zero', 0, { cpu: 1, ram: 1, disk: 10, computers: 1, mult: 1, tier: 'plus', sort: 0 }), ...PLANS],
      },
    }),
    'plans-none': only({ plans: { data: [] } }),
    'plans-read-error': only({ plans: { error: 'server' } }),
    'plans-pending': only({ plans: { pending: true } }),
    // The Email row while GET /mail/plans is on its way, and when it failed: a dash, the cards drawn as ever.
    'plans-email-pending': only({ mailPlans: { pending: true } }),
    'plans-email-error': only({ mailPlans: { error: 'server' } }),
    'wallet-pending': only({ balance: { pending: true } }),
    // Referral credit: the card lines, and the Checkout's "can I pay" = general + Referral credit.
    'wallet-referral': only({ balance: { data: { ...balance, referral: '12.40' } } }),
    'wallet-referral-owed': only({ balance: { data: { ...balance, referral: '12.40', owed: '3.00' } } }),
    'wallet-owed': only({ balance: { data: { ...balance, referral: '0.00', owed: '3.00' } } }),
    // Seven-figure amounts on every wallet line: nothing may be cut at phone width.
    'wallet-long-amounts': only({ balance: { data: { general: '1234567.89', referral: '123456.40', owed: '98765.00' } } }),
    // Each also carries the quote the live drawer computes from that balance, for hub:dev and shots (the live tests
    // compute it: checkout-referral.test.tsx).
    'checkout-referral-covers': only({ balance: { data: { general: '5.00', referral: '10.00', owed: '0.00' } }, 'quote.buy': { data: q({ chargeCents: 1000, balanceCents: 1500, lines: [quoteBuy.lines[0]!, quoteBuy.lines[1]!, { label: 'buy.wallet', cents: 500 }, { label: 'buy.referral', cents: 1000 }], notes: quoteBuy.notes }) } }),
    'checkout-referral-partial': only({ balance: { data: { general: '5.00', referral: '4.00', owed: '0.00' } }, 'quote.buy': { data: q({ chargeCents: 1000, balanceCents: 900, lines: [quoteBuy.lines[0]!, quoteBuy.lines[1]!, { label: 'buy.wallet', cents: 500 }, { label: 'buy.referral', cents: 400 }], notes: quoteBuy.notes }) } }),
    // The select keeps only D.CC amounts: a malformed Referral credit reaches the page as null and counts 0.
    'checkout-referral-malformed': only({ balance: { data: { general: '5.00', referral: null, owed: null } }, 'quote.buy': { data: q({ chargeCents: 1000, balanceCents: 500, lines: [quoteBuy.lines[0]!, quoteBuy.lines[1]!, { label: 'buy.wallet', cents: 500 }], notes: quoteBuy.notes }) } }),
    // An unreadable general balance stays unknown whatever Referral credit says: Confirm stays blocked.
    'checkout-referral-nogeneral': only({ balance: { data: { general: '', referral: '10.00', owed: '0.00' } }, 'quote.buy': { data: q({ chargeCents: 1000, balanceCents: null, lines: [quoteBuy.lines[0]!, quoteBuy.lines[1]!], notes: quoteBuy.notes }) } }),
    'checkout-referral-split': only({ balance: { data: { general: '10.00', referral: '5.00', owed: '0.00' } }, 'quote.buy': { data: q({ chargeCents: 1000, balanceCents: 1500, lines: [quoteBuy.lines[0]!, quoteBuy.lines[1]!, { label: 'buy.wallet', cents: 1000 }, { label: 'buy.referral', cents: 500 }], notes: quoteBuy.notes }) } }),
    // Rental 90.00 + setup 20.00 = 110.00 against 60.00 + 40.00: short by 10.00 (setup is charged and counted).
    'checkout-baremetal-setup': only({
      balance: { data: { general: '60.00', referral: '40.00', owed: '0.00' } },
      // Fixture-mode rent and reserve take the rental and setup from `prices` and the wallet lines from the quote template
      // (the live drawer: walletLine over spendOf).
      prices: { data: { ...listingPrices, 'reserve:mkt_sin_m': { ...listingPrices['reserve:mkt_sin_m'], '30': [9000, 2000] } } },
      'quote.reserve': { data: q({ ...quoteReserve, balanceCents: 10000, lines: [...quoteReserve.lines.slice(0, 3), { label: 'buy.wallet', cents: 6000 }, { label: 'buy.referral', cents: 4000 }] }) },
    }),
    // the Home widget
    'widget-balance-error': only({ balance: { error: 'server' } }),
    'widget-subs-error': only({ subs: { error: 'server' } }),
    long: only({
      subs: {
        data: {
          subs: [
            {
              ...SUBS[0]!,
              server_display_name: 'Central production database and API gateway',
              plan: {
                ...terms(PLUS),
                title: 'Plus with a very long plan title that must be cut with an ellipsis',
              },
            },
            ...SUBS.slice(1),
          ],
          partial: null,
        },
      },
    }),
    many26: only({
      subs: {
        data: {
          subs: Array.from({ length: 24 }, (_, i) => ({
            ...SUBS[i % 3]!,
            id: `a1b2c3d4e5f60718293a${(i + 10).toString(16).padStart(4, '0')}`,
            server_name: `node-${i + 1}`, server_display_name: `Staging ${i + 1}`,
          })),
          partial: null,
        },
      },
      // More servers than AI usage draws as plain cards: its cards get the kit's bar.
      usage: {
        data: {
          ...usage,
          servers: Array.from({ length: 8 }, (_, i) => ({
            ...usage.servers![0]!,
            server: { id: `7e00000000000000000001${String(i + 10)}`, name: `node-${i + 1}`, display_name: `Staging ${i + 1}` },
          })),
        },
      },
    }),
    // payment return
    ...Object.fromEntries(Object.entries(retStates).map(([name, st]) => [name, only({ return: { data: st } })])),
    'return-checking': only({ return: { pending: true } }),
    // add funds
    'topup-none': only({ availability: { data: { methods: [] } } }),
    'topup-error': only({ availability: { error: 'server' } }),
    'topup-unknown': only({ topup: { outcome: 'pending' } }),
    'topup-failed': only({
      topup: { outcome: 'failed', code: 'PAYMENT_VELOCITY_LIMIT_EXCEEDED' },
    }),
    'topup-badurl': only({
      topup: { outcome: 'done', data: { url: 'https://evil.example/pay' } },
    }),
    // The API refuses the amount as outside the method's range and states the range it accepts (narrower than the one
    // read with the methods): the amount field's own error with that range, no banner.
    'topup-range': only({ topup: { outcome: 'failed', code: 'PAYMENT_AMOUNT_OUT_OF_RANGE', data: { field: 'amount', min_usd: 25, max_usd: 500 } } }),
    // The same refusal stating a range that holds the refused amount: that range is not quoted.
    'topup-range-same': only({ topup: { outcome: 'failed', code: 'PAYMENT_AMOUNT_OUT_OF_RANGE', data: { field: 'amount', min_usd: 5, max_usd: 10000 } } }),
    // The same refusal with no range in it: the sentence quotes none.
    'topup-range-plain': only({ topup: { outcome: 'failed', code: 'PAYMENT_AMOUNT_OUT_OF_RANGE' } }),
    // A payment page whose address holds an id: it is never put in the page.
    'topup-id-link': only({ topup: { outcome: 'done', data: { url: 'https://checkout.stripe.com/c/pay/cs_live_0123456789abcdef01234567' } } }),
    // One method enabled: nothing to choose, the method is a fact row.
    'topup-card-only': only({ availability: { data: { methods: [availability.methods[0]!] } } }),
    // A crypto top-up answers with the crypto provider's page (the default answer is a card page).
    'topup-crypto': only({ topup: { outcome: 'done', data: { url: 'https://nowpayments.io/payment/?iid=4829153670' } } }),
    // The request stays out: the form is frozen and the header line says what is happening.
    'topup-sending': only({ topup: { outcome: 'done', data: { url: 'https://checkout.stripe.com/c/pay/cs_live_a1b2c3d4e5' }, delayMs: 600_000 } }),
    // the header balance
    // Nothing on hold and no renewal inside the week: the plain plate.
    'balance-plain': only({ subs: { data: { subs: [TERM_SUBS[0]!], partial: null } } }),
    // A monthly renewal in four days that the wallet does not cover: low, with the charge and the date.
    'balance-low-renewal': only({
      balance: { data: { ...balance, general: '8.80', referral: '0.00' } },
      subs: { data: { subs: [termSub({ ...SUBS[0]!, paid_through: iso(4) }, 1)], partial: null } },
    }),
    // A top-up whose answer is lost, on an account with nothing low: the plate marks the pending top-up.
    'balance-pending': only({ topup: { outcome: 'pending' }, subs: { data: { subs: [TERM_SUBS[0]!], partial: null } } }),
    // An empty wallet that pays for nothing is not low.
    'balance-zero': only({ balance: { data: { ...balance, general: '0.00', referral: '0.00' } }, subs: { data: { subs: [], partial: null } } }),
    // auto-renew
    'renew-unknown': only({ autoRenew: { outcome: 'pending' } }),
    'renew-failed': only({
      autoRenew: { outcome: 'failed', code: 'FORBIDDEN' },
    }),
    // checkout: review states
    'wallet-short': only(walletShort),
    // The same short wallet, and the provider refuses the amount the funds step starts with: its range begins above that
    // amount and ends above what the method list allows.
    'wallet-short-range': only({ ...walletShort, topup: { outcome: 'failed', code: 'PAYMENT_AMOUNT_OUT_OF_RANGE', data: { field: 'amount', min_usd: 10, max_usd: 50000 } } }),
    'balance-unreadable': only({
      'quote.buy': {
        data: q({
          chargeCents: 1000,
          balanceCents: null,
          lines: quoteBuy.lines.slice(0, 2),
          notes: quoteBuy.notes,
        }),
      },
    }),
    'quote-loading': only({
      'quote.buy': { pending: true },
      'quote.pay': { pending: true },
      'quote.upgrade': { pending: true },
      'quote.rent': { pending: true },
      'quote.reserve': { pending: true },
    }),
    'quote-error': only({
      'quote.buy': { error: 'server' },
      'quote.pay': { error: 'server' },
      'quote.upgrade': { error: 'server' },
      'quote.rent': { error: 'server' },
      'quote.reserve': { error: 'server' },
    }),
    'quote-banned': only({
      'quote.buy': { error: 'forbidden' },
      'quote.rent': { error: 'forbidden' },
      'quote.reserve': { error: 'forbidden' },
    }),
    'quote-limit': only({
      'quote.buy': {
        data: q({
          chargeCents: 1000,
          lines: quoteBuy.lines,
          blocked: { k: 'buy.limit', v: { max: 3 } },
        }),
      },
    }),
    // A live buy quote always carries co.newServer (checkout-live.ts), so this one does too: the What you get plate draws.
    'quote-noroom': only({
      'quote.buy': {
        data: q({
          chargeCents: 1000,
          lines: quoteBuy.lines,
          notes: quoteBuy.notes,
          blocked: { k: 'buy.noRoom' },
        }),
      },
    }),
    // Blocked and short at once: the blocked Band and the shortfall with Add funds; the footer repeats neither.
    'quote-noroom-short': only({
      'quote.buy': {
        data: q({
          chargeCents: 1000,
          balanceCents: 880,
          lines: [...quoteBuy.lines.slice(0, 2), { label: 'buy.wallet', cents: 880 }],
          notes: quoteBuy.notes,
          blocked: { k: 'buy.noRoom' },
        }),
      },
    }),
    // checkout: sends
    'send-slow': only({
      confirm: { outcome: 'done', data: done.data, delayMs: 60_000 },
    }),
    'send-done': base,
    // The same steps with an address of their own: the window opens after the press.
    'after-paying': only({ landed: { data: true }, confirm: { outcome: 'done', data: done.data, delayMs: 60_000 } }),
    'after-setup': only({ landed: { data: true } }),
    'after-ready': only({ landed: { data: true }, confirm: { outcome: 'done', data: { ...done.data, sub: SUBS[0]!.id, serverId: S_RENT } } }),
    'after-failed': only({ landed: { data: true }, confirm: { outcome: 'done', data: { chargedCents: 1000, at: iso(0), setupFailed: true, ref: 'sub_7Xk29Qa81f03' } } }),
    'after-refused': only({ landed: { data: true }, confirm: { outcome: 'failed', code: 'NO_PAID_CAPACITY' } }),
    'after-soldout': only({ landed: { data: true }, confirm: { outcome: 'failed', code: 'PLAN_NOT_AVAILABLE' } }),
    // Back from adding funds for a machine of 90 days: the notice's button names it with its price and opens its window.
    'return-machine': only({ return: { data: { state: 'received' } }, resume: { data: { kind: 'market', offer: false, item: 'l07', days: 90 } } }),
    // Back from adding funds for a plan by the year, at the year's own price.
    'return-year': only({
      return: { data: { state: 'received' } },
      resume: { data: { kind: 'buy', plan: 'fam-pro', term: 12, region: 'fi-hel', title: 'Pro' } },
      plans: { data: PLANS.map((p) => withPlanTerms({ ...p, billing_terms: SOLD_TERMS.map((r) => termView(p.price_cents_per_month, r)) }) as RawPlan) },
    }),
    // The same for a plan that left the sale meanwhile: the notice has no button.
    'return-plan-gone': only({ return: { data: { state: 'received' } }, resume: { data: { kind: 'buy', plan: 'fam-left', title: 'Pro' } } }),
    // The same for a machine somebody else rented meanwhile: the button names no machine, its window says that it is gone.
    'return-machine-gone': only({ return: { data: { state: 'received' } }, resume: { data: { kind: 'market', offer: false, item: 'l99', days: 90 } } }),
    // Back from adding funds for an upgrade: the button names the plan, its window reads the amount.
    'return-upgrade': only({ return: { data: { state: 'received' } }, resume: { data: { kind: 'upgrade', sub: SUBS[0]!.id, plan: 'fam-pro', title: 'Pro' } } }),
    // Two versions of Pro on sale, the second one chosen; then the chosen one left the sale; then an upgrade to it.
    'return-version': only({ return: { data: { state: 'received' } }, resume: { data: { kind: 'buy', plan: 'fam-pro', version: 'plan-pro-v3', title: 'Pro' } }, plans: { data: TWO_PROS } }),
    'return-version-gone': only({ return: { data: { state: 'received' } }, resume: { data: { kind: 'buy', plan: 'fam-pro', version: 'plan-pro-v3', title: 'Pro' } } }),
    'return-upgrade-version': only({ return: { data: { state: 'received' } }, resume: { data: { kind: 'upgrade', sub: SUBS[0]!.id, plan: 'fam-pro', version: 'plan-pro-v3', title: 'Pro' } }, plans: { data: TWO_PROS } }),
    // Nothing could be read about any machine's drives: its order says so and takes no payment.
    'drives-unknown': only({ listings: { data: listings.map((l) => ({ ...l, layout: null, drivesKnown: undefined })) } }),
    // The list was read, and no supplier says how many drives there are: a box of its own to tick.
    'drives-unlisted': only({ listings: { data: listings.map((l) => ({ ...l, layout: null, drivesKnown: false })) } }),
    // Two other people are in the account's default pool, where a rented server goes.
    'pool-shared': only({ rules: [
      reply(setupFixtures('owned', { full: true }).find((r) => r.route.path === '/pools')!.route, answers.ok({ data: [{ id: 'a'.repeat(24), name: 'Default', is_default: true, user_role: 'owner', member_count: 3, server_count: 1 }] })),
      ...extendRules(), ...movementRules(), ...docRules(),
    ] }),
    // The account's plans know discount codes; the field stands open.
    'order-code': only({ codeOpen: { data: true }, plans: { data: PLANS.map((p) => ({ ...p, sale: null })) } }),
    // The account holds a code: each plan stands there as its reduced version, 30 % cheaper, in the form GET /subserver-plans
    // answers it (its `sale`), read by the page's own parser. The order asks that version's price.
    'plans-code': only({
      plans: { data: PLANS.map((p) => {
        const price = p.price_cents_per_month * 0.7;
        return withPlanTerms({
          ...p, id: `${p.id}-sale`, price_cents_per_month: price, billing_terms: [termView(price, [1])],
          sale: { percent_off: 30, list_price_cents_per_month: p.price_cents_per_month, list_billing_terms: [termView(p.price_cents_per_month, [1])], code: 'YE30-7KQ4-M9XR' },
        }) as RawPlan;
      }) },
      prices: { data: { ...listingPrices, ...Object.fromEntries(PLANS.map((p) => [`buy:${p.id}-sale`, { '1': [p.price_cents_per_month * 0.7, 0] as [number, number] }])) } },
    }),
    'send-already': only({
      confirm: {
        outcome: 'done',
        data: { chargedCents: 1000, at: iso(-1), replayed: true },
      },
    }),
    'send-setup-failed': only({
      confirm: {
        outcome: 'done',
        data: {
          chargedCents: 1000,
          at: iso(0),
          setupFailed: true,
          ref: 'sub_7Xk29Qa81f03',
        },
      },
    }),
    'send-setup-failed-noref': only({
      confirm: { outcome: 'done', data: { chargedCents: 1000, at: iso(0), setupFailed: true } },
    }),
    'send-setup-failed-noamount': only({
      confirm: { outcome: 'done', data: { chargedCents: null, at: iso(0), setupFailed: true, ref: 'sub_7Xk29Qa81f03' } },
    }),
    // The lookup's answer carries a mark no screen shows, so a test can count the purchases apart from the lookups.
    'send-unknown': only({
      confirm: { outcome: 'pending' },
      check: { outcome: 'pending', data: { ref: 'lookup' } },
    }),
    'send-unknown-resolves': only({
      confirm: { outcome: 'pending' },
      check: {
        outcome: 'done',
        data: { chargedCents: 1000, at: iso(0), replayed: true },
      },
    }),
    'send-unknown-notfound': only({
      confirm: { outcome: 'pending' },
      check: { outcome: 'failed', code: 'NOT_FOUND' },
    }),
    'send-unknown-failed': only({
      confirm: { outcome: 'pending' },
      check: {
        outcome: 'failed',
        code: 'REFUSED',
        data: { ref: 'op_9Fq0Lm33zz71' },
      },
    }),
    'send-notsent': only({ confirm: { outcome: 'not_sent' } }),
    'send-failed': SEND_FAIL('SOMETHING_ELSE', { ref: 'op_9Fq0Lm33zz71' }),
    'send-funds': SEND_FAIL('INSUFFICIENT_BALANCE', { balanceCents: 880 }),
    // As the live API refuses a plan: the code alone, no newer balance.
    'send-funds-bare': SEND_FAIL('INSUFFICIENT_BALANCE'),
    'send-requote': SEND_FAIL('CHARGE_EXCEEDS_MAX', { totalCents: 1400 }),
    'send-gone': SEND_FAIL('PLAN_NOT_AVAILABLE'),
    'send-limit': SEND_FAIL('PAID_SUBSERVER_LIMIT_REACHED'),
    'send-capacity': SEND_FAIL('NO_PAID_CAPACITY'),
    // The chosen location filled between the quote and the purchase: nothing charged, back to the review and its picker.
    'send-region-full': SEND_FAIL('NO_PAID_CAPACITY_IN_REGION'),
    'send-region-unknown': SEND_FAIL('PAID_REGION_UNKNOWN'),
    // the locations list
    'regions-loading': only({ regions: { pending: true } }),
    'regions-error': only({ regions: { error: 'server' } }),
    'regions-all-full': only({ regions: { data: REGIONS.map((r) => ({ ...r, available: false })) } }),
    'regions-none': only({ regions: { data: [] } }),
    'regions-one': only({ regions: { data: REGIONS.slice(0, 1) } }),
    // Twelve locations, long city and country names among them: every one stays in view.
    'regions-many': only({ regions: { data: MANY_REGIONS } }),
    'send-rate': SEND_FAIL('RATE_LIMITED'),
    // A reservation whose first payment is the renewal price (no setup fee).
    'reserve-no-setup': only({ prices: { data: { ...listingPrices, 'reserve:mkt_sin_m': { '30': [3500, 0], '90': [9900, 0], '180': [18900, 0] } } } }),
    // A reserve asking for auto-renew without confirming a renewal price that differs from the first payment.
    'send-renew-ask': SEND_FAIL('AUTO_RENEW_CONFIRMATION_REQUIRED', { field: 'auto_renew_max_cents', auto_renew_price_cents: 4200 }),
    'send-permission': SEND_FAIL('FORBIDDEN'),
    'send-justtaken': SEND_FAIL('SERVER_UNAVAILABLE'),
    'send-outofstock': SEND_FAIL('OUT_OF_STOCK'),
    'send-notupgrade': SEND_FAIL('PLAN_CHANGE_NOT_UPGRADE'),
    // The list "Your servers" by its length: one, twelve with every state among them, forty, and very long names.
    'own-12': atSoldTerms(only({ subs: { data: { subs: ownSubs(8), partial: null } } })),
    'own-40': atSoldTerms(only({ subs: { data: { subs: ownSubs(36), partial: null } } })),
    'own-long': atSoldTerms(only({ subs: { data: { subs: SUBS.map((x, i) => ({ ...x, ...(i < 3 ? { server_display_name: `Central production database and API gateway ${i + 1}` } : {}) })), partial: null } } })),
  }, 'many'),
});

/** States whose difference shows on another tab than the default Plans tab: Wallet & usage, Documents, and the Bare
 *  metal list's own catalogues (servers/fixtures.ts: the sample catalogue and its price header). The terminal
 *  draws no Disk column at 80 or 120 columns, so the three disks-line catalogues draw the sample catalogue's
 *  frames: they keep a long, uncounted or kindless disks line from changing anything the terminal draws. */
export const stateOpens: Readonly<Record<string, { path: string }>> = {
  'servers-catalogue': { path: '?view=servers' },
  'servers-other-terms': { path: '?view=servers' },
  'servers-long-disk': { path: '?view=servers' },
  'servers-uncounted-disk': { path: '?view=servers' },
  'servers-kindless-disk': { path: '?view=servers' },
  'wallet-dedicated': { path: '?view=wallet' },
  'wallet-dedicated-free': { path: '?view=wallet' },
  'wallet-plan': { path: '?view=wallet' },
  'wallet-off-short': { path: '?view=wallet' },
  'wallet-due': { path: '?view=wallet' },
  'subs-stop-soon': { path: '?view=wallet' },
  'wallet-unpaid': { path: '?view=wallet' },
  'wallet-rentals-error': { path: '?view=wallet' },
  'usage-forbidden': { path: '?view=wallet#usage' },
  'usage-throttled': { path: '?view=wallet#usage' },
  'usage-unread': { path: '?view=wallet#usage' },
  ...Object.fromEntries(Object.keys(DOCS_STATES).map((k) => [k, { path: '?view=documents' }])),
};

/** A new terminal session starts (term/app/boot.ts, through app/fixtures.ts resetFixtureServers): this fake server
 *  forgets the last one. Every fixture module with memory exports this name (pages/fixture-memory.term.test.ts).
 *  The page's fixture stand-ins for core's held records (data.ts: unknown checkouts, the held top-up) are this
 *  session's too: a shot never shows an earlier shot's hold (held-session.term.test.tsx). */
export function resetFixtureServer(): void {
  resetServers();
  resetUnknownCheckouts();
  resetExtendFixture();
  resetDocsFixture();
  money.resetWorldMoney();
}
