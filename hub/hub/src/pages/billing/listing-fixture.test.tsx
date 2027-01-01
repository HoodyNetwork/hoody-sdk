// Vitest: on fixture pages the Checkout drawer prices the item it was opened for. The fixture listing keeps the item id and kind (so "Falkenstein L"
// is rented as "Falkenstein L", never "Singapore M"), and an
// id the market does not offer is not found (never another item's price).
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { ADD, PAY, placeLine } from './order/order.testing';
import page from './page';
import strings from './strings.en.json';

const open = async (kind: 'rent' | 'reserve', item: string) => {
  await renderPage(page, { path: `/billing?checkout=${kind}&item=${item}&days=30` });
  // The first one loads the page and the window cold: seconds on a busy host.
  return screen.findByRole('dialog', undefined, { timeout: 20_000 });
};

describe('the fixture listing follows the opened item', { timeout: 30_000 }, () => {
  it('renting Falkenstein L checks out Falkenstein L, not another server', async () => {
    const dialog = await open('rent', 'l01');
    // The window names a machine by its place and what is in it.
    await waitFor(() => expect(placeLine(dialog)).toHaveTextContent(/Falkenstein/));
    expect(dialog.querySelector('header')).toHaveTextContent(/Falkenstein, /);
    expect(within(dialog).queryByText(/Singapore/)).toBeNull();
  });

  it('another id prices as that item (Singapore M is l04)', async () => {
    const dialog = await open('rent', 'l04');
    await waitFor(() => expect(placeLine(dialog)).toHaveTextContent(/Singapore/));
    expect(within(dialog).queryByText(/Frankfurt/)).toBeNull();
  });

  it('reserving an offer checks out that offer (the id is looked up among the offers)', async () => {
    const dialog = await open('reserve', 'o02');
    await waitFor(() => expect(placeLine(dialog)).toHaveTextContent(/Ashburn/));
  });

  it('an id the market does not offer is not found, and nothing else is priced in its place', async () => {
    const dialog = await open('rent', 'nope');
    await within(dialog).findByText(strings['mkt.listingGone']);
    expect(within(dialog).queryByText(/Frankfurt|Singapore|Tokyo|Ashburn/)).toBeNull();
    for (const name of [PAY.rent, ADD]) expect(within(dialog).queryByRole('button', { name })).toBeNull();
  });

  it('a stock id is not an offer: reserving it finds nothing', async () => {
    const dialog = await open('reserve', 'l01');
    await within(dialog).findByText(strings['mkt.listingGone']);
    expect(within(dialog).queryByText(/Falkenstein L/)).toBeNull();
  });

  it('a found item is priced (so the not-found tests above look at a real difference)', async () => {
    const dialog = await open('rent', 'l01');
    // The sample's wallet does not cover it: once the price is read, the main button adds what is missing.
    expect(await within(dialog).findByRole('button', { name: ADD }, { timeout: 20_000 })).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['mkt.listingGone'])).toBeNull();
  });
});
