// Vitest: a suspension Bare metal found (its reservations read refused 403 ACCOUNT_BANNED) is held by the page after
// the person moves to Wallet & usage, and only a full recheck lifts it. Check status there reads every Bare metal read
// again (not only Billing's identity), so a clean answer clears the band and gives Add funds back; one still refused
// keeps it.
import { describe, expect, it } from 'vitest';
import { act, isOff, renderPage, screen, waitFor, within } from '@app/testing';
import page from '../page';
import billingStrings from '../strings.en.json';
import { resHeads } from './fixtures';

/** Someone who has a computer: for who has none the page reads the setup state too (free/EndedServer.tsx), which reads the orders once
 *  more and would take the one refusal these tests count on. */
const WITH_COMPUTER = { realms: [], realmId: 'all', computers: [{ id: 'c1', name: 'atlas' }] };
const bands = () => screen.queryAllByText(billingStrings['band.suspendedTitle']);
const checkStatus = () => within(document.querySelector<HTMLElement>('[data-band="banned"]')!).getByRole('button', { name: billingStrings['band.checkStatus'] });
const addFunds = () => screen.getByRole('button', { name: billingStrings['addFunds.name'] });

describe('Check status outside Bare metal', () => {
  it('a clean full recheck from Wallet & usage lifts a suspension Bare metal found', async () => {
    resHeads.n = 0;
    const { router } = await renderPage(page, { path: '/billing?view=servers', state: 'servers-res-banned-once', shell: WITH_COMPUTER });
    await waitFor(() => expect(bands()).toHaveLength(1), { timeout: 10000 });
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    // Held after the view unmounted: still suspended on Wallet & usage.
    await waitFor(() => expect(bands()).toHaveLength(1));
    await waitFor(() => expect(isOff(addFunds())).toBe(true));
    act(() => checkStatus().click());
    await waitFor(() => expect(bands()).toHaveLength(0), { timeout: 10000 });
    await waitFor(() => expect(isOff(addFunds())).toBe(false));
    // The reservations walk was read again (its first answer was the refusal).
    expect(resHeads.n).toBeGreaterThanOrEqual(2);
  });

  it('a recheck with no answer yet lifts nothing: the suspension stands on the Servers page and back on Wallet & usage', async () => {
    resHeads.n = 0;
    // The first reservations read is refused (suspended); every later one never answers.
    const { router } = await renderPage(page, { path: '/billing?view=servers', state: 'servers-res-banned-then-hang', shell: WITH_COMPUTER });
    await waitFor(() => expect(bands()).toHaveLength(1), { timeout: 10000 });
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await waitFor(() => expect(bands()).toHaveLength(1));
    act(() => checkStatus().click());
    await waitFor(() => expect(isOff(checkStatus())).toBe(true));
    await act(async () => {
      await router.navigate({ href: '/billing?view=servers' });
    });
    // No read has answered clean: the suspension stands on the Servers page too.
    await act(() => new Promise((r) => setTimeout(r, 500)));
    expect(bands()).toHaveLength(1);
    expect(isOff(addFunds())).toBe(true);
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await waitFor(() => expect(bands()).toHaveLength(1));
    // Leaving the page ended its check, so it can be asked again here. That is a new check: every read once more, nothing lifted and
    // nothing to be paid in while it has no answer.
    expect(isOff(addFunds())).toBe(true);
    expect(isOff(checkStatus())).toBe(false);
    const before = resHeads.n;
    act(() => checkStatus().click());
    await waitFor(() => expect(resHeads.n).toBe(before + 1));
    await waitFor(() => expect(isOff(checkStatus())).toBe(true));
    expect(bands()).toHaveLength(1);
    expect(isOff(addFunds())).toBe(true);
  });
});
