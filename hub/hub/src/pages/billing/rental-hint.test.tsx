// A rental extended by hand with too little in the wallet: "Add $34.99" alone reads as if paying in were enough, and a
// server that ends is deleted after its hold. So the row also says that funds alone don't extend it, or how it comes off hold,
// also in a list that holds plans (the line over that list speaks of the plans' auto-renew only).
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { makeT } from '@kit';
import { describe, expect, it } from 'vitest';
import { inventory, rentalServers } from './inventory';
import page from './page';
import { rowHint } from './parts/SubscriptionsSection';
import strings from './strings.en.json';

const t = makeT(strings);
const now = Date.parse('2026-12-17T12:00:00Z');
const metal = {
  id: '7e0000000000000000000018', server_id: '6612aa0b0c0d0e0f10111218', status: 'active',
  is_free_tier: false, rental_end: '2026-12-19T12:00:00Z', renewal_pricing_frozen: { '30': 3500 },
  server: { id: '6612aa0b0c0d0e0f10111218', name: 'amber-hound-dee-sg', display_name: 'Swift Otter', is_vm: false },
};
const hint = (over: object, wallet: number) =>
  rowHint(inventory([], [], rentalServers({ data: [{ ...metal, ...over }] }).servers, { servers: [] }, wallet, now).rows[0]!, t, false);
const add = t('servers.rentalShort', { amount: '$34.99' });

describe('the sentence of a rental that is extended by hand', () => {
  it('before its end: the date holds unless it is extended, and funds alone do not extend it, short or not', () => {
    expect(hint({}, 1)).toBe(`${add} ${strings['servers.manualRow']}`);
    expect(hint({}, 100_000)).toBe(strings['servers.manualRow']);
  });

  it('on hold: extending takes it off hold, short or not', () => {
    const held = { status: 'hold', rental_end: '2026-12-16T12:00:00Z' };
    expect(hint(held, 1)).toBe(`${add} ${strings['servers.hold']}`);
    expect(hint(held, 100_000)).toBe(strings['servers.hold']);
  });

  it('past its end and not on hold yet: funds alone do not extend it, and no "date shown" is promised', () => {
    const ended = { rental_end: '2026-12-16T12:00:00Z' };
    expect(hint(ended, 1)).toBe(`${add} ${strings['servers.fundsAlone']}`);
    expect(hint(ended, 100_000)).toBe(strings['servers.fundsAlone']);
  });

  it('stands under the row on the page when the list holds plans too', async () => {
    const { queryClient } = await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const list = await screen.findByRole('region', { name: strings['subs.heading'] }, { timeout: 15_000 });
    await userEvent.click(await within(list).findByRole('button', { name: 'Tokyo Workshop' }, { timeout: 15_000 }));
    const row = () => within(list).getByRole('button', { name: 'Tokyo Workshop' }).closest('li')!.nextElementSibling;
    const wallets = queryClient.getQueryCache().getAll().filter((q) => typeof (q.state.data as { general?: unknown } | undefined)?.general === 'string');
    expect(wallets.length).toBeGreaterThan(0);
    await act(async () => { for (const q of wallets) queryClient.setQueryData(q.queryKey, { ...(q.state.data as object), general: '0.01' }); });
    await waitFor(() => expect(row()).toHaveTextContent(`${add} ${strings['servers.manualRow']}`), { timeout: 15_000 });
    // Nothing about auto-renew at a server that has none.
    expect(list).not.toHaveTextContent(strings['servers.planHint']);
    expect(list).not.toHaveTextContent(strings['servers.renewHint']);
  }, 45_000);
});
