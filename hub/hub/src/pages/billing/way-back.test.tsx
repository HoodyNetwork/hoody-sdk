// Vitest: on a wide screen every page the Wallet opens carries a link back to it in its head; the Wallet itself has none.
// The menu names Billing only, and a phone's head has its own arrow. Below: the way back to a purchase after Add funds.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import codeWords from './codes/strings.en.json';
import { links } from './links';
import movementWords from './movements/strings.en.json';
import orderWords from './order/strings.en.json';
import page from './page';
import type * as ServerData from './servers/data';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ unread: false }));
vi.mock('./servers/data', async (orig) => {
  const a = await orig<typeof ServerData>();
  const useListings: typeof a.useListings = () => {
    const r = a.useListings();
    return fx.unread && r.data ? { ...r, data: { ...r.data, failed: ['stock'] } } : r;
  };
  return { ...a, useListings };
});
afterEach(() => { fx.unread = false; });

const T = { timeout: 10_000 };
const head = async (path: string, title: string) => {
  await renderPage(page, { path });
  return (await screen.findByRole('heading', { level: 1, name: title }, T)).closest('header')!;
};

describe('Billing: back to the Wallet', { timeout: 30_000 }, () => {
  for (const [path, title] of [
    ['/billing?view=documents', strings['view.documents']],
    [links.movements, movementWords.title],
    [links.usage, strings['aiu.title']],
    [links.codes, codeWords.title],
  ] as const) {
    it(`${path} links to it`, async () => {
      const link = within(await head(path, title)).getByRole('link', { name: strings['view.wallet'] });
      expect(link.getAttribute('href')).toContain('/billing?view=wallet');
      expect(link.getAttribute('href')).not.toContain('show=');
    });
  }

  it('a head of one line, under 768 px, has its own arrow and no link', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(width < 768px)', media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    try {
      expect(within(await head('/billing?view=documents', strings['view.documents'])).queryByRole('link', { name: strings['view.wallet'] })).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });

  it('the Wallet does not link to itself', async () => {
    expect(within(await head('/billing?view=wallet', strings['view.wallet'])).queryByRole('link', { name: strings['view.wallet'] })).toBeNull();
  });
});

// After Add funds the "payment received" notice leads back to what waited: its button names the step and what it costs now,
// and opens that very window. Nothing opens by itself, and what can't be read is never given an amount.
describe('the notice after a payment leads back to what waited', { timeout: 60_000 }, () => {
  const get = (name: string, amount: string) => orderWords.go.replace('{{name}}', name).replace('{{amount}}', amount);
  const open = (state: string) => renderPage(page, { state, path: '/billing?view=wallet' });
  const button = (name: string) => screen.findByRole('button', { name }, { timeout: 20_000 });

  it('a plan: named with its price, and its checkout opens on the press only', async () => {
    const { router } = await open('return-received');
    const back = await button(get('Plus', '$10.00'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(back);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan: 'fam-plus' }));
  });

  it('a plan by the year in a chosen place: the price of that year, and the checkout opens on both', async () => {
    const { router } = await open('return-year');
    await userEvent.click(await button(get('Pro', '$270.00')));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan: 'fam-pro', term: '12', region: 'fi-hel' }));
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('radio', { checked: true })).toHaveAccessibleName(/year/i), { timeout: 20_000 });
  });

  it("a plan that can't be sold now: the payment is said, and no button leads to it", async () => {
    await open('return-plan-gone');
    const said = await screen.findByText(strings['ret.received'], {}, T);
    const notice = said.closest<HTMLElement>('[data-band="return-received"]')!;
    // Once the plans are read, closing it is all that is left.
    await waitFor(() => expect(within(notice).getAllByRole('button').map((b) => b.textContent)).toEqual([strings.dismiss]), { timeout: 20_000 });
  });

  it('a machine: named with the price of the days chosen, and the same machine and days open', async () => {
    const { router } = await open('return-machine');
    await userEvent.click(await button(get('Ryzen 9 7950X', '$329.00')));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'rent', item: 'l07', days: '90' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('Ryzen 9 7950X'), { timeout: 20_000 });
  });

  it('a machine that is gone: no name and no amount, and its window says that it is gone', async () => {
    await open('return-machine-gone');
    await userEvent.click(await button(strings['market.continuePurchase']));
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent(strings['mkt.listingGone']), { timeout: 20_000 });
  });

  it("the list of machines can't be read: no name and no earlier price, and the button still leads to that machine", async () => {
    // A failed read keeps the rows of the last good one, with the price of then.
    fx.unread = true;
    const { router } = await open('return-machine');
    const back = await button(strings['market.continuePurchase']);
    expect(screen.queryByRole('button', { name: /7950X|\$329/ })).toBeNull();
    await userEvent.click(back);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'rent', item: 'l07', days: '90' }));
  });

  it('two versions of one plan on sale: the button names the price of the one chosen and opens that one', async () => {
    const { router } = await open('return-version');
    await userEvent.click(await button(get('Pro', '$31.00')));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan: 'plan-pro-v3', exact: 'true', family: 'fam-pro' }));
  });

  it('the chosen version left the sale: the button names the one sold now, at its price', async () => {
    const { router } = await open('return-version-gone');
    await userEvent.click(await button(get('Pro', '$25.00')));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan: 'fam-pro' }));
    expect(router.state.location.search).not.toHaveProperty('exact');
  });

  it('an upgrade to one of two versions opens that very one', async () => {
    const { router } = await open('return-upgrade-version');
    await userEvent.click(await button(orderWords['title.up'].replace('{{name}}', 'Pro')));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'upgrade', sub: 'a1b2c3d4e5f60718293a4b01', plan: 'plan-pro-v3', exact: 'true', family: 'fam-pro' }));
  });

  it('an upgrade: named without an amount, and the same upgrade of the same server opens', async () => {
    const { router } = await open('return-upgrade');
    await userEvent.click(await button(orderWords['title.up'].replace('{{name}}', 'Pro')));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'upgrade', sub: 'a1b2c3d4e5f60718293a4b01', plan: 'fam-pro' }));
  });
});
