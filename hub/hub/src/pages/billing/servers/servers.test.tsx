// Vitest: the Bare metal view of Plans & billing in its fixture states: the listings, the
// inspector and its order box, the failed and empty states, a suspended account, and the reservations.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { listingRules } from '@core';
import page from '../page';
import billingStrings from '../strings.en.json';
import strings from './strings.en.json';

const W = listingRules.listingFactWords;
const manifests = import.meta.glob<{ default: { path: string; nav?: unknown } }>('../../*/page.ts', { eager: true });

describe('one commerce entry', () => {
  it('Plans & billing is the only manifest with a nav entry for /billing or /market', () => {
    const navs = Object.values(manifests).filter((m) => (m.default.path === '/billing' || m.default.path === '/market') && m.default.nav);
    expect(navs.map((m) => m.default.path)).toEqual(['/billing']);
    expect(page.nav).toMatchObject({ group: 'account', order: 10, icon: 'hoody-marketplace' });
  });
});

describe('the Bare metal view', () => {
  it('lists servers and opens one with the keyboard', async () => {
    const { router } = await renderPage(page, { path: '/billing?view=servers' });
    const table = await screen.findByRole('table', { name: strings['tab.listings'] });
    await within(table).findByRole('row', { name: /AMD Ryzen 9 5950X/ });
    const first = within(table).getAllByRole('row')[1];
    if (!first) throw new Error('no data row');
    first.focus();
    await userEvent.keyboard('{Enter}');
    expect(router.state.location.search).toMatchObject({ sel: 'l01' }); // the Featured order: l01 (AMD Ryzen 9 5950X) first
  });

  it('shows the specs and the buy panel of a deep-linked server', async () => {
    await renderPage(page, { path: '/billing?view=servers&sel=l01' });
    expect((await screen.findAllByText(W['fact.cpu'])).length).toBeGreaterThan(0);
    expect(await screen.findByText(strings['buy.total'])).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: strings['buy.rent'] })).toBeInTheDocument();
  });

  it('says an unbuyable listing is not for sale, in the header and the order box', async () => {
    const a = await renderPage(page, { path: '/billing?view=servers&sel=o01' });
    expect(await screen.findByRole('button', { name: strings['buy.reserve'] })).toBeInTheDocument();
    a.unmount();
    await renderPage(page, { path: '/billing?view=servers&sel=u01' });
    expect(await screen.findByText(strings['buy.unbuyable'])).toBeInTheDocument();
    expect(screen.queryByText(listingRules.instantPromise.label, { selector: '[data-status]' })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['buy.rent'] })).toBeNull();
  });

  it('says how short the balance is', async () => {
    await renderPage(page, { path: '/billing?view=servers&sel=l03', state: 'servers-balance-short' });
    expect(await screen.findByText(/short$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: billingStrings['addFunds.name'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['buy.addFunds'] })).toBeInTheDocument();
  });

  it('shows a warning when one source failed and keeps the rows', async () => {
    await renderPage(page, { path: '/billing?view=servers', state: 'servers-one-failed' });
    expect(await screen.findByText(strings['band.offers'])).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /AMD Ryzen 9 5950X/ })).toBeInTheDocument();
  });

  it('shows the error state when both sources failed', async () => {
    await renderPage(page, { path: '/billing?view=servers', state: 'servers-both-failed' });
    expect(await screen.findByText(strings['error.title'])).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    await renderPage(page, { path: '/billing?view=servers', state: 'servers-empty' });
    expect(await screen.findByText(strings['empty.title'])).toBeInTheDocument();
  });

  it('turns purchases off for a banned account', async () => {
    await renderPage(page, { path: '/billing?view=servers&sel=l01', state: 'servers-banned' });
    expect(await screen.findByText(billingStrings['band.suspendedTitle'])).toBeInTheDocument();
    expect(screen.getByText(strings['banned.title'])).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: strings['tab.listings'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['buy.rent'] })).toBeNull();
  });

  it('shows the place, promise, price and one action on each reservation, including a late order', async () => {
    const { router } = await renderPage(page, { path: '/billing?view=servers&tab=reservations' });
    const table = within(await screen.findByRole('table', { name: strings['res.title'] }));
    const late = within(await table.findByRole('row', { name: /Ashburn XL/ }));
    expect(late.getByText(/Ashburn, United States/)).toBeVisible();
    expect(late.getByText(/2 days late/)).toBeVisible();
    expect(late.getByText(/^Due /).closest('time')).toHaveAttribute('datetime');
    expect(late.getByText('90 days')).toBeVisible();
    expect(late.getByText('$849')).toBeVisible();
    expect(table.getByText(/^Arrives in 3 days/).closest('time')).toHaveAttribute('datetime');
    expect(table.getByText(strings['res.state.refunded'])).toBeVisible();
    expect(table.getAllByRole('button', { name: strings['res.viewRow'] })).toHaveLength(2);
    expect(table.getAllByRole('button', { name: strings['res.details'] })).toHaveLength(2);
    for (const row of table.getAllByRole('row').slice(1)) expect(within(row).getAllByRole('button')).toHaveLength(1);
    await userEvent.click(late.getByRole('button', { name: strings['res.next'] }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ rsel: 'r02' }));
    expect(await screen.findByText(strings['res.lateHint'])).toBeVisible();
    expect(screen.getByText(billingStrings['mkt.preorderProtect'])).toBeVisible();
  });

  it('shows the empty reservations state', async () => {
    await renderPage(page, { path: '/billing?view=servers&tab=reservations', state: 'servers-res-empty' });
    expect(await screen.findByText(strings['res.empty.title'])).toBeInTheDocument();
    // Nothing to sort, so no control for it alone on a line.
    expect(screen.queryByRole('button', { name: strings['filter.sort'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['res.empty.action'] }));
    expect(await screen.findByRole('table', { name: strings['tab.listings'] })).toBeInTheDocument();
  });
});

describe('bare metal reservations', () => {
  it('filters by status and opens Computers directly for a delivered server', async () => {
    const { router } = await renderPage(page, { path: '/billing?view=servers&tab=reservations' });
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(2));
    const total = screen.getAllByRole('row').length;
    const radio = screen.queryByRole('radio', { name: strings['res.state.fulfilled'] });
    if (radio) {
      await userEvent.click(radio);
    } else {
      await userEvent.click(screen.getByRole('button', { name: /filters/i }));
      const panel = await screen.findByRole('dialog', { name: /filters/i });
      await userEvent.click(within(panel).getByRole('button', { name: new RegExp(strings['res.filter.state']) }));
      await userEvent.click(await screen.findByRole('menuitemradio', { name: strings['res.state.fulfilled'] }));
    }
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeLessThan(total));
    expect(router.state.location.search).toMatchObject({ rstate: 'fulfilled' });
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('row', { name: /Tokyo L/ })).toBeInTheDocument();
    const delivered = within(screen.getByRole('row', { name: /Singapore XL/ }));
    expect(delivered.getByText(/^Promised by /)).toBeVisible();
    await userEvent.click(delivered.getByRole('button', { name: strings['res.viewRow'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers'));
  });

  it('searches by the order location and distinguishes no match from no orders', async () => {
    await renderPage(page, { path: '/billing?view=servers&tab=reservations&rq=Germany' });
    await screen.findByRole('row', { name: /Frankfurt XL.*Refunded/ });
    expect(screen.queryByText('Ashburn XL')).toBeNull();
    const search = screen.getByRole('searchbox');
    await userEvent.clear(search);
    await userEvent.type(search, 'zzzz');
    expect(await screen.findByText(strings['res.noMatch'])).toBeVisible();
    expect(screen.queryByText(strings['res.empty.title'])).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Ashburn XL')).toBeVisible();
  });

  it('expands a long history by whole sets of rows and keeps the order selected by keyboard', async () => {
    const { router } = await renderPage(page, { path: '/billing?view=servers&tab=reservations', state: 'servers-res-many' });
    const table = within(await screen.findByRole('table', { name: strings['res.title'] }));
    await screen.findByText('Showing 10 of 450');
    expect(table.getAllByRole('row')).toHaveLength(11);
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await screen.findByText('Showing 20 of 450');
    const rows = table.getAllByRole('row');
    expect(rows).toHaveLength(21);
    act(() => rows[20]!.focus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.search).toMatchObject({ rpage: '2', rsel: 'm431' }));
    expect(await screen.findByRole('list', { name: strings['res.timeline'] })).toBeInTheDocument();
  }, 20_000);

  it('shows a retry for an unreadable reservation list', async () => {
    await renderPage(page, { path: '/billing?view=servers&tab=reservations', state: 'servers-res-error' });
    expect(await screen.findByText(strings['res.error'])).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(screen.queryByText(strings['res.empty.title'])).toBeNull();
  });
});
