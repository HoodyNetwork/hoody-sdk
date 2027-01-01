// Vitest: Buy a plan's Confirm while its gate is closed is the kit ReasonButton: it can be reached
// by keyboard (aria-disabled, never the disabled attribute), it is described by the first failing gate's words whether
// the footer line or the review body shows them, and pressing it sends nothing and changes nothing. While the quote is
// coming it stays a plain disabled button with no reason. Every other checkout kind does the same (below).
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { queryClient } from '@core';
import { resetUnknownCheckouts } from './data';
import { cents } from './logic';
import { ADD, PAY } from './order/order.testing';
import page from './page';
import drawer from './parts/CheckoutDrawer.tsx?raw';
import moved from './parts/ExtendDialog.strings.en.json';
import strings from './strings.en.json';

const BUY = '/billing?checkout=buy&plan=fam-plus';

async function openBuy(state?: string) {
  resetUnknownCheckouts();
  await renderPage(page, { state, path: BUY });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await within(dialog).findByRole('checkbox', { name: /^I understand/ }, { timeout: 20000 });
  return dialog;
}
const confirmOf = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: PAY.buy });
/** The words a screen reader hears with the button: its aria-describedby targets. */
const described = (el: HTMLElement) =>
  (el.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');
const phaseOf = (dialog: HTMLElement) => dialog.querySelector('[data-phase]')?.getAttribute('data-phase');

/** A closed gate: reachable, described by `why`, and a press leaves the review as it was. */
async function expectReasoned(dialog: HTMLElement, why: string) {
  const confirm = confirmOf(dialog);
  expect(confirm).toHaveAttribute('aria-disabled', 'true');
  expect(confirm).not.toHaveAttribute('disabled');
  expect(described(confirm)).toContain(why);
  const ticked = (within(dialog).getByRole('checkbox', { name: /^I understand/ }) as HTMLInputElement).checked;
  await userEvent.click(confirm);
  confirm.focus();
  await userEvent.keyboard('{Enter}');
  await userEvent.keyboard(' ');
  // A send would move the drawer to posting and then to its outcome; a closed gate stays on the review, box untouched.
  await new Promise((r) => setTimeout(r, 50));
  expect(phaseOf(dialog)).toBe('review');
  expect((within(dialog).getByRole('checkbox', { name: /^I understand/ }) as HTMLInputElement).checked).toBe(ticked);
  expect(within(dialog).queryByRole('button', { name: strings['action.done'] })).toBeNull();
}

describe('Buy a plan: a Confirm that cannot act says why and sends nothing', () => {
  it('the consent box is not ticked: described by the consent words, and a press changes nothing', async () => {
    const dialog = await openBuy();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /^I understand/ })); // it opens ticked
    await expectReasoned(dialog, strings.consent);
  });

  it('opened ticked it is the real Confirm, which sends; there is no reasoned one', async () => {
    const dialog = await openBuy();
    expect(within(dialog).getByRole('checkbox', { name: /^I understand/ })).toBeChecked();
    const confirm = confirmOf(dialog);
    expect(confirm).toBeEnabled();
    expect(confirm).not.toHaveAttribute('aria-disabled');
    await userEvent.click(confirm);
    await waitFor(() => expect(phaseOf(dialog)).not.toBe('review'));
  });

  it('blocked: described by the blocked words the Band shows, with the box ticked too', async () => {
    const dialog = await openBuy('quote-noroom');
    expect(within(dialog).getByRole('checkbox', { name: /^I understand/ })).toBeChecked();
    await expectReasoned(dialog, strings['buy.noRoom']);
  });

  it('short: no Confirm at all; the main button adds the money, and a press on it buys nothing', async () => {
    const dialog = await openBuy('wallet-short');
    expect(within(dialog).getByRole('checkbox', { name: /^I understand/ })).toBeChecked();
    const add = await within(dialog).findByRole('button', { name: ADD });
    expect(within(dialog).queryByRole('button', { name: PAY.buy })).toBeNull();
    await userEvent.click(add);
    expect((await within(dialog).findAllByRole('button', { name: strings['co.backToCheckout'] })).length).toBeGreaterThan(0);
    expect(within(dialog).queryByRole('button', { name: strings['action.done'] })).toBeNull();
  });

  it('an unreadable balance: described by the balance words, with the box ticked too', async () => {
    const dialog = await openBuy('balance-unreadable');
    expect(within(dialog).getByRole('checkbox', { name: /^I understand/ })).toBeChecked();
    await expectReasoned(dialog, strings['mkt.balanceUnavailable']);
  });

  it.each([['up', 500], ['down', -500]])('the price going %s while the button is held buys nothing, and both prices are said beside it', async (_way, by) => {
    const dialog = await openBuy();
    const box = within(dialog).getByRole<HTMLInputElement>('checkbox', { name: /^I understand/ });
    expect(box).toBeChecked();
    const user = userEvent.setup();
    await user.pointer({ target: confirmOf(dialog), keys: '[MouseLeft>]' });
    // The sample data holds the plan's price in three reads (its quote, the price list, the quotes per term): all move.
    const reads = queryClient.getQueryCache().getAll().filter((q) => ['quote.buy', 'quote.buyTerms', 'prices'].includes(String(q.queryKey[2])));
    const was = (reads.find((q) => q.queryKey[2] === 'quote.buy')?.state.data as { chargeCents: number }).chargeCents;
    const move = (v: unknown): unknown => v === was ? was + by : Array.isArray(v) ? v.map(move) : v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, move(x)])) : v;
    act(() => { for (const q of reads) if (q.state.data !== undefined) queryClient.setQueryData(q.queryKey, move(q.state.data)); });
    await waitFor(() => expect(box.checked).toBe(false));
    await user.pointer('[/MouseLeft]');
    expect(phaseOf(dialog)).toBe('review');
    const why = moved['ext.priceChanged'].replace('{{from}}', cents(was)).replace('{{to}}', cents(was + by));
    expect(within(dialog).getByText(why).closest('[role=alert]')).not.toBeNull();
    await expectReasoned(dialog, `${why} ${strings.consent}`);
    // Agreed to again, the line goes and the button buys.
    await user.click(box);
    expect(within(dialog).queryByText(why)).toBeNull();
    await user.click(confirmOf(dialog));
    await waitFor(() => expect(phaseOf(dialog)).not.toBe('review'));
  });
});

describe("the drawer's reasoned Confirm has no action of its own", () => {
  // Buy a plan's review footer (reviewFooter, the kit Drawer's structured parts) and every other step's (renderFooter).
  const footer = drawer.slice(drawer.indexOf('function reviewFooter('));
  it('the ReasonButton takes the words and the label only: no press handler, and co.confirm stays on the one real Confirm', () => {
    const reasoned = [...footer.matchAll(/<ReasonButton\b([^>]*)>/g)].map((m) => m[1] ?? '');
    expect(reasoned).toHaveLength(1);
    // No handler, and no expression naming the send (the actionId string literal is a focus id, not a call).
    expect(reasoned[0]).not.toMatch(/onPress|onClick|\{[^}]*\bconfirm\b[^}]*\}/);
    // A price that moved is said first, then what to do.
    expect(reasoned[0]).toContain("reason={[moved, lock ?? (why ? say(t, why) : '')].filter(Boolean).join(' ')}");
    expect(drawer.match(/co\.confirm\b/g)).toHaveLength(1);
  });
  it('it is drawn only on `why`, which the drawer takes from confirmFooter for every checkout kind, and on the lock of a machine whose drives are not known', () => {
    expect(footer).toMatch(/primary: lock \|\| why \? \(\s*<ReasonButton\b/);
    expect(drawer).toContain('why: cf.why,');
  });
});

// Every checkout's Confirm with the consent box unticked: the reasoned Confirm, reachable by keyboard and described by
// the consent words; a press sends nothing (the review stays, no outcome). Pay, upgrade, rent and reserve as Buy a plan.
const OTHER = [
  ['pay', '/billing?checkout=pay&sub=a1b2c3d4e5f60718293a4b02', PAY.pay],
  ['upgrade', '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', PAY.upgrade],
  ['rent', '/billing?view=servers&checkout=rent&item=l06&days=30', PAY.rent],
  // A reservation the fixture wallet covers, so the consent box is the first closed gate.
  ['reserve', '/billing?checkout=reserve&item=mkt_sin_m&days=30', PAY.reserve],
] as const;

describe('the other checkouts: a Confirm that cannot act says why and sends nothing', () => {
  it.each(OTHER)('%s, box not ticked: aria-disabled, described by the consent words, a press changes nothing', async (_kind, path, label) => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'many', path });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    const box = await within(dialog).findByRole<HTMLInputElement>('checkbox', { name: /^I understand/ }, { timeout: 20000 });
    // A purchase opens ticked; a payment for a server one has does not.
    expect(box.checked).toBe(_kind !== 'pay');
    if (box.checked) await userEvent.click(box);
    const confirm = within(dialog).getByRole('button', { name: label });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(confirm).not.toHaveAttribute('disabled');
    expect(described(confirm)).toContain(strings.consent);
    await userEvent.click(confirm);
    confirm.focus();
    await userEvent.keyboard('{Enter}');
    await new Promise((r) => setTimeout(r, 50));
    expect(phaseOf(dialog)).toBe('review');
    expect((within(dialog).getByRole('checkbox', { name: /^I understand/ }) as HTMLInputElement).checked).toBe(false);
    // Ticked, the real Confirm is back.
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /^I understand/ }));
    expect(within(dialog).getByRole('button', { name: label })).toBeEnabled();
  });
});
