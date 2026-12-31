// Billing > Documents: the rules without DOM or network. Every answer the view reads passes one strict parser per wire
// shape here (billing details, a document summary page, a document's detail, a purchase page, a generation and a
// replacement answer). A parser checks every field the view reads, optional ones included, and the contradictions the
// API can never send; anything else is unknown (null), never shown as a financial fact. The proofs that free a change
// whose answer was lost are here too, and the billing-details form model (draft, checks, the PATCH body).
import { maskId } from '@kit/pure';

const HEX24 = /^[0-9a-f]{24}$/;
const HEX32 = /^[0-9a-f]{32}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
/** A document number as the API prints it: letters, digits and dashes (an older number may end in lowercase hex). */
const NUMBER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,48}[A-Za-z0-9])?$/;
/** The numbers the current rules issue: [PREFIX-]CODE-YYYYMMDD-NNNNNN (6 or 7 digits). */
const CURRENT_NUMBER = /^(?:[A-Z0-9]{1,12}-)?(?:INV|RCPT|CN|CA)-\d{8}-\d{6,7}$/;

export const DOC_KINDS = ['invoice', 'wallet_receipt', 'credit_note', 'credit_advice', 'legacy'] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export const DOC_STATUSES = ['draft', 'sent', 'paid', 'void', 'issued'] as const;
export type DocStatus = (typeof DOC_STATUSES)[number];
export const BUYER_STATES = ['present', 'missing', 'redacted', 'legacy_unknown'] as const;
export type BuyerState = (typeof BUYER_STATES)[number];
export const REISSUE_REASONS = ['eligible', 'not_a_sale', 'not_paid', 'superseded', 'identified_buyer', 'refunded', 'insufficient_evidence', 'profile_required', 'unchanged'] as const;
export type ReissueReason = (typeof REISSUE_REASONS)[number];
export type BuyerType = 'individual' | 'company';

/** The editable fields of the billing details, in the API's names. */
export const PROFILE_FIELDS = [
  'buyer_type', 'legal_name', 'attention', 'address_line1', 'address_line2', 'city', 'region', 'postal_code', 'country_code', 'tax_id', 'invoice_email',
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];
/** Optional fields: null removes them. */
const OPTIONAL: ReadonlySet<ProfileField> = new Set(['attention', 'address_line2', 'region', 'postal_code', 'tax_id', 'invoice_email']);
/** The longest value per field (the API's limits). */
export const PROFILE_MAX: Readonly<Record<ProfileField, number>> = {
  buyer_type: 16, legal_name: 160, attention: 160, address_line1: 160, address_line2: 160, city: 100, region: 100,
  postal_code: 32, country_code: 2, tax_id: 64, invoice_email: 254,
};

export interface Profile {
  buyer_type: BuyerType;
  legal_name: string;
  attention: string | null;
  address_line1: string;
  address_line2: string | null;
  city: string;
  region: string | null;
  postal_code: string | null;
  country_code: string;
  tax_id: string | null;
  invoice_email: string | null;
}

export interface ProfileView {
  /** The current revision; 0 before the first save. */
  version: number;
  profile: Profile | null;
  updatedAt: string | null;
  /** The change reference of the last accepted change (how a lost save proves itself). */
  changeRef: string | null;
}

export interface DocRef {
  id: string;
  number: string;
  kind: DocKind;
  status: DocStatus;
}

export interface DocSummary extends DocRef {
  legacy: boolean;
  amount: number;
  currency: string;
  issueDate: string | null;
  paidDate: string | null;
  voidedAt: string | null;
  replacesId: string | null;
  originalId: string | null;
  hasBuyer: boolean;
  reissueEligible: boolean;
  transactionId: string | null;
}

export interface DocPage {
  rows: DocSummary[];
  total: number;
}

export interface Address {
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  countryCode: string;
}

export interface Seller {
  legalName: string;
  roleLabel: string | null;
  registration: string | null;
  jurisdiction: string | null;
  address: Address | null;
  billingEmail: string | null;
  website: string | null;
  taxLabel: string | null;
  taxNumber: string | null;
  taxStatement: string | null;
  headquarters:{ legalName: string; registration: string | null; jurisdiction: string | null; address: Address | null } | null;
}

export interface DocItem {
  description: string;
  details: string[];
  periodStart: string | null;
  periodEnd: string | null;
  quantity: number | null;
  unit: 'day' | 'month' | 'year' | null;
  amount: number;
}

export interface Settlement {
  method: 'wallet' | 'card' | 'crypto' | 'credit' | 'refund';
  /** `debit` for sales and deposits, `credit` for credit notes and advices; null when not recorded. */
  direction: 'debit' | 'credit' | null;
  total: number;
  /** The parts, each null when not recorded (never read as zero). */
  paid: number | null;
  promo: number | null;
  reward: number | null;
  /** The general balance of a historical combined settlement (paid and promo are not split there). */
  general: number | null;
  rewardRestored: number | null;
  rewardDebtReduced: number | null;
  combined: boolean;
  settledAt: string | null;
  effectiveAt: string | null;
  fundedBy: { receiptNumber: string; method: 'card' | 'crypto'; paidAt: string | null } | null;
}

export interface Credit {
  id: string;
  number: string;
  status: string;
  amount: number;
  issueDate: string | null;
}

export interface DocDetail extends DocSummary {
  buyerState: BuyerState;
  buyer: Profile | null;
  buyerVersion: number | null;
  seller: Seller | null;
  items: DocItem[];
  settlement: Settlement | null;
  replaces: DocRef | null;
  replacedBy: DocRef | null;
  original: DocRef | null;
  credits: Credit[];
  /** A sale's credited part and what remains after credits; null when not given. */
  creditedAmount: number | null;
  remainingAmount: number | null;
  /** An older void duplicate's surviving document (billing_details.superseded_by); null for none. */
  supersededBy: string | null;
  reissueReason: ReissueReason | null;
  /** What the document is about (the API's `service.reference`), with the name it had then; null when the API names none. */
  belongsTo: BelongsTo | null;
}

export const BELONGS_TO = ['rental', 'reservation', 'subscription', 'domain', 'image'] as const;
export interface BelongsTo {
  type: (typeof BELONGS_TO)[number];
  id: string;
  name: string | null;
}

export type Eligibility = 'issued' | 'missing' | 'not_eligible';

export interface Purchase {
  id: string;
  /** What the purchase bought, in the API's few words; null when the API names none. */
  label: string | null;
  amount: number;
  currency: string;
  createdAt: string | null;
  eligibility: Eligibility;
  document: DocRef | null;
}

export interface PurchasePage {
  rows: Purchase[];
  total: number;
}

export interface Generated {
  invoiceId: string;
  number: string;
  kind: DocKind;
  replayed: boolean;
}

export interface Reissued extends Generated {
  replacesId: string;
}

// ── Small readers ─────────────────────────────────────────────────────────────────────

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => !!x && typeof x === 'object' && !Array.isArray(x);
class Bad extends Error {
  constructor(readonly field: string) {
    super('BAD_SHAPE: ' + field);
  }
}
const bad = (field: string): never => {
  throw new Bad(field);
};
const has = (r: Rec, k: string): boolean => Object.prototype.hasOwnProperty.call(r, k);

function str(r: Rec, k: string, max = 400): string {
  const v = r[k];
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : bad(k);
}
function nstr(r: Rec, k: string, max = 400): string | null {
  const v = r[k];
  if (v === null || v === undefined) return null;
  return typeof v === 'string' && v.length <= max ? (v === '' ? null : v) : bad(k);
}
function id(r: Rec, k: string): string {
  const v = r[k];
  return typeof v === 'string' && HEX24.test(v) ? v : bad(k);
}
function nid(r: Rec, k: string): string | null {
  const v = r[k];
  if (v === null || v === undefined) return null;
  return typeof v === 'string' && HEX24.test(v) ? v : bad(k);
}
function bool(r: Rec, k: string): boolean {
  const v = r[k];
  return typeof v === 'boolean' ? v : bad(k);
}
function money(r: Rec, k: string): number {
  const v = r[k];
  // Dollars with at most two decimals (a member answer's money); anything else is not an amount.
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12 && Math.abs(Math.round(v * 100) - v * 100) < 1e-6 ? v : bad(k);
}
function nmoney(r: Rec, k: string): number | null {
  return r[k] === null || r[k] === undefined ? null : money(r, k);
}
function date(r: Rec, k: string): string | null {
  const v = r[k];
  if (v === null || v === undefined) return null;
  return typeof v === 'string' && ISO.test(v) && Number.isFinite(Date.parse(v)) ? v : bad(k);
}
function count(r: Rec, k: string): number {
  const v = r[k];
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : bad(k);
}
function oneOf<T extends string>(r: Rec, k: string, values: readonly T[]): T {
  const v = r[k];
  return typeof v === 'string' && (values as readonly string[]).includes(v) ? (v as T) : bad(k);
}
function number(r: Rec, k: string): string {
  const v = r[k];
  return typeof v === 'string' && NUMBER.test(v) ? v : bad(k);
}
function currency(r: Rec, k: string): string {
  const v = r[k];
  return typeof v === 'string' && /^[A-Z]{3}$/.test(v) ? v : bad(k);
}
/** `{ data }` of a Hoody API answer. */
function dataOf(raw: unknown): Rec {
  if (!isRec(raw) || !isRec(raw.data)) return bad('data');
  return raw.data;
}
/** Runs a parser; null for any malformed or contradictory answer. */
function attempt<T>(f: () => T): T | null {
  try {
    return f();
  } catch (e) {
    if (e instanceof Bad) return null;
    throw e;
  }
}

// ── Billing details ───────────────────────────────────────────────────────────────────

function profileOf(r: unknown, where = 'profile'): Profile {
  if (!isRec(r)) return bad(where);
  const p: Profile = {
    buyer_type: oneOf(r, 'buyer_type', ['individual', 'company'] as const),
    legal_name: str(r, 'legal_name', PROFILE_MAX.legal_name),
    attention: nstr(r, 'attention', PROFILE_MAX.attention),
    address_line1: str(r, 'address_line1', PROFILE_MAX.address_line1),
    address_line2: nstr(r, 'address_line2', PROFILE_MAX.address_line2),
    city: str(r, 'city', PROFILE_MAX.city),
    region: nstr(r, 'region', PROFILE_MAX.region),
    postal_code: nstr(r, 'postal_code', PROFILE_MAX.postal_code),
    country_code: typeof r.country_code === 'string' && /^[A-Z]{2}$/.test(r.country_code) ? r.country_code : bad('country_code'),
    tax_id: nstr(r, 'tax_id', PROFILE_MAX.tax_id),
    invoice_email: nstr(r, 'invoice_email', PROFILE_MAX.invoice_email),
  };
  return p;
}

/** GET or PATCH /wallet/billing-profile's `data`: null for anything the API never sends. */
export function parseProfileView(raw: unknown): ProfileView | null {
  return attempt(() => {
    const d = dataOf(raw);
    const version = count(d, 'version');
    if (!has(d, 'profile')) bad('profile');
    const profile = d.profile === null ? null : profileOf(d.profile);
    const changeRef = d.change_ref === null || d.change_ref === undefined ? null : typeof d.change_ref === 'string' && HEX32.test(d.change_ref) ? d.change_ref : bad('change_ref');
    const updatedAt = date(d, 'updated_at');
    // Contradictions: details at revision 0 (never saved), or a saved revision with no time.
    if (version === 0 && profile !== null) bad('version');
    if (version > 0 && updatedAt === null) bad('updated_at');
    return { version, profile, updatedAt, changeRef };
  });
}

// ── Documents ─────────────────────────────────────────────────────────────────────────

function refOf(r: unknown, where: string): DocRef | null {
  if (r === null || r === undefined) return null;
  if (!isRec(r)) return bad(where);
  return { id: id(r, 'id'), number: number(r, 'invoice_number'), kind: oneOf(r, 'document_kind', DOC_KINDS), status: oneOf(r, 'status', DOC_STATUSES) };
}

function summaryOf(r: unknown): DocSummary {
  if (!isRec(r)) return bad('invoice');
  const kind = oneOf(r, 'document_kind', DOC_KINDS);
  const status = oneOf(r, 'status', DOC_STATUSES);
  const legacy = bool(r, 'legacy');
  const version = r.document_version;
  if (!(version === null || version === 1)) bad('document_version');
  const s: DocSummary = {
    id: id(r, 'id'),
    number: number(r, 'invoice_number'),
    kind,
    status,
    legacy,
    amount: money(r, 'amount'),
    currency: currency(r, 'currency'),
    issueDate: date(r, 'issue_date'),
    paidDate: date(r, 'paid_date'),
    voidedAt: date(r, 'voided_at'),
    replacesId: nid(r, 'replaces_invoice_id'),
    originalId: nid(r, 'original_invoice_id'),
    hasBuyer: bool(r, 'has_buyer_details'),
    reissueEligible: bool(r, 'reissue_eligible'),
    transactionId: nid(r, 'transaction_id'),
  };
  // Contradictions the API never sends: legacy and a current-rules version (an older document keeps its classified kind,
  // but the unclassified kind is never a current-rules one); a void document without its void time, or a void time on a
  // live one; a replaceable void document.
  if (legacy !== (version === null)) bad('legacy');
  if (kind === 'legacy' && !legacy) bad('document_kind');
  // (An older document may be void from before void times were kept.)
  if (s.voidedAt !== null && status !== 'void') bad('voided_at');
  if (status === 'void' && s.voidedAt === null && !legacy) bad('voided_at');
  if (s.reissueEligible && (status === 'void' || kind !== 'invoice' || s.hasBuyer)) bad('reissue_eligible');
  return s;
}

/** GET /wallet/invoices: one page of summaries and the server total, or null. */
export function parseDocPage(raw: unknown): DocPage | null {
  return attempt(() => {
    const d = dataOf(raw);
    if (!Array.isArray(d.invoices)) bad('invoices');
    const rows = (d.invoices as unknown[]).map(summaryOf);
    if (!isRec(d.pagination)) bad('pagination');
    const total = count(d.pagination as Rec, 'total');
    if (rows.length > total) bad('total');
    if (new Set(rows.map((x) => x.id)).size !== rows.length) bad('id');
    return { rows, total };
  });
}

function addressOf(r: unknown, where: string): Address | null {
  if (r === null || r === undefined) return null;
  if (!isRec(r)) return bad(where);
  return {
    line1: str(r, 'line1'),
    line2: nstr(r, 'line2'),
    city: str(r, 'city'),
    region: nstr(r, 'region'),
    postalCode: nstr(r, 'postal_code'),
    countryCode: typeof r.country_code === 'string' && /^[A-Z]{2}$/.test(r.country_code) ? r.country_code : bad(where + '.country_code'),
  };
}

function registrationOf(r: Rec): string | null {
  const label = nstr(r, 'registration_label', 60);
  const no = nstr(r, 'registration_number', 80);
  return label && no ? `${label} ${no}` : no;
}

function sellerOf(r: unknown): Seller | null {
  if (r === null || r === undefined) return null;
  if (!isRec(r)) return bad('seller');
  const hq = r.headquarters;
  return {
    legalName: str(r, 'legal_name'),
    roleLabel: nstr(r, 'role_label', 80),
    registration: registrationOf(r),
    jurisdiction: nstr(r, 'registration_jurisdiction', 80),
    address: addressOf(r.address, 'seller.address'),
    billingEmail: nstr(r, 'billing_email', 254),
    website: nstr(r, 'website', 200),
    taxLabel: nstr(r, 'tax_label', 60),
    taxNumber: nstr(r, 'tax_number', 80),
    taxStatement: nstr(r, 'tax_statement', 600),
    headquarters: hq === null || hq === undefined ? null : isRec(hq)
      ? { legalName: str(hq, 'legal_name'), registration: registrationOf(hq), jurisdiction: nstr(hq, 'registration_jurisdiction', 80), address: addressOf(hq.address, 'seller.headquarters.address') }
      : bad('seller.headquarters'),
  };
}

function itemOf(r: unknown): DocItem {
  if (!isRec(r)) return bad('items');
  const details = r.details === undefined || r.details === null ? [] : Array.isArray(r.details) && r.details.length <= 3 && r.details.every((x) => typeof x === 'string' && x.length <= 300) ? (r.details as string[]) : bad('items.details');
  const q = r.quantity;
  const unit = r.unit === null || r.unit === undefined ? null : oneOf(r, 'unit', ['day', 'month', 'year'] as const);
  return {
    description: str(r, 'description', 300),
    details,
    periodStart: date(r, 'period_start'),
    periodEnd: date(r, 'period_end'),
    quantity: q === null || q === undefined ? null : typeof q === 'number' && Number.isFinite(q) && q >= 0 ? q : bad('items.quantity'),
    unit,
    amount: money(r, 'amount'),
  };
}

function settlementOf(r: unknown): Settlement | null {
  if (r === null || r === undefined) return null;
  if (!isRec(r)) return bad('settlement');
  const fb = r.funded_by;
  const part = (k: string): number | null => nmoney(r, k);
  return {
    method: oneOf(r, 'method', ['wallet', 'card', 'crypto', 'credit', 'refund'] as const),
    direction: r.direction === null || r.direction === undefined ? null : oneOf(r, 'direction', ['debit', 'credit'] as const),
    total: money(r, 'total'),
    paid: part('paid'),
    promo: part('promo'),
    reward: part('reward'),
    general: part('general'),
    rewardRestored: part('reward_restored'),
    rewardDebtReduced: part('reward_debt_reduced'),
    combined: r.combined === null || r.combined === undefined ? false : bool(r, 'combined'),
    settledAt: date(r, 'settled_at'),
    effectiveAt: date(r, 'effective_at'),
    fundedBy: fb === null || fb === undefined ? null : isRec(fb)
      ? { receiptNumber: number(fb, 'receipt_number'), method: oneOf(fb, 'method', ['card', 'crypto'] as const), paidAt: date(fb, 'paid_at') }
      : bad('settlement.funded_by'),
  };
}

function creditOf(r: unknown): Credit {
  if (!isRec(r)) return bad('credits');
  return { id: id(r, 'id'), number: number(r, 'invoice_number'), status: oneOf(r, 'status', DOC_STATUSES), amount: money(r, 'amount'), issueDate: date(r, 'issue_date') };
}

/** GET /wallet/invoices/{id}: the document `want` (the id asked for), or null for any other answer. */
export function parseDocDetail(raw: unknown, want?: string): DocDetail | null {
  return attempt(() => {
    const d = dataOf(raw);
    const s = summaryOf(d);
    if (want !== undefined && s.id !== want) bad('id');
    const buyerState = oneOf(d, 'buyer_state', BUYER_STATES);
    if (!has(d, 'buyer')) bad('buyer');
    const buyer = d.buyer === null ? null : profileOf(d.buyer, 'buyer');
    const bv = d.buyer_profile_version;
    const buyerVersion = bv === null || bv === undefined ? null : typeof bv === 'number' && Number.isSafeInteger(bv) && bv >= 1 ? bv : bad('buyer_profile_version');
    if (d.items !== null && d.items !== undefined && !Array.isArray(d.items)) bad('items');
    if (d.credits !== undefined && !Array.isArray(d.credits)) bad('credits');
    const reason = d.reissue_reason === undefined || d.reissue_reason === null ? null : oneOf(d, 'reissue_reason', REISSUE_REASONS);
    const detail: DocDetail = {
      ...s,
      buyerState,
      buyer,
      buyerVersion,
      seller: sellerOf(d.seller),
      items: Array.isArray(d.items) ? d.items.map(itemOf) : [],
      settlement: settlementOf(d.settlement),
      replaces: refOf(d.replaces, 'replaces'),
      replacedBy: refOf(d.replaced_by, 'replaced_by'),
      original: refOf(d.original_invoice, 'original_invoice'),
      credits: Array.isArray(d.credits) ? d.credits.map(creditOf) : [],
      creditedAmount: nmoney(d, 'credited_amount'),
      remainingAmount: nmoney(d, 'remaining_amount'),
      supersededBy: supersededOf(d.billing_details, s),
      reissueReason: reason,
      belongsTo: belongsToOf(d.service),
    };
    // Contradictions: a present buyer with no details, details on a document that has none or that this credential may not
    // read, the details flag out of step with the state, a successor on a live document, a replacement the reason refuses,
    // a successor or predecessor that names this document itself.
    if (buyerState === 'present' && buyer === null) bad('buyer_state');
    if (buyerState !== 'present' && buyer !== null) bad('buyer');
    if (buyerState === 'present' && !s.hasBuyer) bad('has_buyer_details');
    if (buyerState === 'missing' && s.hasBuyer) bad('has_buyer_details');
    if (detail.replacedBy && s.status !== 'void') bad('replaced_by');
    if (detail.replacedBy?.id === s.id || detail.replaces?.id === s.id) bad('replaced_by');
    if (detail.replaces && s.replacesId !== detail.replaces.id) bad('replaces');
    // An eligible reason may come without the action: a credential that may not replace (any token) reads false.
    if (s.reissueEligible && reason !== 'eligible') bad('reissue_reason');
    return detail;
  });
}

/** What the document is about, for the way there. It is no part of the document's own words, so a kind or an id this Hub
 *  doesn't know leaves the way out and never fails the document. */
function belongsToOf(service: unknown): BelongsTo | null {
  const r = isRec(service) ? service.reference : null;
  if (!isRec(r)) return null;
  const type = BELONGS_TO.find((x) => x === r.type);
  if (!type || typeof r.id !== 'string' || !/^[\w.:-]{1,120}$/.test(r.id)) return null;
  const subject = isRec(service) && isRec(service.subject) ? service.subject.name : null;
  return { type, id: r.id, name: typeof subject === 'string' && subject.trim() !== '' && subject.length <= 200 ? subject : null };
}

/** The surviving document an older void duplicate records (billing_details.superseded_by, a 24-hex id in either case).
 *  Only a void document has one; anything else in that free-form bag is not a link. */
function supersededOf(bd: unknown, s: DocSummary): string | null {
  if (!isRec(bd) || typeof bd.superseded_by !== 'string' || !/^[0-9a-f]{24}$/i.test(bd.superseded_by)) return null;
  const keeper = bd.superseded_by.toLowerCase();
  return s.status === 'void' && keeper !== s.id ? keeper : null;
}

// ── Purchases ─────────────────────────────────────────────────────────────────────────

function purchaseOf(r: unknown): Purchase {
  if (!isRec(r)) return bad('transaction');
  const eligibility = oneOf(r, 'document_eligibility', ['issued', 'missing', 'not_eligible'] as const);
  const document = refOf(r.document, 'document');
  // A purchase is shown with its own amount (a debit's is negative on the wire: the page shows what was paid).
  const p: Purchase = {
    id: id(r, 'id'),
    label: nstr(r, 'product_label', 120),
    amount: Math.abs(money(r, 'amount')),
    currency: currency(r, 'currency'),
    createdAt: date(r, 'created_at'),
    eligibility,
    document,
  };
  if ((eligibility === 'issued') !== (document !== null)) bad('document');
  if (document && document.status === 'void') bad('document.status');
  return p;
}

/** GET /wallet/transactions?document_status=missing (Past purchases): every row must be a purchase still missing its
 *  document; anything else is not this list and the read fails. */
export function parsePurchasePage(raw: unknown, want: Eligibility | null = 'missing'): PurchasePage | null {
  return attempt(() => {
    const d = dataOf(raw);
    if (!Array.isArray(d.transactions)) bad('transactions');
    const rows = (d.transactions as unknown[]).map(purchaseOf);
    if (want && rows.some((p) => p.eligibility !== want)) bad('document_eligibility');
    if (!isRec(d.pagination)) bad('pagination');
    const total = count(d.pagination as Rec, 'total');
    if (rows.length > total) bad('total');
    return { rows, total };
  });
}

/** GET /wallet/transactions/{id}: the purchase `want`, or null. */
export function parsePurchase(raw: unknown, want: string): Purchase | null {
  return attempt(() => {
    const p = purchaseOf(dataOf(raw));
    return p.id === want ? p : bad('id');
  });
}

// ── Change answers ────────────────────────────────────────────────────────────────────

function generatedOf(d: Rec): Generated {
  return { invoiceId: id(d, 'invoice_id'), number: number(d, 'invoice_number'), kind: oneOf(d, 'document_kind', DOC_KINDS), replayed: bool(d, 'replayed') };
}

/** POST /wallet/invoices/generate/{id}: the document made (201) or the one the purchase already had (200), or null. */
export function parseGenerated(raw: unknown): Generated | null {
  return attempt(() => {
    const g = generatedOf(dataOf(raw));
    if (g.kind === 'legacy') bad('document_kind');
    return g;
  });
}

/** POST /wallet/invoices/{id}/reissue: the replacement of `of`, or null for any answer that does not name it. */
export function parseReissued(raw: unknown, of: string): Reissued | null {
  return attempt(() => {
    const d = dataOf(raw);
    const g = generatedOf(d);
    const replacesId = id(d, 'replaces_invoice_id');
    if (replacesId !== of || g.invoiceId === of || g.kind !== 'invoice') bad('replaces_invoice_id');
    return { ...g, replacesId };
  });
}

// ── Proofs of a change whose answer was lost (Check again reads; these judge) ─────────────────

/** What a held billing-details save carries: the revision it was made against and its own change reference. */
export interface SaveIdentity {
  expected: number;
  ref: string;
  clear: boolean;
}
/** What a held generation carries: the purchase. */
export interface GenerateIdentity {
  tx: string;
}
/** What a held replacement carries: the document replaced and the billing details revision it asked for. */
export interface ReissueIdentity {
  id: string;
  version: number;
}

const recOf = (x: unknown): Rec => (isRec(x) ? x : {});

/** A save is proved only by details whose revision moved past the one it was sent against and whose last change is this
 *  save's own reference (cleared when it cleared, filled when it saved). A later change by someone else hides the
 *  reference, so nothing can prove it any more: it stays unknown (the warned Stop tracking ends it). */
export function saveProves(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = recOf(identity);
  if (typeof i.expected !== 'number' || typeof i.ref !== 'string' || typeof i.clear !== 'boolean') return undefined;
  for (const a of answers[0] ?? []) {
    const v = a as ProfileView | null;
    if (v && v.version > i.expected && v.changeRef === i.ref && (i.clear ? v.profile === null : v.profile !== null)) return 'applied';
  }
  return undefined;
}

/** A generation is proved by a fresh read of its own purchase that names a live document. */
export function generateProves(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = recOf(identity);
  if (typeof i.tx !== 'string') return undefined;
  for (const a of answers[0] ?? []) {
    const p = a as Purchase | null;
    if (p && p.id === i.tx && p.eligibility === 'issued' && p.document && p.document.status !== 'void') return 'applied';
  }
  return undefined;
}

/** A replacement is proved by the replaced document read void with a successor, and that successor read naming it as
 *  the one it replaces with the revision asked for. Both reads come from the same read-back. */
export function reissueProves(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = recOf(identity);
  if (typeof i.id !== 'string' || typeof i.version !== 'number') return undefined;  const docs = (answers[0] ?? []).filter((a): a is DocDetail => !!a && typeof (a as DocDetail).id === 'string');
  const pred = docs.find((d) => d.id === i.id);
  if (!pred || pred.status !== 'void' || !pred.replacedBy) return undefined;
  const succ = docs.find((d) => d.id === pred.replacedBy!.id);
  return succ && succ.replaces?.id === i.id && succ.buyerVersion === i.version && succ.status !== 'void' ? 'applied' : undefined;
}

// ── The billing-details form ──────────────────────────────────────────────────────────

/** The form as typed: every field a string ('' for an empty optional one). */
export type Draft = Record<ProfileField, string>;

export const EMPTY_DRAFT: Draft = {
  buyer_type: 'company', legal_name: '', attention: '', address_line1: '', address_line2: '', city: '', region: '', postal_code: '', country_code: '', tax_id: '', invoice_email: '',
};

/** The saved details as a draft (the form's starting point). */
export function draftOf(p: Profile | null): Draft {
  if (!p) return { ...EMPTY_DRAFT };
  const out = { ...EMPTY_DRAFT };
  for (const f of PROFILE_FIELDS) out[f] = (p[f] ?? '') as string;
  return out;
}

/** One line of text as the API stores it: trimmed, inner runs of white space as one space. */
const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();
const TAX_ID = /^[\p{L}\p{N}](?:[\p{L}\p{N} .\-/]*[\p{L}\p{N}])?$/u;
const POSTAL = /^[\p{L}\p{N}](?:[\p{L}\p{N} -]*[\p{L}\p{N}])?$/u;
const EMAIL = /^[^\s@<>()[\],;:"]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
// Control characters, and the two Unicode line separators (built from their codes).
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const SEPARATORS = new RegExp('[' + String.fromCharCode(0x2028, 0x2029) + ']');

/** The officially assigned ISO 3166-1 alpha-2 codes (billing details take every one). */
export const COUNTRY_CODES: readonly string[] = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL ' +
  'BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV ' +
  'CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD ' +
  'GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM ' +
  'IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK ' +
  'LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW ' +
  'MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR ' +
  'PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ' +
  'ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY ' +
  'UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ');
const COUNTRIES: ReadonlySet<string> = new Set(COUNTRY_CODES);

export type FieldProblem = 'required' | 'tooLong' | 'invalid';

/** What the API would refuse, field by field (the API checks again and has the last word). */
export function draftProblems(d: Draft): Partial<Record<ProfileField, FieldProblem>> {
  const out: Partial<Record<ProfileField, FieldProblem>> = {};
  for (const f of PROFILE_FIELDS) {
    const v = clean(d[f]);
    if (!v) {
      if (!OPTIONAL.has(f)) out[f] = 'required';
      continue;
    }
    if (CONTROL.test(d[f]) || SEPARATORS.test(d[f])) out[f] = 'invalid';
    else if (v.length > PROFILE_MAX[f]) out[f] = 'tooLong';
    else if (f === 'buyer_type' && v !== 'individual' && v !== 'company') out[f] = 'invalid';
    else if (f === 'country_code' && !COUNTRIES.has(v)) out[f] = 'invalid';
    else if (f === 'tax_id' && (!TAX_ID.test(v) || v.replace(/[^\p{L}\p{N}]/gu, '').length < 2)) out[f] = 'invalid';
    else if (f === 'postal_code' && !POSTAL.test(v)) out[f] = 'invalid';
    else if (f === 'invoice_email' && !EMAIL.test(v)) out[f] = 'invalid';
  }
  return out;
}

/** The fields whose cleaned value differs from the saved details. */
export function changedFields(saved: Profile | null, d: Draft): ProfileField[] {
  const base = draftOf(saved);
  return PROFILE_FIELDS.filter((f) => clean(d[f]) !== clean(base[f]));
}

/** A revision conflict's comparison: every field where the details saved now differ from the person's draft, with both
 *  values (cleaned; '' for none). */
export function compareDraft(current: Profile | null, d: Draft): { field: ProfileField; saved: string; yours: string }[] {
  const now = draftOf(current);
  return PROFILE_FIELDS.filter((f) => clean(now[f]) !== clean(d[f])).map((f) => ({ field: f, saved: clean(now[f]), yours: clean(d[f]) }));
}

export type ProfileBody ={ expected_version: number; change_ref: string; clear?: true } & Partial<Record<ProfileField, string | null>>;

/** The PATCH body of a save: the revision read, this save's reference, and only what changed (a first save sends every
 *  filled field). An emptied optional field is sent as null (removed); nothing else is sent. Null when there is nothing
 *  to save or the draft has a problem. */
export function saveBody(view: ProfileView, d: Draft, ref: string): ProfileBody | null {
  if (!HEX32.test(ref) || Object.keys(draftProblems(d)).length > 0) return null;
  const fields = view.profile ? changedFields(view.profile, d) : PROFILE_FIELDS.filter((f) => clean(d[f]) !== '');
  if (fields.length === 0) return null;
  const body: ProfileBody = { expected_version: view.version, change_ref: ref };
  for (const f of fields) {
    const v = clean(d[f]);
    body[f] = v === '' ? null : v;
  }
  return body;
}

/** The PATCH body of Clear billing details. */
export function clearBody(view: ProfileView, ref: string): ProfileBody | null {
  if (!HEX32.test(ref) || !view.profile) return null;
  return { expected_version: view.version, change_ref: ref, clear: true };
}

/** A fresh change reference: 32 lowercase hex characters from the platform's random source. */
export function newChangeRef(random: (n: Uint8Array<ArrayBuffer>) => Uint8Array = (n) => globalThis.crypto.getRandomValues(n)): string {
  return Array.from(random(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ── What the view shows ───────────────────────────────────────────────────────────────

/** A tax ID as the summary card shows it: its last four characters, the rest masked. */
export function maskTaxId(tax: string | null): string | null {
  if (!tax) return null;
  const plain = tax.replace(/\s+/g, '');
  return plain.length <= 4 ? '••••' : `••••${plain.slice(-4)}`;
}

/** A document number as ordinary views show it: a number the current rules issue in full; an older number with its
 *  identifying ending masked (its prefix kept, so the kind still reads). */
export function displayNumber(n: string): string {
  if (CURRENT_NUMBER.test(n)) return n;
  if (HEX24.test(n.toLowerCase())) return maskId(n.toLowerCase());
  const cut = n.lastIndexOf('-');
  const head = cut > 0 ? n.slice(0, cut + 1) : '';
  const tail = cut > 0 ? n.slice(cut + 1) : n;
  return tail.length <= 4 ? n : `${head}…${tail.slice(-4)}`;
}

/** Signed USD as a document shows it ("$34.90", "−$5.00"). */
export function docMoney(amount: number, currencyCode = 'USD'): string {
  if (!Number.isFinite(amount)) return '—';
  const c = Math.round(Math.abs(amount) * 100);
  const f = c % 100;
  const whole = String((c - f) / 100).replace(/\B(?=(\d{3})+$)/g, ',');
  const sign = amount < 0 && c > 0 ? '−' : '';
  const sym = currencyCode === 'USD' ? '$' : `${currencyCode} `;
  return `${sign}${sym}${whole}.${f < 10 ? '0' : ''}${f}`;
}

/** A document's total (what it charged, received or credited), as the PDFs show it: never with a minus sign, whatever
 *  sign the stored total carries. A credit note's "Total credited" and a credit advice are positive. */
export function docTotal(amount: number, currencyCode = 'USD'): string {
  return docMoney(Math.abs(amount), currencyCode);
}

/** One line of a document, as the PDFs show it: only a credit note's lines (the amount returned) are negative; a credit
 *  advice's never are; any other document's line keeps the sign it was issued with. */
export function docLine(kind: DocKind, amount: number, currencyCode = 'USD'): string {
  if (kind === 'credit_note') return docMoney(-Math.abs(amount), currencyCode);
  if (kind === 'credit_advice') return docMoney(Math.abs(amount), currencyCode);
  return docMoney(amount, currencyCode);
}

export type SettlePart = 'wallet' | 'promo' | 'reward' | 'rewardDebt';

/** How a document was settled, as its PDF says it. A sale settled in full: the amount paid is its total, and the balances
 *  it came from when more than the wallet balance paid. A credit (a credit note or advice): no payment, the day it was
 *  credited and what went back where; a credit note with no recorded split names only the total refunded. Any other
 *  document (a receipt): the amount received. A part is listed only when above zero; a part not recorded is never zero. */
export interface SettleView {
  credit: boolean;
  /** Debit only: the amount paid (null: not recorded as settled). */
  amountPaid: number | null;
  /** Debit: settled at; credit: effective at, else the issue date. */
  at: string | null;
  /** Debit: paid from (empty when the wallet balance alone paid); credit: returned to. */
  parts: { part: SettlePart; amount: number }[];
  /** A credit note with no recorded split: the total refunded to the account. */
  refunded: number | null;
}

export function settleView(d: Pick<DocDetail, 'kind' | 'issueDate' | 'settlement'>): SettleView | null {
  const s = d.settlement;
  if (!s) return null;
  const pos = (v: number | null): v is number => v !== null && v > 0;
  const balances = (): { part: SettlePart; amount: number }[] => {
    const out: { part: SettlePart; amount: number }[] = [];
    if (s.combined) {
      if (pos(s.general)) out.push({ part: 'wallet', amount: s.general });
    } else {
      if (pos(s.paid)) out.push({ part: 'wallet', amount: s.paid });
      if (pos(s.promo)) out.push({ part: 'promo', amount: s.promo });
    }
    return out;
  };
  if (s.direction === 'credit' || d.kind === 'credit_note' || d.kind === 'credit_advice') {
    const parts = d.kind === 'credit_note' ? balances() : [];
    if (d.kind === 'credit_note' && pos(s.rewardRestored)) parts.push({ part: 'reward', amount: s.rewardRestored });
    if (d.kind === 'credit_note' && pos(s.rewardDebtReduced)) parts.push({ part: 'rewardDebt', amount: s.rewardDebtReduced });
    return { credit: true, amountPaid: null, at: s.effectiveAt ?? d.issueDate, parts, refunded: d.kind === 'credit_note' && parts.length === 0 ? Math.abs(s.total) : null };
  }
  if (d.kind === 'invoice') {
    if (!s.settledAt) return { credit: false, amountPaid: null, at: null, parts: [], refunded: null };
    const parts = balances();
    if (pos(s.reward)) parts.push({ part: 'reward', amount: s.reward });
    const walletOnly = parts.length === 0 || (parts.length === 1 && parts[0]!.part === 'wallet');
    return { credit: false, amountPaid: Math.abs(s.total), at: s.settledAt, parts: walletOnly ? [] : parts, refunded: null };
  }
  return { credit: false, amountPaid: Math.abs(s.paid ?? s.total), at: s.settledAt, parts: [], refunded: null };
}

/** The file a PDF is saved as: the server's own name when it gave a safe one, else Hoody-<kind>-<number>.pdf. */
export function pdfName(serverName: string | null, kind: DocKind, number: string): string {
  if (serverName && /^Hoody-[A-Za-z_-]{1,30}-[A-Za-z0-9-]{3,50}\.pdf$/.test(serverName)) return serverName;
  const word = kind === 'wallet_receipt' ? 'receipt' : kind === 'credit_note' ? 'credit-note' : kind === 'credit_advice' ? 'credit-advice' : 'invoice';
  return `Hoody-${word}-${number.replace(/[^A-Za-z0-9-]/g, '')}.pdf`;
}

/** Only a real PDF is saved as one: the media type and the file's own signature (a JSON error is never saved as a PDF). */
export function isPdf(type: string, bytes: Uint8Array): boolean {
  return type === 'application/pdf' && bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
}

/** The kind filter's URL value → the list's `document_kind` query (none for any other value). */
export function kindQuery(v: string | undefined): DocKind | undefined {
  return v && (DOC_KINDS as readonly string[]).includes(v) ? (v as DocKind) : undefined;
}

/** The status filter's URL value → the list's `filter` JSON (none for any other value). Status filters run on the server. */
export const STATUS_FILTERS = ['paid', 'issued', 'void', 'sent', 'draft'] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

/** The sorts the list offers (a column id → the API's sort_by). */
const SORTS: Readonly<Record<string, string>> = { number: 'invoice_number', issued: 'issue_date', amount: 'amount', kind: 'document_kind', status: 'status' };

/** The most rows one read asks for: the API's own maximum, for the documents and for Past purchases. */
export const LIST_MAX = 100;

/** The list query for one view state: page, limit, sort, number search, kind and status, as the API takes them. The search
 *  text is only ever sent in the request; it never reaches the URL. */
export function listQuery(o: { q: string; page: number; pageSize: number; sort?: string; kind?: string; status?: string }): Record<string, string> {
  const out: Record<string, string> = { page: String(Math.max(1, Math.floor(o.page) || 1)), limit: String(Math.min(o.pageSize, LIST_MAX)) };
  const desc = o.sort?.startsWith('-') ?? true;
  const col = o.sort ? o.sort.replace(/^-/, '') : 'issued';
  out.sort_by = SORTS[col] ?? 'issue_date';
  out.sort_order = o.sort ? (desc ? 'desc' : 'asc') : 'desc';
  const kind = kindQuery(o.kind);
  if (kind) out.document_kind = kind;
  const filter: Record<string, unknown> = {};
  const q = o.q.trim().toUpperCase().replace(/[%_]/g, '');
  if (q) filter.invoice_number = { like: q.slice(0, 60) };
  if (o.status && (STATUS_FILTERS as readonly string[]).includes(o.status)) filter.status = o.status;
  if (Object.keys(filter).length) out.filter = JSON.stringify(filter);
  return out;
}

/** Which recovery a document's detail offers, in the order the drawer checks. */
export type DocState = 'replaced' | 'superseded' | 'void' | 'redacted' | 'missingBuyer' | 'legacyUnknown' | 'ok';
export function docState(d: DocDetail): DocState {
  if (d.status === 'void') return d.replacedBy ? 'replaced' : d.supersededBy ? 'superseded' : 'void';
  if (d.buyerState === 'redacted') return 'redacted';
  if (d.buyerState === 'missing') return 'missingBuyer';
  if (d.buyerState === 'legacy_unknown') return 'legacyUnknown';
  return 'ok';
}

/** Whether a document's PDF can be asked for: a live document only (a replaced one answers with its successor). */
export const canDownload = (d: Pick<DocSummary, 'status'>): boolean => d.status !== 'void';
