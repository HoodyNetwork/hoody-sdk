// Fake-API states of the Domains page for hub:dev, hub:shots, tests and specs. Computer names come from core's
// fixtureWorld (atlas, borealis, ...); domain names are sample names under example endings, and every address is an
// example address (example.com, example.net, 192.0.2.x, 2001:db8::).
//
// Each state keeps its own small in-memory account (domains, records, contacts) made when the state is first used: the
// DNS, point and contact writes change it, so the page reads back what it wrote. Record writes check If-Match against
// the zone's version as the API does (412 when it moved), and every refusal has the API's wire shape of today: a 412/428
// names its code (PRECONDITION_FAILED / PRECONDITION_REQUIRED), the switch answers 503 with a Retry-After. Point takes the
// ids of the records in the way it showed; contact create replays its Idempotency-Key. The list comes in
// pages of at most 20 with an id cursor, as the API may page it.
//
// Money: a wallet of $50.00 by default (`wallet`). A buy or a renewal checks its body as the API does (the agreement, an
// owner, the most it may charge against the price, the wallet), replays its idempotency_key (the same body: the first
// order, `replayed: true`; another body: IDEMPOTENCY_INTENT_MISMATCH; a refusal is kept under its key too), and answers 202
// with the order. A name's first word decides the order's course: `wait-…` waits for its registry (completed after two
// reads of the order), `refused-…` is refused by its registry (failed, refunded), `confirm-…` stays unconfirmed
// (outcome_pending); any other name completes at once. Sales off (`sales: false`): every money write answers 503.
import { aliasRoutes, answers, buyerFixtures, defineFixtures, fixtureSession, fixtureWorld, manyNames, reply, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { openToAll } from '../computers/fixtures.links';
import { addressStates, resetAddressFixtures } from './addresses/fixtures';
import { routes } from './routes';

const DAY = 86_400_000;
/** A moment `ms` from the time of the answer (Date.now(), as the billing fixtures read it; the terminal's golden frames
 *  freeze it): the web and the terminal show the same dates and the same "N days left". */
const fromNow = (ms: number) => new Date(Date.now() + ms).toISOString();
const hexId = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const ATLAS = fixtureWorld.computer('atlas');
const GRANITE = fixtureWorld.computer('granite');

interface Rec { id: string; type: string; name: string; value: string; priority: number | null; weight: number | null; port: number | null; ttl: number | null; managed_by: 'point' | 'mail' | null }
interface Dom {
  id: string; name: string; tld: string; status: string; holds: { kind: string; since: string }[]; registration_mode: string | null;
  registrant: { first_name: string | null; last_name: string | null; organization: string | null; email: string | null; country: string | null };
  created_at: string; expires_at: string | null; transfer_lock: boolean; nameservers: { mode: 'hoody' | 'custom'; hosts: string[] };
  verification: { status: string; deadline_at: string | null; email_masked: string | null };
  renewal: { auto_renew: boolean | null; renew_lead_days: number | null; renews_at: string | null; charge_cents: number | null; will_renew: boolean; wallet_coverage: string | null; years?: number };
  point: { computer_id: string; host: 'www'; apex: 'redirect' | 'none'; status: 'active' | 'waiting_dns'; port: number | null; program: string; target_path: string | null } | null; mail: { status: string } | null;
  /** The fake's own: an owner change keeps the domain from moving until then (never sent as a domain field). */
  lockedUntil?: string;
  zone: number; published_at: string | null; publish: string; records: Rec[];
  /** A domain whose lock Hoody keeps and whose transfer code it gets on request (the `byRequest` state). */
  whois_privacy?: { enabled: boolean; status: 'active' | 'updating' | 'unavailable' };
  transfer_out?: { method: 'code' | 'by_request'; request: TransferRequestRow | null };
  /** The record types its DNS takes (sent inside `dns`). */
  record_types?: string[];
  /** Its DNS takes no cache time per record (sent inside `dns` as ttl_editable false). */
  ttl_fixed?: boolean;
}
/** The API's bounds of a record's cache time, and the one a record gets when none is sent. */
const TTL = { min: 300, max: 86400, def: 3600 } as const;
interface TransferRequestRow {
  id: string; status: string; requested_at: string; due_at: string; masked_recipient: string | null; code_works_after_unlock: boolean; can_cancel: boolean;
  /** When the code was emailed (null until then). */
  sent_at: string | null;
}
interface ContactRow { id: string; label: string; is_default: boolean; first_name: string; last_name: string; organization: string | null; email: string; phone: string; address1: string; address2: string | null; city: string; state: string | null; postal_code: string; country: string; created_at: string; updated_at: string }
interface OrderRow { id: string; kind: 'register' | 'renew'; name: string; domain_id: string | null; years: number; status: string; outcome_pending: boolean; total_cents: number; refunded: boolean; created_at: string; completed_at: string | null; reads: number }
interface World { domains: Dom[]; contacts: ContactRow[]; orders: OrderRow[]; nextId: number; wallet: number }

// ── The catalogue ──
/** `discount.ends`: the days from the answer until the first-year price ends. */
interface TldRow { tld: string; register: number; renew: number; late: number; restore: number; https: boolean; discount?: { register: number; ends: number }; min?: number; max?: number }
const TLDS: TldRow[] = [
  { tld: 'com', register: 1899, renew: 1899, late: 1899, restore: 9999, https: false },
  { tld: 'net', register: 1999, renew: 1999, late: 1999, restore: 9999, https: false },
  { tld: 'org', register: 1799, renew: 1799, late: 1799, restore: 9999, https: false },
  { tld: 'dev', register: 1699, renew: 1699, late: 1699, restore: 9999, https: true },
  { tld: 'app', register: 1999, renew: 1999, late: 1999, restore: 9999, https: true },
  { tld: 'page', register: 1299, renew: 1299, late: 1299, restore: 9999, https: true },
  { tld: 'shop', register: 3999, renew: 3999, late: 3999, restore: 9999, https: false, discount: { register: 299, ends: 40 } },
  { tld: 'xyz', register: 1499, renew: 1499, late: 1499, restore: 9999, https: false, discount: { register: 199, ends: 20 } },
  { tld: 'me', register: 2299, renew: 2299, late: 2299, restore: 9999, https: false },
  { tld: 'cc', register: 1599, renew: 1599, late: 1599, restore: 9999, https: false },
  { tld: 'tv', register: 3799, renew: 3799, late: 3799, restore: 9999, https: false },
  { tld: 'blog', register: 2799, renew: 2799, late: 2799, restore: 9999, https: false },
  { tld: 'cloud', register: 2499, renew: 2499, late: 2499, restore: 9999, https: false, discount: { register: 499, ends: 60 } },
  { tld: 'studio', register: 2899, renew: 2899, late: 2899, restore: 9999, https: false },
  { tld: 'tech', register: 4999, renew: 4999, late: 4999, restore: 9999, https: false, discount: { register: 799, ends: 30 } },
  { tld: 'site', register: 2999, renew: 2999, late: 2999, restore: 9999, https: false },
  // An ending that registers and renews for at least 2 years.
  { tld: 'ai', register: 6999, renew: 6999, late: 6999, restore: 9999, https: false, min: 2 },
];
/** Every ending's grace period here, in days (the domain read's `grace_ends_at` counts from it). */
const GRACE_DAYS = 40;
const discountOf = (r: TldRow) => (r.discount ? { register_cents: r.discount.register, list_register_cents: r.register, ends_at: fromNow(r.discount.ends * DAY) } : null);
const tldJson = (r: TldRow) => ({
  // No restore price is sent; `r.restore` is unused.
  tld: r.tld, modes: ['own_name'], currency: 'USD', register_cents: r.register, renew_cents: r.renew, post_expiry_renew_cents: r.late, restore_cents: null,
  first_year_discount: discountOf(r), grace_days: GRACE_DAYS, redemption_days: 30, min_years: r.min ?? 1, max_years: r.max ?? 10, https_only: r.https,
});
const tldOf = (name: string) => TLDS.find((x) => name.endsWith(`.${x.tld}`));
/** The years one renewal adds: the ending's least term, at least one. */
const termOf = (t: TldRow): number => Math.max(1, t.min ?? 1);

// ── The account ──
const rec = (n: number, type: string, name: string, value: string, extra: Partial<Rec> = {}): Rec => ({ id: hexId('d5', n), type, name, value, priority: null, weight: null, port: null, ttl: TTL.def, managed_by: null, ...extra });

function domain(n: number, name: string, o: Partial<Dom> = {}): Dom {
  const t = tldOf(name);
  const expires = (40 + n * 9) * DAY;
  return {
    id: hexId('d0', n),
    name,
    tld: t?.tld ?? name.split('.').pop() ?? '',
    status: 'active',
    holds: [],
    registration_mode: 'own_name',
    registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', country: 'CA' },
    created_at: fromNow(expires - 365 * DAY),
    expires_at: fromNow(expires),
    transfer_lock: true,
    nameservers: { mode: 'hoody', hosts: [] },
    verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
    // One renewal is the ending's least term; its price is that whole term's.
    renewal: { auto_renew: true, renew_lead_days: 35, renews_at: fromNow(expires - 35 * DAY), charge_cents: t ? t.renew * termOf(t) : null, will_renew: true, wallet_coverage: 'covers_term', years: t ? termOf(t) : 1 },
    point: null,
    mail: null,
    zone: 3,
    published_at: fromNow(-2 * DAY),
    publish: 'published',
    records: [],
    ...o,
  };
}

/** The sample account: a few domains in every state the page shows, then ordinary ones (more than one list page). */
/** The sample account. With the redirect offered (apexRedirect), ada.dev's point also sends ada.dev on to www (its @ A
 *  record is Point's); without it, as at launch, points serve www only. */
function sampleWorld(apexRedirect = false): World {
  const rich: Dom[] = [
    domain(1, 'ada.dev', {
      point: { computer_id: ATLAS.id, host: 'www', apex: apexRedirect ? 'redirect' : 'none', status: 'active', port: 3000, program: 'http', target_path: null },
      zone: 8,
      records: [
        ...(apexRedirect ? [rec(1, 'A', '@', '192.0.2.80', { managed_by: 'point' })] : []),
        rec(2, 'CNAME', 'www', 'p-7f3c2a.example.net', { managed_by: 'point' }),
        rec(3, 'MX', '@', 'mx1.example.net', { priority: 10 }),
        rec(4, 'MX', '@', 'mx2.example.net', { priority: 20 }),
        rec(5, 'TXT', '@', 'v=spf1 include:example.net -all'),
        rec(6, 'TXT', '_dmarc', 'v=DMARC1; p=quarantine', { ttl: 86400 }),
        rec(7, 'A', 'api', '192.0.2.10'),
        rec(8, 'AAAA', 'api', '2001:db8::10'),
        rec(9, 'SRV', '_sip._tcp', 'sip.example.net', { priority: 10, weight: 5, port: 5060 }),
      ],
    }),
    domain(2, 'acme-staging.com', {
      // Half a day past 9 days: "9 days left" whether the clock runs on (web) or is frozen at the answer (terminal).
      verification: { status: 'pending', deadline_at: fromNow(9 * DAY + DAY / 2), email_masked: 'o**@example.com' },
      // Its owner changed last week (the new owner's email is still to confirm): it stays locked for 60 days from then.
      lockedUntil: fromNow(53 * DAY),
      records: [rec(20, 'A', 'www', '192.0.2.44'), rec(21, 'TXT', '@', 'site-verification=example-code-01')],
    }),
    domain(3, 'atlas-notes.org', {
      // What the API answers for a row still being registered: no expiry, no renewal date or price yet, nothing published.
      status: 'pending', created_at: fromNow(-600_000), expires_at: null, transfer_lock: true,
      verification: { status: 'unverified', deadline_at: null, email_masked: null },
      renewal: { auto_renew: true, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: false, wallet_coverage: null },
      publish: 'pending', published_at: null, zone: 0,
    }),
    domain(4, 'granite-labs.net', {
      nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] },
      point: { computer_id: GRANITE.id, host: 'www', apex: 'none', status: 'waiting_dns', port: 8080, program: 'http', target_path: null },
      records: [rec(40, 'CNAME', 'www', 'p-91ab0e.example.net', { managed_by: 'point' })],
    }),
    domain(5, 'borealis.dev', {
      status: 'expired', created_at: fromNow(-371 * DAY), expires_at: fromNow(-6 * DAY),
      renewal: { auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: 1699, will_renew: false, wallet_coverage: 'covers_nothing' },
    }),
    domain(6, 'ember-lab.com', { holds: [{ kind: 'abuse', since: fromNow(-3 * DAY) }], renewal: { auto_renew: true, renew_lead_days: 35, renews_at: fromNow((94 - 35) * DAY), charge_cents: 1899, will_renew: false, wallet_coverage: 'covers_term' } }),
    domain(7, 'cedar-builds.xyz', { verification: { status: 'suspended', deadline_at: fromNow(-2 * DAY), email_masked: 'a**@example.com' }, holds: [{ kind: 'verification', since: fromNow(-2 * DAY) }] }),
    // Ended rows: shown only under "All".
    domain(8, 'harbor-sail.com', { status: 'transferred_out', expires_at: fromNow(200 * DAY), renewal: { auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: false, wallet_coverage: null } }),
    domain(9, 'quill-press.net', {
      status: 'failed', created_at: fromNow(-4 * DAY), expires_at: null,
      verification: { status: 'unverified', deadline_at: null, email_masked: null },
      renewal: { auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: false, wallet_coverage: null },
      publish: 'pending', published_at: null, zone: 0,
    }),
  ];
  const endings = ['com', 'net', 'org', 'dev', 'me', 'cloud', 'studio', 'site'];
  const more = manyNames(25, 7).map((n, i) => domain(20 + i, `${n}.${endings[i % endings.length]}`));
  // An ending that renews for 2 years at a time: its renewal price is the whole term's, and it is held for at least two
  // years (registered a year before the usual sample date, so it expires two years after it).
  // Calendar years, not 365-day steps, so the end keeps the registration's day across a leap year.
  const twoYearBase = domain(10, 'lumen-labs.ai');
  const twoYearEnds = new Date(twoYearBase.created_at);
  twoYearEnds.setUTCFullYear(twoYearEnds.getUTCFullYear() + 2);
  const twoYear: Dom = {
    ...twoYearBase,
    expires_at: twoYearEnds.toISOString(),
    renewal: { ...twoYearBase.renewal, renews_at: new Date(twoYearEnds.getTime() - 35 * DAY).toISOString() },
  };
  const domains = [...rich, twoYear, ...more];
  // Each domain's registration (a year before its expiry), ada.dev's renewal last month, quill-press.net's refused
  // registration (refunded), newest first as the API lists them.
  const placed = (d: Dom): string => d.created_at;
  const orders: OrderRow[] = [
    order(900, 'renew', rich[0]!, 1, 'completed', 1699, fromNow(-30 * DAY)),
    order(901, 'register', rich[8]!, 1, 'failed', 1999, rich[8]!.created_at, true),
    ...domains.filter((d) => d.status !== 'failed').map((d, i) => order(100 + i, 'register', d, d.renewal.years ?? 1, d.status === 'pending' ? 'queued' : 'completed', (tldOf(d.name)?.register ?? 1899) * (d.renewal.years ?? 1), placed(d))),
  ].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.id < b.id ? 1 : -1));
  return {
    domains,
    orders,
    contacts: [
      contact(1, 'Personal', true, { first_name: 'Ada', last_name: 'Example', email: 'ada@example.com', phone: '+1.4165550123', address1: '100 King Street West', city: 'Toronto', state: 'ON', postal_code: 'M5X 1A9', country: 'CA' }),
      contact(2, 'Acme client', false, { first_name: 'Ada', last_name: 'Example', organization: 'Acme Example Ltd', email: 'domains@example.com', phone: '+33.155550123', address1: '12 Rue de la Paix', city: 'Paris', postal_code: '75002', country: 'FR' }),
      contact(3, 'Lab', false, { first_name: 'Ada', last_name: 'Example', email: 'lab@example.com', phone: '+65.65550123', address1: '1 Example Road', address2: '#04-01', city: 'Singapore', postal_code: '018989', country: 'SG' }),
    ],
    nextId: 1000,
    wallet: 5000,
  };
}
function order(n: number, kind: 'register' | 'renew', d: Dom, years: number, status: string, total: number, at: string, refunded = false): OrderRow {
  return {
    id: hexId('e1', n), kind, name: d.name, domain_id: d.id, years, status, outcome_pending: false, total_cents: total, refunded,
    created_at: at, completed_at: status === 'completed' || status === 'failed' ? new Date(Date.parse(at) + 40_000).toISOString() : null, reads: 0,
  };
}
function contact(n: number, label: string, isDefault: boolean, f: Partial<ContactRow>): ContactRow {
  return {
    id: hexId('c7', n), label, is_default: isDefault, first_name: '', last_name: '', organization: null, email: '', phone: '', address1: '', address2: null, city: '', state: null,
    postal_code: '', country: '', created_at: fromNow(-(30 - n) * DAY), updated_at: fromNow(-(30 - n) * DAY), ...f,
  };
}
const emptyWorld = (): World => ({ domains: [], contacts: [], orders: [], nextId: 1000, wallet: 5000 });

// ── Answers ──
const ok = <T,>(data: T, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const refused = (status: number, code: string, data?: unknown): FixtureAnswer => ({ status, body: { statusCode: status, error: code, message: code, ...(data !== undefined ? { data } : {}) } });
const etagOf = (d: Dom) => `zone:v${d.zone}`;
/** The API's 412/428 today: `error` is its code, the zone's version rides in data on a 412. */
const precondition = (status: 412 | 428, d?: Dom): FixtureAnswer => ({
  status,
  body: {
    statusCode: status,
    error: status === 412 ? 'PRECONDITION_FAILED' : 'PRECONDITION_REQUIRED',
    message: status === 412 ? 'The DNS records changed since you read them. Read them again and repeat the change with the new etag.' : 'If-Match is required to replace all DNS records. Read the records first and send their etag (zone:v<N>).',
    ...(d ? { data: { zone_version: d.zone, etag: etagOf(d) } } : {}),
  },
});
/** The DNS write switch is off: nothing was changed; try again in an hour. */
const writesOff: FixtureAnswer = {
  status: 503,
  body: { statusCode: 503, error: 'DOMAINS_TEMPORARILY_UNAVAILABLE', message: 'DNS changes are switched off for a while. Nothing was changed; try again later.' },
  headers: { 'retry-after': '3600' },
};
/** Buying and renewing are switched off: nothing was charged; try again in an hour (the API's words). */
const salesOff: FixtureAnswer = {
  status: 503,
  body: { statusCode: 503, error: 'DOMAINS_TEMPORARILY_UNAVAILABLE', message: 'Buying and renewing domains is not available yet.' },
  headers: { 'retry-after': '3600' },
};
const orderJson = (o: OrderRow) => {
  const { reads: _r, refunded, ...rest } = o;
  return { ...rest, refund: o.status === 'failed' && refunded ? { status: 'completed', amount_cents: o.total_cents } : null };
};
/** The most rows one list page carries here (the page asks for more: a real server may answer fewer). */
const LIST_PAGE = 20;
const recJson = (r: Rec) => ({ ...r, created_at: fromNow(-10 * DAY), updated_at: fromNow(-DAY) });
const domJson = (d: Dom) => {
  const { zone, published_at, publish, records: _r, lockedUntil: _l, record_types, ttl_fixed, ...rest } = d;
  // While a registration is under way or failed, the API has no owner check, lock or renewal answer yet, and no
  // registry date.
  const open = d.status === 'pending' || d.status === 'failed';
  return {
    ...rest,
    https_only: tldOf(d.name)?.https ?? false,
    registered_at: open ? null : d.created_at,
    renewal: {
      ...d.renewal, years: d.renewal.years ?? 1,
      // When renewing closes for good (the expiry plus the grace days), and no restore can be made today
      grace_ends_at: open || !d.expires_at ? null : new Date(Date.parse(d.expires_at) + GRACE_DAYS * DAY).toISOString(),
      restore_available: open ? null : false,
      // none of the fake's domains has been seen moved to another registrar
      moved_away: false,
    },
    // A lock Hoody keeps is not reported (null); the domain says how its code is given instead.
    ...(d.transfer_out?.method === 'by_request' ? { transfer_lock: null } : {}),
    ...(open ? { transfer_lock: null, verification: { ...d.verification, status: null }, renewal: { ...d.renewal, years: d.renewal.years ?? 1, will_renew: null } } : {}),
    dns: {
      zone_version: zone, etag: `zone:v${zone}`, publish_status: publish, published_at, ...(record_types ? { record_types } : {}),
      ttl_editable: ttl_fixed !== true, ttl_min: TTL.min, ttl_max: TTL.max, ttl_default: TTL.def,
    },
  };
};
const contactJson = (c: ContactRow) => ({ ...c, email_masked: `${c.email.slice(0, 1)}**@${c.email.split('@')[1] ?? ''}` });
/** Segment i of the request's path as the route declares it ('/domains/<domain>/...': 2 is the domain); an /api/v1 prefix is skipped. */
const param = (req: FixtureRequest, i: number): string => {
  const p = req.path.replace(/^\/api\/v1(?=\/)/, '').split('/')[i] ?? '';
  try { return decodeURIComponent(p); } catch { return p; }
};
/** The {domain} of a /domains/<domain>/... path. */
const domainOfReq = (w: World, req: FixtureRequest): Dom | undefined => {
  const key = param(req, 2);
  return w.domains.find((d) => d.name === key || d.id === key);
};
const sameRec = (a: Omit<Rec, 'id' | 'managed_by'>, b: Omit<Rec, 'id' | 'managed_by'>) =>
  a.type === b.type && a.name === b.name && a.value === b.value && a.priority === b.priority && a.weight === b.weight && a.port === b.port;
/** A record body as stored. `kept` = the TTL it keeps when the body sends none (the API keeps a record's own TTL on a
 *  change, a replace that keeps it included); else the default. */
const recIn = (w: World, b: unknown, kept?: number | null): Omit<Rec, 'id' | 'managed_by'> => {
  const o = (b ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' ? v : null);
  const ttl = o.ttl === undefined ? (kept ?? TTL.def) : (n(o.ttl) ?? TTL.def);
  return { type: String(o.type ?? ''), name: String(o.name ?? '').toLowerCase(), value: String(o.value ?? ''), priority: n(o.priority), weight: n(o.weight), port: n(o.port), ttl };
};
/** A body that sends a TTL (as the API reads it: a null where the DNS takes none is no TTL). */
const ttlSent = (d: Dom, b: unknown) => {
  const v = ((b ?? {}) as Record<string, unknown>).ttl;
  return v !== undefined && !(v === null && d.ttl_fixed);
};
/** The user record a body is (same type, name, value and numbers), if the domain has it. */
const sameUserRec = (d: Dom, r: Omit<Rec, 'id' | 'managed_by'>) => d.records.find((x) => x.managed_by === null && sameRec(x, r));
/** The API keeps an MX's TTL: an existing MX sent with only its TTL changed is 422 DNS_MX_TTL_FIXED, data { field: 'ttl' }
 *  on a PATCH and { field: 'ttl', index } on a replace. A body that sends no TTL keeps the record's own. null = fine. */
const mxTtlRefusal = (current: Rec | undefined, r: Omit<Rec, 'id' | 'managed_by'>, sent: boolean, index?: number): FixtureAnswer | null => {
  if (!current || current.type !== 'MX' || !sent || !sameRec(current, r) || (current.ttl ?? TTL.def) === r.ttl) return null;
  return refused(422, 'DNS_MX_TTL_FIXED', { field: 'ttl', ...(index === undefined ? {} : { index }) });
};
/** The API's TTL check of one record body: out of range is 400 DNS_RECORD_INVALID (field ttl); a number on a domain whose
 *  DNS takes none is 400 DNS_TTL_NOT_SUPPORTED. null = fine. */
const ttlRefusal = (d: Dom, b: unknown, index?: number): FixtureAnswer | null => {
  const v = ((b ?? {}) as Record<string, unknown>).ttl;
  if (v === undefined || v === null) return null;
  const at = index === undefined ? {} : { index };
  if (d.ttl_fixed) return refused(400, 'DNS_TTL_NOT_SUPPORTED', { field: 'ttl', ...at });
  return typeof v === 'number' && Number.isInteger(v) && v >= TTL.min && v <= TTL.max ? null : refused(400, 'DNS_RECORD_INVALID', { field: 'ttl', ...at });
};
const writeAnswer = (d: Dom, extra: Record<string, unknown> = {}) => ({ ...extra, zone_version: d.zone, etag: etagOf(d), publish_status: d.nameservers.mode === 'custom' ? 'pending' : 'published' });
const bump = (d: Dom) => {
  d.zone += 1;
  d.publish = 'published';
  d.published_at = fromNow(0);
};

/** The check's answer for one name: decided by its shape, so a test can ask for every status. */
function checkOne(w: World, name: string) {
  const bare = { name, price: null, modes: [] as string[] };
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(name)) return { ...bare, status: 'invalid' };
  const t = tldOf(name);
  if (!t) return { ...bare, status: 'unsupported_tld' };
  if (name.includes('hoody')) return { ...bare, status: 'review_required' };
  if (w.domains.some((d) => d.name === name) || name.startsWith('taken') || name === 'example.com') return { ...bare, status: 'taken' };
  if (name.startsWith('premium')) return { ...bare, status: 'premium' };
  if (name.startsWith('slow')) return { ...bare, status: 'temporarily_unavailable' };
  return { name, status: 'available', price: { register_cents: t.register, renew_cents: t.renew, currency: 'USD', first_year_discount: discountOf(t) }, modes: ['own_name'] };
}

interface Opts {
  /** Answer every write with this (instead of applying it). */
  write?: FixtureAnswer;
  /** Answer the domain list with this. */
  list?: FixtureAnswer;
  /** Answer the check with this. */
  check?: FixtureAnswer;
  /** Before a domain's first record write, its records change somewhere else (a record added, the version moves on). */
  elsewhere?: boolean;
  /** Record writes and Stop pointing meet the switched-off DNS writes (503, Retry-After). */
  dnsOff?: boolean;
  /** The redirect of the domain itself to www is offered (limits apex_redirect_enabled); off at launch. */
  apexRedirect?: boolean;
  /** Buying and renewing are switched on (limits purchase_enabled; default on). Off: every money write answers 503. */
  sales?: boolean;
  /** The wallet's balance in cents (default $50.00). */
  wallet?: number;
  /** Changes of the legal owner are switched on (off at launch: 409 REGISTRANT_CHANGE_UNAVAILABLE). */
  ownerChange?: boolean;
  /** Domains whose lock Hoody keeps and whose transfer code it gets on request, with WHOIS privacy and a DNS of A, CNAME,
   *  MX and TXT records; the catalogue says each ending's WHOIS privacy (.me has none) and the owner rules. */
  byRequest?: boolean;
  /** The price and the owner on record name the registration agreement's address (`agreement_url`, a sample one). */
  agreement?: boolean;
}

/** The ending without WHOIS privacy in the `byRequest` catalogue. */
const NO_PRIVACY_TLD = 'me';
const BY_REQUEST_TYPES = ['A', 'CNAME', 'MX', 'TXT'];
/** A domain of the `byRequest` state: privacy on, its lock kept by Hoody, its code got on request. */
const asByRequest = (d: Dom): Dom => ({
  ...d,
  whois_privacy: d.tld === NO_PRIVACY_TLD ? { enabled: false, status: 'unavailable' } : { enabled: true, status: d.status === 'pending' ? 'updating' : 'active' },
  transfer_out: { method: 'by_request', request: null },
  record_types: BY_REQUEST_TYPES,
  // Its DNS sets each record's cache time itself: the editor offers none.
  ttl_fixed: true,
});

/** The owner's whole contact on record, per domain (the sample owner's own address unless changed). */
const OWNER_ADDRESS = { phone: '+1.4165550123', address1: '100 King Street West', address2: null as string | null, city: 'Toronto', state: 'ON' as string | null, postal_code: 'M5X 1A9' as string | null };
/** The transfer code a fake domain gives (an example value, never a real one). */
const AUTH_CODE = 'Ex4mple-Transfer-Code-7Q';
const resets: (() => void)[] = [];
/** One state's rules over its own in-memory account (made when the state is first used). */
function account(make: () => World, o: Opts = {}): FixtureRule[] {
  let world: World | null = null;
  const moved = new Set<string>();
  const keys = new Map<string, { id: string; body: string }>();
  /** Each domain's owner address and phone as changed here (the sample address until then). */
  const addresses = new Map<string, typeof OWNER_ADDRESS>();
  /** When the owner-email confirmation was last sent again, per domain (once every 15 minutes, as the API). */
  const resent = new Map<string, number>();
  /** The money writes' idempotency keys: the body they came with and what they answered (an order, or a refusal). */
  const buys = new Map<string, { body: string; answer: () => FixtureAnswer }>();
  resets.push(() => {
    world = null;
    moved.clear();
    keys.clear();
    buys.clear();
    addresses.clear();
    resent.clear();
  });
  const w = () => (world ??= (() => {
    const made = make();
    if (o.wallet !== undefined) made.wallet = o.wallet;
    if (o.byRequest) {
      made.domains = made.domains.map(asByRequest);
      // acme-staging.com: a transfer code asked for two days ago, due in three.
      const acme = made.domains.find((d) => d.name === 'acme-staging.com');
      // granite-labs.net: its last request could not be completed (a new one can be asked).
      const granite = made.domains.find((d) => d.name === 'granite-labs.net');
      if (granite) {
        granite.transfer_out = {
          method: 'by_request',
          request: { id: hexId('f3', 2), status: 'refused', requested_at: fromNow(-6 * DAY), due_at: fromNow(-DAY), masked_recipient: 'a***@example.com', code_works_after_unlock: true, can_cancel: false, sent_at: null },
        };
      }
      if (acme) {
        acme.transfer_out = {
          method: 'by_request',
          request: { id: hexId('f3', 1), status: 'requested', requested_at: fromNow(-2 * DAY), due_at: fromNow(3 * DAY), masked_recipient: 'o***@example.com', code_works_after_unlock: true, can_cancel: true, sent_at: null },
        };
      }
    }
    return made;
  })());
  const sales = o.sales !== false;
  const agreement = o.agreement ? { agreement_url: 'https://example.com/domain-registration-agreement' } : {};
  /** A money write: the switch first (nothing changes while it is off), then its key's replay, then the write itself. */
  const moneyWrite = (f: (req: FixtureRequest, body: Record<string, unknown>) => FixtureAnswer) => writeOr((req) => {
    if (!sales) return salesOff;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const key = typeof body.idempotency_key === 'string' ? body.idempotency_key : '';
    if (!/^[A-Za-z0-9._:-]{8,128}$/.test(key)) return refused(400, 'IDEMPOTENCY_KEY_REQUIRED');
    const seen = buys.get(key);
    const sent = JSON.stringify(body);
    if (seen) return seen.body === sent ? seen.answer() : refused(409, 'IDEMPOTENCY_INTENT_MISMATCH');
    const a = f(req, body);
    // A refusal is kept under its key (429 and 503 never are), and an accepted order answers again as a replay.
    const status = a.status ?? 200;
    if (status >= 400 && status < 500 && status !== 429) buys.set(key, { body: sent, answer: () => a });
    if (status === 202) {
      const data = (a.body as { data: { order: { id: string }; domain: { id: string } } }).data;
      buys.set(key, {
        body: sent,
        answer: () => {
          const ord = w().orders.find((x) => x.id === data.order.id)!;
          const d = w().domains.find((x) => x.id === data.domain.id)!;
          return { status: 202, body: { statusCode: 202, message: 'Domain order already exists', data: { order: orderJson(ord), domain: domJson(d), replayed: true } } };
        },
      });
    }
    return a;
  });
  /** What a purchase costs, as the quote counts it: the first year (a running discount's price), then list years. */
  const buyTotal = (t: TldRow, years: number) => (t.discount ? t.discount.register : t.register) + t.register * (years - 1);
  const coverage = (total: number) => (total <= w().wallet ? 'covers_term' : 'covers_nothing');
  const addYears = (iso: string, years: number) => {
    const at = new Date(iso);
    at.setUTCFullYear(at.getUTCFullYear() + years);
    return at.toISOString();
  };
  const accepted = (ord: OrderRow, d: Dom): FixtureAnswer => ({ status: 202, body: { statusCode: 202, message: 'Domain order accepted', data: { order: orderJson(ord), domain: domJson(d), replayed: false } } });
  const writeOr = (f: (req: FixtureRequest) => FixtureAnswer) => (req: FixtureRequest) => o.write ?? f(req);
  /** A record write: the switch, then (elsewhere) a change made somewhere else first, then the write itself. */
  const dnsWrite = (f: (req: FixtureRequest) => FixtureAnswer) => writeOr((req) => {
    if (o.dnsOff) return writesOff;
    const d = domainOfReq(w(), req);
    if (o.elsewhere && d && !moved.has(d.id)) {
      moved.add(d.id);
      d.records.push(rec(++w().nextId, 'TXT', 'elsewhere', 'added-from-another-tab'));
      bump(d);
    }
    return f(req);
  });
  return [
    // Who can open an address is said beside it, from its computer's access rules.
    ...openToAll,
    reply(routes.domains, (req) => {
      if (o.list) return o.list;
      const all = w().domains;
      const after = req.query.cursor ? all.findIndex((d) => d.id === req.query.cursor) + 1 : 0;
      const page = all.slice(after, after + Math.min(LIST_PAGE, Number(req.query.limit ?? 50)));
      const last = page[page.length - 1];
      return ok({ items: page.map(domJson), next_cursor: last && after + page.length < all.length ? last.id : null });
    }),
    reply(routes.domain, (req) => {
      const d = domainOfReq(w(), req);
      return d ? ok(domJson(d)) : refused(404, 'DOMAIN_NOT_FOUND');
    }),
    // The short names of the account's computers: a port, a script and a Hoody program, one of them turned off. A new
    // account (nothing of its own yet) has none.
    reply(aliasRoutes.list, () => ({ status: 200, body: { data: w().domains.length === 0 ? { count: 0, aliases: [], servers: [{ server_id: ATLAS.server_id, used: 0, limit: 5 }] } : { count: 3, servers: [{ server_id: ATLAS.server_id, used: 2, limit: 5 }], aliases: [
      // The computers page's own sample short name: its windows open from here.
      { id: 'al1', alias: 'my-app', url: 'https://my-app.example.test/', index: 3000, program: 'http', computer_id: ATLAS.id, enabled: true, created_at: fromNow(-12 * DAY) },
      { id: 'al-atlas-hook', alias: 'deploy-hook', url: 'https://deploy-hook.atlas.computers.example.test/', index: 1, program: 'exec', target_path: '/deploy', allow_path_override: false, computer_id: ATLAS.id, enabled: true, created_at: fromNow(-5 * DAY) },
      { id: 'al-granite-term', alias: 'granite-shell', url: 'https://granite-shell.granite.computers.example.test/', index: 1, program: 'terminal', computer_id: GRANITE.id, enabled: false, created_at: fromNow(-30 * DAY) },
    ] } } })),
    reply(routes.limits, () => ok({
      registrations_day: { used: 0, max: 5 }, domains_held: { used: w().domains.filter((d) => ['pending', 'active', 'expired', 'redemption'].includes(d.status)).length, max: 50 },
      contacts: { used: w().contacts.length, max: 20 }, years_per_order: { max: 3 },
      // The switches, read as the routes read them (writesOff: DNS changes and pointing are off).
      dns_writes_enabled: !o.dnsOff, point_enabled: !o.dnsOff, purchase_enabled: sales, apex_redirect_enabled: o.apexRedirect === true,
    })),
    reply(routes.tlds, () => ok(o.byRequest
      ? {
          items: TLDS.map((r) => ({ ...tldJson(r), whois_privacy: r.tld !== NO_PRIVACY_TLD, contact_rules: { ascii_only: true, owner_name_max: 128, postcode_required: true } })),
          whois_privacy_default: true,
        }
      : { items: TLDS.map(tldJson) })),
    reply(routes.check, (req) => o.check ?? ok({ items: (req.query.names ?? '').split(',').filter(Boolean).map((n) => checkOne(w(), n)) })),
    reply(routes.quote, (req) => {
      const name = req.query.name ?? '';
      const years = Number(req.query.years ?? 1);
      const t = tldOf(name);
      if (!t) return refused(400, 'DOMAIN_TLD_NOT_SUPPORTED');
      if (years < (t.min ?? 1)) return refused(400, 'DOMAIN_TERM_TOO_SHORT', { min_years: t.min ?? 1 });
      if (req.query.action === 'renew') {
        const d = w().domains.find((x) => x.name === name);
        if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
        if (d.status === 'pending') return refused(409, 'DOMAIN_OPERATION_IN_PROGRESS');
        if (d.status !== 'active' && d.status !== 'expired') return refused(409, 'DOMAIN_NOT_RENEWABLE');
        // In its grace period a domain renews for exactly 1 year at the post-expiry price.
        const grace = d.status === 'expired';
        if (grace && years !== 1) return refused(400, 'DOMAIN_RENEW_TOO_LONG', { max_years: 1 });
        const total = (grace ? t.late : t.renew) * years;
        return ok({
          name, action: 'renew', years, total_cents: total, renewal_charge_cents: t.renew, currency: 'USD', new_expires_at: addYears(d.expires_at ?? fromNow(0), years), grace,
          https_only: t.https, first_year_discount: null, wallet_coverage: coverage(total),
        });
      }
      const total = buyTotal(t, years);
      return ok({
        name, action: 'register', years, total_cents: total, renewal_charge_cents: t.renew, currency: 'USD', new_expires_at: addYears(fromNow(0), years), grace: false,
        https_only: t.https, first_year_discount: discountOf(t), wallet_coverage: coverage(total), ...agreement,
      });
    }),
    reply(routes.register, moneyWrite((_req, b) => {
      const name = String(b.name ?? '').toLowerCase();
      const years = Number(b.years ?? 1);
      const t = tldOf(name);
      if (!t) return refused(400, 'DOMAIN_TLD_NOT_SUPPORTED');
      if (years < (t.min ?? 1)) return refused(400, 'DOMAIN_TERM_TOO_SHORT', { min_years: t.min ?? 1 });
      if (b.accept_registration_agreement !== true) return refused(400, 'REGISTRATION_AGREEMENT_REQUIRED');
      // An ending without WHOIS privacy: the buyer accepts that the details may be shown, or nothing is charged.
      if (o.byRequest && t.tld === NO_PRIVACY_TLD && b.accept_public_whois !== true) return refused(400, 'REGISTRATION_AGREEMENT_REQUIRED', { field: 'accept_public_whois' });
      const saved = typeof b.contact_id === 'string' ? w().contacts.find((c) => c.id === b.contact_id) : undefined;
      if (typeof b.contact_id === 'string' && !saved) return refused(404, 'DOMAIN_CONTACT_NOT_FOUND');
      const inline = (b.contact ?? null) as Partial<ContactRow> | null;
      if (!saved && !inline) return refused(400, 'DOMAIN_CONTACT_REQUIRED');
      const checked = checkOne(w(), name);
      if (checked.status === 'premium') return refused(409, 'DOMAIN_PREMIUM_UNSUPPORTED');
      if (checked.status === 'review_required') return refused(403, 'DOMAIN_NAME_REVIEW_REQUIRED');
      if (checked.status !== 'available') return refused(409, 'DOMAIN_NOT_AVAILABLE');
      const total = buyTotal(t, years);
      if (typeof b.max_charge_cents !== 'number') return refused(409, 'CHARGE_CONFIRMATION_REQUIRED');
      if (total > b.max_charge_cents) return refused(409, 'CHARGE_EXCEEDS_MAX');
      if (total > w().wallet) return refused(400, 'INSUFFICIENT_BALANCE');
      w().wallet -= total;
      const who = saved ?? inline!;
      if (inline && b.save_contact === true) {
        w().contacts.push(contact(++w().nextId, `Registrant of ${name}`.slice(0, 64), w().contacts.length === 0, inline));
      }
      const word = name.split(/[.-]/)[0];
      const n = ++w().nextId;
      const status = word === 'refused' ? 'failed' : word === 'wait' ? 'waiting_registry' : word === 'confirm' ? 'submitted' : 'completed';
      const done = status === 'completed';
      const d = domain(n, name, {
        status: done ? 'active' : status === 'failed' ? 'failed' : 'pending',
        created_at: fromNow(0), expires_at: done ? addYears(fromNow(0), years) : null,
        registrant: { first_name: who.first_name ?? null, last_name: who.last_name ?? null, organization: who.organization ?? null, email: who.email ?? null, country: who.country ?? null },
        // A new owner confirms their email within 15 days.
        verification: done ? { status: 'pending', deadline_at: fromNow(15 * DAY), email_masked: `${String(who.email ?? '').slice(0, 1)}**@${String(who.email ?? '').split('@')[1] ?? ''}` } : { status: 'unverified', deadline_at: null, email_masked: null },
        renewal: {
          auto_renew: b.auto_renew !== false, renew_lead_days: 35, renews_at: done ? new Date(Date.parse(addYears(fromNow(0), years)) - 35 * DAY).toISOString() : null,
          charge_cents: done ? t.renew * termOf(t) : null, will_renew: done && b.auto_renew !== false, wallet_coverage: done ? coverage(t.renew * termOf(t)) : null, years: termOf(t),
        },
        publish: done ? 'published' : 'pending', published_at: done ? fromNow(0) : null, zone: done ? 1 : 0,
      });
      // Its WHOIS privacy is the buyer's choice, being applied just after the registration.
      if (o.byRequest) Object.assign(d, asByRequest(d), t.tld === NO_PRIVACY_TLD ? {} : { whois_privacy: { enabled: b.whois_privacy !== false, status: 'updating' } });
      w().domains.unshift(d);
      const ord: OrderRow = {
        id: hexId('e1', n), kind: 'register', name, domain_id: d.id, years, status, outcome_pending: word === 'confirm', total_cents: total,
        refunded: status === 'failed', created_at: fromNow(0), completed_at: done || status === 'failed' ? fromNow(0) : null, reads: 0,
      };
      // The registry refused it: the whole charge is back in the wallet.
      if (status === 'failed') w().wallet += total;
      w().orders.unshift(ord);
      return accepted(ord, d);
    })),
    reply(routes.renew, moneyWrite((req, b) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      const t = tldOf(d.name);
      if (!t) return refused(400, 'DOMAIN_TLD_NOT_SUPPORTED');
      if (d.status === 'pending') return refused(409, 'DOMAIN_OPERATION_IN_PROGRESS');
      if (d.status !== 'active' && d.status !== 'expired') return refused(409, 'DOMAIN_NOT_RENEWABLE');
      if (typeof b.expected_expires_at !== 'string' || !d.expires_at || Date.parse(b.expected_expires_at) !== Date.parse(d.expires_at)) return refused(409, 'DOMAIN_EXPIRY_CHANGED');
      const years = Number(b.years ?? 1);
      const grace = d.status === 'expired';
      if (grace && years !== 1) return refused(400, 'DOMAIN_RENEW_TOO_LONG', { max_years: 1 });
      if (years < (t.min ?? 1)) return refused(400, 'DOMAIN_TERM_TOO_SHORT', { min_years: t.min ?? 1 });
      const total = (grace ? t.late : t.renew) * years;
      if (typeof b.max_charge_cents !== 'number') return refused(409, 'CHARGE_CONFIRMATION_REQUIRED');
      if (total > b.max_charge_cents) return refused(409, 'CHARGE_EXCEEDS_MAX');
      if (total > w().wallet) return refused(400, 'INSUFFICIENT_BALANCE');
      w().wallet -= total;
      d.expires_at = addYears(grace ? d.expires_at : d.expires_at, years);
      if (grace) d.status = 'active';
      if (d.renewal.renews_at) d.renewal = { ...d.renewal, renews_at: new Date(Date.parse(d.expires_at) - (d.renewal.renew_lead_days ?? 35) * DAY).toISOString() };
      const ord: OrderRow = {
        id: hexId('e1', ++w().nextId), kind: 'renew', name: d.name, domain_id: d.id, years, status: 'completed', outcome_pending: false, total_cents: total, refunded: false,
        created_at: fromNow(0), completed_at: fromNow(0), reads: 0,
      };
      w().orders.unshift(ord);
      return accepted(ord, d);
    })),
    reply(routes.autoRenew, writeOr((req) => {
      if (!sales) return salesOff;
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      const b = (req.body ?? {}) as { auto_renew?: boolean; renew_lead_days?: number };
      if (b.auto_renew === true && d.holds.some((h) => h.kind === 'abuse')) return refused(409, 'DOMAIN_HOLD_ACTIVE', { holds: ['abuse'] });
      const lead = b.renew_lead_days ?? d.renewal.renew_lead_days ?? 35;
      const at = d.expires_at ? Date.parse(d.expires_at) - lead * DAY : null;
      d.renewal = {
        ...d.renewal, auto_renew: b.auto_renew === true, renew_lead_days: lead,
        renews_at: b.auto_renew === true && at !== null ? new Date(at).toISOString() : null, will_renew: b.auto_renew === true && !d.holds.some((h) => h.kind === 'abuse'),
      };
      return ok({ domain: domJson(d), renews_within_hour: b.auto_renew === true && at !== null && at <= Date.now() + 3_600_000 });
    })),
    reply(routes.orders, (req) => {
      // `domain`: a row's id gives that row's orders; a name, every order of that name; anything else, none.
      const key = req.query.domain;
      const all = key === undefined ? w().orders
        : /^[0-9a-f]{24}$/.test(key) ? w().orders.filter((x) => x.domain_id === key)
          : w().orders.filter((x) => x.name === key.toLowerCase());
      const after = req.query.cursor ? all.findIndex((x) => x.id === req.query.cursor) + 1 : 0;
      const page = all.slice(after, after + Math.min(LIST_PAGE, Number(req.query.limit ?? 50)));
      const last = page[page.length - 1];
      return ok({ items: page.map(orderJson), next_cursor: last && after + page.length < all.length ? last.id : null });
    }),
    reply(routes.order, (req) => {
      const ord = w().orders.find((x) => x.id === param(req, 3));
      if (!ord) return refused(404, 'DOMAIN_ORDER_NOT_FOUND');
      // A registry that takes its time: the order completes on its third read, and the domain with it.
      ord.reads += 1;
      if (ord.status === 'waiting_registry' && ord.reads >= 3) {
        ord.status = 'completed';
        ord.completed_at = fromNow(0);
        const d = w().domains.find((x) => x.id === ord.domain_id);
        if (d) {
          d.status = 'active';
          d.expires_at = addYears(fromNow(0), ord.years);
          d.verification = { status: 'pending', deadline_at: fromNow(15 * DAY), email_masked: d.verification.email_masked ?? 'a**@example.com' };
        }
      }
      return ok(orderJson(ord));
    }),
    reply(routes.records, (req) => {
      const d = domainOfReq(w(), req);
      return d ? ok({ items: d.records.map(recJson), zone_version: d.zone, etag: etagOf(d) }) : refused(404, 'DOMAIN_NOT_FOUND');
    }),
    reply(routes.recordAdd, dnsWrite((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (req.ifMatch !== undefined && req.ifMatch !== etagOf(d)) return precondition(412, d);
      const bad = ttlRefusal(d, req.body);
      if (bad) return bad;
      const r = recIn(w(), req.body);
      if (d.records.some((x) => sameRec(x, r))) return refused(409, 'DNS_RECORD_CONFLICT');
      const made: Rec = { ...r, id: hexId('d5', ++w().nextId), managed_by: null };
      d.records.push(made);
      bump(d);
      return ok(writeAnswer(d, { record: recJson(made) }), 201);
    })),
    reply(routes.recordSet, dnsWrite((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (req.ifMatch !== undefined && req.ifMatch !== etagOf(d)) return precondition(412, d);
      const id = param(req, 5);
      const at = d.records.findIndex((x) => x.id === id);
      if (at < 0) return refused(404, 'DNS_RECORD_NOT_FOUND');
      if (d.records[at]!.managed_by) return refused(409, 'DNS_RECORD_MANAGED');
      const bad = ttlRefusal(d, req.body);
      if (bad) return bad;
      const next = recIn(w(), req.body, d.records[at]!.ttl);
      const fixed = mxTtlRefusal(d.records[at], next, ttlSent(d, req.body));
      if (fixed) return fixed;
      d.records[at] = { ...d.records[at]!, ...next };
      bump(d);
      return ok(writeAnswer(d, { record: recJson(d.records[at]!) }));
    })),
    reply(routes.recordRemove, dnsWrite((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (req.ifMatch !== undefined && req.ifMatch !== etagOf(d)) return precondition(412, d);
      const id = param(req, 5);
      const r = d.records.find((x) => x.id === id);
      if (!r) return refused(404, 'DNS_RECORD_NOT_FOUND');
      if (r.managed_by) return refused(409, 'DNS_RECORD_MANAGED');
      d.records = d.records.filter((x) => x.id !== id);
      bump(d);
      return ok(writeAnswer(d));
    })),
    reply(routes.recordsReplace, dnsWrite((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (req.ifMatch === undefined) return precondition(428);
      if (req.ifMatch !== etagOf(d)) return precondition(412, d);
      const sent = (req.body as { records?: unknown[] } | null)?.records ?? [];
      // As the API: every record's own check first, then an existing MX sent with only its TTL changed (by its index).
      for (const [i, b] of sent.entries()) {
        const bad = ttlRefusal(d, b, i);
        if (bad) return bad;
      }
      // A record the domain has keeps its own TTL when the body sends none.
      const kept = sent.map((b) => sameUserRec(d, recIn(w(), b)));
      for (const [i, b] of sent.entries()) {
        const fixed = mxTtlRefusal(kept[i], recIn(w(), b, kept[i]?.ttl), ttlSent(d, b), i);
        if (fixed) return fixed;
      }
      const list = sent.map((b, i) => ({ ...recIn(w(), b, kept[i]?.ttl), id: hexId('d5', ++w().nextId), managed_by: null }));
      d.records = [...d.records.filter((x) => x.managed_by !== null), ...list];
      bump(d);
      return ok(writeAnswer(d, { items: d.records.map(recJson) }));
    })),
    reply(routes.export, (req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      const lines = d.records.map((r) => `${r.name} ${r.ttl ?? TTL.def} IN ${r.type} ${r.priority ?? ''} ${r.weight ?? ''} ${r.port ?? ''} ${r.value}`.replace(/\s+/g, ' ') + (r.managed_by ? `  ; managed by Hoody ${r.managed_by}` : ''));
      return { ...answers.text([`$ORIGIN ${d.name}.`, '$TTL 3600', ...lines].join('\n') + '\n'), headers: { 'content-type': 'text/plain; charset=utf-8', 'content-disposition': `attachment; filename="${d.name}.zone"` } };
    }),
    reply(routes.point, writeOr((req) => {
      if (o.dnsOff) return writesOff;
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      const b = (req.body ?? {}) as { computer_id?: string; apex?: 'redirect' | 'none'; replace_conflicts?: boolean; replace_record_ids?: string[]; port?: number | null; program?: string; target_path?: string | null };
      const program = b.program ?? 'http';
      // http and https need a port; another program (a terminal) takes none.
      if ((program === 'http' || program === 'https') && (b.port === null || b.port === undefined)) return refused(400, 'PORT_REQUIRED');
      // The API's default is "none"; a "redirect" it does not offer is refused before anything changes.
      const apex = b.apex ?? 'none';
      if (apex === 'redirect' && o.apexRedirect !== true) return refused(409, 'DOMAIN_APEX_REDIRECT_UNAVAILABLE');
      const inWay = d.records.filter((r) => r.managed_by !== 'point' && (r.name === 'www' || (apex === 'redirect' && r.name === '@' && (r.type === 'A' || r.type === 'AAAA'))));
      const conflict = () => refused(409, 'DOMAIN_POINT_CONFLICT', { record_ids: inWay.map((r) => r.id), records: inWay.map(recJson), replaceable: inWay.every((r) => r.managed_by === null) });
      // The ids decide when sent: exactly the records in the way now, or nothing is deleted (none in the way: go ahead).
      if (b.replace_record_ids) {
        const want = [...b.replace_record_ids].sort().join(',');
        if (inWay.length > 0 && want !== inWay.map((r) => r.id).sort().join(',')) return conflict();
      } else if (inWay.length > 0 && !b.replace_conflicts) return conflict();
      d.records = d.records.filter((r) => r.managed_by !== 'point' && !inWay.includes(r));
      const managed = [rec(++w().nextId, 'CNAME', 'www', `p-${w().nextId.toString(16)}.example.net`, { managed_by: 'point' }), ...(apex === 'redirect' ? [rec(++w().nextId, 'A', '@', '192.0.2.80', { managed_by: 'point' })] : [])];
      d.records.push(...managed);
      const custom = d.nameservers.mode === 'custom';
      // A re-point to another computer: the old route keeps serving for a day while the new one starts.
      const moving = d.point !== null && d.point.computer_id !== (b.computer_id ?? '');
      d.point = { computer_id: b.computer_id ?? '', host: 'www', apex, status: custom ? 'waiting_dns' : 'active', port: b.port ?? null, program, target_path: b.target_path ?? null };
      bump(d);
      return ok({
        point: d.point,
        ...(moving ? { previous_route_until: fromNow(DAY) } : {}),
        ...(custom ? { manual_records: managed.map((r) => ({ type: r.type, name: r.name, value: r.value })) } : {}),
        publish_status: custom ? 'pending' : 'published',
        https_only: tldOf(d.name)?.https ?? false,
      });
    })),
    reply(routes.unpoint, dnsWrite((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      const was = d.point !== null;
      d.point = null;
      d.records = d.records.filter((r) => r.managed_by !== 'point');
      bump(d);
      return ok({ point: null, publish_status: 'published', was_pointed: was });
    })),
    reply(routes.registrant, (req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      return ok({ ...d.registrant, ...(addresses.get(d.id) ?? OWNER_ADDRESS), ...agreement });
    }),
    reply(routes.registrantSet, writeOr((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      const b = (req.body ?? {}) as { contact_id?: string; contact?: Record<string, string | null>; accept_registration_agreement?: boolean; current_password?: string };
      const legal = b.contact_id !== undefined || ['first_name', 'last_name', 'organization', 'email'].some((k) => b.contact && k in b.contact);
      if (legal) {
        // Changes of the legal owner wait for the registry agent role (launch: off), before any proof is asked.
        if (o.ownerChange !== true) return refused(409, 'REGISTRANT_CHANGE_UNAVAILABLE');
        if (b.accept_registration_agreement !== true) return refused(400, 'REGISTRATION_AGREEMENT_REQUIRED');
        if (!b.current_password) return refused(401, 'CURRENT_PASSWORD_INCORRECT');
        const c = w().contacts.find((x) => x.id === b.contact_id);
        if (!c) return refused(404, 'DOMAIN_CONTACT_NOT_FOUND');
        d.registrant = { first_name: c.first_name, last_name: c.last_name, organization: c.organization, email: c.email, country: c.country };
        d.verification = { status: 'pending', deadline_at: fromNow(15 * DAY), email_masked: `${c.email.slice(0, 1)}**@${c.email.split('@')[1] ?? ''}` };
        return ok({ registrant: { ...d.registrant, ...(addresses.get(d.id) ?? OWNER_ADDRESS) }, change_status: 'confirming' });
      }
      const next = { ...(addresses.get(d.id) ?? OWNER_ADDRESS), ...(b.contact ?? {}) } as typeof OWNER_ADDRESS & { country?: string };
      if (b.contact && typeof b.contact.country === 'string') d.registrant = { ...d.registrant, country: b.contact.country };
      const { country: _c, ...address } = next;
      addresses.set(d.id, address as typeof OWNER_ADDRESS);
      return ok({ registrant: { ...d.registrant, ...address }, change_status: 'applied' });
    })),
    reply(routes.verifySend, writeOr((req) => {
      if (o.dnsOff) return writesOff;
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (!['pending', 'unverified', 'suspended'].includes(d.verification.status)) return refused(409, 'VERIFICATION_NOT_REQUIRED');
      const last = resent.get(d.id);
      if (last !== undefined && Date.now() - last < 15 * 60_000) return { ...refused(429, 'RATE_LIMIT_EXCEEDED'), headers: { 'retry-after': String(Math.ceil((15 * 60_000 - (Date.now() - last)) / 1000)) } };
      resent.set(d.id, Date.now());
      return ok({ status: d.verification.status === 'unverified' ? 'pending' : d.verification.status, deadline_at: d.verification.deadline_at, email_masked: d.verification.email_masked });
    })),
    reply(routes.whoisPrivacy, writeOr((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (!d.whois_privacy || d.whois_privacy.status === 'unavailable') return refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'whois_privacy' });
      d.whois_privacy = { enabled: (req.body as { whois_privacy?: boolean } | null)?.whois_privacy === true, status: 'active' };
      return ok({ domain: domJson(d), id: d.id, whois_privacy: d.whois_privacy });
    })),
    reply(routes.transferCodeRequest, writeOr((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (d.transfer_out?.method !== 'by_request') return refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'transfer_code_request' });
      if (d.holds.some((h) => h.kind === 'abuse')) return refused(409, 'DOMAIN_HOLD_ACTIVE', { holds: ['abuse'] });
      const pw = (req.body as { current_password?: string } | null)?.current_password;
      if (!pw || pw === 'wrong') return refused(401, 'CURRENT_PASSWORD_INCORRECT');
      // One open request a domain: asked again, the open one is answered (200), never a second.
      const open = d.transfer_out.request;
      if (open && ['requested', 'in_progress'].includes(open.status)) return ok({ request: open });
      const request: TransferRequestRow = {
        id: hexId('f3', ++w().nextId), status: 'requested', requested_at: fromNow(0), due_at: fromNow(5 * DAY), masked_recipient: 'a***@example.com', code_works_after_unlock: true, can_cancel: true,
        sent_at: null,
      };
      d.transfer_out = { method: 'by_request', request };
      return ok({ request }, 201);
    })),
    reply(routes.transferCodeCancel, writeOr((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      // No open request: 404; one the domain was unlocked for: too late here (409).
      const open = d.transfer_out?.request;
      if (!open || !['requested', 'in_progress'].includes(open.status)) return refused(404, 'DOMAIN_NOT_FOUND', { reason: 'no_open_request' });
      // Another request than the one the page showed is open now: nothing is cancelled.
      if (req.query.request_id !== undefined && req.query.request_id !== open.id) return refused(409, 'DOMAIN_OPERATION_IN_PROGRESS', { reason: 'request_changed' });
      if (!open.can_cancel) return refused(409, 'DOMAIN_OPERATION_IN_PROGRESS', { reason: 'unlocked_for_transfer' });
      d.transfer_out = { method: 'by_request', request: null };
      return ok({ request: null });
    })),
    reply(routes.transferLock, writeOr((req) => {
      if (o.dnsOff) return writesOff;
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (d.transfer_out?.method === 'by_request') return refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'transfer_lock' });
      const lock = (req.body as { transfer_lock?: boolean } | null)?.transfer_lock === true;
      // Unlocking is refused while a hold blocks it, and within 60 days after an owner change (the day it ends named);
      // locking never is.
      if (!lock && d.holds.length > 0) return refused(409, 'DOMAIN_HOLD_ACTIVE', { holds: d.holds.map((h) => h.kind) });
      if (!lock && d.lockedUntil && Date.parse(d.lockedUntil) > Date.now()) return refused(409, 'DOMAIN_TRANSFER_PROHIBITED', { reason: 'change_of_registrant_lock', until: d.lockedUntil });
      d.transfer_lock = lock;
      return ok({ domain: domJson(d), id: d.id, transfer_lock: lock });
    })),
    reply(routes.nameservers, writeOr((req) => {
      if (o.dnsOff) return writesOff;
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (d.holds.some((h) => h.kind === 'abuse')) return refused(409, 'DOMAIN_HOLD_ACTIVE', { holds: ['abuse'] });
      const b = (req.body ?? {}) as { mode?: 'hoody' | 'custom'; hosts?: string[] };
      const mode = b.mode === 'custom' ? 'custom' : 'hoody';
      const hosts = mode === 'custom' ? (b.hosts ?? []).map((h) => h.toLowerCase()) : [];
      if (mode === 'custom' && (hosts.length < 2 || hosts.some((h) => !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h)))) return refused(400, 'DOMAIN_NAME_INVALID', { field: 'hosts' });
      d.nameservers = { mode, hosts };
      if (d.point) d.point = { ...d.point, status: mode === 'custom' ? 'waiting_dns' : 'active' };
      bump(d);
      return ok({
        nameservers: { mode, hosts }, transfer_lock: d.transfer_lock, relock: d.transfer_lock ? 'done' : 'not_needed',
        ...(mode === 'custom' ? { manual_records: d.records.map((r) => ({ type: r.type, name: r.name, value: r.value, ...(r.priority !== null ? { priority: r.priority } : {}), ...(r.weight !== null ? { weight: r.weight } : {}), ...(r.port !== null ? { port: r.port } : {}) })) } : {}),
      });
    })),
    reply(routes.authCode, writeOr((req) => {
      const d = domainOfReq(w(), req);
      if (!d) return refused(404, 'DOMAIN_NOT_FOUND');
      if (d.transfer_out?.method === 'by_request') return refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'transfer_code_by_request' });
      if (d.holds.some((h) => h.kind === 'abuse')) return refused(409, 'DOMAIN_HOLD_ACTIVE', { holds: ['abuse'] });
      const pw = (req.body as { current_password?: string } | null)?.current_password;
      // The sample account has a password: missing or "wrong" is refused before anything is released.
      if (!pw || pw === 'wrong') return refused(401, 'CURRENT_PASSWORD_INCORRECT');
      return ok({ auth_code: AUTH_CODE });
    })),
    reply(routes.contacts, () => ok({ items: w().contacts.map(contactJson) })),
    reply(routes.contactAdd, writeOr((req) => {
      const b = (req.body ?? {}) as Partial<ContactRow>;
      // The same Idempotency-Key with the same details answers the contact it made (nothing saved again); with other
      // details it is refused.
      const seen = req.idem ? keys.get(req.idem) : undefined;
      if (seen) {
        if (seen.body !== JSON.stringify(req.body)) return refused(422, 'IDEMPOTENCY_KEY_REUSED');
        const c0 = w().contacts.find((x) => x.id === seen.id);
        return c0 ? { ...ok(contactJson(c0), 201), headers: { 'idempotent-replayed': 'true' } } : refused(404, 'DOMAIN_CONTACT_NOT_FOUND');
      }
      if (w().contacts.length >= 20) return refused(409, 'DOMAIN_LIMIT_REACHED', { limit: 'contacts', max: 20, used: w().contacts.length });
      const c = contact(++w().nextId, String(b.label ?? ''), b.is_default === true, b);
      if (c.is_default) for (const x of w().contacts) x.is_default = false;
      w().contacts.push(c);
      if (req.idem) keys.set(req.idem, { id: c.id, body: JSON.stringify(req.body) });
      return ok(contactJson(c), 201);
    })),
    reply(routes.contactSet, writeOr((req) => {
      const c = w().contacts.find((x) => x.id === param(req, 3));
      if (!c) return refused(404, 'DOMAIN_CONTACT_NOT_FOUND');
      Object.assign(c, req.body as Partial<ContactRow>, { updated_at: fromNow(0) });
      return ok(contactJson(c));
    })),
    reply(routes.contactRemove, writeOr((req) => {
      const id = param(req, 3);
      if (!w().contacts.some((x) => x.id === id)) return refused(404, 'DOMAIN_CONTACT_NOT_FOUND');
      w().contacts = w().contacts.filter((x) => x.id !== id);
      return ok({ id, deleted: true });
    })),
    reply(routes.contactDefault, writeOr((req) => {
      const c = w().contacts.find((x) => x.id === param(req, 3));
      if (!c) return refused(404, 'DOMAIN_CONTACT_NOT_FOUND');
      for (const x of w().contacts) x.is_default = x === c;
      return ok(contactJson(c));
    })),
  ];
}

/** States whose difference shows only on another screen: the terminal gate and shots draw them there. */
export const stateOpens: Readonly<Record<string, { path: string }>> = {
  stale: { path: '/ada.dev?tab=dns' },
  writesOff: { path: '/ada.dev?tab=dns' },
  writeUnknown: { path: '/ada.dev?tab=dns' },
  checkDown: { path: '/new' },
  checkSlow: { path: '/new' },
  apexRedirect: { path: '/ada.dev?tab=point' },
  salesOff: { path: '/ada.dev' },
  walletShort: { path: '/new?quote=ada-studio.com' },
  ownerChange: { path: '/ada.dev?owner=change' },
  agreement: { path: '/new?quote=ada-studio.com' },
  byRequest: { path: '/acme-staging.com?tab=transfer' },
  addresses: { path: '/addresses' },
  addressesFull: { path: '/addresses' },
  addressesOver: { path: '/addresses' },
  addressesNoChanges: { path: '/addresses?address=release-notes.hoody.link' },
  addressesHeld: { path: '/addresses' },
  addressesLost: { path: '/addresses?new=1' },
  addressesError: { path: '/addresses' },
  addressesClosed: { path: '/addresses?new=1' },
  addressesNoNew: { path: '/addresses' },
  addressesOffHave: { path: '/addresses' },
  addressesOldApi: { path: '/addresses' },
  addressesLimited: { path: '/addresses' },
  addressesApps: { path: '/addresses?new=1' },
};

const slow = <T,>(data: T) => answers.slow({ statusCode: 200, data }, 600_000);

export default defineFixtures({
  default: 'addresses',
  states: {
    many: account(sampleWorld),
    empty: account(emptyWorld),
    error: account(sampleWorld, { list: answers.pending5xx(503) }),
    loading: [reply(routes.domains, slow({ items: [], next_cursor: null })), reply(routes.limits, slow({})), reply(routes.tlds, slow({ items: [] })), reply(routes.contacts, slow({ items: [] }))],
    /** Every write answers 502: it may have gone through (here it did not). Named apart from other pages' `unknown`
     *  states (the terminal gate draws every page's state of one name together). */
    writeUnknown: account(sampleWorld, { write: answers.pending5xx(502) }),
    /** Every record write is refused: the records changed somewhere else since the page read them. */
    stale: account(sampleWorld, { elsewhere: true }),
    /** DNS changes are switched off for a while: record writes and Stop pointing are refused, nothing changes. */
    writesOff: account(sampleWorld, { dnsOff: true }),
    /** The check could not ask anyone: the whole call is refused for a while. */
    checkDown: account(sampleWorld, { check: refused(503, 'DOMAINS_TEMPORARILY_UNAVAILABLE') }),
    /** A check that takes its time: the names asked show as "Checking…" while their answer is out. */
    checkSlow: account(sampleWorld, { check: slow({ items: [] }) }),
    /** The redirect of the domain itself to www is offered: points may also send the bare name on to www. */
    apexRedirect: account(() => sampleWorld(true), { apexRedirect: true }),
    /** Buying and renewing are switched off: the price shows, Buy and the renewal controls stay off and say so. */
    salesOff: account(sampleWorld, { sales: false }),
    /** Changes of the legal owner switched on (the registry agent role decided): a new owner is sent and confirmed. */
    ownerChange: account(sampleWorld, { ownerChange: true }),
    /** An empty wallet: the checkout says what is missing and leads to Add funds. */
    walletShort: account(sampleWorld, { wallet: 0 }),
    /** Domains whose lock Hoody keeps and whose transfer code it gets on request (acme-staging.com has one asked for),
     *  with WHOIS privacy on and a DNS of A, CNAME, MX and TXT records; the catalogue says each ending's privacy. */
    byRequest: account(sampleWorld, { byRequest: true }),
    /** Free addresses: one in every state, beside the sample domains. */
    addresses: [...addressStates.every, ...account(sampleWorld)],
    /** The same, with two on a computer the list does not hold. */
    addressesElsewhere: [...addressStates.elsewhere, ...account(sampleWorld)],
    /** No domain and no free address: the empty state offers both. */
    addressesNone: [...addressStates.none, ...account(emptyWorld)],
    eligible: [...buyerFixtures('eligible'), ...addressStates.none, ...account(emptyWorld)],
    /** No domain, buying switched off, one free address, which is all the plan has. */
    addressesFull: [...addressStates.full, ...account(emptyWorld, { sales: false })],
    /** More addresses than the plan includes now. */
    addressesOver: [...addressStates.over, ...account(sampleWorld)],
    /** No address change left for the next hours. */
    addressesNoChanges: [...addressStates.noChanges, ...account(sampleWorld)],
    /** Every address change may have gone through (it did not). */
    addressesHeld: [...addressStates.held, ...account(sampleWorld)],
    /** Every address change goes through and its answer is lost: Check again finds it. */
    addressesLost: [...addressStates.lost, ...account(sampleWorld)],
    addressesError: [...addressStates.failed, ...account(sampleWorld)],
    /** No new address for now on the one domain there is. */
    addressesClosed: [...addressStates.closed, ...account(sampleWorld)],
    /** Every domain closed to new addresses, some there. */
    addressesNoNew: [...addressStates.noNew, ...account(sampleWorld)],
    /** Two apps run, one of them on a port an address can't open. */
    addressesApps: [...addressStates.apps, ...account(sampleWorld)],
    /** Free addresses switched off at the API: nothing of them shows. */
    addressesOff: [...addressStates.off, ...account(emptyWorld)],
    /** Switched off for an account that has some: they show as off. */
    addressesOffHave: [...addressStates.offHave, ...account(sampleWorld)],
    /** The limits answer once, then 429. */
    addressesLimited: [...addressStates.limited, ...account(sampleWorld)],
    /** An API from before free addresses. */
    addressesOldApi: [...addressStates.old, ...account(sampleWorld)],
    /** The API names the registration agreement's address: the text that accepts it links it. */
    agreement: account(sampleWorld, { agreement: true }),
    /** A session on an access key: domains are the account's own, so the page says where they open. */
    accessKey: [fixtureSession({ kind: 'token', caps: ['domains.read'] }), ...account(sampleWorld)],
  },
});

/** A new terminal session starts (term/app/boot.ts, through app/fixtures.ts resetFixtureServers): this fake server
 *  forgets the last one. Every fixture module with memory exports this name (pages/fixture-memory.term.test.ts). */
export function resetFixtureServer(): void {
  for (const r of resets) r();
  resetAddressFixtures();
}
