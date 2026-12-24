// Vitest: GET /mail/plans through the REAL read (core, data.ts's select, parseMailPlans) on the billing page mounted in
// the app's router (as renderPage does) on core/test/env's booted tab, the kit Toaster mounted beside it.
//   - A valid answer (the positive control): the Free row's email line says the free server's email.
//   - An answer of another shape: once the read has SETTLED (an error for an answer that throws, a success that names no
//     plan for one whose tier lacks its keys), the email line is a dash, the page draws on (the Free row, its link),
//     the line for no server is not drawn, and nothing is raised: the alerts and the toast region are exactly the valid
//     answer's, read in the same test and harness just before (the harness answers every other read with an empty list,
//     which has alerts of its own).
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the billing page in the app's router, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the billing page in the app's router, not page code
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { createElement, Fragment } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Toaster, closeToast, showToast } from '@kit';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
// eslint-disable-next-line hub/page-boundaries -- mounts the billing page in the app's router (as renderPage does), on the real core
import { buildRouter } from '../../app/router';
import page from './page';
import strings from './strings.en.json';

vi.mock('./data', async (orig) => {
  const a: Record<string, unknown> = await orig();
  return {
    ...a,
    useCheckout: a.useCheckoutLive,
    useListing: a.useListingLive,
    useUnknownCheckouts: a.useUnknownCheckoutsLive,
    useTopUp: a.useTopUpLive,
    useTopUpHeld: a.useTopUpHeldLive,
    usePaymentReturn: a.usePaymentReturnLive,
    leaveTo: () => undefined,
  };
});

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};
/** The email line's value (EmailLine): the words, or a dash. */
const fact = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-fact="email"] [data-fact-value]')!;

/** The answer GET /mail/plans gives on a real API (the keys the cards read, the API's example values). */
const VALID = {
  data: {
    tiers: {
      no_server: { max_mailboxes: 1, custom_domains_allowed: false, max_custom_domains: 0, sending_mode: 'none', sends_per_account_per_day: 0, storage_per_mailbox_mb: 100, retention_days_max: 30, forwarding_allowed: false, send_ramp_start: null },
      free: { max_mailboxes: 3, custom_domains_allowed: false, max_custom_domains: 0, sending_mode: 'full', sends_per_account_per_day: 5, storage_per_mailbox_mb: 500, retention_days_max: 180, forwarding_allowed: false, send_ramp_start: null },
      paid: { max_mailboxes: 10, custom_domains_allowed: true, max_custom_domains: 5, sending_mode: 'full', sends_per_account_per_day: 500, storage_per_mailbox_mb: 2048, retention_days_max: 'none', forwarding_allowed: true, send_ramp_start: 50 },
      bare_metal: { max_mailboxes: 100, custom_domains_allowed: true, max_custom_domains: 50, sending_mode: 'full', sends_per_account_per_day: 2000, storage_per_mailbox_mb: 10240, retention_days_max: 'none', forwarding_allowed: true, send_ramp_start: 100 },
    },
    plans: [
      { kind: 'no_server', tier: 'no_server' }, { kind: 'free_server', tier: 'free' },
      { kind: 'subserver_plan', tier: 'paid' }, { kind: 'server_rental', tier: 'bare_metal' },
    ],
  },
};

let mailPlansCalls = 0;
/** The page on /billing with GET /mail/plans answering `answer`; resolves the Free row once drawn. */
async function open(answer: unknown): Promise<HTMLElement> {
  mailPlansCalls = 0;
  onFetch((c) => {
    if (new URL(c.url, 'https://hub.test').pathname.endsWith('/mail/plans')) {
      mailPlansCalls += 1;
      return { status: 200, body: answer };
    }
    if (c.url.includes('/users/me/free-tier-status')) return { status: 200, body: { data: { claim_blocked_reason: 'already_claimed' } } };
    return { status: 200, body: { data: [] } };
  });
  const history = createMemoryHistory({ initialEntries: ['/billing'] });
  const router = buildRouter([page], { queryClient, shell: false, history });
  await act(async () => {
    render(createElement(Fragment, null, createElement(Toaster), createElement(QueryClientProvider, { client: queryClient }, createElement(RouterProvider, { router }))));
    await router.load();
  });
  await act(flush);
  return screen.findByRole('group', { name: strings['plans.free'] }, { timeout: 15_000 });
}

/** The status of the page's mailPlans read: 'pending' until it settles. */
const mailPlansStatus = (): string | undefined =>
  queryClient.getQueryCache().findAll({ predicate: (q) => q.queryKey[0] === 'hub' && q.queryKey[5] === 'billing' && q.queryKey[6] === 'mailPlans' })[0]?.state.status;

/** What the screen raised: every alert's text and the toast region's text (null: no region, so no toast up). */
const raised = () => ({
  alerts: screen.queryAllByRole('alert').map((a) => a.textContent ?? '').sort(),
  toasts: document.querySelector('[data-hub-toasts]')?.textContent ?? null,
});

/** A fresh tab: every test starts here itself (no shared hook). */
function fresh(): void {
  cleanup();
  boot();
  queryClient.clear();
}

/** The valid answer in this harness: the Free row's value shown, then what the screen raised; the screen is cleared.
 *  The email line is asserted first and at once (it is drawn with the row, a dash while the read is on its way): where
 *  there is no email line the test fails here by its own name, never in a wait. */
async function control(): Promise<ReturnType<typeof raised>> {
  fresh();
  const free = await open(VALID);
  const row = fact(free);
  await waitFor(() => expect(mailPlansStatus()).toBe('success'), { timeout: 15_000 });
  expect(mailPlansCalls).toBeGreaterThanOrEqual(1);
  await waitFor(() => expect(row).toHaveTextContent(/^3 mailboxes @hoody\.email · 5 emails a day$/));
  expect(await screen.findByText(/^Without a server: 1 mailbox @hoody\.email · receive only$/)).toBeVisible();
  await act(flush);
  const r = raised();
  fresh();
  return r;
}

/** One answer of another shape, after the valid answer in the same test: the read settles as `settled`, then a dash,
 *  the page drawn, nothing raised beyond the valid answer's. */
async function malformed(answer: unknown, settled: 'error' | 'success'): Promise<void> {
  const valid = await control();
  const free = await open(answer);
  const row = fact(free);
  await waitFor(() => expect(mailPlansStatus()).toBe(settled), { timeout: 15_000 });
  await act(flush);
  expect(mailPlansCalls).toBeGreaterThanOrEqual(1);
  expect(row).toHaveTextContent(/^—$/);
  expect(within(free).getByRole('link', { name: strings['plans.freeDetails'] })).toBeVisible();
  expect(screen.queryByText(/^Without a server:/)).toBeNull();
  expect(raised()).toEqual(valid);
}

describe('GET /mail/plans through the real read', () => {
  it('a valid answer: the Free row says the free server\'s email (the positive control)', async () => {
    const r = await control();
    // No toast: the kit's region (react-aria's ToastRegion) is drawn only while a toast is up.
    expect(r.toasts).toBeNull();
    // The detector works in this harness: a toast raised here shows in the region, so "nothing raised" below (null on
    // both sides) is not vacuous. The toast is closed, and seen gone from the still-mounted page (the shared queue holds
    // nothing for the next test), before the tab is made fresh.
    await open(VALID);
    const key = showToast({ title: 'Detector check' });
    try {
      await waitFor(() => expect(document.querySelector('[data-hub-toasts]')?.textContent ?? '').toContain('Detector check'));
    } finally {
      closeToast(key);
    }
    await waitFor(() => expect(document.querySelector('[data-hub-toasts]')).toBeNull());
    fresh();
  });

  it('tiers not an object: once the read settled (error), a dash in the email line, the page drawn, nothing raised', async () => {
    await malformed({ data: { tiers: 'paid', plans: [{ kind: 'free_server', tier: 'paid' }] } }, 'error');
  });

  it('no plans list: once the read settled (error), a dash in the email line, the page drawn, nothing raised', async () => {
    await malformed({ data: { tiers: {} } }, 'error');
  });

  it('no data at all: once the read settled (error), a dash in the email line, the page drawn, nothing raised', async () => {
    await malformed({ nothing: true }, 'error');
  });

  it('a tier missing its keys: once the read settled (success), a dash in the email line, the page drawn, nothing raised', async () => {
    await malformed({ data: { tiers: { free: { max_mailboxes: '3' } }, plans: [{ kind: 'free_server', tier: 'free' }] } }, 'success');
  });
});
