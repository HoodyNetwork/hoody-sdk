// Vitest: the low rule of the header balance (logic.ts lowBalance) and the quick-amount test of the Add funds form
// (isPresetAmount). The API has no "low" flag: the rule reads the subscriptions and the wallet as they were read, and
// says nothing from what was not read.
import { describe, expect, it } from 'vitest';
import { stopName, stopsOff } from './stops.pure';
import { LOW_AHEAD_MS, isPresetAmount, lowBalance } from './logic';

/** Seven days, written out: the test does not take the rule's own constant as its expectation. */
const WEEK_MS = 604_800_000;
import type { RawSub } from './types';

const NOW = Date.UTC(2026, 10, 28, 12);
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(NOW + days * DAY).toISOString();
const renewal = (chargeCents: number) => ({ termMonths: 1, billedMonths: 1, freeMonths: 0, discountPercent: 0, listCents: chargeCents, chargeCents, savingsCents: 0, effectiveCentsPerMonth: chargeCents, fallsBackToMonthly: false });
const sub = (over: Partial<RawSub>, chargeCents: number | null = 1200): RawSub =>
  ({
    id: 'a'.repeat(24),
    state: 'active',
    auto_renew: true,
    paid_through: at(3),
    active_operation_id: null,
    terms: chargeCents === null ? null : { termMonths: 1, nextTermMonths: null, renewal: renewal(chargeCents), planTerms: [] },
    ...over,
  }) as RawSub;

describe('lowBalance', () => {
  it('a wallet that pays for nothing is never low, even at zero', () => {
    expect(lowBalance([], 0, NOW)).toBeNull();
    expect(lowBalance(null, 0, NOW)).toBeNull();
    expect(lowBalance(undefined, 4250, NOW)).toBeNull();
  });

  it('a renewal inside the week that the wallet does not cover: low, with that charge and that date', () => {
    const s = sub({});
    expect(lowBalance([s], 880, NOW)).toEqual({ kind: 'renewal', cents: 1200, date: s.paid_through });
    // Covered to the cent: not low.
    expect(lowBalance([s], 1200, NOW)).toBeNull();
    expect(lowBalance([s], 1199, NOW)).not.toBeNull();
  });

  it('only renewals due within seven days count, and only ones still ahead', () => {
    expect(LOW_AHEAD_MS).toBe(WEEK_MS);
    expect(lowBalance([sub({ paid_through: new Date(NOW + WEEK_MS).toISOString() })], 0, NOW)).not.toBeNull();
    expect(lowBalance([sub({ paid_through: new Date(NOW + WEEK_MS + 1).toISOString() })], 0, NOW)).toBeNull();
    expect(lowBalance([sub({ paid_through: at(-1) })], 0, NOW)).toBeNull();
    expect(lowBalance([sub({ paid_through: at(0) })], 0, NOW)).toBeNull();
  });

  it('a renewal that is due and unpaid while the computers still run: low until the wallet covers it', () => {
    const due = sub({ paid_through: at(-0.25), hold_stop_at: at(0.75) });
    expect(lowBalance([due], 880, NOW)).toEqual({ kind: 'due', cents: 1200 });
    expect(lowBalance([due], 1200, NOW)).toBeNull();
    // It is paid before the one still ahead, which is then the one the wallet cannot pay.
    const next = sub({ id: 'b'.repeat(24), paid_through: at(2) }, 2900);
    expect(lowBalance([next, due], 1500, NOW)).toEqual({ kind: 'renewal', cents: 2900, date: next.paid_through });
    // Auto-renew off: no renewal will be charged.
    expect(lowBalance([sub({ paid_through: at(-0.25), hold_stop_at: at(0.75), auto_renew: false })], 0, NOW)).toBeNull();
  });

  it('several renewals are paid in the order they fall due: the first one the wallet cannot pay is named', () => {
    const first = sub({ id: 'b'.repeat(24), paid_through: at(2) }, 1200);
    const second = sub({ id: 'c'.repeat(24), paid_through: at(5) }, 2900);
    // Enough for the first, not for both: the second is the one named.
    expect(lowBalance([second, first], 2000, NOW)).toEqual({ kind: 'renewal', cents: 2900, date: second.paid_through });
    expect(lowBalance([second, first], 1000, NOW)).toEqual({ kind: 'renewal', cents: 1200, date: first.paid_through });
    expect(lowBalance([second, first], 4100, NOW)).toBeNull();
  });

  it('nothing read, nothing said: auto-renew off, a state that does not renew, a renewal or date not read', () => {
    expect(lowBalance([sub({ auto_renew: false })], 0, NOW)).toBeNull();
    expect(lowBalance([sub({ auto_renew: undefined })], 0, NOW)).toBeNull();
    expect(lowBalance([sub({ state: 'terminated' })], 0, NOW)).toBeNull();
    expect(lowBalance([sub({}, null)], 0, NOW)).toBeNull();
    expect(lowBalance([sub({ paid_through: null })], 0, NOW)).toBeNull();
    expect(lowBalance([sub({ paid_through: 'soon' })], 0, NOW)).toBeNull();
    // A wallet that was not read is not judged against a renewal.
    expect(lowBalance([sub({})], null, NOW)).toBeNull();
  });

  it('a paid server on hold unpaid is low whatever the wallet holds, and is counted', () => {
    const held = (id: string) => sub({ id: id.repeat(24), state: 'held', delete_at: at(6), auto_renew: false });
    expect(lowBalance([held('d')], 100000, NOW)).toEqual({ kind: 'held', count: 1 });
    expect(lowBalance([held('d'), held('e'), sub({})], null, NOW)).toEqual({ kind: 'held', count: 2 });
    // On hold with nothing to pay (a failed start, or a change running) is not "unpaid".
    expect(lowBalance([sub({ state: 'held', delete_at: null })], 100000, NOW)).toBeNull();
  });
});

describe('isPresetAmount', () => {
  it('a quick amount in either spelling, and nothing else', () => {
    for (const ok of ['10', '20', '50', '100', '20.0', '20.00', ' 50 ']) expect(isPresetAmount(ok), ok).toBe(true);
    for (const no of ['', '7.50', '21', '20.01', '200', 'abc', null, undefined]) expect(isPresetAmount(no), String(no)).toBe(false);
  });
});

describe('stopsOff', () => {
  it('counts the servers that stop because auto-renew is off, and names the first stop', () => {
    const off = (days: number) => sub({ paid_through: at(-0.25), hold_stop_at: at(days), auto_renew: false });
    expect(stopsOff([off(0.75), off(0.5), sub({ paid_through: at(-0.25), hold_stop_at: at(0.1), auto_renew: true }), sub({})])).toEqual({ count: 2, date: at(0.5), cents: 2400 });
    // A price that was not read is never counted as nothing.
    expect(stopsOff([off(0.75), sub({ paid_through: at(-0.25), hold_stop_at: at(0.5), auto_renew: false }, null)])).toEqual({ count: 2, date: at(0.5), cents: null });
    expect(stopsOff([sub({})])).toBeNull();
    expect(stopsOff(null)).toBeNull();
  });
  it('names the server only where one stops and somebody gave it a name', () => {
    const off = (name: string | null) => sub({ paid_through: at(-0.25), hold_stop_at: at(0.5), auto_renew: false, server_id: 'c'.repeat(24), server_display_name: name });
    expect(stopName([off('Bright Lynx'), sub({})])).toBe('Bright Lynx');
    expect(stopName([off('Bright Lynx'), off('Swift Otter')])).toBe('');
    expect(stopName([off(null)])).toBe('');
    expect(stopName(null)).toBe('');
  });
});
