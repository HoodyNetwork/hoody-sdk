// The payments under the Wallet's line: when the money leaves, and the one hover a rental's next payment has.
import { describe, expect, it } from 'vitest';
import { type DomainRow, parseDomains } from './domains.pure';
import type { ServerRow } from './inventory';
import { entries, missingOf, statement } from './parts/Statement.pure';

const now = Date.parse('2026-12-29T10:00:00Z');
const rental = (o: object = {}) => ({
  id: 'r1', kind: 'metal', host: 'Swift Otter', chip: { k: 'servers.chipActive' }, priceCents: 1500, paidThrough: '2027-01-16T09:00:00Z',
  renew: { on: true, needsConfirm: false, nextAt: '2027-01-15T09:00:00Z', termDays: 30 }, ...o,
}) as unknown as ServerRow;

describe('a rental that renews by itself', () => {
  it('stands on the day the money leaves, a day before its paid time ends, every time', () => {
    const { dues } = statement([rental()], 5000, now);
    expect(dues.map((d) => [new Date(d.at).toISOString().slice(0, 10), d.after])).toEqual([['2027-01-15', 3500], ['2027-02-14', 2000]]);
    expect(dues.map((d) => d.renews)).toEqual([Date.parse('2027-01-16T09:00:00Z'), Date.parse('2027-02-15T09:00:00Z')]);
  });
  it('names no second day when both are the same moment', () => {
    expect(statement([rental({ paidThrough: '2027-01-15T09:00:00Z' })], 5000, now).dues[0]!.renews).toBeNull();
  });
  it('keeps its day while the wallet is asked again after a first try that failed', () => {
    const { dues } = statement([rental({ renew: { on: true, needsConfirm: false, nextAt: '2026-12-29T09:00:00Z', termDays: 30 }, paidThrough: '2026-12-30T09:00:00Z' })], 500, now);
    expect(dues[0]).toMatchObject({ at: Date.parse('2026-12-30T09:00:00Z'), renews: null, after: -1000 });
  });
  it('only ends while it does not renew', () => {
    const { dues } = statement([rental({ renew: null })], 5000, now);
    expect(dues).toMatchObject([{ kind: 'ends', at: Date.parse('2027-01-16T09:00:00Z'), cents: null, renews: null }]);
  });
});

it('says the first payment the wallet cannot make, and what is missing for all of them', () => {
  const st = statement([rental()], 2000, now);
  expect(st.short?.key).toBe('r1-1');
  expect(st.missing).toBe(1000);
});

describe('several servers on one day', () => {
  const day = (d: { at: number }) => new Date(d.at).toISOString().slice(0, 10);
  const held = (n: number, o: object = {}) => Array.from({ length: n }, (_, i) => ({
    id: `s${i + 1}`, kind: 'plan', host: `Staging ${i + 1}`, pay: 'pay', deleteAt: '2027-01-04T00:00:00Z', priceCents: 2500, ...o,
  }) as unknown as ServerRow);
  const seen = (rows: ServerRow[], wallet: number) => entries(statement(rows, wallet, now), day).map((e) => [day(e), e.kind, e.dues.length, e.cents, e.after, e.bad]);

  it('are one entry with their sum, and each of them is still in it', () => {
    const [one, ...others] = entries(statement(held(8), 30_000, now), day);
    // Their auto-renew is off, so a month after the payment they end, together too.
    expect(others).toMatchObject([{ kind: 'ends', cents: null, after: 10_000 }]);
    expect(others[0]!.dues).toHaveLength(8);
    expect(one).toMatchObject({ cents: 20_000, after: 10_000, bad: false });
    expect(one!.dues.map((d) => d.row.host)).toEqual(Array.from({ length: 8 }, (_, i) => `Staging ${i + 1}`));
  });

  it('the first the wallet cannot pay stands alone, never inside a sum that is covered', () => {
    expect(seen(held(8), 6_000)).toEqual([
      ['2027-01-04', 'pay', 2, 5_000, 1_000, false],
      ['2027-01-04', 'pay', 1, 2_500, -1_500, true],
      ['2027-01-04', 'pay', 5, 12_500, -14_000, true],
      ['2027-01-29', 'ends', 8, null, -14_000, false],
    ]);
  });

  it('another day and another kind of charge stay apart, and so does one whose price is not known', () => {
    const ends = rental({ id: 'r2', renew: null, paidThrough: '2027-01-04T09:00:00Z' });
    const rows = [...held(2), ...held(1, { id: 'later', deleteAt: '2027-01-05T00:00:00Z' }), ends, ...held(1, { id: 'unknown', priceCents: null })];
    expect(seen(rows, 30_000)).toEqual([
      ['2027-01-04', 'pay', 2, 5_000, 25_000, false],
      ['2027-01-04', 'pay', 1, null, 25_000, false],
      ['2027-01-04', 'ends', 1, null, 25_000, false],
      ['2027-01-05', 'pay', 1, 2_500, 22_500, false],
      ['2027-01-29', 'ends', 4, null, 22_500, false],
    ]);
  });
});

it('promises nothing about the whole time while a server or a list could not be read', () => {
  expect(statement([], 5000, now).unsure).toBe(false);
  expect(statement([], 5000, now, true).unsure).toBe(true);
  expect(statement([{ id: 'x', kind: 'unpriced', host: 'Swift Otter' } as unknown as ServerRow], 5000, now)).toMatchObject({ dues: [], unsure: true });
});

describe('no sum is too small', () => {
  const plan = (o: object = {}) => ({
    id: 'p1', kind: 'plan', host: 'Calm Falcon', chip: { k: 'subs.chipActive' }, pay: null, renewable: true, renewOn: true, stopSoon: false,
    paidThrough: '2027-01-19T09:00:00Z', priceCents: 1000, price: { k: 'buy.perMonthShort' }, priceTag: null, termMonths: 1, nextTermMonths: null, ...o,
  }) as unknown as ServerRow;
  const held = (o: object = {}) => plan({ id: 'h1', host: 'Bright Lynx', chip: { k: 'subs.chipOnHold' }, pay: 'pay', renewable: false,
    paidThrough: '2026-12-26T09:00:00Z', deleteAt: '2027-01-02T09:00:00Z', ...o });
  const seen = (rows: ServerRow[], wallet = 0) => statement(rows, wallet, now).dues.map((d) => [new Date(d.at).toISOString().slice(0, 10), d.row.host, d.cents]);
  const metal = rental({ priceCents: 3900 }), ending = rental({ id: 'r2', host: 'Tokyo Workshop', renew: null, paidThrough: '2027-01-22T09:00:00Z' });

  it('several servers: one on hold, two that renew twice, one that ends', () => {
    const rows = [held(), metal, plan(), ending];
    expect(seen(rows)).toEqual([
      ['2027-01-02', 'Bright Lynx', 1000], ['2027-01-15', 'Swift Otter', 3900], ['2027-01-19', 'Calm Falcon', 1000], ['2027-01-22', 'Tokyo Workshop', null],
      ['2027-01-29', 'Bright Lynx', 1000], ['2027-02-14', 'Swift Otter', 3900], ['2027-02-19', 'Calm Falcon', 1000],
    ]);
    expect(statement(rows, 4250, now).missing).toBe(7550);
  });
  it('an unpaid plan without auto-renew is paid once and ends a month later', () => {
    expect(seen([held({ renewOn: false })])).toEqual([['2027-01-02', 'Bright Lynx', 1000], ['2027-01-29', 'Bright Lynx', null]]);
    expect(statement([held({ renewOn: false }), metal, plan()], 4250, now).missing).toBe(6550);
  });
  it('a longer term counts once, and every month from the renewal that makes it monthly', () => {
    expect(seen([plan({ termMonths: 12, priceCents: 10_000 })])).toHaveLength(1);
    expect(seen([plan({ termMonths: 12, priceTag: 'monthlyNext' })])).toHaveLength(2);
    expect(seen([plan({ termMonths: 12, nextTermMonths: 1, priceTag: 'switching' })])).toHaveLength(2);
    expect(seen([plan({ termMonths: 1, nextTermMonths: 3, priceTag: 'switching' })])).toHaveLength(1);
  });
  it('a paid plan that is starting again renews too; with a longer term its price is not known', () => {
    const back = { renewable: false, pay: 'retry', chip: { k: 'subs.chipResumeFailed' } };
    expect(seen([plan(back)])).toHaveLength(2);
    expect(statement([plan({ ...back, termMonths: 12 })], 5000, now)).toMatchObject({ dues: [{ cents: null }], unsure: true });
    expect(seen([plan({ renewable: false, chip: { k: 'subs.chipEnded' } })])).toEqual([]);
  });
  it('a plan just paid, not read again yet: its next end is not known, so nothing is promised about the whole time', () => {
    const paid = plan({ renewable: false, pay: null, chip: { k: 'subs.chipResuming' }, paidThrough: '2026-12-28T09:00:00Z' });
    expect(statement([paid, metal], 50_000, now)).toMatchObject({ unsure: true });
    expect(statement([{ ...paid, renewOn: false } as ServerRow, metal], 50_000, now).unsure).toBe(false);
  });
  it('what a server still needs counts the payments before it', () => {
    const rows = [held(), metal, plan(), plan({ id: 'off', renewOn: false, paidThrough: '2027-01-20T09:00:00Z' })];
    expect([...missingOf(rows, 4250, now)]).toEqual([['r1', 650], ['p1', 1650], ['off', 2650]]);
    expect([...missingOf(rows, 100_000, now).values()]).toEqual([0, 0, 0]);
    expect(missingOf(rows, null, now).size).toBe(0);
  });
  it('several at the same moment: any may be paid first, so each names what all of them need', () => {
    const three = ['a', 'b', 'c'].map((id) => plan({ id }));
    expect([...missingOf(three.slice(0, 2), 1000, now)]).toEqual([['a', 1000], ['b', 1000]]);
    expect([...missingOf(three, 1000, now)]).toEqual([['a', 2000], ['b', 2000], ['c', 2000]]);
    expect(statement(three.slice(0, 2), 1000, now).missing).toBe(3000);
  });
  it('and one the wallet cannot pay at all takes nothing from the one it can', () => {
    expect([...missingOf([plan(), plan({ id: 'big', priceCents: 10_000 })], 5000, now)]).toEqual([['p1', 0], ['big', 6000]]);
  });
  it('a rental the wallet is asked for again and again, and a plan due before its last try: either may be paid first', () => {
    const again = rental({ priceCents: 6000, paidThrough: '2026-12-30T06:00:00Z', renew: { on: true, needsConfirm: false, nextAt: '2026-12-29T06:00:00Z', termDays: 90 } });
    expect([...missingOf([again, plan({ paidThrough: '2026-12-29T20:00:00Z' })], 5000, now)]).toEqual([['r1', 2000], ['p1', 2000]]);
  });
  it('the amount is still enough when it lets a larger one of the same moment be paid first', () => {
    const three = [plan({ id: 'a', priceCents: 3000 }), plan({ id: 'b', priceCents: 3000 }), plan({ id: 'big', priceCents: 6000 })];
    expect(missingOf(three, 5000, now).get('a')).toBe(7000);
    expect(missingOf(three, 5000, now).get('b')).toBe(7000);
  });
  it('a domain due at the same moment may be paid first too', () => {
    const again = rental({ priceCents: 6000, paidThrough: '2026-12-30T06:00:00Z', renew: { on: true, needsConfirm: false, nextAt: '2026-12-29T06:00:00Z', termDays: 90 } });
    const domain = { kind: 'domain', id: 'd1', host: 'ada.dev', renewOn: true, renewsAt: '2026-12-28T09:00:00Z', priceCents: 1700, expiresAt: '2027-01-30T09:00:00Z', leadDays: 35, covered: true } as DomainRow;
    expect(missingOf([again], 5000, now, { domains: [domain], creditCents: 0 }).get('r1')).toBe(2700);
    // Not covered today, but payable with the $10 the rental alone would need: 60 - 55 leaves too little for the rental.
    expect(missingOf([again], 5000, now, { domains: [{ ...domain, priceCents: 5500, covered: false }], creditCents: 0 }).get('r1')).toBe(6500);
  });
  it.each([['now by the clock of the API, 3 seconds ahead', '2026-12-29T10:00:03Z'], ['in 5 hours, while the server is still asked for', '2026-12-29T15:00:00Z']])('a domain due %s may be paid first', (_when, renewsAt) => {
    const domain = { kind: 'domain', id: 'd1', host: 'ada.dev', renewOn: true, renewsAt, priceCents: 1700, expiresAt: '2027-01-30T09:00:00Z', leadDays: 35, covered: true } as DomainRow;
    const beside = { domains: [domain], creditCents: 0 };
    const again = rental({ priceCents: 6000, paidThrough: '2026-12-30T06:00:00Z', renew: { on: true, needsConfirm: false, nextAt: '2026-12-29T06:00:00Z', termDays: 90 } });
    expect(missingOf([again], 5000, now, beside).get('r1')).toBe(2700);
    const unpaid = plan({ priceCents: 6000, stopSoon: true, stopAt: '2026-12-30T03:00:00Z', paidThrough: '2026-12-29T03:00:00Z' });
    expect(missingOf([unpaid], 5000, now, beside).get('p1')).toBe(2700);
    expect(missingOf([{ ...unpaid, renewOn: false } as ServerRow], 5000, now, beside).get('p1')).toBe(2700);
  });
  it.each([true, false])('a server due within minutes: a domain due now by a clock 2 minutes ahead may be paid first (automatic renewal %s)', (renewOn) => {
    const domain = { kind: 'domain', id: 'd1', host: 'ada.dev', renewOn: true, renewsAt: '2026-12-29T10:02:00Z', priceCents: 1700, expiresAt: '2027-01-30T09:00:00Z', leadDays: 35, covered: true } as DomainRow;
    for (const paidThrough of ['2026-12-29T10:01:00Z', '2026-12-29T10:05:00Z'])
      expect(missingOf([plan({ priceCents: 6000, renewOn, paidThrough })], 5000, now, { domains: [domain], creditCents: 0 }).get('p1'), paidThrough).toBe(2700);
  });
  it('a domain due after the last try changes nothing', () => {
    const domain = { kind: 'domain', id: 'd1', host: 'ada.dev', renewOn: true, renewsAt: '2026-12-31T09:00:00Z', priceCents: 1700, expiresAt: '2027-01-30T09:00:00Z', leadDays: 35, covered: true } as DomainRow;
    const again = rental({ priceCents: 6000, paidThrough: '2026-12-30T06:00:00Z', renew: { on: true, needsConfirm: false, nextAt: '2026-12-29T06:00:00Z', termDays: 90 } });
    expect(missingOf([again], 5000, now, { domains: [domain], creditCents: 0 }).get('r1')).toBe(1000);
  });
  it('two rentals asked for again and again: either may be paid first, whichever ends first', () => {
    const again = (id: string, paidThrough: string) => rental({ id, priceCents: 6000, paidThrough, renew: { on: true, needsConfirm: false, nextAt: '2026-12-29T03:00:00Z', termDays: 90 } });
    const two = [again('late', '2026-12-30T06:00:00Z'), again('soon', '2026-12-29T15:00:00Z')];
    expect([...missingOf(two, 5000, now)]).toEqual([['late', 7000], ['soon', 7000]]);
  });
  it('what stands between two of the same moment counts too', () => {
    const again = (id: string) => rental({ id, priceCents: 1000, paidThrough: '2026-12-30T06:00:00Z', renew: { on: true, needsConfirm: false, nextAt: '2026-12-29T03:00:00Z', termDays: 90 } });
    const unpaid = held({ id: 'hand', deleteAt: null, renewOn: false });
    expect(missingOf([again('a'), unpaid, again('b')], 1000, now).get('b')).toBe(2000);
  });
  it('a plan without auto-renew needs what a rental that is asked for again and again leaves', () => {
    const again = rental({ priceCents: 6000, paidThrough: '2026-12-30T06:00:00Z', renew: { on: true, needsConfirm: false, nextAt: '2026-12-29T06:00:00Z', termDays: 90 } });
    expect(missingOf([again, plan({ renewOn: false, paidThrough: '2026-12-29T20:00:00Z' })], 5000, now).get('p1')).toBe(2000);
  });
  it('one that was not renewed says when it stops, and what it needs', () => {
    const row = plan({ renewOn: false, stopSoon: true, stopAt: '2026-12-30T03:00:00Z', paidThrough: '2026-12-29T03:00:00Z' });
    const st = statement([row], 600, now);
    expect(st.dues).toMatchObject([{ kind: 'stops', at: Date.parse('2026-12-30T03:00:00Z'), cents: null }]);
    expect(st.unsure).toBe(false);
    expect(missingOf([row], 600, now).get('p1')).toBe(400);
  });
});

describe('domains', () => {
  const domain = (over: Partial<DomainRow> = {}): DomainRow =>
    ({ kind: 'domain', id: 'd1', host: 'ada.dev', renewOn: true, renewsAt: '2027-01-12T09:00:00Z', priceCents: 1699, expiresAt: '2027-02-16T09:00:00Z', leadDays: 35, covered: true, ...over });
  const metal = rental({ priceCents: 3900 });
  const all = (domains: DomainRow[], wallet: number, creditCents = 0) => statement([metal], wallet, now, false, { domains, creditCents });

  it('a renewal counts once, before what falls due later', () => {
    const st = all([domain()], 4250);
    expect(st.dues.map((d) => [d.row.host, d.cents, d.after, d.bad])).toEqual([['ada.dev', 1699, 2551, false], ['Swift Otter', 3900, -1349, true], ['Swift Otter', 3900, -5249, true]]);
    expect(st.missing).toBe(5249);
    expect(missingOf([metal], 4250, now, { domains: [domain()], creditCents: 0 }).get(metal.id)).toBe(1349);
  });
  it('without auto-renew nothing is counted and its end is shown; one past its end is over', () => {
    const off = domain({ renewOn: false, renewsAt: null, expiresAt: '2027-01-18T09:00:00Z' });
    expect(all([off], 50_000).dues[1]).toMatchObject({ kind: 'ends', cents: null, at: Date.parse('2027-01-18T09:00:00Z') });
    expect(all([{ ...off, expiresAt: '2026-12-01T09:00:00Z' }], 50_000).dues).toHaveLength(2);
  });
  it('a price or a day that is not known is never $0: nothing is promised', () => {
    expect(all([domain({ priceCents: null })], 50_000)).toMatchObject({ unsure: true, dues: [{ cents: null }, {}, {}] });
    expect(all([domain({ renewsAt: null })], 50_000)).toMatchObject({ unsure: true });
    expect(all([domain({ renewsAt: null, expiresAt: '2028-02-16T09:00:00Z' })], 50_000).unsure).toBe(false);
  });
  it('referral credit pays servers, a domain only when the API says so', () => {
    expect(all([domain({ covered: false })], 2000, 1000).short?.row.host).toBe('ada.dev');
    expect(all([domain()], 2000, 1000).dues[0]).toMatchObject({ after: 301, bad: false });
    // The server takes the credit first, so the wallet's own money is left for the domain.
    const late = statement([rental({ priceCents: 1000 })], 3000, now, false, { domains: [domain({ renewsAt: '2027-02-01T09:00:00Z' })], creditCents: 1000 });
    expect(late.dues.map((d) => d.after)).toEqual([2000, 301, -699]);
  });
  it('domains and servers of one day are never one entry', () => {
    const at = '2027-01-15T09:00:00Z';
    expect(entries(all([domain({ renewsAt: at }), domain({ id: 'd2', renewsAt: at })], 50_000), (d) => new Date(d.at).toISOString().slice(0, 10)).map((e) => [e.dues[0]!.row.kind, e.dues.length]).sort()).toEqual([['domain', 2], ['metal', 1], ['metal', 1]]);
  });
  it('the answer: only what still asks something of the wallet; another shape is a failed read', () => {
    const item = (over: object, renewal: object = {}) => ({ id: 'a', name: 'ada.dev', status: 'active', expires_at: '2027-02-16T09:00:00Z', renewal: { will_renew: true, renews_at: '2027-01-12T09:00:00Z', charge_cents: 1699, renew_lead_days: 35, wallet_coverage: 'covers_term', ...renewal }, ...over });
    expect(parseDomains({ items: [item({}), item({ status: 'transferred_out' }), item({}, { renewing: true })], next_cursor: null })).toEqual({ rows: [domain({ id: 'domain-a' })], more: false });
    expect(parseDomains({ items: [item({}, { charge_cents: '16.99' })] })?.rows[0]!.priceCents).toBeNull();
    expect(parseDomains({ items: [{ name: 'ada.dev' }] })).toBeNull();
    expect(parseDomains([])).toBeNull();
  });
});
