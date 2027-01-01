// A reservation's auto-renew box in the Checkout drawer (fixture checkout): unticked at first, it says what each renewal
// costs ("after the first term" when that differs from the first payment), the order carries the choice with the
// renewal price confirmed, and a refusal asking to confirm another renewal price shows it and confirms it next time.
// A rent and a plan purchase have no such box.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { fixtureRenewSends, renewChoice, renewSendOf } from './data';
import { lineOf, PAY } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import strings from './strings.en.json';
import './view'; // the page and its windows load on demand: loaded here, a busy computer's first window is not late
import './windows';

const timeout = { timeout: 20000 };
const open = async (path: string, state?: string) => {
  await renderPage(page, { path: `/billing${path}`, ...(state ? { state } : {}) });
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByRole('button', { name: /^Get / }, timeout);
  return dialog;
};
// The box's name is its label, with its sentence (the label holds both).
const box = (d: HTMLElement) => within(d).queryByRole('checkbox', { name: new RegExp('^' + strings['mkt.renewLabel']) });
const confirmIn = async (d: HTMLElement) => {
  const consent = within(d).getByRole('checkbox', { name: /I understand/ });
  if (!(consent as HTMLInputElement).checked) await userEvent.click(consent);
  await userEvent.click(within(d).getByRole('button', { name: PAY.reserve }));
};

beforeEach(() => {
  fixtureRenewSends.length = 0;
});

describe('renewChoice and what is sent', () => {
  it('the shown renewal price is always the ceiling sent; a re-quote total that differs says "after the first term"', () => {
    const same = renewChoice('reserve', true, 3500, 3500, 30, null)!;
    expect(same).toMatchObject({ priceCents: 3500, differs: false });
    expect(renewSendOf(same)).toEqual({ maxCents: 3500 });
    // A server re-quote of the first payment (CHARGE_EXCEEDS_MAX): the renewal is shown against the new total.
    expect(renewChoice('reserve', true, 5000, 5000, 30, null)).toMatchObject({ priceCents: 5000, differs: false });
    expect(renewChoice('reserve', true, 3500, 5000, 30, null)).toMatchObject({ priceCents: 3500, differs: true });
    // The price the server asked to confirm wins.
    expect(renewSendOf(renewChoice('reserve', true, 3500, 3500, 30, 4200))).toEqual({ maxCents: 4200 });
    expect(renewSendOf(renewChoice('reserve', false, 3500, 3500, 30, null))).toBeNull();
    // No price known (a sale whose list price is not sent): no choice at all.
    expect(renewChoice('reserve', false, null, 3500, 30, null)).toBeNull();
    expect(renewChoice('rent', false, 3500, 3500, 30, null)).toBeNull();
  });
});

describe('Auto-renew on a reservation', { timeout: 60000 }, () => {
  it('starts unticked with the renewal price after the first term, and an order without it sends no choice', async () => {
    const d = await open('?checkout=reserve&item=mkt_sin_m&days=30');
    expect(box(d)).not.toBeChecked();
    // $35.00 rental + $4.00 setup: renewals cost the rental only.
    expect(d).toHaveTextContent('Renews at $35.00 every 30 days after the first term, from your wallet. We never charge your card');
    await confirmIn(d);
    expect(fixtureRenewSends).toEqual([null]);
  });

  it('ticked, the order sends auto-renew with that renewal price confirmed', async () => {
    const d = await open('?checkout=reserve&item=mkt_sin_m&days=30');
    await userEvent.click(box(d)!);
    expect(box(d)).toBeChecked();
    await confirmIn(d);
    expect(fixtureRenewSends).toEqual([{ maxCents: 3500 }]);
  });

  it('the receipt follows the tick at once: "Ends after" without it, that it renews and at which price with it', async () => {
    const d = await open('?checkout=reserve&item=mkt_sin_m&days=30');
    const more = order['more.row_other'].replace('{{count}}', '30');
    expect(lineOf(d, order['ends.row'])).toHaveTextContent(/^30 days$/);
    expect(lineOf(d, strings['subs.autoRenew'])).toBeNull();
    await userEvent.click(box(d)!);
    expect(lineOf(d, order['ends.row'])).toBeNull();
    expect(lineOf(d, strings['subs.autoRenew'])).toHaveTextContent(order['renew.on']);
    expect(lineOf(d, more)).toHaveTextContent('$35.00');
    await userEvent.click(box(d)!);
    expect(lineOf(d, order['ends.row'])).toHaveTextContent(/^30 days$/);
    expect(lineOf(d, strings['subs.autoRenew'])).toBeNull();
  });

  it('a refusal asking to confirm the renewal price shows that price, keeps the box, and the next order confirms it', async () => {
    const d = await open('?checkout=reserve&item=mkt_sin_m&days=30', 'send-renew-ask');
    await userEvent.click(box(d)!);
    await confirmIn(d);
    expect(await within(d).findByText(strings['mkt.renewAsk'], { exact: false }, timeout)).toBeVisible();
    expect(d).toHaveTextContent('Renews at $42.00 every 30 days after the first term');
    expect(box(d)).toBeChecked();
    await confirmIn(d);
    expect(fixtureRenewSends).toEqual([{ maxCents: 3500 }, { maxCents: 4200 }]);
  });

  it('a renewal that costs the same as the first payment says so plainly, and still sends that price as its ceiling', async () => {
    // $35.00 rental and no setup fee.
    const d = await open('?checkout=reserve&item=mkt_sin_m&days=30', 'reserve-no-setup');
    expect(d).toHaveTextContent('Renews at $35.00 every 30 days from your wallet.');
    expect(d).not.toHaveTextContent('after the first term');
    await userEvent.click(box(d)!);
    await confirmIn(d);
    // Never an implicit approval: the shown price always goes out as auto_renew_max_cents.
    expect(fixtureRenewSends).toEqual([{ maxCents: 3500 }]);
  });

  it('a rent and a plan purchase have no auto-renew box here', async () => {
    expect(box(await open('?checkout=rent&item=mkt_sin_m&days=30'))).toBeNull();
    expect(box(await open('?checkout=buy&plan=fam-plus'))).toBeNull();
  });
});
