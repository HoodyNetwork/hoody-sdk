// Exercise the actual wallet list, including its controls. A plan changes the
// subscription id. A dedicated server opens the rental id for a separate review.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freeTierRoute, setupFixtures } from '@core';
import availability from '@kit/states/strings.en.json';
import type * as BillingData from './data';
import { extendSent, resetExtendFixture } from './fixtures';
import { day } from './logic';
import { extendedEnd } from './extend-logic';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';
import ext from './parts/ExtendDialog.strings.en.json';

const sends = vi.hoisted(() => vi.fn());
vi.mock('./data', async (original) => {
  const data = await original<typeof BillingData>();
  return {
    ...data,
    useAutoRenew: () => {
      const change = data.useAutoRenew();
      return { ...change, run: (vars: Parameters<typeof change.run>[0]) => {
        sends(vars);
        return change.run(vars);
      } };
    },
  };
});

const timeout = { timeout: 15000 };
const open = async (state: string) => {
  await renderPage(page, { path: '/billing?view=wallet', state });
  return screen.findByRole('region', { name: strings['subs.heading'] }, timeout);
};
async function server(section: HTMLElement, name: string) {
  const table = await within(section).findByRole('table', { name: strings['subs.heading'] }, timeout);
  return waitFor(() => {
    const row = within(table).getAllByRole('row').find((r) => r.textContent?.includes(name));
    expect(row).toBeDefined();
    return row!;
  }, timeout);
}
const extend = (row: HTMLElement) => within(row).getByRole('button', { name: /Extend rental for Tokyo Workshop/i });
const toggle = (row: HTMLElement) => within(row).getByRole('switch', { name: 'Auto-renew for Swift Otter (Plus)' });

beforeEach(() => {
  resetExtendFixture();
  sends.mockClear();
});
afterEach(resetExtendFixture);

describe('Your servers', { timeout: 45000 }, () => {
  it('shows the plan invitation only for a confirmed empty account', async () => {
    // The old API (no owner policy in the answer): today's empty table and its See plans.
    const s = await open('empty');
    expect(await within(s).findByText(strings['noSubs.title'], {}, timeout)).toBeVisible();
    expect(within(s).getByRole('button', { name: strings.seePlans })).toBeVisible();
    expect(within(s).queryByRole('link', { name: availability['availability.get'] })).toBeNull();
    expect(await screen.findByText(strings['ai.usage'])).toBeVisible();
  });

  it('an empty account that can not get the Free plan gets one way to a server, and nothing about funds', async () => {
    const s = await open('buyer');
    expect(await within(s).findByRole('link', { name: availability['availability.get'] }, timeout)).toHaveAttribute('href', '#/billing?view=plans#plans');
    expect(within(s).getAllByText(availability['availability.unavailable'], { exact: false })).toHaveLength(1);
    expect(s.querySelector('a[href*="sheet=funds"]')).toBeNull();
  });

  it('an empty list of an account whose free server is there: no link to this same list, and Refresh reads the list again', async () => {
    const { queryClient } = await renderPage(page, { path: '/billing?view=wallet', state: 'buyer',
      rules: setupFixtures('owned', { full: true }).filter((r) => r.route === (freeTierRoute as unknown)) });
    // The sample state answers the list of rentals itself, not a request, so its answers are counted.
    const reads = () => queryClient.getQueryCache().getAll().filter((q) => q.queryKey.includes('kinds')).reduce((n, q) => n + q.state.dataUpdateCount, 0);
    const s = await screen.findByRole('region', { name: strings['subs.heading'] }, timeout);
    const refresh = await within(s).findByRole('button', { name: availability['availability.refresh'] }, timeout);
    expect(within(s).getByText(strings['noSubs.title'])).toBeVisible();
    expect(s.querySelector('a[href*="#subscriptions"]')).toBeNull();
    expect(s).not.toHaveTextContent(availability['availability.owned']);
    const before = reads();
    expect(before).toBeGreaterThan(0);
    await userEvent.click(refresh);
    await waitFor(() => expect(reads()).toBeGreaterThan(before), timeout);
  });

  it('an empty account whose AI usage read is refused still gets the plan invitation, not a Refresh', async () => {
    const s = await open('empty-usage-forbidden');
    expect(await within(s).findByText(strings['noSubs.title'], {}, timeout)).toBeVisible();
    expect(s).not.toHaveTextContent(strings['servers.check']);
  });

  it('free only has no charge, renewal or payment action', async () => {
    const s = await open('plans-free-only');
    const row = await server(s, 'Vivid Hawk');
    // Each fact stands under its own header, and a cell with nothing to say has a dash, never nothing.
    const cells = within(row).getAllByRole('cell').map((c) => c.textContent);
    expect(cells).toEqual(expect.arrayContaining([strings['servers.freePlan'], strings['plans.free'], strings['servers.free'], '$0', '—']));
    expect(within(row).queryByRole('switch')).toBeNull();
    expect(within(row).queryByRole('button')).toBeNull();
    expect(s).not.toHaveTextContent(strings['noSubs.title']);
  });

  it('dedicated only explains manual renewal beside the end date and opens the correct rental without sending', async () => {
    const s = await open('wallet-dedicated');
    const row = await server(s, 'Tokyo Workshop');
    expect(s).toHaveTextContent(strings['servers.manualHint']);
    expect(row).toHaveTextContent(strings['servers.dedicated']);
    expect(row).toHaveTextContent(strings['servers.manual']);
    expect(row).toHaveTextContent(/Rental ends \w+ \d+, \d{4}/);
    expect(row).toHaveTextContent('Up to $35.00 for 30 more days');
    expect(within(s).queryByRole('switch')).toBeNull();
    expect(s).not.toHaveTextContent(strings['noSubs.title']);
    await userEvent.click(extend(row));
    const dialog = await screen.findByRole('dialog', { name: 'Extend Tokyo Workshop' }, timeout);
    const confirm = await within(dialog).findByRole('button', { name: ext['ext.confirm'] }, timeout);
    expect(extendSent).toHaveLength(0);
    await waitFor(() => expect(confirm).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), timeout);
    expect(extendSent).toMatchObject([{ additional_days: 30, max_charge_cents: 3500 }]);
    const sent = extendSent[0] as { expected_rental_end: string };
    const after = day(new Date(extendedEnd(Date.parse(sent.expected_rental_end), 30)).toISOString());
    await waitFor(() => expect(s).toHaveTextContent('Rental ends ' + after), timeout);
    expect(sends).not.toHaveBeenCalled();
  });

  it('the dedicated and free pair from usage also appears in billing with a one-cent wallet', async () => {
    const s = await open('wallet-dedicated-free');
    const row = await server(s, 'Swift Hound');
    expect(row).toHaveTextContent('Add $34.99');
    expect(within(row).getByRole('button', { name: 'Extend rental for Swift Hound' })).toBeVisible();
    expect(await server(s, 'Neon Jackal')).toHaveTextContent(strings['servers.free']);
    const usage = screen.getByRole('region', { name: strings['aiu.title'] });
    expect(usage).toHaveTextContent('Swift Hound');
    expect(usage).toHaveTextContent('Neon Jackal');
    expect(s).not.toHaveTextContent(/free-coral-macaw|paid-[a-f0-9]{24}/i);
    expect(within(s).queryByRole('row', { name: /free-coral-macaw|paid-[a-f0-9]{24}/i })).toBeNull();
    expect(within(s).getAllByRole('row').filter((r) => r.querySelector('td'))).toHaveLength(2);
    expect(s).not.toHaveTextContent(strings['noSubs.title']);
    expect(within(s).queryByRole('switch')).toBeNull();
  });

  it('shows one joined row per server even with all three kinds', async () => {
    const s = await open('many');
    expect(await server(s, 'Swift Otter')).toHaveTextContent('Plus plan');
    expect(await server(s, 'Tokyo Workshop')).toHaveTextContent(strings['servers.dedicated']);
    expect(await server(s, 'Vivid Hawk')).toHaveTextContent(strings['plans.free']);
    expect(within(s).getAllByRole('row').filter((r) => r.querySelector('td'))).toHaveLength(6);
  });

  it('a paid plan shows its yearly charge and asks before turning renewal off', async () => {
    const s = await open('wallet-plan');
    const row = await server(s, 'Swift Otter');
    expect(row).toHaveTextContent('Renews yearly on');
    expect(row).toHaveTextContent('$100.00');
    expect(toggle(row)).toBeChecked();
    await userEvent.click(toggle(row));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Swift Otter (Plus) keeps running until');
    expect(sends).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    expect(sends).toHaveBeenCalledExactlyOnceWith({ id: 'a1b2c3d4e5f60718293a4b01', auto_renew: false });
  });

  it('with renewal off and too little money states both steps, and the switch enables the right subscription directly', async () => {
    const s = await open('wallet-off-short');
    const row = await server(s, 'Swift Otter');
    expect(s).toHaveTextContent(strings['servers.planHint']);
    expect(row).toHaveTextContent('stops a day later');
    expect(row).toHaveTextContent('Turn on auto-renew and add $9.99');
    expect(toggle(row)).not.toBeChecked();
    await userEvent.click(toggle(row));
    expect(sends).toHaveBeenCalledExactlyOnceWith({ id: 'a1b2c3d4e5f60718293a4b01', auto_renew: true });
    expect(extendSent).toHaveLength(0);
  });

  it('a renewal due on a short wallet calls for funds, not a second opt-in', async () => {
    const s = await open('wallet-due');
    const row = await server(s, 'Swift Otter');
    expect(row).toHaveTextContent('Renews monthly on');
    expect(row).toHaveTextContent('Add $9.99 before this renewal.');
    expect(toggle(row)).toBeChecked();
  });

  it('an unpaid server offers payment in place of a renewal switch', async () => {
    const s = await open('wallet-unpaid');
    const row = await server(s, 'Bright Lynx');
    expect(row).toHaveTextContent('Unpaid since');
    expect(within(row).getByRole('button', { name: /Pay now/ })).toBeVisible();
    expect(within(row).queryByRole('switch')).toBeNull();
  });

  it('suspension keeps both kinds readable and prevents changes', async () => {
    const s = await open('banned');
    expect(await screen.findByRole('button', { name: strings['band.checkStatus'] })).toBeVisible();
    const plan = await server(s, 'Swift Otter');
    const rental = await server(s, 'Tokyo Workshop');
    for (const control of [toggle(plan), extend(rental)]) {
      expect(control).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(control);
    }
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sends).not.toHaveBeenCalled();
  });

  it('a failed rentals read keeps the usage name with no invented price or action', async () => {
    const s = await open('wallet-rentals-error');
    const row = await server(s, 'Tokyo Workshop');
    expect(row).toHaveTextContent(strings['servers.unknown']);
    expect(row).not.toHaveTextContent('$');
    expect(s).not.toHaveTextContent(strings['noSubs.title']);
    expect(within(row).queryByRole('button')).toBeNull();
    expect(within(row).queryByRole('switch')).toBeNull();
  });

  it.each([links.plans, links.servers()])('links directly to the server list from %s without a plan', async (path) => {
    await renderPage(page, { path, state: 'wallet-dedicated' });
    const link = await screen.findByRole('link', { name: strings['overview.manage'] }, timeout);
    await userEvent.click(link);
    expect(await screen.findByRole('button', { name: /Extend rental for Tokyo Workshop/ }, timeout)).toBeVisible();
  });
});
