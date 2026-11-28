// Vitest: a suspension Bare metal found (its reservations read refused 403 ACCOUNT_BANNED) is held by the page after
// the person moves to Wallet & usage, and only a full recheck lifts it. Check status there reads every Bare metal read
// again (not only Billing's identity), so a clean answer clears the band and gives Add funds back; one still refused
// keeps it.
import { describe, expect, it } from 'vitest';
import { act, isOff, renderPage, screen, waitFor, within } from '@app/testing';
import page from '../page';
import billingStrings from '../strings.en.json';
import { resHeads } from './fixtures';

const bands = () => screen.queryAllByText(billingStrings['band.suspendedTitle']);
const checkStatus = () => within(document.querySelector<HTMLElement>('[data-band="banned"]')!).getByRole('button', { name: billingStrings['band.checkStatus'] });
const addFunds = () => screen.getAllByRole('button', { name: billingStrings.addFunds })[0] as HTMLElement;

describe('Check status outside Bare metal', () => {
  it('a clean full recheck from Wallet & usage lifts a suspension Bare metal found', async () => {
    resHeads.n = 0;
    const { router } = await renderPage(page, { path: '/billing?view=servers', state: 'servers-res-banned-once' });
    await waitFor(() => expect(bands()).toHaveLength(1), { timeout: 10000 });
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    // Held after the view unmounted: still suspended on Wallet & usage.
    await waitFor(() => expect(bands()).toHaveLength(1));
    await waitFor(() => expect(addFunds()).toBeDisabled());
    act(() => checkStatus().click());
    await waitFor(() => expect(bands()).toHaveLength(0), { timeout: 10000 });
    await waitFor(() => expect(addFunds()).toBeEnabled());
    // The reservations walk was read again (its first answer was the refusal).
    expect(resHeads.n).toBeGreaterThanOrEqual(2);
  });

  it('leaving for Bare metal while a recheck is out ends it: back on Wallet & usage, Check status is not left spinning', async () => {
    resHeads.n = 0;
    // The first reservations read is refused (suspended); the recheck's read then never answers.
    const { router } = await renderPage(page, { path: '/billing?view=servers', state: 'servers-res-banned-then-hang' });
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
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await waitFor(() => expect(bands()).toHaveLength(1));
    await waitFor(() => expect(isOff(checkStatus())).toBe(false));
  });
});
