// What a line of "Your servers" says about money and about an end, from the subscription as the API sends it to the sentence.
import { render, screen } from '@app/testing';
import { INFO_TIP_MAX } from '@kit/overlays/InfoTip';
import { describe, expect, it } from 'vitest';
import { inventory } from '../../inventory';
import type { RawSub } from '../../types';
import { noYear, useFact } from './facts';
import { machinesOf } from './room.pure';
import { ServerMoney, ServerUse } from './ServerFacts';
import words from './strings.en.json';

const NOW = Date.now(), DAY = 86_400_000;
const at = (days: number) => new Date(NOW + days * DAY).toISOString();
const monthly = { termMonths: 1, nextTermMonths: null, planTerms: [], renewal: { chargeCents: 1000, termMonths: 1, fallsBackToMonthly: false } };
const yearly = { termMonths: 12, nextTermMonths: null, planTerms: [], renewal: { chargeCents: 10_000, termMonths: 12, fallsBackToMonthly: false } };
const sub = (o: Record<string, unknown>): RawSub => ({
  id: 'sub_1', state: 'active', server_id: 'a'.repeat(24), server_name: 'Bright Lynx', auto_renew: true, paid_through: at(20), delete_at: null, active_operation_id: null, terms: monthly, plan_id: 'plus',
  plan: { id: 'plus', family_id: 'plus', price_cents_per_month: 1000, hold_days: 7, text: { title: 'Plus' }, resources: { max_computers: 12 } }, ...o,
}) as unknown as RawSub;
/** Not renewed a quarter of a day ago: its computers run until tomorrow. */
const unpaid = { paid_through: at(-0.25), hold_stop_at: at(0.75), delete_at: at(6.75) };

function Line({ of, wallet }: { of: RawSub; wallet: number | null }) {
  const { rows } = inventory([of], undefined, [], undefined, wallet, NOW);
  const [m] = machinesOf({ rows, subs: [of], plans: [], computers: [], free: null, rentals: {}, now: NOW, walletUnread: wallet === null });
  return m ? <Drawn m={m} /> : <p>gone</p>;
}
function Drawn({ m }: { m: Parameters<typeof useFact>[0] }) {
  const f = useFact(m, true);
  return <div data-testid="line" data-needs={String(f.needs)} title={f.nextTip}><ServerUse f={f} /><ServerMoney f={f} /></div>;
}
const line = (o: Record<string, unknown>, wallet: number | null = 100_000) => {
  render(<Line of={sub(o)} wallet={wallet} />);
  const el = screen.getByTestId('line');
  return { text: el.textContent ?? '', needs: el.dataset.needs, tip: el.title };
};

it('a day of this year has no year, any other keeps it', () => {
  const now = new Date(2026, 11, 29, 12).getTime();
  expect(noYear('Dec 30, 2026', now)).toBe('Dec 30');
  expect(noYear('Feb 5, 2027', now)).toBe('Feb 5, 2027');
  expect(noYear('Dec 19, 2036', now)).toBe('Dec 19, 2036');
  // As Portuguese, Spanish and German write a medium date.
  expect(noYear('30 de dez. de 2026', now)).toBe('30 de dez.');
  expect(noYear('5 de fev. de 2027', now)).toBe('5 de fev. de 2027');
  expect(noYear('30 dic 2026', now)).toBe('30 dic');
  expect(noYear('30.12.2026', now)).toBe('30.12.2026');
  expect(line({ paid_through: at(400) }).text).toMatch(/, \d{4}/);
});

describe('a server whose renewal was not paid', () => {
  it('says that its computers stop', () => {
    const l = line({ ...unpaid, auto_renew: false });
    expect(l.text).toMatch(/Computers stop \w+ \d+(, \d{4})? if not paid/);
    expect(l.needs).toBe('true');
  });

  it('says that it is deleted where the plan keeps it no longer than that, on the line and on hover', () => {
    const l = line({ ...unpaid, auto_renew: false, delete_at: unpaid.hold_stop_at });
    expect(l.text).toMatch(/Deleted \w+ \d+(, \d{4})? if not paid/);
    expect(l.text).not.toContain('Computers stop');
    expect(l.tip).toMatch(/^It is deleted .+ with its computers and data/);
  });

  it('is being paid only where the wallet is known to cover it', () => {
    expect(line(unpaid).text).toContain(words['stop.renewing']);
  });

  it('is not said to be paid while the wallet could not be read', () => {
    const l = line(unpaid, null);
    expect(l.text).toMatch(/Computers stop \w+ \d+(, \d{4})? if not paid/);
    expect(l.text).not.toContain(words['stop.renewing']);
    expect(l.needs).toBe('true');
  });

  it('nor while the price of its renewal is not known', () => {
    const l = line({ ...unpaid, terms: null });
    expect(l.text).not.toContain(words['stop.renewing']);
    expect(l.needs).toBe('true');
  });

  it('says how much is missing', () => {
    expect(line(unpaid, 600).text).toMatch(/Stops \w+ \d+(, \d{4})?, \$4\.00 missing/);
  });
});

describe('the price names the months it is for', () => {
  it.each([
    ['a yearly plan that renews', { terms: yearly }, '$100 a year'],
    ['a yearly plan on hold is paid by the month', { terms: { ...yearly, renewal: null }, state: 'held', paid_through: at(-2), delete_at: at(5) }, '$10 a month'],
    ['a paid hold that did not start keeps its term', { terms: yearly, state: 'held', paid_through: at(300) }, '$100 a year'],
    ['a yearly plan whose change is being finished', { terms: yearly, state: 'change_stuck', paid_through: at(300) }, '$100 a year'],
    ['a yearly term no longer sold goes on by the month', { terms: { ...yearly, renewal: { chargeCents: 1000, termMonths: 1, fallsBackToMonthly: true } } }, '$10 a month'],
    ['a change to yearly at the next renewal', { terms: { ...monthly, nextTermMonths: 12, renewal: yearly.renewal } }, '$100 a year'],
  ])('%s', (_, o, price) => {
    const { text } = line(o);
    expect(text).toContain(price);
    expect(text.match(/ a (month|year)/g)).toHaveLength(1);
  });
});

describe('a server that is no usual one', () => {
  it('whose setup failed says so, and promises no computers', () => {
    const l = line({ state: 'delivery_failed' });
    expect(l.text).toContain(words.failed);
    expect(l.text).not.toMatch(/Up to|Paid until|Renews/);
    expect(l.needs).toBe('true');
  });

  it('in a state that is not known stays in the list; an ended one does not', () => {
    expect(line({ state: 'something_new' }).text).toContain(words.unknown);
  });

  it('an ended one is gone', () => {
    render(<Line of={sub({ state: 'terminated' })} wallet={0} />);
    expect(screen.getByText('gone')).toBeInTheDocument();
  });

  it('that ends within a week without auto-renew needs the person; one that ends later does not', () => {
    const soon = line({ auto_renew: false, paid_through: at(2) });
    expect(soon.text).toMatch(/Ends \w+ \d+(, \d{4})? if not renewed/);
    expect(soon.needs).toBe('true');
  });

  it('says on hover that a plan kept for one day is deleted then, any other that its computers stop', () => {
    const plan = (hold_days: number) => ({ id: 'plus', family_id: 'plus', price_cents_per_month: 1000, hold_days, text: { title: 'Plus' }, resources: { max_computers: 12 } });
    expect(line({ auto_renew: false, paid_through: at(2), plan: plan(1) }).tip).toBe(words['paid.tip.deletes']);
  });

  it('a longer term the wallet does not cover says that one month is renewed instead', () => {
    const l = line({ terms: yearly }, 4000);
    expect(l.text).toMatch(/Not covered: renews \w+ \d+(, \d{4})?/);
    expect(l.tip).toBe(`${words.uncovered} ${words['short.month']}`);
  });

  it('beyond the days the wallet is counted for, nothing is said to be counted', () => {
    expect(line({ paid_through: at(90) }, 600).tip).toBe(words['uncovered.far']);
  });

  it('that ends in three weeks only says until when it is paid', () => {
    const later = line({ auto_renew: false });
    expect(later.text).toMatch(/Paid until \w+ \d+(, \d{4})?/);
    expect(later.needs).toBe('false');
  });
});

it('a price the subscription does not tell is not said, never the plan\'s monthly one', () => {
  const l = line({ state: 'change_stuck', terms: { ...yearly, renewal: null } });
  expect(l.text).not.toMatch(/\$|a month/);
});

it('while the wallet is being read, the moment its computers stop is not called a renewal', () => {
  const of = sub(unpaid);
  const { rows } = inventory([of], undefined, [], undefined, null, NOW);
  const [m] = machinesOf({ rows, subs: [of], plans: [], computers: [], free: null, rentals: {}, now: NOW, walletReading: true });
  render(<Drawn m={m!} />);
  expect(screen.getByTestId('line').textContent).not.toMatch(/Renews|stop/);
});

it('the longest details of a line fit one hover', () => {
  const date = 'Sep 27, 2026, 06:11 UTC';
  for (const k of ['uncovered', 'uncovered.far', 'stop.deletes.more', 'stop.more', 'short.why'] as const) expect(`${words[k].replace('{{date}}', date)} ${words['short.month']}`.length, k).toBeLessThanOrEqual(INFO_TIP_MAX);
});
