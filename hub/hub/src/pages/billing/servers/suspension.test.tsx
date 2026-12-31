// Vitest: one suspension for the whole Billing page. The Servers page reads the account state, the machines for rent, the
// balance and the orders: any of them saying the account is suspended (the account state, or a read refused 403
// ACCOUNT_BANNED) stops every way to buy on it (the cards, the rows of the list, the opened machine, Add funds), shows
// one band carrying the refusal, and the order window opened from it knows it too.
import { afterEach, describe, expect, it } from 'vitest';
import { act, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { commerce } from '@core';
import kitRoot from '@kit/strings.en.json';
import kit from '@kit/states/strings.en.json';
import { resetUnknownCheckouts } from '../data';
import words from '../lineup/strings.en.json';
import { PAY } from '../order/order.testing';
import orders from '../parts/orders/strings.en.json';
import page from '../page';
import billingStrings from '../strings.en.json';
import { NOT_HELD,holdSuspension, knownBalance } from './data';
import { resHeads } from './fixtures';

type Client = Awaited<ReturnType<typeof renderPage>>['queryClient'];
const WAIT = { timeout: 10_000 };
const OPENED = '/billing?view=servers&sel=l01';
const RENT_CHECK = '/billing?checkout=rent&item=l02&days=90&check=true';
/** Someone who has a computer: for who has none the page reads the setup state too (free/EndedServer.tsx), which reads the orders once
 *  more and would take an answer these tests count. */
const WITH_COMPUTER = { realms: [], realmId: 'all', computers: [{ id: 'c1', name: 'atlas' }] };
const BANNED = () => Object.assign(new Error('refused'), { status: 403, code: 'ACCOUNT_BANNED' });
const queries = (qc: Client, part: string) => qc.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes(part));
const details = () => screen.queryAllByRole('button', { name: kit['err.details'] });
const bands = () => screen.queryAllByText(billingStrings['band.suspendedTitle']);
/** Every TanStack read has settled (only the reservations walk, outside TanStack, may still be on its way). */
const idle = (qc: Client) => qc.getQueryCache().getAll().every((q) => q.state.fetchStatus === 'idle');
const checkStatus = () => within(document.querySelector<HTMLElement>('[data-band="banned"]')!).getByRole('button', { name: billingStrings['band.checkStatus'] });

const card = (name: string) => screen.getByRole('button', { name: words.get.replace('{{name}}', name) });
const rows = () => screen.getAllByRole('button', { name: new RegExp(`^${words.getNamed.replace('{{name}}', '')}`) });
const opened = () => screen.getByRole('button', { name: words.getThis });
/** Every way to buy on the page, each asked for by name, so one that is missing fails the test. */
const ways = () => [card('Plus'), card('Pro'), ...rows(), opened()];

/** The page with one machine opened, everything for sale. */
async function expectOpen() {
  await waitFor(() => expect(ways().filter(isOff)).toHaveLength(0), WAIT);
  expect(rows().length).toBeGreaterThan(1);
  expect(bands()).toHaveLength(0);
}

/** Nothing can be bought or paid in, the page says why once, and what is for sale can still be read. */
async function expectSuspended() {
  await waitFor(() => expect(bands()).toHaveLength(1), WAIT);
  await waitFor(() => expect(ways().every(isOff)).toBe(true), WAIT);
  expect(isOff(screen.getByRole('button', { name: billingStrings['addFunds.name'] }))).toBe(true);
  expect(screen.queryByRole('button', { name: words['open.fill'] })).toBeNull();
  expect(screen.queryByRole('button', { name: billingStrings['co.resend'] })).toBeNull();
}

/** The order window stops at its banned phase with nothing that could send. */
async function expectDrawerSuspended() {
  const drawer = await screen.findByRole('dialog');
  expect(await within(drawer).findByText(billingStrings['mkt.suspended'])).toBeInTheDocument();
  for (const name of [PAY.rent, billingStrings['action.tryAgain'], billingStrings['mkt.recoverNew'], billingStrings['mkt.rentAgain'], billingStrings['co.resend']])
    expect(within(drawer).queryByRole('button', { name })).toBeNull();
}

describe('every source of a suspension stops every way to buy on the Servers page', () => {
  const { maxAuto } = commerce.RES;
  afterEach(() => {
    commerce.RES.maxAuto = maxAuto;
  });

  it('a press on a row that is off opens no order window', async () => {
    const { router } = await renderPage(page, { path: OPENED, state: 'servers-banned' });
    await expectSuspended();
    for (const b of [card('Plus'), rows()[0]!, opened()]) await userEvent.click(b);
    expect(router.state.location.search).not.toHaveProperty('get');
    expect(router.state.location.search).not.toHaveProperty('checkout');
  });

  it('the account state says banned after the page showed', async () => {
    const { queryClient } = await renderPage(page, { path: OPENED });
    await expectOpen();
    await act(async () => {
      const qs = queries(queryClient, 'servers.account');
      expect(qs.length).toBeGreaterThan(0);
      for (const q of qs) q.setState({ data: { banned: true }, status: 'success', fetchStatus: 'idle' });
    });
    await expectSuspended();
    expect(details()).toHaveLength(0);
  });

  it.each(['servers.balance', 'offers'])('the %s read is refused as suspended', async (part) => {
    const { queryClient } = await renderPage(page, { path: OPENED });
    await expectOpen();
    await act(async () => {
      const qs = queries(queryClient, part);
      expect(qs.length).toBeGreaterThan(0);
      for (const q of qs) q.setState({ status: 'error', error: BANNED(), fetchStatus: 'idle' });
    });
    await expectSuspended();
  });

  it('the first read of the orders is refused as suspended', async () => {
    await renderPage(page, { path: OPENED, state: 'servers-res-banned' });
    await expectSuspended();
  });

  it('a later page of the orders (Load more) is refused as suspended', async () => {
    commerce.RES.maxAuto = 1;
    const { router } = await renderPage(page, { path: `${OPENED}&order=all`, state: 'servers-res-more-banned' });
    await userEvent.click(await within(await screen.findByRole('dialog', {}, WAIT)).findByRole('button', { name: orders.more }, WAIT));
    await waitFor(() => expect(bands()).toHaveLength(1), WAIT);
    await act(async () => {
      await router.navigate({ href: OPENED });
    });
    await expectSuspended();
  });
});

describe('a suspension stands until a full recheck clears it', () => {
  // The reservations walk (outside TanStack) forgets its refusal when it reads again: Check status and a return visit
  // to the page start a new walk. The suspension it found stays, for the account, realm and generation, until every
  // read has answered again with no banned state and no 403 ACCOUNT_BANNED.
  it('Check status after a refusal of the orders: while they are read again nothing can be bought, and the order window stops', async () => {
    resHeads.n = 0;
    const { queryClient, router } = await renderPage(page, { path: OPENED, state: 'servers-res-banned-then-hang', shell: WITH_COMPUTER });
    await expectSuspended();
    act(() => checkStatus().click());
    // Once: the page reads its own orders again, nothing beside it does.
    await waitFor(() => expect(resHeads.n).toBe(2));
    await waitFor(() => expect(idle(queryClient)).toBe(true));
    await expectSuspended();
    expect(resHeads.n).toBe(2);
    await act(async () => {
      await router.navigate({ href: RENT_CHECK });
    });
    await expectDrawerSuspended();
  });

  it('a return visit after a refusal of the orders: still suspended while they are read again, and the order window stops', async () => {
    resHeads.n = 0;
    const { queryClient, router } = await renderPage(page, { path: OPENED, state: 'servers-res-banned-then-hang', shell: WITH_COMPUTER });
    await expectSuspended();
    await act(async () => {
      await router.navigate({ href: '/billing?view=documents' });
    });
    await act(async () => {
      await router.navigate({ href: OPENED });
    });
    await waitFor(() => expect(resHeads.n).toBe(2));
    await waitFor(() => expect(idle(queryClient)).toBe(true));
    await expectSuspended();
    await act(async () => {
      await router.navigate({ href: RENT_CHECK });
    });
    await expectDrawerSuspended();
  });

  it('a full recheck that answers clean lifts it: everything is for sale again and no band', async () => {
    resHeads.n = 0;
    await renderPage(page, { path: OPENED, state: 'servers-res-banned-once', shell: WITH_COMPUTER });
    await expectSuspended();
    act(() => checkStatus().click());
    await expectOpen();
  });
});

describe('a poll of a pending order refused as suspended', () => {
  const { intervalMs } = commerce.RES;
  afterEach(() => {
    commerce.RES.intervalMs = intervalMs;
  });

  it('the orders read clean, then the poll is refused: one band with its details, nothing for sale, and the order window stops', async () => {
    commerce.RES.intervalMs = 50;
    const { queryClient, router } = await renderPage(page, { path: OPENED, state: 'servers-res-poll-banned' });
    await expectSuspended();
    expect(details().length).toBeGreaterThan(0);
    await waitFor(() => expect(idle(queryClient)).toBe(true));
    await act(async () => {
      await router.navigate({ href: RENT_CHECK });
    });
    await expectDrawerSuspended();
  });
});

describe('the held suspension (holdSuspension)', () => {
  const f = (o: Partial<{ banned: boolean; rejection: unknown; answeredAt: number }>) => ({ banned: false, rejection: null, answeredAt: 0, ...o });
  it('stays until every read answered clean after it was found; another context starts over', () => {
    const r = BANNED();
    const h = holdSuspension(NOT_HELD, 'a', f({ banned: true, rejection: r }), 100);
    expect(h).toEqual({ ctx: 'a', banned: true, rejection: r, at: 100 });
    expect(holdSuspension(h, 'a', f({}), 200)).toBe(h);
    expect(holdSuspension(h, 'a', f({ answeredAt: 100 }), 200)).toBe(h);
    expect(holdSuspension(h, 'a', f({ answeredAt: 150 }), 200)).toEqual({ ...NOT_HELD, ctx: 'a' });
    expect(holdSuspension(h, 'b', f({}), 200)).toEqual({ ...NOT_HELD, ctx: 'b' });
    expect(holdSuspension(h, 'a', f({ banned: true, rejection: r }), 300)).toBe(h);
  });
});

describe('one banned band, with the refusal behind it', () => {
  it('the account banned and a read refused as suspended: one band, and it offers that refusal in its details', async () => {
    const { queryClient } = await renderPage(page, { path: OPENED });
    await expectOpen();
    await act(async () => {
      for (const q of queries(queryClient, 'servers.account')) q.setState({ data: { banned: true }, status: 'success', fetchStatus: 'idle' });
      for (const q of queries(queryClient, 'offers')) q.setState({ status: 'error', error: BANNED(), fetchStatus: 'idle' });
    });
    await expectSuspended();
    const band = document.querySelector<HTMLElement>('[data-band="banned"]')!;
    act(() => within(band).getByRole('button', { name: kit['err.details'] }).click());
    expect(within(await screen.findByRole('dialog')).getByText('ACCOUNT_BANNED')).toBeInTheDocument();
  });
});

describe('a balance that is not current is not known', () => {
  const q = (o: Partial<{ data: unknown; error: unknown; isFetching: boolean }>) => ({ data: { cents: 1 }, error: null, isFetching: false, ...o });
  /** The opened machine's line of what the wallet holds. */
  const wallet = () => screen.queryByText(words['open.wallet'], { selector: 'dt' })?.nextElementSibling?.textContent ?? null;
  const missing = () => screen.queryByText(words['open.missing'], { selector: 'dt' });
  const known = () => waitFor(() => expect(wallet()).toBe('$42.50'), WAIT);

  it('only a current answer is known: not a failed refetch, not a read on its way', () => {
    expect(knownBalance(q({}), false)).toEqual({ cents: 1 });
    expect(knownBalance(q({ error: new Error('x') }), false)).toBeUndefined();
    expect(knownBalance(q({ isFetching: true }), false)).toBeUndefined();
    expect(knownBalance(q({}), true)).toBeUndefined();
  });

  // The opened machine says the wallet's amount of the page's head, one number for both (a failed read: page.errors.test).
  it('a new amount in the wallet shows in the opened machine at once, and what was missing goes', async () => {
    const { queryClient } = await renderPage(page, { path: OPENED });
    await known();
    expect(missing()?.nextElementSibling?.textContent).toBe('$26.50');
    const qs = queryClient.getQueryCache().getAll().filter((x) => x.queryKey[0] === 'fx' && x.queryKey[2] === 'balance');
    expect(qs.length).toBeGreaterThan(0);
    await act(async () => {
      for (const x of qs) queryClient.setQueryData(x.queryKey, { ...(x.state.data as Record<string, string>), general: '100.00' });
    });
    await waitFor(() => expect(wallet()).toBe('$100'), WAIT);
    expect(missing()).toBeNull();
  });

  it('an answer cached from an earlier visit is read again on return, and shown as known only once answered', async () => {
    const { queryClient, router } = await renderPage(page, { path: OPENED });
    await known();
    const qs = queries(queryClient, 'servers.balance');
    await act(async () => {
      for (const x of qs) x.setState({ dataUpdatedAt: 1 });
      await router.navigate({ href: '/billing?view=documents' });
    });
    await act(async () => {
      await router.navigate({ href: OPENED });
    });
    await waitFor(() => expect(qs.every((x) => x.state.dataUpdatedAt > 1)).toBe(true), WAIT);
    await known();
  });
});

describe('the order window opened from a suspended Servers page', () => {
  // Check again on an unknown rent or reserve navigates to the checkout without view=servers: the suspension the page
  // found stays, and the window stops at its banned phase with nothing that could send (no Confirm, Try again, Start
  // over or Rent again).
  it.each([
    ['rent', '/billing?checkout=rent&item=l02&days=90&check=true'],
    ['reserve', '/billing?checkout=reserve&item=o01&days=30&check=true'],
  ])('%s', async (_kind, to) => {
    const { router } = await renderPage(page, { path: OPENED, state: 'servers-banned' });
    await expectSuspended();
    await act(async () => {
      await router.navigate({ href: to });
    });
    await expectDrawerSuspended();
  });
});

describe('a suspension found behind an open checkout keeps its unknown outcome', () => {
  // The page stays mounted behind the order window and its own reads go on. The purchase was sent and its answer never
  // came; then one of those reads is refused 403 ACCOUNT_BANNED and suspends the page. The window still says the
  // purchase may have gone through and offers the read-only Check again, with the suspended line, and nothing that could
  // send; the banned body never replaces it.
  const sendUnknown = async (path: string, state: string) => {
    resetUnknownCheckouts();
    const { queryClient } = await renderPage(page, { path, state });
    const drawer = await screen.findByRole('dialog');
    expect(await within(drawer).findByRole('checkbox')).toBeChecked();
    await userEvent.click(within(drawer).getByRole('button', { name: PAY.rent }));
    await waitFor(() => expect(drawer.querySelector('[data-outcome="pending"]')).not.toBeNull());
    return { queryClient, drawer };
  };
  /** A read of the page behind the window is refused as suspended. */
  const refuseBehind = async (queryClient: Client) => {
    await act(async () => {
      for (const q of queries(queryClient, 'stock')) q.setState({ status: 'error', error: BANNED(), fetchStatus: 'idle' });
    });
    await waitFor(() => expect(bands()).toHaveLength(1));
  };
  const nothingSends = (drawer: HTMLElement) => {
    for (const name of [PAY.rent, billingStrings['action.tryAgain'], billingStrings['mkt.recoverNew'], billingStrings['mkt.rentAgain'], billingStrings['co.resend']])
      expect(within(drawer).queryByRole('button', { name })).toBeNull();
  };
  const keeps = async (drawer: HTMLElement, body: string) => {
    expect(await within(drawer).findByText(billingStrings['mkt.suspended'])).toBeInTheDocument();
    expect(within(drawer).getByText(body)).toBeInTheDocument();
    expect(within(drawer).queryByText(billingStrings['band.suspendedBody'])).toBeNull();
    expect(within(drawer).getByRole('button', { name: kitRoot['outcome.pending.check'] })).toBeEnabled();
    nothingSends(drawer);
  };

  // Rent only here: every fixture reservation costs more than the fixture wallet holds. The window's rule is the same
  // for both kinds; the live hook's tests cover the reserve (checkout-live-hook.test.tsx).
  it('rent: unknown', async () => {
    const { queryClient, drawer } = await sendUnknown('/billing?view=servers&checkout=rent&item=l06&days=30', 'send-unknown');
    await refuseBehind(queryClient);
    await keeps(drawer, billingStrings['mkt.indeterminateRent']);
  });

  // The page lifts its suspension once every read answers clean again,
  // but the window that met it stays suspended for its life: no send control comes back in it.
  it('rent: the page suspension lifts after a clean recheck, the open window stays suspended', async () => {
    const { queryClient, drawer } = await sendUnknown('/billing?view=servers&checkout=rent&item=l06&days=30', 'send-unknown');
    await refuseBehind(queryClient);
    await keeps(drawer, billingStrings['mkt.indeterminateRent']);
    // The band's Check status reads everything again, and every read now answers clean.
    act(() => checkStatus().click());
    await waitFor(() => expect(bands()).toHaveLength(0), { timeout: 10000 });
    await keeps(drawer, billingStrings['mkt.indeterminateRent']);
  });

  it('rent: not found after Check again', async () => {
    const { queryClient, drawer } = await sendUnknown('/billing?view=servers&checkout=rent&item=l06&days=30', 'send-unknown-notfound');
    await userEvent.click(within(drawer).getByRole('button', { name: kitRoot['outcome.pending.check'] }));
    expect(await within(drawer).findByText(billingStrings['mkt.notFoundMsg'])).toBeInTheDocument();
    await refuseBehind(queryClient);
    await keeps(drawer, billingStrings['mkt.notFoundMsg']);
  });
});
