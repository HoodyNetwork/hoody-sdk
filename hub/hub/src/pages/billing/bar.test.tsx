// What the bar, the bell and Home learn of money (bar.ts): each matter alone, both together, and what a failed read leaves.
import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { RawSub } from './types';

type Read = { data?: unknown; isError: boolean };
const reads = vi.hoisted(() => ({ subs: {} as Read, balance: {} as Read, pays: null as boolean | null }));
vi.mock('./data', () => ({ useSubs: () => reads.subs, useBalance: () => reads.balance, useUsage: () => ({ data: undefined, isError: false }), usePaysForServer: () => reads.pays }));
import { useBarMoney } from './bar';
import { links } from './links';

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const plan = (id: string, over: Partial<RawSub>, chargeCents = 1200): RawSub => ({
  id: id.repeat(24), state: 'active', auto_renew: true, paid_through: at(3), active_operation_id: null, delete_at: null, hold_stop_at: null,
  terms: { termMonths: 1, nextTermMonths: null, renewal: { termMonths: 1, billedMonths: 1, freeMonths: 0, discountPercent: 0, listCents: chargeCents, chargeCents, savingsCents: 0, effectiveCentsPerMonth: chargeCents, fallsBackToMonthly: false }, planTerms: [] }, ...over,
}) as RawSub;
const stopping = plan('a', { auto_renew: false, paid_through: at(-0.25), hold_stop_at: at(0.75) });
const renewing = plan('b', {}, 2900);
const held = plan('c', { state: 'held', delete_at: at(6), auto_renew: false });

const have = (subs: RawSub[], usd: string) => {
  reads.subs = { data: { subs, partial: null }, isError: false };
  reads.balance = { data: { general: usd, referral: '0.00' }, isError: false };
};
const money = () => renderHook(() => useBarMoney(undefined)).result.current;

beforeEach(() => have([], '0.00'));

it('nothing is due, and that is known', () => {
  expect(money()).toEqual({ known: true, reading: false, wallet: '$0.00' });
});

it.each([[null, undefined], [true, true], [false, false]])('says who pays for a server, and nothing while that is not known (%s)', (known, said) => {
  reads.pays = known;
  expect(money().pays).toBe(said);
  reads.pays = null;
});

it('says what the wallet holds, and nothing while that is not known', () => {
  have([], '42.50');
  expect(money().wallet).toBe('$42.50');
  reads.balance = { isError: false };
  expect(money()).not.toHaveProperty('wallet');
});

it('only a stop: about the renewal, and it leads to the servers', () => {
  have([stopping], '50.00');
  const { due } = money();
  expect(due).toMatchObject({ about: 'renew', href: links.subscriptions });
  expect(due!.also).toBeUndefined();
});

it('a stop the wallet does not cover leads to Add funds', () => {
  have([stopping], '5.00');
  expect(money().due).toMatchObject({ about: 'renew', href: links.funds(links.subscriptions) });
});

it('only a shortage: about the payment', () => {
  have([renewing], '5.00');
  const { due } = money();
  expect(due).toMatchObject({ about: 'payment', text: expect.stringContaining('$29.00') });
  expect(due!.also).toBeUndefined();
});

it('both: the stop first, the missing money with it', () => {
  have([renewing, stopping], '15.00');
  const { due } = money();
  expect(due!.about).toBe('renew');
  expect(due!.also).toMatchObject({ about: 'payment', text: expect.stringContaining('$29.00') });
});

it('an unpaid server on hold stands first, and the one that stops is still said', () => {
  have([stopping, held], '50.00');
  const { due } = money();
  expect(due!.about).toBe('payment');
  expect(due!.also!.about).toBe('renew');
});

it('a server on hold is said with the day it is deleted, several with their number and the first day', () => {
  const day = (n: number) => `${new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(at(n)))} UTC`;
  have([held], '50.00');
  expect(money().due!.text).toContain(`Deleted after ${day(6)} if not paid.`);
  have([held, plan('d', { state: 'held', delete_at: at(2), auto_renew: false })], '50.00');
  expect(money().due!.text).toBe(`2 servers are on hold. The first is deleted after ${day(2)} if not paid.`);
});

it.each(['subs', 'balance'] as const)('the read of the %s fails after a known value: what was due stays, and it is no longer known', (which) => {
  have([renewing, stopping], '15.00');
  const before = money();
  reads[which] = { ...reads[which], isError: true };
  expect(money()).toEqual({ ...before, known: false, reading: false });
});

it('the first read is still out: reading', () => {
  reads.subs = { isError: false };
  expect(money()).toEqual({ known: false, reading: true, wallet: '$0.00' });
});

it('the reads fail from the start: not known, no longer reading, and nothing is claimed', () => {
  reads.subs = { isError: true };
  reads.balance = { isError: true };
  expect(money()).toEqual({ known: false, reading: false });
});
