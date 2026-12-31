// Billing > Documents: a fake API with memory for the fixture transport (hub:dev, shots and tests). It keeps the billing
// details (a revision and the last change reference), the documents and the purchases still missing one, and answers the
// routes of documents/data.ts as the Hoody API does: server paging, number search, kind and status filters, sort; a
// revision conflict; a generation that adds an invoice and takes the purchase off Past purchases; a replacement that
// voids the old invoice and issues a new one with the saved details; PDF bytes. Every name and value is synthetic (the
// fixture world: Ada, Acme client): no real customer, seller registration or provider.
import { answers, reply, type FixtureAnswer, type FixtureRule } from '@core';
import { docRoutes } from './data';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-17T10:00:00.000Z');
const at = (days: number) => new Date(NOW + days * DAY).toISOString();
const ymd = (iso: string) => iso.slice(0, 10).replace(/-/g, '');
const docId = (n: number) => 'dc' + n.toString(16).padStart(22, '0');
const txId = (n: number) => 'ac' + n.toString(16).padStart(22, '0');

export const ADA_PROFILE = {
  buyer_type: 'company', legal_name: 'Acme Client Ltd', attention: 'Ada Lovelace', address_line1: '12 Harbour Street', address_line2: null,
  city: 'Lisbon', region: null, postal_code: '1100-148', country_code: 'PT', tax_id: 'PT 509 999 990', invoice_email: 'billing@acme.example',
} as const;

const SELLER = {
  legal_name: 'Hoody Example Seller', registration_label: 'Company no.', registration_number: '00000000', registration_jurisdiction: 'Example',
  address: { line1: '1 Example Road', line2: null, city: 'Example City', region: null, postal_code: '00000', country_code: 'GB' },
  role_label: 'Seller', tax_label: null, tax_number: null, billing_email: 'billing@example.com', website: 'https://example.com', tax_statement: null, headquarters: null,
};

type Kind = 'invoice' | 'wallet_receipt' | 'credit_note' | 'credit_advice' | 'legacy';
interface Doc {
  id: string;
  number: string;
  kind: Kind;
  status: 'paid' | 'void' | 'issued' | 'sent';
  legacy: boolean;
  amount: number;
  issue: string;
  voidedAt: string | null;
  tx: string | null;
  label: string;
  buyer: Record<string, unknown> | null;
  buyerVersion: number | null;
  replaces: string | null;
  replacedBy: string | null;
  original: string | null;
  /** Detail fields that differ from the built ones (a split settlement, item details, a recorded keeper). */
  over?: Record<string, unknown>;
}
interface Tx {
  id: string;
  label: string;
  amount: number;
  at: string;
  doc: string | null;
}

export type DocsFx = {
  /** No billing details saved yet. */
  noProfile?: boolean;
  /** The credential may not read billing details (GET answers 403; the list still reads). */
  denied?: boolean;
  /** The documents list read fails. */
  listFails?: boolean;
  /** No documents and no purchases. */
  empty?: boolean;
  /** How the changes answer: their answer lost before the server acted (pending), or after it (lostApplied). */
  save?: 'pending' | 'lostApplied' | 'conflict';
  generate?: 'pending' | 'lostApplied';
  reissue?: 'pending' | 'lostApplied' | 'review';
  /** How a PDF answers. */
  pdf?: 'superseded' | 'unavailable' | 'json';
  /** Four more documents (EXTRA_IDS): an older number with a lowercase hex ending, an older void duplicate that records
   *  its keeper, a sale paid from three balances with item details and a headquartered seller, and its credit note. */
  extra?: boolean;
  /** Three more invoices (SHEET_IDS) for the window of one document: a server with its days, one not paid yet, one with a
   *  long sentence about tax. */
  sheets?: boolean;
};

interface Store {
  version: number;
  profile: Record<string, unknown> | null;
  changeRef: string | null;
  updatedAt: string | null;
  docs: Doc[];
  txs: Tx[];
  seq: number;
}

/** Every body and query the fake server was sent, in order (a test empties it with resetDocsFixture). */
export const docsSent: { route: string; query: Record<string, string>; body: unknown }[] = [];

function seed(o: DocsFx): Store {
  const docs: Doc[] = [];
  const txs: Tx[] = [];
  if (!o.empty) {
    const profile = { ...ADA_PROFILE };
    // The $34.90 rental: invoiced with Ada's details at revision 1.
    txs.push({ id: txId(1), label: 'Dedicated server rental', amount: 34.9, at: at(0), doc: docId(1) });
    docs.push({ id: docId(1), number: `INV-${ymd(at(0))}-000001`, kind: 'invoice', status: 'paid', legacy: false, amount: 34.9, issue: at(0), voidedAt: null, tx: txId(1), label: 'Dedicated server rental', buyer: profile, buyerVersion: 1, replaces: null, replacedBy: null, original: null });
    // An invoice issued before details were saved: it can be replaced with one that shows them.
    txs.push({ id: txId(2), label: 'AI balance', amount: 20, at: at(-3), doc: docId(2) });
    docs.push({ id: docId(2), number: `INV-${ymd(at(-3))}-000002`, kind: 'invoice', status: 'paid', legacy: false, amount: 20, issue: at(-3), voidedAt: null, tx: txId(2), label: 'AI balance', buyer: null, buyerVersion: null, replaces: null, replacedBy: null, original: null });
    // A replaced pair: the void original and its successor.
    docs.push({ id: docId(3), number: `INV-${ymd(at(-9))}-000003`, kind: 'invoice', status: 'void', legacy: false, amount: 12, issue: at(-9), voidedAt: at(-5), tx: txId(3), label: 'Plan', buyer: null, buyerVersion: null, replaces: null, replacedBy: docId(4), original: null });
    docs.push({ id: docId(4), number: `INV-${ymd(at(-5))}-000004`, kind: 'invoice', status: 'paid', legacy: false, amount: 12, issue: at(-5), voidedAt: null, tx: txId(3), label: 'Plan', buyer: profile, buyerVersion: 1, replaces: docId(3), replacedBy: null, original: null });
    // A wallet top-up receipt and a credit note against the rental.
    docs.push({ id: docId(5), number: `RCPT-${ymd(at(-1))}-000001`, kind: 'wallet_receipt', status: 'paid', legacy: false, amount: 50, issue: at(-1), voidedAt: null, tx: txId(5), label: 'Wallet top-up', buyer: null, buyerVersion: null, replaces: null, replacedBy: null, original: null });
    docs.push({ id: docId(6), number: `CN-${ymd(at(0))}-000001`, kind: 'credit_note', status: 'issued', legacy: false, amount: -5, issue: at(0.05), voidedAt: null, tx: null, label: 'Credit', buyer: profile, buyerVersion: 1, replaces: null, replacedBy: null, original: docId(1) });
    // An older document from before these rules (its number's ending is masked in the list).
    docs.push({ id: docId(7), number: 'INV-1734400000000-A1B2C3D4', kind: 'legacy', status: 'paid', legacy: true, amount: 9, issue: at(-200), voidedAt: null, tx: null, label: 'Plan', buyer: null, buyerVersion: null, replaces: null, replacedBy: null, original: null });
    // More receipts, so the list runs past one page.
    for (let i = 0; i < 22; i++) {
      const n = 10 + i;
      docs.push({ id: docId(n), number: `RCPT-${ymd(at(-10 - i))}-${String(100 + i).padStart(6, '0')}`, kind: 'wallet_receipt', status: 'paid', legacy: false, amount: 10 + i, issue: at(-10 - i), voidedAt: null, tx: txId(n), label: 'Wallet top-up', buyer: null, buyerVersion: null, replaces: null, replacedBy: null, original: null });
    }
    // Past purchases still missing their invoice.
    txs.push({ id: txId(40), label: 'Dedicated server rental', amount: 34.9, at: at(-4), doc: null });
    txs.push({ id: txId(41), label: 'AI balance', amount: 15, at: at(-6), doc: null });
    if (o.extra) docs.push(...extraDocs(profile));
    if (o.sheets) docs.push(...sheetDocs(profile));
  }
  return { version: o.noProfile ? 0 : 1, profile: o.noProfile ? null : { ...ADA_PROFILE }, changeRef: o.noProfile ? null : 'a'.repeat(32), updatedAt: o.noProfile ? null : at(-30), docs, txs, seq: 100 };
}

function extraDocs(profile: Record<string, unknown>): Doc[] {
  const base = { voidedAt: null, tx: null, buyer: null, buyerVersion: null, replaces: null, replacedBy: null, original: null };
  const settle = { method: 'wallet', direction: 'debit', paid: null, promo: null, reward: null, general: null, reward_restored: null, reward_debt_reduced: null, combined: false, transaction_ref: null, funded_by: null };
  const sale = '2026-12-17T00:30:00.000Z';
  return [
    // An older invoice numbered as the API once did: milliseconds and a lowercase hex ending.
    { ...base, id: docId(50), number: 'INV-1772442900000-eeeeeeeeeeeeeeeeeeeeeeee', kind: 'legacy', status: 'paid', legacy: true, amount: 7, issue: '2026-03-02T09:15:00.000Z', label: 'Plan' },
    // An older duplicate made void, recording the one kept (in capitals, as some rows store it).
    { ...base, id: docId(51), number: 'INV-1772000000000-ffffffffffffffffffffffff', kind: 'legacy', status: 'void', legacy: true, amount: 7, issue: '2026-02-25T06:13:20.000Z', label: 'Plan', over: { billing_details: { superseded_by: docId(50).toUpperCase() } } },
    // A sale just after midnight UTC, paid from the wallet balance, promotional and Referral credit, then partly credited.
    {
      ...base, id: docId(52), number: 'INV-20261217-000052', kind: 'invoice', status: 'paid', legacy: false, amount: 34.9, issue: sale, label: 'Dedicated server rental', buyer: profile, buyerVersion: 1,
      over: {
        settlement: { ...settle, total: 34.9, paid: 20, promo: 10, reward: 4.9, settled_at: sale, effective_at: sale },
        items: [{ type: 'charge', description: 'Dedicated server rental', details: ['Server amber-falcon, Example City', '16 vCPU, 64 GB memory'], period_start: null, period_end: null, quantity: 1, unit: null, amount: 34.9 }],
        seller: {
          ...SELLER, role_label: 'Reseller', tax_statement: 'No tax is charged on this document (example statement).',
          headquarters: { legal_name: 'Hoody Example Holdings', registration_label: 'Company no.', registration_number: '11111111', registration_jurisdiction: 'Example', address: { line1: '2 Example Square', line2: null, city: 'Example Town', region: null, postal_code: '11111', country_code: 'GB' } },
        },
        credited_amount: 4.9,
        remaining_amount: 30,
      },
    },
    // Its credit note: credited on another day than issued, back to the wallet balance and Referral credit.
    {
      ...base, id: docId(53), number: 'CN-20261217-000002', kind: 'credit_note', status: 'issued', legacy: false, amount: -4.9, issue: '2026-12-17T09:00:00.000Z', label: 'Credit', buyer: profile, buyerVersion: 1, original: docId(52),
      over: { settlement: { ...settle, method: 'refund', direction: 'credit', total: 4.9, paid: 2, reward_restored: 2.9, settled_at: null, effective_at: '2026-12-15T12:00:00.000Z' } },
    },
  ];
}

/** The servers are those of the page's own samples (billing/fixtures.ts: Swift Otter, Bright Lynx). */
function sheetDocs(profile: Record<string, unknown>): Doc[] {
  const base = { kind: 'invoice', legacy: false, voidedAt: null, buyer: profile, buyerVersion: 1, replaces: null, replacedBy: null, original: null } as const;
  const from = at(0), to = at(30);
  const service = (id: string, name: string, location: string) => ({ product: 'plan', quantity: 1, unit: 'month', period_start: from, period_end: to, automatic: true, subject: { name, location, hardware: null }, reference: { type: 'subscription', id } });
  const item = (name: string, location: string, amount: number) => ({ type: 'charge', description: 'Plus plan, 1 month', details: [`Server ${name}, ${location}`], period_start: from, period_end: to, quantity: 1, unit: 'month', amount });
  const singapore = { service: service('a1b2c3d4e5f60718293a4b01', 'Swift Otter', 'Singapore'), items: [item('Swift Otter', 'Singapore', 10)] };
  return [
    { ...base, id: docId(60), number: `INV-${ymd(at(0))}-000060`, status: 'paid', amount: 10, issue: at(0), tx: txId(60), label: 'Plus plan', over: singapore },
    // Not settled yet: the API names no payment and no settlement.
    { ...base, id: docId(61), number: `INV-${ymd(at(0))}-000061`, status: 'sent', amount: 25, issue: at(0), tx: null, label: 'Pro plan', over: { settlement: null, service: service('a1b2c3d4e5f60718293a4b02', 'Bright Lynx', 'Frankfurt'), items: [{ ...item('Bright Lynx', 'Frankfurt', 25), description: 'Pro plan, 1 month' }] } },
    {
      ...base, id: docId(62), number: `INV-${ymd(at(0))}-000062`, status: 'paid', amount: 10, issue: at(0), tx: txId(62), label: 'Plus plan',
      over: { ...singapore, seller: { ...SELLER, tax_label: 'VAT no.', tax_number: 'EX 000 000 000', tax_statement: 'Example statement: VAT is not charged on this document. The customer accounts for the tax in their own country under the reverse charge rules that apply to services supplied to a business.' } },
    },
  ];
}

let store: Store = seed({});
let seededFor = '';
/** Forgets everything the fake server learned (a test, a new terminal session). */
export function resetDocsFixture(): void {
  docsSent.length = 0;
  seededFor = '';
  store = seed({});
}
const storeFor = (o: DocsFx): Store => {
  const key = JSON.stringify(o);
  if (seededFor !== key) {
    seededFor = key;
    store = seed(o);
  }
  return store;
};

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, data } });
const refused = (status: number, code: string, data?: Record<string, unknown>): FixtureAnswer => (data ? { status, body: { error: code, data } } : answers.refused(status, code));
const ref = (s: Store, id: string | null) => {
  const d = id ? s.docs.find((x) => x.id === id) : undefined;
  return d ? { id: d.id, invoice_number: d.number, document_kind: d.kind, status: d.status } : null;
};
const eligible = (d: Doc) => d.kind === 'invoice' && d.status === 'paid' && !d.legacy && !d.buyer && !d.replacedBy;

function summary(s: Store, d: Doc, mayRead: boolean, hasProfile: boolean) {
  // Member replacement is first-party only: a token session (the one that may not read details) always reads false.
  const reissue = eligible(d) && mayRead && hasProfile;
  return {
    id: d.id, user_id: 'ad0000000000000000000001', transaction_id: d.tx, invoice_number: d.number, document_kind: d.kind, document_version: d.legacy ? null : 1, legacy: d.legacy,
    status: d.status, amount: d.amount, currency: 'USD', issue_date: d.issue, due_date: null, paid_date: d.status === 'paid' ? d.issue : null, voided_at: d.voidedAt,
    replaces_invoice_id: d.replaces, original_invoice_id: d.original, has_buyer_details: d.buyer !== null, reissue_eligible: reissue,
    created_at: d.issue, updated_at: d.voidedAt ?? d.issue,
    transaction: d.tx ? { id: d.tx, transaction_type: 'payment', status: 'completed', amount: -d.amount, currency: 'USD', created_at: d.issue } : null,
  };
}

function detail(s: Store, d: Doc, mayRead: boolean) {
  const hasProfile = s.profile !== null;
  const sum = summary(s, d, mayRead, hasProfile);
  const buyerState = d.legacy ? 'legacy_unknown' : d.buyer === null ? 'missing' : mayRead ? 'present' : 'redacted';
  // The API's order (invoice.service reissueEligibility): void, not a sale, not paid, identified buyer, older, no details.
  const reason = d.status === 'void' ? 'superseded' : d.kind !== 'invoice' ? 'not_a_sale' : d.status !== 'paid' ? 'not_paid' : d.buyer ? 'identified_buyer'
    : d.legacy ? 'insufficient_evidence' : eligible(d) && (!mayRead || hasProfile) ? 'eligible' : 'profile_required';
  return {
    ...sum,
    buyer_state: buyerState,
    buyer: buyerState === 'present' ? d.buyer : null,
    buyer_profile_version: buyerState === 'present' ? d.buyerVersion : null,
    account: { username: 'ada' },
    seller: d.legacy ? null : SELLER,
    billing_details: null,
    items: [{ type: 'charge', description: d.label, details: [], period_start: null, period_end: null, quantity: 1, unit: null, amount: d.amount }],
    settlement: d.kind === 'credit_note' ? null : { method: d.kind === 'wallet_receipt' ? 'card' : 'wallet', direction: 'debit', total: d.amount, paid: d.amount, settled_at: d.issue, effective_at: d.issue, transaction_ref: null, funded_by: null },
    service: null,
    replaces: ref(s, d.replaces),
    replaced_by: ref(s, d.replacedBy),
    original_invoice: ref(s, d.original),
    credits: s.docs.filter((c) => c.original === d.id).map((c) => ({ id: c.id, invoice_number: c.number, status: c.status, amount: c.amount, issue_date: c.issue })),
    credited_amount: 0,
    remaining_amount: d.amount,
    reissue_reason: reason,
    ...d.over,
  };
}

function txRow(s: Store, t: Tx) {
  const d = t.doc ? s.docs.find((x) => x.id === t.doc) : undefined;
  return {
    id: t.id, transaction_type: 'payment', status: 'completed', amount: -t.amount, currency: 'USD', created_at: t.at, updated_at: t.at,
    product_label: t.label, document_eligibility: d ? 'issued' : 'missing', document: d ? { id: d.id, invoice_number: d.number, document_kind: d.kind, status: d.status } : null,
  };
}

const SORT_FIELDS: Record<string, (d: Doc) => string | number> = { invoice_number: (d) => d.number, issue_date: (d) => d.issue, amount: (d) => d.amount, document_kind: (d) => d.kind, status: (d) => d.status };

function listDocs(s: Store, q: Record<string, string>, mayRead: boolean) {
  let rows = s.docs.slice();
  if (q.document_kind) rows = rows.filter((d) => d.kind === q.document_kind);
  if (q.filter) {
    const f = JSON.parse(q.filter) as { invoice_number?: { like?: string }; status?: string };
    const like = f.invoice_number?.like?.toUpperCase();
    if (like) rows = rows.filter((d) => d.number.toUpperCase().includes(like));
    if (f.status) rows = rows.filter((d) => d.status === f.status);
  }
  const key = SORT_FIELDS[q.sort_by ?? 'issue_date'] ?? SORT_FIELDS.issue_date!;
  const dir = q.sort_order === 'asc' ? 1 : -1;
  rows.sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : a.id < b.id ? -1 : 1));
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 20));
  const page = Math.max(1, Number(q.page) || 1);
  const shown = rows.slice((page - 1) * limit, page * limit);
  return ok({ invoices: shown.map((d) => summary(s, d, mayRead, s.profile !== null)), pagination: { total: rows.length, page, limit, totalPages: Math.max(1, Math.ceil(rows.length / limit)) } });
}

const PDF = new TextEncoder().encode('%PDF-1.7\n% Hoody fixture document\n%%EOF\n');

function newNumber(s: Store, prefix: string): string {
  s.seq += 1;
  return `${prefix}-${ymd(at(0))}-${String(s.seq).padStart(6, '0')}`;
}

/** The documents routes, answering from one memory per fixture state. */
export function docRules(o: DocsFx = {}): FixtureRule[] {
  const S = () => storeFor(o);
  const sent = (route: string, req: { query: Readonly<Record<string, string>>; body: unknown }) => docsSent.push({ route, query: { ...req.query }, body: req.body });
  const idOf = (path: string, re: RegExp) => re.exec(path)?.[1] ?? '';
  return [
    reply(docRoutes.profile, (req) => {
      sent('profile', req);
      if (o.denied) return refused(403, 'INSUFFICIENT_PERMISSIONS');
      const s = S();
      return ok({ version: s.version, profile: s.profile, updated_at: s.updatedAt, change_ref: s.changeRef });
    }),
    reply(docRoutes.saveProfile, (req) => {
      sent('saveProfile', req);
      const s = S();
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (o.save === 'pending') return answers.pending5xx();
      if (o.save === 'conflict' && req.n === 1) {
        // Someone else saved first: the revision moved.
        s.version += 1;
        s.changeRef = 'b'.repeat(32);
        s.profile = { ...(s.profile ?? ADA_PROFILE), city: 'Porto' };
        s.updatedAt = at(0);
      }
      if (b.expected_version !== s.version) return refused(409, 'BILLING_PROFILE_CHANGED', { current_version: s.version });
      if (b.clear === true) s.profile = null;
      else {
        const next: Record<string, unknown> = { ...(s.profile ?? {}) };
        for (const [k, v] of Object.entries(b)) if (k !== 'expected_version' && k !== 'change_ref') next[k] = v;
        for (const k of ['attention', 'address_line2', 'region', 'postal_code', 'tax_id', 'invoice_email']) next[k] = next[k] ?? null;
        if (!next.buyer_type || !next.legal_name || !next.address_line1 || !next.city || !next.country_code) return refused(400, 'BILLING_PROFILE_INVALID');
        s.profile = next;
      }
      s.version += 1;
      s.changeRef = typeof b.change_ref === 'string' ? b.change_ref : null;
      s.updatedAt = at(0);
      if (o.save === 'lostApplied') return answers.lost();
      return ok({ version: s.version, profile: s.profile, updated_at: s.updatedAt, change_ref: s.changeRef });
    }),
    reply(docRoutes.list, (req) => {
      sent('list', req);
      if (o.listFails) return answers.refused(500, 'INTERNAL_ERROR');
      return listDocs(S(), req.query, !o.denied);
    }),
    reply(docRoutes.detail, (req) => {
      sent('detail', { query: { id: req.path.slice(-24) }, body: null });
      const s = S();
      const d = s.docs.find((x) => x.id === idOf(req.path, /invoices\/([0-9a-f]{24})$/));
      return d ? ok(detail(s, d, !o.denied)) : answers.refused(404, 'NOT_FOUND');
    }),
    reply(docRoutes.pdf, (req) => {
      sent('pdf', req);
      const s = S();
      const d = s.docs.find((x) => x.id === idOf(req.path, /invoices\/([0-9a-f]{24})\/pdf$/));
      if (!d) return answers.refused(404, 'NOT_FOUND');
      if (d.replacedBy || o.pdf === 'superseded') return refused(409, 'INVOICE_SUPERSEDED', { replaced_by: ref(s, d.replacedBy ?? d.id) });
      if (o.denied && (d.buyer || d.legacy)) return refused(403, 'INSUFFICIENT_PERMISSIONS');
      if (o.pdf === 'unavailable') return answers.refused(503, 'DOCUMENT_RENDER_UNAVAILABLE');
      if (o.pdf === 'json') return { status: 200, body: new TextEncoder().encode('{"error":"x"}'), raw: true, headers: { 'content-type': 'application/json' } };
      const word = d.kind === 'wallet_receipt' ? 'receipt' : d.kind === 'credit_note' ? 'credit-note' : 'invoice';
      return { status: 200, body: PDF, raw: true, headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="Hoody-${word}-${d.number}.pdf"` } };
    }),
    reply(docRoutes.generate, (req) => {
      sent('generate', req);
      const s = S();
      const t = s.txs.find((x) => x.id === idOf(req.path, /generate\/([0-9a-f]{24})$/));
      if (!t) return answers.refused(400, 'INVOICE_NOT_ELIGIBLE');
      if (o.generate === 'pending') return answers.pending5xx();
      if (Number(req.query.expected_profile_version) !== s.version) return refused(409, 'BILLING_PROFILE_CHANGED', { current_version: s.version });
      const existing = t.doc ? s.docs.find((x) => x.id === t.doc) : undefined;
      if (existing) return ok({ invoice_id: existing.id, invoice_number: existing.number, document_kind: existing.kind, replayed: true });
      const id = docId(s.seq + 1000);
      const d: Doc = { id, number: newNumber(s, 'INV'), kind: 'invoice', status: 'paid', legacy: false, amount: t.amount, issue: at(0), voidedAt: null, tx: t.id, label: t.label, buyer: s.profile ? { ...s.profile } : null, buyerVersion: s.profile ? s.version : null, replaces: null, replacedBy: null, original: null };
      s.docs.push(d);
      t.doc = id;
      if (o.generate === 'lostApplied') return answers.lost();
      return ok({ invoice_id: d.id, invoice_number: d.number, document_kind: d.kind, replayed: false }, 201);
    }),
    reply(docRoutes.reissue, (req) => {
      sent('reissue', req);
      const s = S();
      const old = s.docs.find((x) => x.id === idOf(req.path, /invoices\/([0-9a-f]{24})\/reissue$/));
      if (!old) return answers.refused(404, 'NOT_FOUND');
      if (o.reissue === 'pending') return answers.pending5xx();
      if (o.reissue === 'review') return answers.refused(409, 'INVOICE_REISSUE_REVIEW_REQUIRED');
      const b = (req.body ?? {}) as { expected_profile_version?: number };
      if (b.expected_profile_version !== s.version) return refused(409, 'BILLING_PROFILE_CHANGED', { current_version: s.version });
      if (!s.profile) return answers.refused(409, 'BILLING_PROFILE_REQUIRED');
      if (old.replacedBy || old.status === 'void') return refused(409, 'INVOICE_SUPERSEDED', { replaced_by: ref(s, old.replacedBy) });
      if (old.buyer && old.buyerVersion === s.version) return answers.refused(409, 'INVOICE_DETAILS_UNCHANGED');
      const id = docId(s.seq + 2000);
      const d: Doc = { ...old, id, number: newNumber(s, 'INV'), issue: at(0), buyer: { ...s.profile }, buyerVersion: s.version, replaces: old.id, replacedBy: null, voidedAt: null };
      old.status = 'void';
      old.voidedAt = at(0);
      old.replacedBy = id;
      s.docs.push(d);
      const t = s.txs.find((x) => x.doc === old.id);
      if (t) t.doc = id;
      if (o.reissue === 'lostApplied') return answers.lost();
      return ok({ invoice_id: d.id, invoice_number: d.number, document_kind: 'invoice', replayed: false, replaces_invoice_id: old.id }, 201);
    }),
    reply(docRoutes.purchases, (req) => {
      sent('purchases', req);
      const s = S();
      const missing = s.txs.filter((t) => req.query.document_status !== 'missing' || t.doc === null);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const page = Math.max(1, Number(req.query.page) || 1);
      return ok({ transactions: missing.slice((page - 1) * limit, page * limit).map((t) => txRow(s, t)), pagination: { total: missing.length, page, limit, totalPages: Math.max(1, Math.ceil(missing.length / limit)) } });
    }),
    reply(docRoutes.purchase, (req) => {
      sent('purchase', req);
      const s = S();
      const t = s.txs.find((x) => x.id === idOf(req.path, /transactions\/([0-9a-f]{24})$/));
      return t ? ok(txRow(s, t)) : answers.refused(404, 'NOT_FOUND');
    }),
  ];
}

export const DOC_IDS = { rental: docId(1), noBuyer: docId(2), replaced: docId(3), successor: docId(4), receipt: docId(5), credit: docId(6), legacy: docId(7) } as const;
export const EXTRA_IDS = { legacyHex: docId(50), legacyDuplicate: docId(51), splitSale: docId(52), splitCredit: docId(53) } as const;
export const SHEET_IDS = { server: docId(60), unpaid: docId(61), longTax: docId(62) } as const;
export const TX_IDS={ missingRental: txId(40), missingAi: txId(41) } as const;
