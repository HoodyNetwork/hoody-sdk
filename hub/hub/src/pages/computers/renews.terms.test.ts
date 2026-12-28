// Vitest: the Servers view's Renews words and Server detail's Next renewal fact for a paid server on a billing term. The subscription rows go through the
// page's own parse (commerceRules.parseSubTerms, as data.ts's select does), from rows shaped as the API sends them.
import { commerceRules } from '@core';
import { describe, expect, it } from 'vitest';
import { nextRenewalFact, renewsLine, scheduledTerm, subView, unpaidSince } from './logic';

type Rule = readonly [number, number?, number?];
const view = (price: number, [m, free = 0, off = 0]: Rule) => {
  const subtotal = price * (m - free);
  const charge = off > 0 ? Math.floor((subtotal * (100 - off)) / 100) : subtotal;
  return { term_months: m, billed_months: m - free, free_months: free, discount_percent: off, list_cents: price * m, charge_cents: charge, savings_cents: price * m - charge, effective_cents_per_month: Math.floor(charge / m) };
};
const RULES: Rule[] = [[1], [3, 0, 5], [12, 2]];
const sub = (term: number, next: number | null, renewal: unknown, auto_renew = true) => ({
  auto_renew,
  terms: commerceRules.parseSubTerms({
    billing_term_months: term,
    next_billing_term_months: next,
    renewal,
    plan: { price_cents_per_month: 1500, billing_terms: RULES.map((r) => view(1500, r)) },
  }),
});
const renewal = (rule: Rule, fallback = false) => ({ ...view(1500, rule), falls_back_to_monthly: fallback });

describe('renewsLine', () => {
  it('a yearly server renews every 12 months with the renewal charge', () => {
    expect(renewsLine(sub(12, null, renewal([12, 2])), 'Jan 25')).toEqual({ k: 'sub.renewsPrice', v: { count: 12, date: 'Jan 25', price: '$150.00' } });
  });
  it('a monthly server says monthly through the count, never a slotted term name', () => {
    expect(renewsLine(sub(1, null, renewal([1])), 'Jan 25')).toEqual({ k: 'sub.renewsPrice', v: { count: 1, date: 'Jan 25', price: '$15.00' } });
  });
  it('a scheduled switch names the term it switches to and what that renewal charges', () => {
    expect(renewsLine(sub(1, 12, renewal([12, 2])), 'Jan 25')).toEqual({ k: 'sub.renewsSwitch', v: { count: 12, date: 'Jan 25', price: '$150.00' } });
  });
  it('a term no longer sold renews monthly, said as such', () => {
    expect(renewsLine(sub(12, null, renewal([1], true)), 'Jan 25')).toEqual({ k: 'sub.renewsFallback', v: { date: 'Jan 25', price: '$15.00' } });
  });
  it('auto-renew off: it ends, whatever the term', () => {
    expect(renewsLine(sub(12, null, renewal([12, 2]), false), 'Jan 25')).toEqual({ k: 'sub.stops', v: { date: 'Jan 25' } });
  });
  it('a renewal it cannot read, or no term read at all, keeps the plain date and names no price', () => {
    expect(renewsLine(sub(12, null, { bogus: true }), 'Jan 25')).toEqual({ k: 'sub.renews', v: { date: 'Jan 25' } });
    expect(renewsLine({ auto_renew: true, terms: null }, 'Jan 25')).toEqual({ k: 'sub.renews', v: { date: 'Jan 25' } });
    expect(renewsLine({ auto_renew: true }, 'Jan 25')).toEqual({ k: 'sub.renews', v: { date: 'Jan 25' } });
  });
});

describe('scheduledTerm (Server detail\'s "Scheduled change" fact)', () => {
  it('a switch to yearly that will happen is said', () => {
    expect(scheduledTerm(sub(1, 12, renewal([12, 2])))).toBe(12);
  });
  it('nothing scheduled, auto-renew off, or a scheduled term no longer sold (renews monthly): not said', () => {
    expect(scheduledTerm(sub(12, null, renewal([12, 2])))).toBeNull();
    expect(scheduledTerm(sub(1, 12, renewal([12, 2]), false))).toBeNull();
    expect(scheduledTerm(sub(1, 12, renewal([1], true)))).toBeNull();
    expect(scheduledTerm({ auto_renew: true, terms: null })).toBeNull();
  });
  it('a row that owes a payment (past_due, or held unpaid): not said, Pay now clears the schedule; a paid hold keeps it', () => {
    const switching = sub(1, 12, renewal([12, 2]));
    expect(scheduledTerm({ ...switching, state: 'past_due', delete_at: null })).toBeNull();
    expect(scheduledTerm({ ...switching, state: 'held', delete_at: '2027-02-01T00:00:00.000Z' })).toBeNull();
    expect(scheduledTerm({ ...switching, state: 'held', delete_at: null })).toBe(12);
    expect(scheduledTerm({ ...switching, state: 'active', delete_at: null })).toBe(12);
  });
});

// A row that owes a payment (past_due, or held while unpaid: delete_at set) renews nothing: its paid_through date is
// already past, and it comes back only through Pay now, which bills one month at list from the day it is paid. The words
// say since when it is unpaid (as Billing does) with the plan's monthly price, never the yearly renewal. A paid hold
// (delete_at null: a free recovery) keeps its term's renewal.
const yearly = (state: string, delete_at: string | null | undefined, price: number | null = 1500) => ({
  ...sub(12, null, renewal([12, 2])),
  state,
  delete_at,
  plan: price === null ? { title: 'Small' } : { title: 'Small', price_cents_per_month: price },
});
const HELD_UNTIL = '2027-02-01T00:00:00.000Z';

describe('an owing row says since when it is unpaid, with the monthly price Pay now charges', () => {
  it('unpaid hold: Servers view says "Unpaid since" with the plan\'s monthly price; Server detail shows that fact, not Next renewal', () => {
    expect(renewsLine(yearly('held', HELD_UNTIL), 'Oct 20')).toEqual({ k: 'sub.unpaidSincePrice', v: { date: 'Oct 20', price: '$15.00' } });
    expect(unpaidSince(yearly('held', HELD_UNTIL), 'Oct 20')).toEqual({ date: 'Oct 20', price: '$15.00' });
    expect(nextRenewalFact(yearly('held', HELD_UNTIL), 'Oct 20')).toBeNull();
  });
  it('overdue: the same, whatever auto-renew says', () => {
    expect(renewsLine(yearly('past_due', undefined), 'Oct 20')).toEqual({ k: 'sub.unpaidSincePrice', v: { date: 'Oct 20', price: '$15.00' } });
    expect(unpaidSince(yearly('past_due', undefined), 'Oct 20')).toEqual({ date: 'Oct 20', price: '$15.00' });
    expect(nextRenewalFact(yearly('past_due', undefined), 'Oct 20')).toBeNull();
    expect(renewsLine({ ...yearly('past_due', null), auto_renew: false }, 'Oct 20')).toEqual({ k: 'sub.unpaidSincePrice', v: { date: 'Oct 20', price: '$15.00' } });
  });
  it('an owing row whose plan price is not in the answer, or whose term is not read: "Unpaid since" and no price', () => {
    expect(renewsLine(yearly('past_due', undefined, null), 'Oct 20')).toEqual({ k: 'sub.unpaidSince', v: { date: 'Oct 20' } });
    expect(unpaidSince(yearly('held', HELD_UNTIL, null), 'Oct 20')).toEqual({ date: 'Oct 20', price: null });
    expect(renewsLine({ auto_renew: true, terms: null, state: 'past_due' }, 'Oct 20')).toEqual({ k: 'sub.unpaidSince', v: { date: 'Oct 20' } });
  });
  it('paid hold (a free recovery that keeps its term): the yearly renewal stays, nothing unpaid', () => {
    expect(renewsLine(yearly('held', null), 'Jan 25')).toEqual({ k: 'sub.renewsPrice', v: { count: 12, date: 'Jan 25', price: '$150.00' } });
    expect(nextRenewalFact(yearly('held', null), 'Jan 25')).toEqual({ k: 'sub.fact.nextRenewalValue', v: { date: 'Jan 25', price: '$150.00' } });
    expect(unpaidSince(yearly('held', null), 'Jan 25')).toBeNull();
  });
  it('active (control): the yearly renewal stays, nothing unpaid', () => {
    expect(renewsLine(yearly('active', null), 'Jan 25')).toEqual({ k: 'sub.renewsPrice', v: { count: 12, date: 'Jan 25', price: '$150.00' } });
    expect(nextRenewalFact(yearly('active', null), 'Jan 25')).toEqual({ k: 'sub.fact.nextRenewalValue', v: { date: 'Jan 25', price: '$150.00' } });
    expect(unpaidSince(yearly('active', null), 'Jan 25')).toBeNull();
  });
  it('not renewed, its computers still running: the exact time they stop and what to do, no Pay now, no next renewal', () => {
    const at = '2027-01-26T18:20:00.000Z';
    const soon = { ...yearly('active', '2027-02-24T18:20:00.000Z'), hold_stop_at: at };
    // The same words as Billing and the mail: UTC, and the zone said.
    const v = { date: 'Jan 26, 2027, 18:20 UTC' };
    expect(renewsLine(soon, 'Jan 25')).toEqual({ k: 'sub.stopSoon', v });
    expect(renewsLine({ ...soon, auto_renew: false }, 'Jan 25')).toEqual({ k: 'sub.stopSoonOff', v });
    // A plan kept for one day: it is deleted at that moment, and the words say so.
    expect(renewsLine({ ...soon, delete_at: at }, 'Jan 25')).toEqual({ k: 'sub.stopSoonDelete', v });
    expect(nextRenewalFact(soon, 'Jan 25')).toBeNull();
    expect(subView(soon)).toEqual({ key: 'stPastDue', tone: 'warn', pay: false });
    expect(scheduledTerm({ ...sub(1, 12, renewal([12, 2])), state: 'active', hold_stop_at: at })).toBeNull();
    // Stopping, held, or a time that does not read: the words of that state.
    expect(subView({ ...soon, state: 'past_due', active_operation_id: 'o' }).key).toBe('stStopping');
    expect(subView({ ...soon, hold_stop_at: null }).key).toBe('stActive');
    expect(subView({ ...soon, hold_stop_at: 'soon' }).key).toBe('stActive');
  });
  it('Server detail: a fall back to monthly says so; auto-renew off or no renewal read gives the Renews words instead', () => {
    expect(nextRenewalFact({ ...sub(12, null, renewal([1], true)), state: 'active' }, 'Jan 25')).toEqual({ k: 'sub.fact.nextRenewalFallback', v: { date: 'Jan 25', price: '$15.00' } });
    expect(nextRenewalFact({ ...yearly('active', null), auto_renew: false }, 'Jan 25')).toBeNull();
    expect(nextRenewalFact({ auto_renew: true, terms: null, state: 'active' }, 'Jan 25')).toBeNull();
  });
});
