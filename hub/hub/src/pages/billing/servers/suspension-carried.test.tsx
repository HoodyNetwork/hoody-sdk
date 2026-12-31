// Vitest: Plans and Billing are two pages with one suspension. The orders are read on Plans only: a refusal found there (403
// ACCOUNT_BANNED, while the account read still says not banned) goes along to Billing, where money is paid in, and back. Only a full
// recheck that answers clean lifts it; another workspace, or a page opened later on, starts from nothing.
import { beforeEach,describe, expect, it } from 'vitest';
import { act, isOff, renderPage, screen, waitFor, within } from '@app/testing';
import { bump, setRealm } from '@core/ctx';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import plansPage from '../../plans/page';
import billingStrings from '../strings.en.json';
import { carriedSuspension, carrySuspension, type Held, leaveSuspension, NOT_HELD } from './data';
import { resHeads } from './fixtures';

/** Someone who has a computer: for who has none the page reads the setup state too (free/EndedServer.tsx), which reads the orders once
 *  more and would take the one refusal these tests count on. */
const WITH_COMPUTER = { realms: [], realmId: 'all', computers: [{ id: 'c1', name: 'atlas' }] };
const WAIT = { timeout: 10_000 };
const bands = () => screen.queryAllByText(billingStrings['band.suspendedTitle']);
const checkStatus = () => within(document.querySelector<HTMLElement>('[data-band="banned"]')!).getByRole('button', { name: billingStrings['band.checkStatus'] });
const addFunds = () => screen.getByRole('button', { name: billingStrings['addFunds.name'] });

// No case starts with what the one before it left.
beforeEach(() => { carrySuspension(NOT_HELD, true); });

/** Plans, its first read of the orders refused as suspended. */
async function refusedOnPlans(state: 'servers-res-banned-once' | 'servers-res-banned-then-hang') {
  resHeads.n = 0;
  const { router } = await renderPage(plansPage, { path: '/plans', state, shell: WITH_COMPUTER });
  await waitFor(() => expect(bands()).toHaveLength(1), WAIT);
  const go = async (href: string, title: string) => {
    await act(async () => { await router.navigate({ href }); });
    await screen.findByRole('heading', { level: 1, name: title }, WAIT);
    expect(router.state.location.pathname).toBe(href.split('?')[0]);
  };
  return {
    toBilling: () => go('/billing?view=wallet', billingStrings['view.wallet']),
    toPlans: () => go('/plans', billingStrings['view.plans']),
  };
}

/** The page says it once, and no money can be paid in. */
async function expectSuspended() {
  await waitFor(() => expect(bands()).toHaveLength(1), WAIT);
  expect(isOff(addFunds())).toBe(true);
}
async function expectOpen() {
  await waitFor(() => expect(bands()).toHaveLength(0), WAIT);
  await waitFor(() => expect(isOff(addFunds())).toBe(false), WAIT);
}

describe('a suspension found on Plans', () => {
  it('stands on Billing, where nothing reads the orders, and is still there back on Plans', async () => {
    const { toBilling, toPlans } = await refusedOnPlans('servers-res-banned-then-hang');
    const read = resHeads.n;
    await toBilling();
    await expectSuspended();
    // Carried, not found again: Billing asked for no orders.
    expect(resHeads.n).toBe(read);
    await toPlans();
    await expectSuspended();
  });

  it('is lifted on Billing by a full recheck that answers clean, and stays lifted back on Plans', async () => {
    const { toBilling, toPlans } = await refusedOnPlans('servers-res-banned-once');
    await toBilling();
    await expectSuspended();
    const read = resHeads.n;
    act(() => checkStatus().click());
    await expectOpen();
    expect(resHeads.n).toBeGreaterThan(read);
    await toPlans();
    // At once: Plans reads the orders itself and would lift an old suspension a moment later.
    expect(bands()).toHaveLength(0);
    await expectOpen();
  });

  it('is not lifted on Billing by a recheck without an answer', async () => {
    const { toBilling } = await refusedOnPlans('servers-res-banned-then-hang');
    await toBilling();
    await expectSuspended();
    const read = resHeads.n;
    act(() => checkStatus().click());
    await waitFor(() => expect(resHeads.n).toBe(read + 1), WAIT);
    await waitFor(() => expect(isOff(checkStatus())).toBe(true));
    await expectSuspended();
  });

  it('is not said of another workspace', async () => {
    const { toBilling } = await refusedOnPlans('servers-res-banned-then-hang');
    await toBilling();
    await expectSuspended();
    await act(async () => { setRealm('b'.repeat(24)); bump('switch'); });
    await waitFor(() => expect(bands()).toHaveLength(0), WAIT);
  });
});

describe('what goes along (carriedSuspension)', () => {
  const PLANS = true, BILLING = false;
  const held: Held = { ctx: 'a', banned: true, rejection: null, at: 100 };

  it('goes to the other page only, while the first is still drawn or was left a moment ago', () => {
    carrySuspension(held, PLANS);
    expect(carriedSuspension(BILLING, 1_000)).toBe(held);
    expect(carriedSuspension(PLANS, 1_000)).toBe(NOT_HELD);
    leaveSuspension(PLANS, 1_000);
    expect(carriedSuspension(BILLING, 1_000)).toBe(held);
    expect(carriedSuspension(BILLING, 5_999)).toBe(held);
    expect(carriedSuspension(BILLING, 6_000)).toBe(NOT_HELD);
  });

  it('the page left does not end what the page now drawn has found', () => {
    carrySuspension(held, PLANS);
    // Billing is drawn and takes it over before Plans says that it was left.
    carrySuspension(held, BILLING);
    leaveSuspension(PLANS, 1_000);
    expect(carriedSuspension(PLANS, 60_000)).toBe(held);
  });
});
