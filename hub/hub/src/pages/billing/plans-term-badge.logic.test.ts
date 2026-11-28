// Vitest: the Plans redesign's pure helpers. The term choice's badges come from the plans' own billing_terms only
// (termBadge); a row of cards says its prices to one precision (rowKeepsCents, priceShort); a card's billed line names
// the term it shows, and a plan that lacks the picked term says so (cardTermNote); an upgrade keeps the server's
// term, which the page names (upgradeTermOf); the Upgrade choice counts the paid servers that still hold a plan.
import { describe, expect, it } from 'vitest';
import strings from './strings.en.json';
import { withPlanTerms, withSubTerms } from './data';
import { cardTerm, cardTermNote, paidServers, planCard, priceShort, rowKeepsCents, termBadge, termSentence, upgradeTermOf } from './logic';
import type { RawPlan, RawSub, Word } from './types';

type Rule = readonly [number, number?, number?];
const view = (price: number, [m, free = 0, off = 0]: Rule) => {
  const subtotal = price * (m - free);
  const charge = off > 0 ? Math.floor((subtotal * (100 - off)) / 100) : subtotal;
  return { term_months: m, billed_months: m - free, free_months: free, discount_percent: off, list_cents: price * m, charge_cents: charge, savings_cents: price * m - charge, effective_cents_per_month: Math.floor(charge / m) };
};
const card = (id: string, price: number, rules: readonly Rule[]) =>
  planCard(
    withPlanTerms({ id, family_id: `fam-${id}`, price_cents_per_month: price, hold_days: 7, sort_order: 1, text: { title: id, type_label: 'Shared server', description: '' }, resources: { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, max_computers: 3 }, billing_terms: rules.map((r) => view(price, r)) }) as RawPlan,
  );

const en = strings as Record<string, string>;
function say(w: Word | null): string | null {
  if (!w) return null;
  const v = (w.v ?? {}) as Record<string, unknown>;
  const key = typeof v.count === 'number' && en[`${w.k}_other`] !== undefined ? `${w.k}_${v.count === 1 ? 'one' : 'other'}` : w.k;
  const text = en[key];
  if (text === undefined) throw new Error(`no English for ${key}`);
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
}

describe('termBadge: a term choice\'s badge from the plans\' own offers', () => {
  it('no badge on the shortest term, nor with one term on sale', () => {
    const cards = [card('a', 1200, [[1], [12, 2]])];
    expect(termBadge(cards, 1)).toBeNull();
    expect(termBadge([card('m', 1200, [[1]])], 1)).toBeNull();
  });
  it('the exact offer when every plan sells the term with the same offer', () => {
    const cards = [card('a', 1200, [[1], [12, 2]]), card('b', 2900, [[1], [12, 2]])];
    expect(say(termBadge(cards, 12))).toBe('2 months free');
  });
  it('"Up to N months free" when some plans save months (or different amounts)', () => {
    const cards = [card('a', 1200, [[1], [12, 2]]), card('b', 2900, [[1], [12, 1]]), card('c', 5900, [[1]])];
    expect(say(termBadge(cards, 12))).toBe('Up to 2 months free');
  });
  it('"Up to N% off" when the savers all take a percentage', () => {
    const cards = [card('a', 1200, [[1], [3, 0, 5]]), card('b', 2900, [[1], [3, 0, 10]]), card('c', 5900, [[1]])];
    expect(say(termBadge(cards, 3))).toBe('Up to 10% off');
  });
  it('none when the plans mix kinds of offer (the help line says it then), or when the term saves nothing', () => {
    expect(termBadge([card('a', 1200, [[1], [12, 2]]), card('b', 2900, [[1], [12, 0, 15]])], 12)).toBeNull();
    expect(termBadge([card('a', 1200, [[1], [12]]), card('b', 2900, [[1], [12]])], 12)).toBeNull();
  });
  it('the page\'s fixture catalogue: Quarterly "5% off" (Medium alone sells it), Yearly "2 months free" is "Up to" (Large lacks it)', () => {
    const cards = [card('small', 1200, [[1], [12, 2]]), card('medium', 2900, [[1], [3, 0, 5], [12, 2]]), card('large', 5900, [[1]])];
    expect(say(termBadge(cards, 3))).toBe('Up to 5% off');
    expect(say(termBadge(cards, 12))).toBe('Up to 2 months free');
  });
});

describe('one precision for a row of prices', () => {
  it('cents on every card when one amount has them; whole dollars otherwise', () => {
    expect(rowKeepsCents([1200, 2900, 5900])).toBe(false);
    expect(rowKeepsCents([1000, 2416, null])).toBe(true);
    expect(priceShort(1000)).toBe('$10');
    expect(priceShort(1000, true)).toBe('$10.00');
    expect(priceShort(2416)).toBe('$24.16');
  });
});

describe('a card\'s billed line', () => {
  const small = card('small', 1200, [[1], [12, 2]]);
  const large = card('large', 5900, [[1]]);
  it('the term shown, in its own name: "$120.00 billed yearly"', () => {
    expect(say(cardTermNote(cardTerm(small, 12)!, 12))).toBe('$120.00 billed yearly');
  });
  it('a plan selling other terms but not the one picked says it lacks it', () => {
    expect(say(cardTermNote(cardTerm(small, 3)!, 3))).toBe('No quarterly billing — paid monthly');
    const odd = card('odd', 1200, [[1], [12, 2]]);
    expect(say(cardTermNote(cardTerm(odd, 6)!, 6))).toBe('No 6-month billing — paid monthly');
  });
  it('a plan selling one term says only that', () => {
    expect(say(cardTermNote(cardTerm(large, 12)!, 12))).toBe(say({ k: 'term.only', v: { count: 1 } }));
  });
});

describe('termSentence: a whole key per standard term', () => {
  it('a named key for Quarterly and Yearly, the count key otherwise', () => {
    const named = { 3: 'term.billedQuarterly', 12: 'term.billedYearly' } as const;
    expect(termSentence('term.billed', 12, named, { total: '$1' }).k).toBe('term.billedYearly');
    expect(termSentence('term.billed', 6, named, { total: '$1' })).toEqual({ k: 'term.billed', v: { count: 6, total: '$1' } });
  });
});

const sub = (o: Partial<RawSub>, term?: number): RawSub =>
  withSubTerms({
    id: 'a1b2c3d4e5f60718293a4b01',
    state: 'active',
    server_id: 's',
    server_name: 'n12',
    plan_id: 'small',
    plan: { title: 'Small', price_cents_per_month: 1200, billing_terms: [view(1200, [1]), view(1200, [12, 2])] },
    paid_through: '2027-01-25T00:00:00.000Z',
    auto_renew: true,
    active_operation_id: null,
    ...(term ? { billing_term_months: term, renewal: { ...view(1200, term === 12 ? [12, 2] : [1]), falls_back_to_monthly: false } } : {}),
    ...o,
  } as RawSub);

describe('upgradeTermOf', () => {
  it('the server\'s own term in months; null for a term that does not read', () => {
    expect(upgradeTermOf(sub({}, 12))).toBe(12);
    expect(upgradeTermOf(sub({}, 1))).toBe(1);
    expect(upgradeTermOf(null)).toBeNull();
  });
});

describe('paidServers', () => {
  it('servers that still hold a plan count, ended or wiped ones do not', () => {
    const list = [sub({ id: 'a'.repeat(24) }), sub({ id: 'b'.repeat(24), state: 'held' }), sub({ id: 'c'.repeat(24), state: 'terminated' }), sub({ id: 'd'.repeat(24), state: 'host_wiped' })];
    expect(paidServers(list).map((x) => x.id[0])).toEqual(['a', 'b']);
    expect(paidServers(null)).toEqual([]);
  });
});
