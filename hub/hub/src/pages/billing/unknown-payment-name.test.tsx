// Vitest: the band of a server payment that may have gone through names its server. Core keeps no name with such a payment
// (core/commerce.ts entryFor), so the band finds the server in the list by its whole id; one it can't find, and any other
// kept purchase without a name, gets the sentence without one. Read from core's own records with Billing's live reader.
/* eslint-disable no-restricted-globals -- the test plays core's retained purchases: the browser storage they live in */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

// What the subscriptions read says about Bright Lynx instead (nothing: the sample account's own list).
const fx = vi.hoisted(() => ({ lynx: null as null | Record<string, unknown> }));
vi.mock('./data', async (orig) => {
  const a: Record<string, unknown> = await orig();
  return {
    ...a,
    useUnknownCheckouts: a.useUnknownCheckoutsLive,
    useSubs: () => {
      const read = (a.useSubs as () => { data?: { subs: { id: string }[] } })();
      if (!fx.lynx || !read.data) return read;
      return { ...read, data: { ...read.data, subs: read.data.subs.map((x) => (x.id === LYNX ? { ...x, ...fx.lynx } : x)) } };
    },
  };
});

const ME = fixtureWorld.account.id;
const LYNX = 'a1b2c3d4e5f60718293a4b02';
/** A server that nobody has named, on the Plus plan. */
const UNNAMED = 'a1b2c3d4e5f60718293a4b04';
const pay = (sub: string) => ({ kind: 'pay', user_id: ME, key: `pay-key-${sub}`, max_charge_cents: 2900, at: 1, sub_id: sub });
const reserve = (name: string | null) => ({ user_id: ME, offer_id: 'o01', days: '30', ceiling: 10000, key: 'reserve-key-00000001', at: 1, name });

// The fixture boot starts from empty storage: records are written after the page is up, as another tab would.
const seed = async (key: 'hub_money_pending' | 'hub_market_pending', rows: unknown[]) => {
  localStorage.setItem(key, JSON.stringify(rows));
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key }));
  });
};
const band = async () => {
  await waitFor(() => expect(document.querySelector('[data-band="unknown"]')).not.toBeNull(), { timeout: 10_000 });
  return document.querySelector('[data-band="unknown"]') as HTMLElement;
};
const title = async () => (await band()).querySelector('strong')?.textContent;
const named = (server: string) => strings['band.payTitle'].replace('{{server}}', server);

afterEach(() => {
  fx.lynx = null;
  localStorage.removeItem('hub_money_pending');
  localStorage.removeItem('hub_market_pending');
});

describe('a server payment that may have gone through', () => {
  for (const path of ['/billing', '/billing?view=servers', '/billing?view=wallet']) {
    it(`on ${path}: names the server`, async () => {
      await renderPage(page, { path });
      await seed('hub_money_pending', [pay(LYNX)]);
      await waitFor(async () => expect(await title()).toBe(named('Bright Lynx')));
      expect(await band()).toHaveTextContent(strings['band.unknownBody']);
    });
  }

  it('Check again still opens that server by its whole id, in check mode', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/billing' });
    await seed('hub_money_pending', [pay(LYNX)]);
    await userEvent.click(within(await band()).getByRole('button', { name: strings['buy.checkAgain'] }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'pay', sub: LYNX, check: 'true' }));
  });

  it('a server without a name of its own: its plan', async () => {
    await renderPage(page, { state: 'many', path: '/billing' });
    await seed('hub_money_pending', [pay(UNNAMED)]);
    await waitFor(async () => expect(await title()).toMatch(/^The payment for Plus\b.* may have gone through\.$/));
  });

  it('a listed server with neither a name nor a plan: the sentence without a name, never "the payment for Paid"', async () => {
    fx.lynx = { server_name: null, server_display_name: null, region: null, plan_id: 'gone', plan: null };
    await renderPage(page, { state: 'many', path: '/billing?view=plans' });
    // The list is read: the server on hold asks for its payment in its own place.
    await screen.findByRole('button', { name: /^Pay now/ }, { timeout: 10_000 });
    await seed('hub_money_pending', [pay(LYNX)]);
    expect(await title()).toBe(strings['band.unnamedTitle']);
  });

  it("a server that is not in the list: the sentence without a name, though a listed one shares the id's ending", async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=plans' });
    // The list is read: its server on hold asks for its payment.
    await screen.findByRole('button', { name: 'Pay now for Bright Lynx' }, { timeout: 10_000 });
    await seed('hub_money_pending', [pay('f'.repeat(16) + LYNX.slice(-8))]);
    expect(await title()).toBe(strings['band.unnamedTitle']);
  });
});

describe('another purchase that may have gone through', () => {
  it('a reservation kept without a name: the sentence without one', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=servers' });
    await seed('hub_market_pending', [reserve(null)]);
    expect(await title()).toBe(strings['band.unnamedTitle']);
  });

  it('one kept with its name keeps the words it had', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=servers' });
    await seed('hub_market_pending', [reserve('Frankfurt pre-order')]);
    expect(await title()).toBe(strings['band.unknownTitle'].replace('{{title}}', 'Frankfurt pre-order'));
  });
});
