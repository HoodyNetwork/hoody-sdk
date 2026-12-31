// A sign-in by a limited access key sees every price, and where it may not buy one line that says who can, before anything is
// pressed. The rights are the ones the API asks for; an account session has them all.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from '../page';
import { links } from '../links';
import { PAY } from '../order/order.testing';
import { openHref } from '../getserver/offers.pure';
import know from '../getserver/strings.en.json';
import cannot from '../parts/MayBuy.strings.en.json';
import words from './strings.en.json';

const WAIT = { timeout: 15_000 };
const SLOW = 60_000;
const lines = () => [...document.querySelectorAll('[data-cannot-buy]')].map((x) => x.textContent);
/** The lines of the page's own offers, without the notice about an unpaid server. */
const offers = () => lines().filter((x) => x !== cannot.pay);
const plan = (name: string) => within(screen.getByRole('region', { name }));
const get = (name: string) => words.get.replace('{{name}}', name);
const row = () => within(within(screen.getByRole('list', { name: words.table })).getAllByRole('listitem').find((x) => x.id.startsWith('row-machine:'))!);
async function open(state?: string) {
  await renderPage(page, { path: '/billing?view=plans', state });
  await screen.findByRole('list', { name: words.table }, WAIT);
}

describe('the Servers page', () => {
  it('a key that may buy nothing: the prices, one line, and no buy button', async () => {
    await open('limited-key');
    expect(offers()).toEqual([cannot.both]);
    for (const name of ['Plus', 'Pro']) {
      expect(plan(name).queryByRole('button', { name: get(name) })).toBeNull();
      expect(plan(name).getByText(/^\$\d/)).toBeInTheDocument();
    }
    expect(row().queryByRole('button', { name: /^Get / })).toBeNull();
    // An opened machine keeps its price and says it where its button was.
    await userEvent.click(row().getAllByRole('button')[0]!);
    expect(await row().findByText(cannot.machine, {}, WAIT)).toBeInTheDocument();
    expect(row().queryByRole('button', { name: words.getThis })).toBeNull();
    expect(row().queryByRole('button', { name: words.reserve })).toBeNull();
  }, SLOW);

  it('"sign in to your account instead" has the shell\'s Sign out right behind it', async () => {
    const signOut = vi.fn();
    await renderPage(page, { path: '/billing?view=plans', state: 'limited-key', shell: { realms: [], realmId: 'all', computers: [], signOut } });
    const line = (await screen.findByText(cannot.both, {}, WAIT)).parentElement!;
    await userEvent.click(within(line).getByRole('button', { name: cannot.signOut }));
    expect(signOut).toHaveBeenCalledTimes(1);
  }, SLOW);

  it('a key that may buy plans only: Plus and Pro can be bought, the line is about machines', async () => {
    await open('limited-key-plans');
    expect(offers()).toEqual([cannot.machine]);
    expect(plan('Plus').getByRole('button', { name: get('Plus') })).toBeEnabled();
    expect(row().queryByRole('button', { name: /^Get / })).toBeNull();
  }, SLOW);

  it('an account: every button and no such line', async () => {
    await open();
    expect(lines()).toEqual([]);
    expect(plan('Plus').getByRole('button', { name: get('Plus') })).toBeEnabled();
  }, SLOW);

  // The Hub opens only for a key that can read computers: without that right the rights were not read, so nothing is claimed.
  it('rights that could not be read: the buttons stay', async () => {
    await open('limited-key-unread');
    expect(lines()).toEqual([]);
    expect(plan('Plus').getByRole('button', { name: get('Plus') })).toBeEnabled();
  }, SLOW);
});

it('the "Get a server" window: the offer and who can buy it, no button to buy', async () => {
  await renderPage(page, { path: '/billing?view=plans&get=servers&gpick=plan.plan-plus-v2', state: 'limited-key' });
  const win = await screen.findByRole('dialog', {}, WAIT);
  expect(await within(win).findByText(cannot.plan, {}, WAIT)).toBeInTheDocument();
  expect(within(win).queryByRole('button', { name: new RegExp(`^${know.get.replace('{{name}}', '')}`) })).toBeNull();
}, SLOW);

it('a link to one offer stays in that window, no order opens', async () => {
  const { router } = await renderPage(page, { path: openHref({ kind: 'plan', plan: 'plan-plus-v2' }, { from: '/billing?view=plans' }), state: 'limited-key' });
  await screen.findByRole('dialog', {}, WAIT);
  expect(await screen.findByText(cannot.plan, {}, WAIT)).toBeInTheDocument();
  expect(router.state.location.search).not.toHaveProperty('checkout');
}, SLOW);

describe('a direct link to an order: the footer says it from the start, and the button does nothing', () => {
  it.each([
    ['a plan', links.checkout('buy', { view: 'plans', plan: 'fam-plus' }), /^Get Plus/, cannot.plan],
    ['a machine', links.checkout('rent', { view: 'plans', item: 'l07', days: 30 }), PAY.rent, cannot.machine],
  ] as const)('%s', async (_name, path, button, text) => {
    const { router } = await renderPage(page, { path, state: 'limited-key' });
    const win = await screen.findByRole('dialog', {}, WAIT);
    expect((await within(win).findAllByText(text, {}, WAIT)).length).toBeGreaterThan(0);
    const go = await within(win).findByRole('button', { name: button }, WAIT);
    expect(go).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(go);
    await waitFor(() => expect(win.querySelector('[data-phase]')).toHaveAttribute('data-phase', 'review'), WAIT);
    expect(router.state.location.search).toHaveProperty('checkout');
  }, SLOW);
});
