// Vitest: the wallet balance in the page header, through the real page. One reading before Add funds on Plans and Bare
// metal: the amount with its cents; low (a server on hold unpaid, or a renewal inside the week that the wallet does not
// cover) as one mark with its line in the hover and for a screen reader; a top-up that is not confirmed; reading; a
// failed read with its retry and no amount read earlier. Wallet & usage says the amount in its own card, once. And the payment-received band: the page's one positive band, ending with the wallet as
// read after the credit.
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import page from './page';
import strings from './strings.en.json';
import lost from '@kit/states/lostAnswer.strings.en.json';

// Read by its name: an amount is one line of text, reading and a failed read are the kit's plate.
const plates = () => [...document.querySelectorAll<HTMLElement>(`[role="group"][aria-label="${strings['balance.aria']}"]`)];
const plate = () => plates()[0] ?? null;
const value = () => plate()?.querySelector('bdi')?.textContent ?? null;
const said = (text: string | RegExp) => within(plate()!).queryByText(text);
const low = () => said(strings['balance.low']);
/** Low's whole line, or that a top-up is pending; null when nothing is said beside the amount. */
const note = () => (plate() ? (said(/^Low · /)?.textContent ?? said(strings['balance.pending'])?.textContent ?? null) : null);
const fill = (key: keyof typeof strings, vars: Record<string, string>): string => Object.entries(vars).reduce((s, [k, v]) => s.replace(`{{${k}}}`, v), strings[key] as string);

// Plans by its own address: a plain /billing opens the Wallet for an account that has a server.
async function open(state: string, path = '/billing?view=plans') {
  const r = await renderPage(page, { state, path });
  await waitFor(() => expect(plate()).not.toBeNull());
  return r;
}

beforeEach(() => resetUnknownCheckouts());

describe('the header balance', () => {
  it.each([
    ['Plans', '/billing?view=plans', '$42.50'],
    // Its old address opens the Servers page, which has the one wallet reading.
    ['Bare metal', '/billing?view=servers', '$42.50'],
  ])('%s: one reading, the amount with its cents, named for a screen reader, beside Add funds', async (_view, path, amount) => {
    await open('balance-plain', path);
    await waitFor(() => expect(value()).toBe(amount));
    expect(plates()).toHaveLength(1);
    expect(low()).toBeNull();
    expect(plate()).toHaveAccessibleName(strings['balance.aria']);
    expect(within(plate()!).getByText(strings['balance.label'])).toBeInTheDocument();
    expect(note()).toBeNull();
    // Word and amount are one link to the wallet.
    expect(within(plate()!).getByRole('link', { name: /Wallet\s*\$42\.50/ })).toHaveAttribute('href', expect.stringContaining('/billing?view=wallet'));
    // The amount and its action stand in the same head.
    const head = plate()!.closest('header');
    expect(head).not.toBeNull();
    expect(within(head!).getByRole('button', { name: strings['addFunds.name'] })).toBeInTheDocument();
  });

  it('Wallet & usage: its own card says the amount, so the head does not say it again', async () => {
    await renderPage(page, { state: 'balance-plain', path: '/billing?view=wallet' });
    await waitFor(() => expect(document.body.textContent).toContain('$42.50'));
    expect(plate()).toBeNull();
  });

  it('a server on hold unpaid: low, with the count', async () => {
    await open('many');
    await waitFor(() => expect(note()).toBe(fill('balance.lowHeld_one', { count: '1' })));
    expect(low()).toBeInTheDocument();
    expect(value()).toBe('$42.50');
  });

  it('a renewal inside the week that the wallet does not cover: low, with the charge and the date', async () => {
    await open('balance-low-renewal');
    await waitFor(() => expect(low()).toBeInTheDocument());
    expect(value()).toBe('$8.80');
    // The renewal it names is the one the wallet does not reach, which need not be the next one: no "Next".
    expect(note()).toMatch(/^Low · Renewal \$10\.00 on \S/);
    expect(note()).not.toContain('{{');
  });

  it('an empty wallet that pays for nothing is not low: a plain $0.00', async () => {
    await open('balance-zero');
    await waitFor(() => expect(value()).toBe('$0.00'));
    expect(low()).toBeNull();
    expect(note()).toBeNull();
  });

  it('a top-up that is not confirmed marks the plate as pending; the amount stays', async () => {
    await open('balance-pending', '/billing?view=plans&sheet=funds');
    const dialog = await screen.findByRole('dialog');
    const go = await within(dialog).findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    expect(note()).toBeNull();
    await userEvent.click(go);
    await within(dialog).findByText(lost.title);
    await waitFor(() => expect(note()).toBe(strings['balance.pending']));
    expect(value()).toBe('$42.50');
  });

  it('a failed read: the plate says so and offers its retry, with no amount and no low line', async () => {
    await open('widget-balance-error');
    await waitFor(() => expect(plate()).toHaveAttribute('data-header-readout', 'error'));
    expect(within(plate()!).getByText(strings['balance.failed'])).toBeInTheDocument();
    expect(within(plate()!).getByRole('button')).toBeEnabled();
    expect(plate()!.textContent).not.toMatch(/\$\d/);
    expect(note()).toBeNull();
  });

  it('keeps a single retry in the wallet card when its balance fails', async () => {
    await renderPage(page, { state: 'widget-balance-error', path: '/billing?view=wallet' });
    const card = await screen.findByRole('region', { name: strings['st.title'] });
    await within(card).findByText(strings.balanceErr);
    expect(plate()).toBeNull();
    expect(within(card).getByRole('button', { name: /try again|retry/i })).toBeEnabled();
    expect(card.querySelector('[data-balance]')).toBeNull();
  });

  it('while the balance reads: the same plate, busy, with no amount', async () => {
    await open('wallet-pending');
    expect(plate()).toHaveAttribute('data-header-readout', 'loading');
    expect(plate()).toHaveAttribute('aria-busy', 'true');
    expect(within(plate()!).getByText(strings['balance.reading'])).toBeInTheDocument();
    expect(value()).toBeNull();
  });

  it('a balance answer with no amount in it ends as the failed plate with its retry, never "Reading balance" for good', async () => {
    await open('checkout-referral-nogeneral');
    await waitFor(() => expect(plate()).toHaveAttribute('data-header-readout', 'error'));
    expect(plate()).not.toHaveAttribute('aria-busy', 'true');
    expect(within(plate()!).getByText(strings['balance.failed'])).toBeInTheDocument();
    expect(within(plate()!).getByRole('button')).toBeEnabled();
    expect(within(plate()!).queryByText(strings['balance.reading'])).toBeNull();
    expect(plate()!.textContent).not.toMatch(/\$\d/);
  });

  it('a subscriptions refresh that failed says nothing about low from the list read before it', async () => {
    const { queryClient } = await open('many');
    await waitFor(() => expect(note()).toBe(fill('balance.lowHeld_one', { count: '1' })));
    await act(async () => {
      const qs = queryClient.getQueryCache().getAll().filter((q) => q.queryKey[0] === 'fx' && q.queryKey[2] === 'subs');
      expect(qs.length).toBeGreaterThan(0);
      // The earlier list stays in the cache; the read after it failed.
      for (const q of qs) q.setState({ status: 'error', error: new Error('read failed'), fetchStatus: 'idle' });
    });
    await waitFor(() => expect(note()).toBeNull());
    expect(low()).toBeNull();
    expect(value()).toBe('$42.50');
  });

  it('a suspended account keeps the plate', async () => {
    await open('banned');
    await waitFor(() => expect(value()).toBe('$42.50'));
  });
});

describe('the payment-received band', () => {
  const band = () => document.querySelector<HTMLElement>('[data-band="return-received"]');

  it('is the positive band and ends with the wallet as read after the credit', async () => {
    await renderPage(page, { state: 'return-received' });
    await waitFor(() => expect(band()).not.toBeNull());
    expect(band()!.querySelector('[role="status"]')?.className).toMatch(/\bok\b/);
    await waitFor(() => expect(band()!.textContent).toContain(fill('ret.receivedBalance', { balance: '$42.50' })));
    expect(band()!.textContent).toContain(strings['ret.received']);
  });

  it.each(['return-review', 'return-failed', 'return-cancelled', 'return-processing', 'return-unverified'])('%s is not positive and names no balance', async (state) => {
    await renderPage(page, { state });
    const b = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('[data-band^="return-"]');
      expect(el).not.toBeNull();
      return el!;
    });
    expect(b.getAttribute('data-band')).not.toBe('return-received');
    expect(b.querySelector('[role="status"], [role="alert"]')?.className).not.toMatch(/\bok\b/);
    expect(b.textContent).not.toMatch(/Balance/);
    expect(b.textContent).not.toMatch(/\$\d/);
  });
});
