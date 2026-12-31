// Wallet > Money in and out: the rules without DOM or network. Every answer passes one strict parser; a row it cannot
// read fails the read, so a figure is never guessed.
//
// The ledger stores amounts without a direction, except corrections, which carry their sign (hoody-api
// wallet-funding.service.ts, affiliate-commission.service.ts). The kind gives it: money added, credit and refunds come in,
// a payment for something goes out. Money moved to AI credits is stored as a credit, but it leaves the wallet: every
// purchase the API recognises (product_label) goes out, whatever its kind.

export const KINDS = ['payment', 'debit', 'refund', 'credit', 'adjustment'] as const;
export type Kind = (typeof KINDS)[number];
export const STATES = ['pending', 'completed', 'failed', 'cancelled'] as const;
export type State = (typeof STATES)[number];

/** Which balance it moved: the wallet, Referral credit (spent on servers first), or AI credits, which are apart. */
export type Pot = 'wallet' | 'referral' | 'ai';

export interface Movement {
  id: string;
  kind: Kind;
  state: State;
  /** Cents, above zero in, below zero out. */
  cents: number;
  /** How it was added, for money the person paid in. */
  by: 'card' | 'crypto' | null;
  /** What the API says it was for, whole. */
  about: string | null;
  /** What a recognised purchase bought, in the API's few words. */
  bought: string | null;
  at: string | null;
  pot: Pot;
  /** The part of a payment that Referral credit covered, in cents. */
  referral: number;
  document: { id: string; number: string } | null;
}

export interface MovementPage { rows: Movement[]; total: number }

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => !!x && typeof x === 'object' && !Array.isArray(x);
const HEX24 = /^[0-9a-f]{24}$/;

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : null);
const cents = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d{1,2})?$/.test(v) ? Number(v) : NaN;
  return Number.isFinite(n) && Math.abs(n) < 1e12 && Math.abs(Math.round(n * 100) - n * 100) < 1e-6 ? Math.round(n * 100) : null;
};

/** The two ways to add funds, by the API's own fixed words. */
const BY: Readonly<Record<string, 'card' | 'crypto'>> = {
  'Account credit purchase (card)': 'card',
  'Account credit purchase (crypto)': 'crypto',
};

function movementOf(r: unknown): Movement | null {
  if (!isRec(r) || typeof r.id !== 'string' || !HEX24.test(r.id)) return null;
  const kind = KINDS.find((k) => k === r.transaction_type), state = STATES.find((k) => k === r.status), amount = cents(r.amount);
  if (!kind || !state || amount === null || (r.currency !== undefined && r.currency !== null && r.currency !== 'USD')) return null;
  const at = r.created_at === null || r.created_at === undefined ? null : typeof r.created_at === 'string' && Number.isFinite(Date.parse(r.created_at)) ? r.created_at : undefined;
  if (at === undefined) return null;
  const parts = Array.isArray(r.details) ? r.details.filter(isRec) : [];
  const of = (type: string) => parts.filter((d) => d.credit_type === type).reduce((sum, d) => sum + Math.abs(cents(d.amount) ?? 0), 0);
  const bought = text(r.product_label), about = text(r.reason);
  const out = kind === 'debit' || bought !== null;
  const only = (type: string) => parts.length > 0 && parts.every((d) => d.credit_type === type || d.credit_type === 'fee');
  const doc = isRec(r.document) && typeof r.document.id === 'string' && HEX24.test(r.document.id) && typeof r.document.invoice_number === 'string'
    ? { id: r.document.id, number: r.document.invoice_number } : null;
  return {
    id: r.id, kind, state,
    cents: kind === 'adjustment' ? amount : out ? -Math.abs(amount) : Math.abs(amount),
    by: kind === 'payment' && about ? (BY[about] ?? null) : null,
    about, bought, at,
    pot: !bought && only('ai') ? 'ai' : only('reward') ? 'referral' : 'wallet',
    referral: out ? of('reward') : 0,
    document: doc,
  };
}

/** GET /wallet/transactions, or null for an answer that is not this list. */
export function parseMovements(raw: unknown): MovementPage | null {
  const d = isRec(raw) ? raw.data : null;
  if (!isRec(d) || !Array.isArray(d.transactions) || !isRec(d.pagination)) return null;
  const total = d.pagination.total;
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) return null;
  const rows = d.transactions.map(movementOf);
  return rows.some((x) => x === null) ? null : { rows: rows as Movement[], total };
}

const SORTS: Readonly<Record<string, string>> = { date: 'created_at', amount: 'amount' };
export const LIMIT = 100;

/** What the list asks the API for. */
export function movementsQuery(o: { q: string; page: number; pageSize: number; sort?: string | undefined; kind?: string | undefined; state?: string | undefined }): Record<string, string> {
  const by = o.sort?.replace(/^-/, '') ?? 'date';
  const filter: Record<string, unknown> = {};
  // % and _ are wildcards there; the person means the letters.
  const words = o.q.trim().replace(/[%_]/g, '').slice(0, 80);
  if (words) filter.reason = { like: words };
  if (KINDS.some((k) => k === o.kind)) filter.transaction_type = o.kind;
  if (STATES.some((k) => k === o.state)) filter.status = o.state;
  return {
    page: String(Math.max(1, Math.floor(o.page) || 1)), limit: String(Math.min(o.pageSize, LIMIT)),
    sort_by: SORTS[by] ?? 'created_at', sort_order: o.sort && !o.sort.startsWith('-') ? 'asc' : 'desc',
    ...(Object.keys(filter).length ? { filter: JSON.stringify(filter) } : {}),
  };
}

/** The month of a day on the API's calendar (UTC), "2026-12". */
export const monthKey = (at: string | null): string | undefined => (at ? new Date(at).toISOString().slice(0, 7) : undefined);

export interface Month { id: string; in: number; out: number }

/** In and out of each month that is whole among the newest rows, newest first. The oldest month read may go on beyond
 *  them, so it counts only when nothing is left to read. Referral credit is part of what a server cost; AI credits, and
 *  what never went through, move nothing here. */
export function monthsIn(page: MovementPage, now: number): Month[] {
  const by = new Map<string, Month>();
  for (const r of page.rows) {
    const id = monthKey(r.at);
    if (!id) continue;
    const m = by.get(id) ?? { id, in: 0, out: 0 };
    by.set(id, m);
    if (r.state !== 'completed' || r.pot === 'ai') continue;
    if (r.cents > 0) m.in += r.cents; else m.out -= r.cents;
  }
  const seen = [...by.keys()].sort().reverse();
  const last = page.rows.length >= page.total ? null : seen.at(-1);
  const out: Month[] = [];
  const first = new Date(now), oldest = seen.at(-1);
  if (!oldest) return [];
  for (let i = 0; i < 240; i++) {
    const id = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    if (id < oldest || id === last) break;
    out.push(by.get(id) ?? { id, in: 0, out: 0 });
  }
  return out;
}
