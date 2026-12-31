// "Your servers" on Wallet & usage with its controls: each server is one row, and pressing it opens how it is paid and
// what can be changed. A plan changes the subscription id. A dedicated server opens the rental id for a separate review.
// (The way here from the Servers page: parts/have/have.test.tsx.)
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freeTierRoute, setupFixtures } from '@core';
import availability from '@kit/states/strings.en.json';
import type * as BillingData from './data';
import { extendSent, resetExtendFixture } from './fixtures';
import { day } from './logic';
import { extendedEnd } from './extend-logic';
import page from './page';
import strings from './strings.en.json';
import ext from './parts/ExtendDialog.strings.en.json';
import usageWords from './usage/strings.en.json';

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
/** The row of that name, and what stands under it once it is pressed. */
async function server(section: HTMLElement, name: string) {
  const press = await within(section).findByRole('button', { name }, timeout);
  if (press.getAttribute('aria-expanded') !== 'true') await userEvent.click(press);
  await waitFor(() => expect(within(section).getByRole('button', { name })).toHaveAttribute('aria-expanded', 'true'), timeout);
  const card = within(section).getByRole('button', { name }).closest('li')!;
  const more = card.nextElementSibling as HTMLElement;
  await waitFor(() => expect(more).toHaveTextContent(strings['more.pay']), timeout);
  return { card, more };
}
const names = (section: HTMLElement) => within(section).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
/** Offered once: in the row while it is the next thing to do, else under it. */
const extend = (section: HTMLElement, name = 'Tokyo Workshop') => within(section).getByRole('button', { name: `Extend rental for ${name}` });
const toggle = (more: HTMLElement) => within(more).getByRole('switch', { name: 'Auto-renew for Swift Otter (Plus)' });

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

  it('one that was not renewed says when it stops, and its button keeps it after naming what is paid now', async () => {
    const s = await open('stops-soon');
    const { card } = await server(s, 'Bright Lynx');
    expect(names(s)[0]).toBe('Bright Lynx');
    expect(card).toHaveTextContent(strings['own.stops']);
    const press = screen.getAllByRole('button', { name: 'Turn on auto-renew for Bright Lynx' });
    expect(press).toHaveLength(2);
    expect(screen.getByText(/^Auto-renew pays the \$10\.00 from your \$42\.50\.$/)).toBeVisible();
    await userEvent.click(within(card).getByRole('button', { name: 'Turn on auto-renew for Bright Lynx' }));
    const dialog = await screen.findByRole('alertdialog', { name: strings['servers.renewOnTitle'] });
    expect(dialog).toHaveTextContent('$10.00 is taken from your wallet within about a minute.');
    expect(sends).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on, pay $10.00 now' }));
    await waitFor(() => expect(sends).toHaveBeenCalledTimes(1), timeout);
    expect(sends.mock.calls[0]![0]).toMatchObject({ id: 'a1b2c3d4e5f60718293a4b02' });
  });

  it('one that was not renewed and is not covered leads to Add funds, never to a switch that can not pay', async () => {
    const s = await open('stops-soon-short');
    const { card } = await server(s, 'Bright Lynx');
    expect(card).toHaveTextContent('$4.00 short');
    expect(within(card).getByRole('button', { name: strings.addFunds })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Turn on auto-renew for Bright Lynx' })).toBeNull();
  });

  it('an empty account that can not get the Free plan gets one way to a server, and nothing about funds', async () => {
    const s = await open('buyer');
    expect(await within(s).findByRole('link', { name: availability['availability.get'] }, timeout)).toHaveAttribute('href', '#/plans#plans');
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
    const { card, more } = await server(s, 'Vivid Hawk');
    expect(card).toHaveTextContent('PriceFree');
    expect(card).not.toHaveTextContent('Renews');
    expect(within(more).queryByRole('switch')).toBeNull();
    expect(within(more).queryByRole('button')).toBeNull();
    expect(within(card).queryByRole('button', { name: /Pay|Extend|Add funds/ })).toBeNull();
    expect(s).not.toHaveTextContent(strings['noSubs.title']);
  });

  it('dedicated only explains manual renewal beside the end date and opens the correct rental without sending', async () => {
    const s = await open('wallet-dedicated');
    const { card, more } = await server(s, 'Tokyo Workshop');
    // The row says its end once, and the most an extension costs.
    expect(within(card).getAllByText(/^\w{3} \d+(, \d{4})?$/)).toHaveLength(1);
    expect(card).toHaveTextContent(strings['own.ends']);
    expect(more).toHaveTextContent(strings['servers.manual']);
    expect(more).toHaveTextContent(strings['servers.manualRow']);
    expect(more).toHaveTextContent(/Rental ends \w+ \d+, \d{4}/);
    expect(card).toHaveTextContent('$35 for 30 days');
    expect(more).toHaveTextContent('Up to $35.00 for 30 more days');
    expect(within(s).queryByRole('switch')).toBeNull();
    expect(s).not.toHaveTextContent(strings['noSubs.title']);
    await userEvent.click(extend(s));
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

  it('the same pair stands under AI usage, which is a page of its own', async () => {
    await renderPage(page, { path: '/billing?view=wallet&show=usage', state: 'wallet-dedicated-free' });
    const usage = await screen.findByRole('region', { name: usageWords.servers }, timeout);
    await waitFor(() => expect(usage).toHaveTextContent('Swift Hound'), timeout);
    expect(usage).toHaveTextContent('Neon Jackal');
    expect(usage).not.toHaveTextContent(/free-coral-macaw|paid-[a-f0-9]{24}/i);
  });

  it('a dedicated and a free server stand together with a one-cent wallet', async () => {
    const s = await open('wallet-dedicated-free');
    const rented = await server(s, 'Swift Hound');
    expect(rented.more).toHaveTextContent('Add $34.99');
    expect(extend(s, 'Swift Hound')).toBeVisible();
    // Pressing another one closes the first: only one stands open.
    const free = await server(s, 'Neon Jackal');
    expect(free.card).toHaveTextContent('PriceFree');
    expect(within(s).getAllByRole('button', { expanded: true })).toHaveLength(1);
    expect(s).not.toHaveTextContent(/free-coral-macaw|paid-[a-f0-9]{24}/i);
    expect(names(s)).toHaveLength(2);
    expect(s).not.toHaveTextContent(strings['noSubs.title']);
    expect(within(s).queryByRole('switch')).toBeNull();
  });

  it('shows one row per server even with all three kinds', async () => {
    const s = await open('many');
    await within(s).findByRole('button', { name: 'Vivid Hawk' }, timeout);
    expect(names(s)).toHaveLength(6);
    expect(new Set(names(s)).size).toBe(6);
    expect(names(s)).toEqual(expect.arrayContaining(['Swift Otter', 'Tokyo Workshop', 'Vivid Hawk']));
  });

  it('a paid plan shows its yearly charge and asks before turning renewal off', async () => {
    const s = await open('wallet-plan');
    const { card, more } = await server(s, 'Swift Otter');
    // Twelve months at $10, 10% less.
    expect(card).toHaveTextContent('$108 a year');
    expect(more).toHaveTextContent('Renews yearly on');
    expect(toggle(more)).toBeChecked();
    await userEvent.click(toggle(more));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Swift Otter (Plus) keeps running until');
    expect(sends).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    expect(sends).toHaveBeenCalledExactlyOnceWith({ id: 'a1b2c3d4e5f60718293a4b01', auto_renew: false });
  });

  it('with renewal off and too little money states both steps, and the switch says what is charged before it enables the right subscription', async () => {
    const s = await open('wallet-off-short');
    const { more } = await server(s, 'Swift Otter');
    expect(s).toHaveTextContent(strings['servers.planHint']);
    expect(more).toHaveTextContent('stops a day later');
    expect(more).toHaveTextContent('Turn on auto-renew and add $9.99');
    expect(toggle(more)).not.toBeChecked();
    await userEvent.click(toggle(more));
    const dialog = await screen.findByRole('alertdialog', { name: strings['servers.renewOnTitle'] });
    expect(dialog).toHaveTextContent(/nothing is charged before \w+ \d+(, \d{4})?\. From then on your wallet pays \$10\.00/);
    expect(dialog).toHaveTextContent('Your wallet is $9.99 short for that payment.');
    expect(sends).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    expect(sends).toHaveBeenCalledExactlyOnceWith({ id: 'a1b2c3d4e5f60718293a4b01', auto_renew: true });
    expect(extendSent).toHaveLength(0);
  });

  it('a renewal due on a short wallet calls for funds, not a second opt-in', async () => {
    const s = await open('wallet-due');
    const { card, more } = await server(s, 'Swift Otter');
    expect(card).toHaveTextContent('$9.99 short');
    expect(within(card).getByRole('button', { name: 'Add funds' })).toBeEnabled();
    expect(more).toHaveTextContent('Renews monthly on');
    expect(toggle(more)).toBeChecked();
  });

  it('an unpaid server offers payment in place of a renewal switch', async () => {
    const s = await open('wallet-unpaid');
    const { card, more } = await server(s, 'Bright Lynx');
    // From its state one gets to the server itself.
    expect(within(more).getByRole('link', { name: 'On hold' })).toHaveAttribute('href', expect.stringMatching(/^#\/computers\b.*server/));
    expect(within(card).getByRole('button', { name: 'Pay now for Bright Lynx' })).toBeVisible();
    expect(more).toHaveTextContent('Unpaid since');
    expect(within(more).queryByRole('switch')).toBeNull();
  });

  it('suspension keeps both kinds readable and prevents changes', async () => {
    const s = await open('banned');
    expect(await screen.findByRole('button', { name: strings['band.checkStatus'] })).toBeVisible();
    for (const [name, control] of [['Swift Otter', toggle], ['Tokyo Workshop', extend]] as const) {
      const { card, more } = await server(s, name);
      // The row itself offers nothing; what stands under it is off.
      expect(within(card).queryByRole('button', { name: /Pay|Extend|Upgrade|Add funds|New computer|Get another/ })).toBeNull();
      expect(control(more)).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(control(more));
    }
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sends).not.toHaveBeenCalled();
  });

  it('a failed rentals read keeps the usage name with no invented price or action', async () => {
    const s = await open('wallet-rentals-error');
    const { card, more } = await server(s, 'Tokyo Workshop');
    expect(more).toHaveTextContent(strings['servers.unknown']);
    for (const part of [card, more]) expect(part).not.toHaveTextContent('$');
    expect(s).not.toHaveTextContent(strings['noSubs.title']);
    expect(within(card).queryByRole('button', { name: /Pay|Extend|Add funds/ })).toBeNull();
    expect(within(more).queryByRole('button')).toBeNull();
    expect(within(more).queryByRole('switch')).toBeNull();
  });
});
