import { describe, expect, it } from 'vitest';
import { monthsIn, movementsQuery, parseMovements } from './logic.pure';

const hex = (n: number) => n.toString(16).padStart(24, '0');
const row = (n: number, o: Record<string, unknown> = {}) => ({ id: hex(n), transaction_type: 'debit', status: 'completed', amount: 25, currency: 'USD', reason: 'Plan renewal', created_at: '2026-12-09T08:00:00.000Z', details: [], product_label: null, document: null, ...o });
const page = (rows: unknown[], total = rows.length) => parseMovements({ data: { transactions: rows, pagination: { total } } });
const one = (o: Record<string, unknown>) => page([row(1, o)])!.rows[0]!;

describe('parseMovements', () => {
  it('gives each kind its direction; a correction keeps its own sign', () => {
    expect(one({}).cents).toBe(-2500);
    expect(one({ transaction_type: 'payment' }).cents).toBe(2500);
    expect(one({ transaction_type: 'refund' }).cents).toBe(2500);
    expect(one({ transaction_type: 'credit' }).cents).toBe(2500);
    expect(one({ transaction_type: 'adjustment', amount: -4 }).cents).toBe(-400);
  });
  it('counts money moved to AI credits as going out, though it is stored as a credit', () => {
    const m = one({ transaction_type: 'credit', amount: 20, product_label: 'AI balance', details: [{ credit_type: 'ai', amount: 19 }, { credit_type: 'fee', amount: 1 }] });
    expect(m).toMatchObject({ cents: -2000, pot: 'wallet' });
  });
  it('tells Referral credit and AI credits apart from the wallet', () => {
    expect(one({ transaction_type: 'credit', details: [{ credit_type: 'reward', amount: 25 }] }).pot).toBe('referral');
    expect(one({ transaction_type: 'credit', details: [{ credit_type: 'ai', amount: 25 }] }).pot).toBe('ai');
    expect(one({ details: [{ credit_type: 'general', amount: 20 }, { credit_type: 'reward', amount: 5 }] })).toMatchObject({ pot: 'wallet', referral: 500 });
  });
  it('refuses a list with a row it cannot read', () => {
    expect(page([row(1), row(2, { amount: 'x' })])).toBeNull();
    expect(page([row(1, { transaction_type: 'gift' })])).toBeNull();
    expect(page([row(1, { currency: 'EUR' })])).toBeNull();
    expect(parseMovements({ data: {} })).toBeNull();
  });
});

describe('monthsIn', () => {
  const now = Date.parse('2026-12-29T10:00:00Z');
  it('adds up what went through, and leaves out AI credits', () => {
    const p = page([row(1), row(2, { transaction_type: 'payment', amount: 50 }), row(3, { transaction_type: 'payment', status: 'failed', amount: 80 }), row(4, { transaction_type: 'credit', amount: 5, details: [{ credit_type: 'ai', amount: 5 }] })])!;
    expect(monthsIn(p, now)).toEqual([{ id: '2026-12', in: 5000, out: 2500 }]);
  });
  it('leaves out the oldest month while more is left to read, and shows a month without movements as zero', () => {
    const rows = [row(1), row(2, { created_at: '2026-10-02T08:00:00.000Z' })];
    expect(monthsIn(page(rows)!, now).map((m) => m.id)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(monthsIn(page(rows)!, now)[1]).toEqual({ id: '2026-11', in: 0, out: 0 });
    expect(monthsIn(page(rows, 40)!, now).map((m) => m.id)).toEqual(['2026-12', '2026-11']);
    expect(monthsIn(page([row(1)], 200)!, now)).toEqual([]);
  });
});

describe('movementsQuery', () => {
  it('asks for the newest first, and only for what the API knows', () => {
    expect(movementsQuery({ q: '', page: 1, pageSize: 20 })).toEqual({ page: '1', limit: '20', sort_by: 'created_at', sort_order: 'desc' });
    expect(JSON.parse(movementsQuery({ q: ' 50%_off ', page: 1, pageSize: 20, kind: 'refund', state: 'x' }).filter!)).toEqual({ reason: { like: '50off' }, transaction_type: 'refund' });
    expect(movementsQuery({ q: '', page: 2, pageSize: 20, sort: 'amount' })).toMatchObject({ page: '2', sort_by: 'amount', sort_order: 'asc' });
  });
});
