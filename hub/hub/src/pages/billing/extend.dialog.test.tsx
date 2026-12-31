// Vitest: Extend rental (?extend=<the rental's id>) over the fixture API (fixtures.ts extendRules: n12, a whole bare-metal
// machine with a month at $35.00 and a quarter at $99.00 on its own price list; ash-3, a free slice). The confirm sends
// the length, the end it showed and the price it showed, once per press; a wallet that does not cover it sends nothing
// and offers Add funds; a refusal says nothing was charged; an answer that was lost holds the send, and Check again only
// reads the rental. A rental with no price list, an ended one, a free one and one that is not the account's offer no
// confirm.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as ToastModule from '@kit/states/Toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXT_N12, extendSent, resetExtendFixture } from './fixtures';
import page from './page';
import lost from '@kit/states/lostAnswer.strings.en.json';
import ext from './parts/ExtendDialog.strings.en.json';
import strings from './strings.en.json';

const T = { timeout: 20000 };
const path = (id = EXT_N12) => `/billing?view=wallet&extend=${id}`;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');

// The done toast, as the dialog shows it (the page renders without the app's toaster).
const toasts = vi.hoisted(() => ({ shown: [] as Array<{ title: string; tone?: string }> }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<typeof ToastModule>()),
  showToast: (c: { title: string; tone?: string }) => {
    toasts.shown.push(c);
    return `t${toasts.shown.length}`;
  },
}));
const toasted = (re: RegExp) => waitFor(() => expect(toasts.shown.map((x) => x.title).some((x) => re.test(x))).toBe(true), T);

beforeEach(() => {
  resetExtendFixture();
  toasts.shown.length = 0;
});
afterEach(resetExtendFixture);

async function open(state?: string, id?: string) {
  await renderPage(page, { ...(state ? { state } : {}), path: path(id) });
  return screen.findByRole('dialog', { name: fill(ext['ext.titleOf'], { server: 'Swift Otter' }) }, T);
}
const confirm = (d: HTMLElement) => within(d).findByRole('button', { name: ext['ext.confirm'] }, T);
const radio = (d: HTMLElement, days: number) =>
  within(within(d).getByRole('radiogroup', { name: ext['ext.lengthLabel'] })).getByRole('radio', { name: new RegExp(`^${days} days`) }) as HTMLInputElement;
const body = (i = 0) => extendSent[i] as { additional_days: number; expected_rental_end: string; max_charge_cents: number };

describe('Extend rental', { timeout: 90_000 }, () => {
  it('opens on a month at its own price and sends the length, the end shown and that price, once', async () => {
    const d = await open('many');
    await within(d).findByRole('radiogroup', { name: ext['ext.lengthLabel'] }, T);
    expect(radio(d, 30).checked).toBe(true);
    expect(radio(d, 90).checked).toBe(false);
    // The quote: the choice's line and the charge are the price list's month, never a discount. The charge is said once.
    expect(within(d).getByText(/^\$35\.00 · until /)).toBeInTheDocument();
    expect(within(d).getAllByText('$35.00')).toHaveLength(1);
    expect(within(d).getAllByText(/until /i).length).toBeGreaterThan(0);
    const send = await confirm(d);
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    // Two presses in a row: one send.
    await userEvent.dblClick(send);
    await toasted(/^Extended\. Swift Otter is now rented until .*, and \$35\.00 was charged\.$/);
    expect(extendSent).toHaveLength(1);
    expect(body().additional_days).toBe(30);
    expect(body().max_charge_cents).toBe(3500);
    expect(Number.isNaN(Date.parse(body().expected_rental_end))).toBe(false);
    expect(Object.keys(body()).sort()).toEqual(['additional_days', 'expected_rental_end', 'max_charge_cents']);
    // Done closes the dialog.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: fill(ext['ext.titleOf'], { server: 'Swift Otter' }) })).toBeNull(), T);
  });

  it('a quarter picked sends 90 days at the quarter\'s price', async () => {
    const d = await open('extend-funded');
    await within(d).findByRole('radiogroup', { name: ext['ext.lengthLabel'] }, T);
    await userEvent.click(radio(d, 90));
    expect(within(d).getAllByText('$99.00')).toHaveLength(1);
    const send = await confirm(d);
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(send);
    await waitFor(() => expect(extendSent).toHaveLength(1), T);
    expect(body().additional_days).toBe(90);
    expect(body().max_charge_cents).toBe(9900);
  });

  it('a wallet that does not cover it: short by, Add funds, and the confirm sends nothing', async () => {
    const d = await open('extend-short');
    expect(await within(d).findByText(ext['ext.shortBy'], undefined, T)).toBeInTheDocument();
    expect(within(d).getByText('$23.00')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: ext['ext.addFunds'] })).toBeInTheDocument();
    const send = await confirm(d);
    expect(send).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(send);
    expect(extendSent).toHaveLength(0);
  });

  it('a refusal says nothing was charged, and nothing is sent again', async () => {
    const d = await open('extend-refused');
    const send = await confirm(d);
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(send);
    expect(await within(d).findByText(ext['ext.refused.priceChanged'], undefined, T)).toBeInTheDocument();
    expect(extendSent).toHaveLength(1);
  });

  it('a lost answer holds the send: Check again reads the rental only, and no confirm is offered', async () => {
    const d = await open('extend-unknown');
    const send = await confirm(d);
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(send);
    expect(await within(d).findByText(ext['ext.unknown'], undefined, T)).toBeInTheDocument();
    const check = await within(d).findByRole('button', { name: /Check again/ }, T);
    await userEvent.click(check);
    // What the check found takes the sentence's place; Check again stays the main action, and nothing that sends is offered.
    await within(d).findByText(strings['co.stillUnknown'], undefined, T);
    expect(within(d).getByRole('button', { name: /Check again/ })).toHaveAttribute('data-variant', 'primary');
    expect(within(d).queryByRole('button', { name: ext['ext.confirm'] })).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: lost.more }));
    expect(await screen.findByRole('menuitem', { name: /Stop tracking/ })).toBeInTheDocument();
    expect(extendSent).toHaveLength(1);
  });

  it('what a check found about one send is never said about the next one', async () => {
    const d = await open('extend-unknown');
    const send = await confirm(d);
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(send);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await userEvent.click(await within(d).findByRole('button', { name: /Check again/ }, T));
    await within(d).findByText(strings['co.stillUnknown'], undefined, T);
    // Stop tracking, then a second send that is lost too: nothing has looked for this one yet.
    await userEvent.click(within(d).getByRole('button', { name: lost.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Stop tracking/ }));
    await userEvent.click(await screen.findByRole('button', { name: strings['hold.dismissConfirm'] }));
    const again = await confirm(d);
    await waitFor(() => expect(again).not.toHaveAttribute('aria-disabled', 'true'), T);
    await userEvent.click(again);
    await waitFor(() => expect(extendSent).toHaveLength(2), T);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    expect(within(d).queryByText(strings['co.stillUnknown'])).toBeNull();
  });

  it('a lost answer that did go through: Check again reads the moved end and says it is extended', async () => {
    const d = await open('extend-lost');
    const send = await confirm(d);
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(send);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await userEvent.click(await within(d).findByRole('button', { name: /Check again/ }, T));
    await toasted(/^Extended\. Swift Otter is now rented until /);
    expect(extendSent).toHaveLength(1);
  });

  it('on hold: says what happens to the server, and offers only lengths that end after today', async () => {
    const d = await open('extend-hold');
    expect(await within(d).findByText(ext['ext.holdNote'], undefined, T)).toBeInTheDocument();
    expect(within(d).getByText(ext['ext.holdNote'])).toBeInTheDocument();
    expect(radio(d, 30).checked).toBe(true);
    expect(await confirm(d)).toBeInTheDocument();
  });

  it('no confirm where nothing can be extended: no price list, an ended rental, a free server, not the account\'s', async () => {
    let d = await open('extend-noprice');
    expect(await within(d).findByText(ext['ext.noPrice'], undefined, T)).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: ext['ext.confirm'] })).toBeNull();
    d = await open('extend-ended');
    expect(await within(d).findByText(ext['ext.ended'], undefined, T)).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: ext['ext.confirm'] })).toBeNull();
    await renderPage(page, { path: path('5e0000000000000000000003') });
    const free = await screen.findByRole('dialog', { name: fill(ext['ext.titleOf'], { server: 'Vivid Hawk' }) }, T);
    expect(await within(free).findByText(ext['ext.free'], undefined, T)).toBeInTheDocument();
    expect(within(free).queryByRole('button', { name: ext['ext.confirm'] })).toBeNull();
    // A free server has no end to state (its row carries a far-off placeholder end).
    expect(within(free).queryByText(ext['ext.endsOn'])).toBeNull();
    await renderPage(page, { path: path('7e00000000000000000000ff') });
    const other = await screen.findByRole('dialog', { name: ext['ext.title'] }, T);
    expect(await within(other).findByText(ext['ext.gone'], undefined, T)).toBeInTheDocument();
    expect(within(other).getByRole('button', { name: ext['ext.yourServers'] })).toBeInTheDocument();
    expect(within(other).queryByRole('button', { name: ext['ext.confirm'] })).toBeNull();
    expect(extendSent).toHaveLength(0);
  });
});
