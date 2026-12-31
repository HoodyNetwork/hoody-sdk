// "Your servers" on the page Plans: one line with how many there are, the one thing that needs the person and its step, and the way
// to all of them. What each server can do stands under Computers and in the wallet.
import { fixtureSession } from '@core';
import { renderPage, screen, waitFor, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { setRenewQuote } from '../../fixtures';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import page from '../../../plans/page';
import words from './strings.en.json';

const open = async (state: string) => {
  const { router } = await renderPage(page, { state, path: '/plans' });
  const block = await screen.findByRole('region', { name: 'Your servers' }, { timeout: 15_000 });
  return { block, router };
};
/** The buttons that lead or pay, without the ways to the list and the orders. */
const steps = (block: HTMLElement) => within(block).queryAllByRole('button').filter((b) => b.textContent !== words.orders && b.textContent !== words.again);

describe('Your servers in one line', () => {
  it('names the most urgent server, why, and one button that solves it', async () => {
    const { block } = await open('world');
    expect(await within(block).findByText('Bright Lynx')).toBeInTheDocument();
    expect(within(block).getByText(/^Computers stop \w+ \d+(, \d{4})? if not paid$/)).toBeInTheDocument();
    expect(steps(block).map((b) => b.getAttribute('aria-label'))).toEqual(['Turn on auto-renew for Bright Lynx']);
    expect(within(block).queryByRole('list')).toBeNull();
    expect(within(block).queryByText('Swift Otter')).toBeNull();
  });

  it('counts them and leads to all of them under Computers', async () => {
    const { block, router } = await open('world');
    const all = await within(block).findByRole('link', { name: 'Open Your servers' });
    expect(all).toHaveTextContent('Show all 4');
    expect(within(block).getByRole('heading', { level: 2 }).nextElementSibling).toHaveTextContent('4');
    await userEvent.click(all);
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers/servers'));
  });

  it('says no hold a second time above it', async () => {
    await open('held-5');
    expect(document.querySelector('[data-band="held-server"], [data-held-line]')).toBeNull();
  });

  it('pays a server on hold over this very page', async () => {
    const { block, router } = await open('held-5');
    await userEvent.click(await within(block).findByRole('button', { name: /^Pay now for/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'pay' }));
    expect(router.state.location.pathname).toBe('/plans');
  });

  it('has the way to the orders when there are some', async () => {
    const { block } = await open('world-ordered');
    await userEvent.click(await within(block).findByRole('button', { name: words.orders }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('a new price that can not be read is read again; only once it is known it can be accepted', async () => {
    const { block } = await open('wallet-renew-confirm-unread');
    expect(await within(block).findByText(/^New price can't be read, accept it by \w+ \d+(, \d{4})?$/)).toBeInTheDocument();
    setRenewQuote(3900);
    await userEvent.click(within(block).getByRole('button', { name: 'Read the new price of Tokyo Workshop again' }));
    expect(await within(block).findByRole('button', { name: 'Accept the new renewal price for Tokyo Workshop' })).toBeEnabled();
    setRenewQuote(null);
  });

  it('an access key that may not see prices is told so, and is offered no second reading that would say the same', async () => {
    await renderPage(page, { state: 'wallet-renew-confirm-unread', path: '/plans', rules: [fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read', 'financial.server_rental.extend_rentals'] })] });
    const block = await screen.findByRole('region', { name: 'Your servers' }, { timeout: 15_000 });
    const says = await within(block).findByText(/^New price can't be read, accept it by /, undefined, { timeout: 15_000 });
    expect(says.closest('[aria-description]')).toHaveAttribute('aria-description', words['accept.unseen.tip']);
    expect(steps(block)).toHaveLength(0);
  });

  it('one that stops tomorrow and is not covered leads to Add funds and still says when it stops', async () => {
    const { block, router } = await open('stops-soon-short');
    expect(await within(block).findByText(/^Stops \w+ \d+(, \d{4})?, \$\d+\.\d\d missing$/)).toBeInTheDocument();
    await userEvent.click(within(block).getByRole('button', { name: 'Add funds' }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sheet: 'funds', from: '/plans' }));
    expect(router.state.location.pathname).toBe('/plans');
  });

  it('offers a limited access key nothing it may not pay for, and still says how the server stands', async () => {
    const { block } = await open('limited-key');
    expect(await within(block).findByText(/^Deleted .+ if not paid$/)).toBeInTheDocument();
    expect(steps(block)).toHaveLength(0);
  });

  it('a suspended account pays for nothing here', async () => {
    const { block } = await open('banned');
    await within(block).findByText('Bright Lynx');
    expect(steps(block)).toHaveLength(0);
    expect(block).not.toHaveTextContent(/\$[\d.]+ missing by/);
  });

  it.each([
    ['own-one-day', /^Deleted \w+ \d+(, \d{4})? if not paid$/],
    ['own-wallet-unread', /^Computers stop \w+ \d+(, \d{4})? if not paid$/],
    // A rental that ends in days comes before a setup that failed: the first can still be saved, the second our team already has.
    ['own-setup-failed', /^Ends \w+ \d+(, \d{4})? if not extended$/],
    ['own-setup-failed-only', /^Setup failed$/],
    ['wallet-renew-paused', /^Auto-renew paused, ends \w+ \d+(, \d{4})?$/],
  ])('%s: the line says what is known, and no more', async (state, said) => {
    const { block } = await open(state);
    expect(await within(block).findByText(said)).toBeInTheDocument();
    expect(!!within(block).queryByText(words['wallet.unread'], { exact: false })).toBe(state === 'own-wallet-unread');
  });
});

describe('the order of the page', () => {
  const heads = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  it('with a server of one\'s own the line stands over the offers', async () => {
    const { block } = await open('world');
    await within(block).findByText('Bright Lynx');
    expect(heads().indexOf('Your servers')).toBeLessThan(heads().indexOf('Choose a server'));
  });
  it('without any, buying comes first and no empty line stands above it', async () => {
    await renderPage(page, { state: 'buyer', path: '/plans' });
    await screen.findByRole('button', { name: /^Get Plus/ }, { timeout: 15_000 });
    const all = heads(), own = all.indexOf('Your servers');
    expect(own === -1 || own > all.indexOf('Choose a server')).toBe(true);
  });
});
