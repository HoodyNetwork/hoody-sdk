// Vitest: an upgrade is only sold for a server that can take it. A link to a server that is unknown, named by a short
// ending, still being read or unreadable opens no upgrade that can be sent, and never another server's; a card offers an
// upgrade only for a server on a smaller plan, and none for one on hold.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';

const WAIT = { timeout: 20_000 };
const T = 60_000;
const N12 = 'a1b2c3d4e5f60718293a4b01';
const link = (sub: string) => `/billing?checkout=upgrade&sub=${sub}&plan=plan-pro-v2&exact=true`;
const plain = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/[\u2066-\u2069\u200e\u200f]/g, '').replaceAll('\u00a0', ' ');
const order = () => screen.findByRole('dialog', {}, WAIT);
const PAYS = /^(Upgrade|Pay|Get|Order)\b/;

describe('a link to an upgrade', { timeout: T }, () => {
  it('to a server that can take it: the order names it and can be sent once agreed', async () => {
    await renderPage(page, { state: 'many', path: link(N12) });
    const win = await order();
    await within(win).findByRole('button', { name: /^Upgrade( for|$)/ }, WAIT);
    // Looked up each time: the locked button and the one that sends are two elements.
    const send = () => within(win).getByRole('button', { name: /^Upgrade( for|$)/ });
    expect(plain(win)).toContain('Swift Otter');
    // The box stands ticked once the price has arrived; unticked, the button is off.
    const agree = () => within(win).getByRole('checkbox', { name: /^I understand/ });
    await waitFor(() => expect(agree()).toBeEnabled(), WAIT);
    expect(agree()).toBeChecked();
    await userEvent.click(agree());
    expect(send()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(agree());
    expect(agree()).toBeChecked();
    await waitFor(() => expect(send()).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
    expect(send()).toBeEnabled();
  });

  it.each([
    ['unknown', 'many', 'ffffffffffffffffffffffff'],
    ['named by a short ending', 'many', '293a4b01'],
    ['still being read', 'plans-subs-pending', N12],
    ['unreadable', 'plans-subs-error', N12],
  ])('to a server that is %s: nothing can be sent, and no other server is named', async (_what, state, sub) => {
    await renderPage(page, { state, path: link(sub) });
    const win = await order();
    // Long enough for the reads of the window to settle: the state looked at is the one that stays.
    await act(() => new Promise((r) => setTimeout(r, 1500)));
    for (const box of within(win).queryAllByRole('checkbox')) await userEvent.click(box);
    for (const b of within(win).queryAllByRole('button', { name: PAYS })) expect(b, plain(b)).toHaveAttribute('aria-disabled', 'true');
    expect(plain(win)).not.toMatch(/Calm Falcon|Bright Lynx/);
  });
});

describe('the upgrade on a card', { timeout: T }, () => {
  it('is for a server on a smaller plan: Pro upgrades Swift Otter, and Plus, the smallest, upgrades none', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=plans' });
    const pro = await screen.findByRole('region', { name: 'Pro' }, WAIT);
    expect(await within(pro).findByRole('link', { name: /^Upgrade Swift Otter to Pro/ }, WAIT)).toBeInTheDocument();
    expect(within(pro).queryByRole('link', { name: /Calm Falcon/ })).toBeNull();
    const plus = await screen.findByRole('region', { name: 'Plus' }, WAIT);
    expect(within(plus).queryByRole('link', { name: /^Upgrade / })).toBeNull();
  });

  it('is never for a server on hold (the program refuses its price too)', async () => {
    await renderPage(page, { state: 'plans-sub-held', path: '/billing?view=plans' });
    const pro = await screen.findByRole('region', { name: 'Pro' }, WAIT);
    expect(await within(pro).findByRole('button', { name: 'Get Pro' }, WAIT)).toBeEnabled();
    await act(() => new Promise((r) => setTimeout(r, 1500)));
    expect(within(pro).queryByRole('link', { name: /Swift Otter/ })).toBeNull();
  });
});
