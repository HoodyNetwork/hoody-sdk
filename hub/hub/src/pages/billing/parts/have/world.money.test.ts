// The sample world keeps what was renewed or upgraded: plan, wallet and price say it at once.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fixtures from '../../fixtures';
import * as money from './world.money';

interface Row { id: string; state: string; paid_through: string; hold_stop_at?: string; delete_at?: string; auto_renew: boolean; plan: { title: string } }
const world = fixtures.states.world as unknown as Record<string, { data: unknown; outcome?: string }>;
const rows = () => (world.subs!.data as { subs: Row[] }).subs;
const lynx = () => rows().find((x) => x.id === money.LYNX_SUB)!;
const falcon = () => rows().find((x) => x.id === money.FALCON_SUB)!;
const wallet = () => (world.balance!.data as { general: string }).general;
const quote = (k: string) => world[`quote.${k}`]!.data as { chargeCents: number; balanceCents: number };
const press = (address: string) => { globalThis.location.hash = address; return world.confirm!.outcome; };
const HOUR = 3_600_000;
const hours = (iso: string | undefined) => Math.round((Date.parse(iso!) - Date.now()) / HOUR);

beforeEach(money.resetWorldMoney);
afterEach(() => { money.resetWorldMoney(); globalThis.location.hash = ''; });

describe('the sample world after a payment', () => {
  it('Bright Lynx is on its first unpaid day: it still runs, stops a day after its end and is deleted after seven', () => {
    expect(lynx()).toMatchObject({ state: 'active', auto_renew: false });
    expect([hours(lynx().paid_through), hours(lynx().hold_stop_at), hours(lynx().delete_at)]).toEqual([-6, 18, 7 * 24 - 6]);
  });

  it('with auto-renew on it is renewed for a month from its end, once, however often it is pressed', () => {
    expect(money.setAutoRenew(money.LYNX_SUB, true)).toBe(true);
    money.setAutoRenew(money.LYNX_SUB, false);
    money.setAutoRenew(money.LYNX_SUB, true);
    expect(lynx()).toMatchObject({ state: 'active', auto_renew: true });
    expect([lynx().hold_stop_at, lynx().delete_at]).toEqual([undefined, undefined]);
    expect(hours(lynx().paid_through)).toBeGreaterThanOrEqual(27 * 24);
    expect(wallet()).toBe('32.50');
  });

  it('an upgrade costs the rest of the paid time, keeps its end, and counts against what is left', () => {
    money.setAutoRenew(money.LYNX_SUB, true);
    expect(quote('upgrade')).toMatchObject({ chargeCents: 1050, balanceCents: 3250 });
    const end = falcon().paid_through.slice(0, 10);
    press(`/billing?checkout=upgrade&plan=plan-pro-v2&sub=${money.FALCON_SUB}`);
    expect(falcon().plan.title).toBe('Pro');
    expect(falcon().paid_through.slice(0, 10)).toBe(end);
    expect(wallet()).toBe('22.00');
  });

  it('both plans sell what the cards sell, and another term counts from the next renewal on', () => {
    const quotes = (world.switchQuotes!.data as Record<string, Record<string, { renewal_charge_cents: number }>>)[money.FALCON_SUB]!;
    expect(Object.entries(quotes).map(([m, x]) => [m, x.renewal_charge_cents])).toEqual([['1', 1000], ['6', 5700], ['12', 10800]]);
    expect(money.setNextTerm(money.FALCON_SUB, 12)).toBe(true);
    expect(falcon()).toMatchObject({ terms: { termMonths: 1, nextTermMonths: 12, renewal: { chargeCents: 10800 } } });
    money.setNextTerm(money.FALCON_SUB, 1);
    expect(falcon()).toMatchObject({ terms: { nextTermMonths: null, renewal: { chargeCents: 1000 } } });
    // $42.50 does not cover a year: the API renews one month, and the change of term is over.
    money.setNextTerm(money.LYNX_SUB, 12);
    money.setAutoRenew(money.LYNX_SUB, true);
    expect(lynx()).toMatchObject({ terms: { nextTermMonths: null } });
    expect(wallet()).toBe('32.50');
  });

  it('a purchase of another kind, or the switch of another server, changes neither', () => {
    press('/billing?checkout=buy&plan=plan-pro-v2');
    expect(money.setAutoRenew('f'.repeat(24), true)).toBe(false);
    expect(wallet()).toBe('42.50');
    expect(lynx().hold_stop_at).toBeDefined();
  });
});
