// Sample movements: the same servers, amounts and dates as the Wallet's sample account.
import { answers, reply, type FixtureRule } from '@core';
import { docRoutes } from '../documents/data';
import { ADA_PROFILE } from '../documents/fixtures';
import { movementRoute } from './data';

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const id = (n: number) => (0x6d0000 + n).toString(16).padStart(24, '0');
type Part = readonly [type: 'general' | 'ai' | 'fee' | 'reward', amount: number];
interface Row { type: string; amount: number; reason: string; days: number; label?: string; status?: string; parts?: readonly Part[]; doc?: string | undefined; on?: string }

const ROWS: readonly Row[] = [
  { type: 'payment', amount: 50, reason: 'Account credit purchase (card)', days: 1, doc: 'RCPT-20261228-000001' },
  { type: 'debit', amount: 10, reason: 'New server: Plus', days: 1, label: 'Plan subscription', doc: 'INV-20261228-000004', on: 'New Plus server' },
  { type: 'payment', amount: 100, reason: 'Account credit purchase (crypto)', days: 2, status: 'pending' },
  { type: 'refund', amount: 12, reason: 'Domain registration: preview-lab.dev (refund)', days: 5 },
  { type: 'debit', amount: 12, reason: 'Domain registration: preview-lab.dev', days: 6, label: 'Domain registration', doc: 'INV-20261223-000003' },
  { type: 'credit', amount: 20, reason: 'AI credit transfer with platform fee', days: 9, label: 'AI balance', parts: [['ai', 19], ['fee', 1]], doc: 'INV-20261220-000002' },
  { type: 'debit', amount: 10, reason: 'Plan renewal: Swift Otter', days: 20, label: 'Plan renewal', parts: [['general', 6], ['reward', 4]], doc: 'INV-20261209-000001' },
  { type: 'credit', amount: 4, reason: 'Referral reward', days: 24, parts: [['reward', 4]] },
  { type: 'payment', amount: 50, reason: 'Account credit purchase (card)', days: 26, status: 'failed' },
  { type: 'debit', amount: 35, reason: 'Server rental extension: Tokyo Workshop for 30 days', days: 27, label: 'Dedicated server rental extension', doc: 'INV-20261202-000001' },
  { type: 'payment', amount: 80, reason: 'Account credit purchase (card)', days: 37, doc: 'RCPT-20261122-000001' },
  { type: 'debit', amount: 25, reason: 'Plan renewal: Calm Falcon', days: 38, label: 'Plan renewal', doc: 'INV-20261121-000002' },
  { type: 'debit', amount: 10, reason: 'Plan renewal: Swift Otter', days: 50, label: 'Plan renewal', doc: 'INV-20261109-000001' },
  { type: 'debit', amount: 25, reason: 'Plan renewal: Bright Lynx', days: 53, label: 'Plan renewal', doc: 'INV-20261106-000001' },
  { type: 'credit', amount: 15, reason: 'Bonus credit', days: 66 },
  { type: 'debit', amount: 25, reason: 'Plan renewal: Calm Falcon', days: 68, label: 'Plan renewal', doc: 'INV-20261022-000002' },
  { type: 'payment', amount: 60, reason: 'Account credit purchase (crypto)', days: 79, doc: 'RCPT-20261011-000001' },
  { type: 'debit', amount: 10, reason: 'Plan renewal: Swift Otter', days: 81, label: 'Plan renewal', doc: 'INV-20261009-000001' },
  { type: 'debit', amount: 25, reason: 'Plan renewal: Bright Lynx', days: 84, label: 'Plan renewal', doc: 'INV-20261006-000001' },
  { type: 'payment', amount: 40, reason: 'Account credit purchase (card)', days: 100, doc: 'RCPT-20260920-000001' },
  { type: 'debit', amount: 25, reason: 'Plan subscription: Calm Falcon', days: 100, label: 'Plan subscription', doc: 'INV-20260920-000001' },
];

/** The payments of the joined Hub's four servers (fixtures.ts worldState): Swift Otter is a whole machine at $39 for 30 days, Bright Lynx
 *  and Calm Falcon are on Plus at $10 a month, Vivid Hawk is free. In and out, they leave the $42.50 of its wallet. */
const paper = (kind: 'INV' | 'RCPT', days: number, n = 1) => `${kind}-${at(days).slice(0, 10).replace(/-/g, '')}-${String(n).padStart(6, '0')}`;
const plus = (server: string, days: number, over: Partial<Row> = {}): Row =>
  ({ type: 'debit', amount: 10, reason: `Plan renewal: ${server}`, days, label: 'Plan renewal', doc: paper('INV', days), ...over });
const otter = (days: number, reason = 'Server rental extension: Swift Otter for 30 days', label = 'Dedicated server rental extension'): Row =>
  ({ type: 'debit', amount: 39, reason, days, label, doc: paper('INV', days, 2) });
const topUp = (amount: number, days: number, how = 'card'): Row => ({ type: 'payment', amount, reason: `Account credit purchase (${how})`, days, doc: paper('RCPT', days) });
const WORLD: readonly Row[] = [
  { type: 'refund', amount: 12, reason: 'Domain registration: preview-lab.dev (refund)', days: 5 },
  { type: 'debit', amount: 12, reason: 'Domain registration: preview-lab.dev', days: 6, label: 'Domain registration', doc: paper('INV', 6, 3) },
  { type: 'credit', amount: 20, reason: 'AI credit transfer with platform fee', days: 9, label: 'AI balance', parts: [['ai', 19], ['fee', 1]], doc: paper('INV', 9, 4) },
  plus('Calm Falcon', 10),
  otter(12),
  topUp(100, 13),
  { ...topUp(100, 13), status: 'failed', doc: undefined },
  plus('Bright Lynx', 30, { parts: [['general', 6], ['reward', 4]] }),
  { type: 'credit', amount: 4, reason: 'Referral reward', days: 34, parts: [['reward', 4]] },
  plus('Calm Falcon', 40),
  otter(42),
  topUp(100, 44, 'crypto'),
  plus('Bright Lynx', 61),
  { type: 'credit', amount: 14.5, reason: 'Bonus credit', days: 66 },
  plus('Calm Falcon', 71, { reason: 'New server: Plus', label: 'Plan subscription', on: 'Calm Falcon' }),
  otter(72),
  plus('Bright Lynx', 91, { reason: 'New server: Plus', label: 'Plan subscription', on: 'Bright Lynx' }),
  otter(102, 'Server rental: Swift Otter for 30 days', 'Dedicated server rental'),
  topUp(60, 103),
];

const wire = (r: Row, n: number) => ({
  id: id(n), transaction_type: r.type, status: r.status ?? 'completed', amount: r.amount, currency: 'USD', reason: r.reason, created_at: at(r.days), updated_at: at(r.days),
  details: (r.parts ?? []).map(([credit_type, amount], i) => ({ id: id(1000 + n * 10 + i), transaction_id: id(n), credit_type, amount })),
  product_label: r.label ?? null, document_eligibility: r.doc ? 'issued' : 'not_eligible',
  document: r.doc ? { id: id(5000 + n), invoice_number: r.doc, document_kind: r.doc.startsWith('RCPT') ? 'wallet_receipt' : 'invoice', status: 'paid' } : null,
});

/** The servers the payments are for, as the Wallet lists them: a rented machine, or a server with a plan. One still being set up has no
 *  name on its invoice yet. */
interface Server { type: 'rental' | 'subscription'; id: string; city?: string; plan?: string }
const PAGE_SERVERS: Readonly<Record<string, Server>> = {
  'Swift Otter': { type: 'subscription', id: 'a1b2c3d4e5f60718293a4b01', city: 'Singapore', plan: 'Plus' },
  'Bright Lynx': { type: 'subscription', id: 'a1b2c3d4e5f60718293a4b02', city: 'Frankfurt', plan: 'Pro' },
  'Calm Falcon': { type: 'subscription', id: 'a1b2c3d4e5f60718293a4b03', city: 'Singapore', plan: 'Pro' },
  'New Plus server': { type: 'subscription', id: 'a1b2c3d4e5f60718293a4b04', plan: 'Plus' },
  'Tokyo Workshop': { type: 'rental', id: '7e0000000000000000000018', city: 'Tokyo' },
};
const WORLD_SERVERS: Readonly<Record<string, Server>> = {
  'Swift Otter': { type: 'rental', id: '7e0000000000000000000012', city: 'Singapore' },
  'Bright Lynx': { type: 'subscription', id: 'a1b2c3d4e5f60718293a4b02', city: 'Frankfurt', plan: 'Plus' },
  'Calm Falcon': { type: 'subscription', id: 'a1b2c3d4e5f60718293a4b21', city: 'Helsinki', plan: 'Plus' },
};
const later = (from: string, days: number, months: number) => {
  const d = new Date(from);
  if (months) d.setUTCMonth(d.getUTCMonth() + months);
  else d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
};

/** The lines of a row's document and what it is about, in the API's words (hoody-api billing-document-items.ts). */
function saleOf(r: Row, when: string, servers: Readonly<Record<string, Server>>) {
  const line = (type: string, description: string, amount: number, over: object = {}) => ({ type, description, details: [], period_start: null, period_end: null, quantity: null, unit: null, amount, ...over });
  if (r.type === 'payment') return { items: [line('funding', 'Hoody wallet top-up (prepaid account credit)', r.amount)], service: null };
  if (r.label === 'AI balance') {
    const of = (t: Part[0]) => (r.parts ?? []).find(([x]) => x === t)?.[1] ?? 0;
    return { items: [line('service', 'AI balance credited', of('ai')), line('fee', 'Platform fee', of('fee'))], service: null };
  }
  const domain = /^Domain registration: (\S+)$/.exec(r.reason)?.[1];
  if (domain) {
    const time = { quantity: 1, unit: 'year', period_start: when, period_end: later(when, 0, 12) };
    return { items: [line('service', `Domain registration: ${domain}, 1 year`, r.amount, time)], service: { product: 'domain_registration', ...time, automatic: false, subject: null, reference: { type: 'domain', id: '6d1000000000000000000001' } } };
  }
  const name = Object.keys(servers).find((x) => x === r.on || r.reason.includes(x));
  const m = name ? servers[name]! : null;
  if (!name || !m) return { items: [line('service', r.label ?? r.reason, r.amount)], service: null };
  const rented = m.type === 'rental', renewal = r.reason.startsWith('Plan renewal');
  const time = { quantity: rented ? 30 : 1, unit: rented ? 'day' : 'month', period_start: when, period_end: later(when, 30, rented ? 0 : 1) };
  const what = rented ? `${r.label}, 30 days` : `${renewal ? 'Paid plan renewal' : 'Paid plan'} (${m.plan}), 1 month`;
  return {
    items: [line('service', what, r.amount, { ...time, details: m.city ? [`Server ${name}, ${m.city}`] : [] })],
    service: {
      product: rented ? (r.label!.endsWith('extension') ? 'rental_extension' : 'rental') : renewal ? 'subscription_renewal' : 'subscription', ...time, automatic: renewal,
      subject: m.city ? { name, location: m.city, hardware: null } : null, reference: { type: m.type, id: m.id },
    },
  };
}

/** The document a row's number opens, as the API answers one (the shape of documents/fixtures.ts). */
const docWire = (r: Row, n: number, servers: Readonly<Record<string, Server>>) => {
  const { document: d, id: tx, created_at: when } = wire(r, n);
  const sale = d!.document_kind === 'invoice';
  const about = saleOf(r, when, servers);
  // The part that Referral credit paid, as the list says it.
  const reward = (r.parts ?? []).reduce((sum, [t, amount]) => sum + (t === 'reward' ? amount : 0), 0);
  return {
    id: d!.id, user_id: 'ad0000000000000000000001', transaction_id: tx, invoice_number: d!.invoice_number, document_kind: d!.document_kind, document_version: 1, legacy: false,
    status: 'paid', amount: r.amount, currency: 'USD', issue_date: when, due_date: null, paid_date: when, voided_at: null,
    replaces_invoice_id: null, original_invoice_id: null, has_buyer_details: sale, reissue_eligible: false, created_at: when, updated_at: when,
    transaction: { id: tx, transaction_type: r.type, status: 'completed', amount: sale ? -r.amount : r.amount, currency: 'USD', created_at: when },
    buyer_state: sale ? 'present' : 'missing', buyer: sale ? ADA_PROFILE : null, buyer_profile_version: sale ? 1 : null, account: { username: 'ada' },
    seller: {
      legal_name: 'Hoody Example Seller', registration_label: 'Company no.', registration_number: '00000000', registration_jurisdiction: 'Example',
      address: { line1: '1 Example Road', line2: null, city: 'Example City', region: null, postal_code: '00000', country_code: 'GB' },
      role_label: 'Seller', tax_label: null, tax_number: null, billing_email: 'billing@example.com', website: 'https://example.com', tax_statement: null, headquarters: null,
    },
    billing_details: null,
    items: about.items,
    settlement: { method: sale ? 'wallet' : r.reason.includes('crypto') ? 'crypto' : 'card', direction: 'debit', total: r.amount, paid: r.amount - reward, ...(reward ? { reward } : {}), settled_at: when, effective_at: when, transaction_ref: null, funded_by: null },
    service: about.service, replaces: null, replaced_by: null, original_invoice: null, credits: [], credited_amount: 0, remaining_amount: r.amount,
    reissue_reason: sale ? 'identified_buyer' : 'not_a_sale',
  };
};
/** The row whose document a path names; none for the documents that are only in Documents. */
const rowOf = (rows: readonly Row[], path: string) => rows.findIndex((r, n) => !!r.doc && path.includes(id(5000 + n)));

/** Goes before the Documents rules: those answer the same path for Past purchases, and every document that is not of a row here. */
export function movementRules(o: { empty?: boolean; fails?: boolean; world?: boolean } = {}): FixtureRule[] {
  const all = o.world ? WORLD : ROWS;
  return [reply(movementRoute, (req) => {
    if (o.fails) return answers.refused(500, 'INTERNAL_ERROR');
    const q = req.query as Record<string, string | undefined>;
    const f = (q.filter ? JSON.parse(q.filter) : {}) as { reason?: { like?: string }; transaction_type?: string; status?: string };
    const words = f.reason?.like?.toLowerCase();
    let rows = (o.empty ? [] : all).map(wire).filter((r) => (!words || r.reason.toLowerCase().includes(words)) && (!f.transaction_type || r.transaction_type === f.transaction_type) && (!f.status || r.status === f.status));
    if (q.sort_by === 'amount') rows = rows.sort((a, b) => a.amount - b.amount);
    else rows = rows.reverse();
    if (q.sort_order !== 'asc') rows = rows.reverse();
    const limit = Number(q.limit) || 20, page = Number(q.page) || 1;
    return answers.ok({ data: { transactions: rows.slice((page - 1) * limit, page * limit), pagination: { total: rows.length, page, limit, totalPages: Math.max(1, Math.ceil(rows.length / limit)) } } });
  }, { when: (req) => { const q = req.query as Record<string, unknown>; return !q.document_status && !q.purchases_only; } }),
  reply(docRoutes.detail, (req) => { const n = rowOf(all, req.path); return answers.ok({ data: docWire(all[n]!, n, o.world ? WORLD_SERVERS : PAGE_SERVERS) }); }, { when: (req) => rowOf(all, req.path) >= 0 }),
  reply(docRoutes.pdf, (req) => {
    const number = all[rowOf(all, req.path)]!.doc!;
    return { status: 200, body: new TextEncoder().encode('%PDF-1.7\n% Hoody fixture document\n%%EOF\n'), raw: true,
      headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="Hoody-${number.startsWith('RCPT') ? 'receipt' : 'invoice'}-${number}.pdf"` } };
  }, { when: (req) => rowOf(all, req.path) >= 0 })];
}
