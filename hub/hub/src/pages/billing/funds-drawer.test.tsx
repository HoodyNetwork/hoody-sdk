// Vitest: the structure of Add funds in both of its homes, through the real page: the drawer of ?sheet=funds and the
// funds step a checkout opens when the wallet is short. The lede is the drawer's subtitle; the amount is one field with
// its quick amounts; the summary (what is added, the wallet now, the balance after and, from a checkout, what the
// purchase still needs) is one kit Ledger that follows the amount; "How adding funds works" is a kit Why; after a send
// the form gives way to a receipt; and a payment page that is not confirmed leaves the footer with Cancel, the
// confirmed resend and Check again, and Stop tracking in the menu of the shared bar (kit LostAnswer). The receipt
// keeps the balance it projected at the press; a refused range is quoted as the refusal states it; a crypto amount is
// never said to cover a purchase before it settles; a payment page address that holds an id is never put in the page;
// and going back into a checkout's funds step after a hand-off gives a fresh form.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from './data';
import { resetUnknownCheckouts } from './data';
import { lineOf } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import fundsStrings from './parts/Funds.strings.en.json';
import lost from '@kit/states/lostAnswer.strings.en.json';
import states from '@kit/states/strings.en.json';
import strings from './strings.en.json';

/** Every payment asked for, with what it asked. */
const submits = vi.hoisted(() => vi.fn());
vi.mock('./data', async (original) => {
  const real = await original<typeof Data>();
  return {
    ...real,
    useTopUp() {
      const api = real.useTopUp();
      return { ...api, submit: (...args: Parameters<typeof api.submit>) => { submits(...args); return api.submit(...args); } };
    },
  };
});

type Client = Awaited<ReturnType<typeof renderPage>>['queryClient'];

const ledger = (dialog: HTMLElement) => dialog.querySelector<HTMLElement>(`dl[aria-label="${strings.wallet}"]`);
/** The rows of the funds Ledger as [label, amount], the total last. */
const rows = (dialog: HTMLElement): string[][] =>
  [...dialog.querySelectorAll<HTMLElement>(`dl[aria-label="${strings.wallet}"] > div`)].map((r) => [
    r.querySelector('dt')?.textContent ?? '',
    r.querySelector('dd')?.textContent ?? '',
  ]);
const footer = (dialog: HTMLElement) => dialog.querySelector('footer') as HTMLElement;
const names = (el: HTMLElement) => within(el).queryAllByRole('button').map((b) => b.textContent);
const amountOf = (dialog: HTMLElement) => within(dialog).getByRole('textbox', { name: strings['top.amount'] }) as HTMLInputElement;
const goOf = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: strings['top.go'] });
const fill = (key: keyof typeof strings, vars: Record<string, string>): string => Object.entries(vars).reduce((s, [k, v]) => s.replace(`{{${k}}}`, v), strings[key] as string);
/** The amount field with `text` typed in place of what it held. */
async function typeAmount(dialog: HTMLElement, text: string) {
  await userEvent.clear(amountOf(dialog));
  if (text) await userEvent.type(amountOf(dialog), text);
}

async function standalone(state?: string, path = '/billing?sheet=funds') {
  const r = await renderPage(page, state ? { state, path } : { path });
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByRole('button', { name: strings['top.go'] });
  return { ...r, dialog };
}

/** A Buy a plan review that is short, then its Add funds: the funds step, and what the review said it was short by. */
async function fromCheckout(state = 'wallet-short') {
  const r = await renderPage(page, { state, path: '/billing?checkout=buy&plan=fam-plus' });
  const review = await screen.findByRole('dialog');
  const add = await within(review).findByRole('button', { name: strings.addFunds });
  const short = /\$[\d,.]+(?= missing)/.exec(lineOf(review, order.wallet)?.textContent ?? '')?.[0] ?? '';
  expect(short).toMatch(/^\$\d/);
  const reviewText = review.textContent ?? '';
  await userEvent.click(add);
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByRole('button', { name: strings['top.go'] });
  return { ...r, dialog, short, reviewText };
}

async function ban(qc: Client) {
  await act(async () => {
    const qs = qc.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('servers.account'));
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) q.setState({ data: { banned: true }, status: 'success', fetchStatus: 'idle' });
  });
}

describe('Add funds: the drawer of ?sheet=funds', () => {
  beforeEach(() => resetUnknownCheckouts());

  it('shows the lede once, as the subtitle under the title', async () => {
    const { dialog } = await standalone();
    const lede = within(dialog).getAllByText(strings['top.lede']);
    expect(lede).toHaveLength(1);
    expect(lede[0]!.closest('[data-drawer-body]')).toBeNull();
    expect(lede[0]!.closest('header')).not.toBeNull();
  });

  it.each([
    ['minimum', 'mouse'], ['minimum', 'Space'], ['minimum', 'Enter'], ['method', 'mouse'], ['method', 'Space'], ['method', 'Enter'], ['wallet', 'mouse'],
  ] as const)('the %s changes while the button is held (%s): nothing is asked for, it is said, and the next press asks for what stands there', async (change, key) => {
    submits.mockClear();
    const { dialog, queryClient } = await standalone();
    await waitFor(() => expect(rows(dialog).at(-1)?.[1]).toBe('$62.50'));
    const target = goOf(dialog);
    const user = userEvent.setup();
    if (key === 'mouse') await user.pointer({ target, keys: '[MouseLeft>]' });
    else {
      act(() => target.focus());
      await user.keyboard(`[${key}>]`);
    }
    if (change === 'wallet') await walletReadAgain(queryClient, '60.00');
    else {
      const methods = change === 'minimum' ? [{ key: 'card', min: 50, max: 10000 }] : [{ key: 'crypto', min: 10, max: 5000 }];
      await act(async () => {
        for (const q of queryClient.getQueryCache().getAll()) if (q.queryKey[0] === 'fx' && q.queryKey[2] === 'availability') queryClient.setQueryData(q.queryKey, { methods });
      });
    }
    await waitFor(() => expect(rows(dialog).at(-1)).toEqual(change === 'method' ? [strings['top.sumAfterEst'], '$62.50'] : [strings['top.sumAfter'], change === 'minimum' ? '$92.50' : '$80.00']));
    if (key === 'mouse') await user.pointer({ target, keys: '[/MouseLeft]' });
    else await user.keyboard(`[/${key}]`);
    expect(submits).not.toHaveBeenCalled();
    const said = change === 'minimum' ? fundsStrings.amountChanged.replace('{{from}}', '$20.00').replace('{{to}}', '$50.00') : fundsStrings.paymentChanged;
    expect(within(dialog).getByText(said).closest('footer [role="alert"]')).not.toBeNull();
    if (key === 'mouse') await user.click(goOf(dialog));
    else await user.keyboard(`[${key}]`);
    expect(submits.mock.calls).toEqual([[change === 'method' ? 'crypto' : 'card', change === 'minimum' ? '50.00' : '20.00']]);
  });

  it('the line about a change under the press goes when the person picks another amount', async () => {
    const { dialog, queryClient } = await standalone();
    await waitFor(() => expect(rows(dialog).at(-1)?.[1]).toBe('$62.50'));
    const user = userEvent.setup();
    await user.pointer({ target: goOf(dialog), keys: '[MouseLeft>]' });
    await walletReadAgain(queryClient, '60.00');
    await waitFor(() => expect(rows(dialog).at(-1)?.[1]).toBe('$80.00'));
    await user.pointer({ target: goOf(dialog), keys: '[/MouseLeft]' });
    expect(within(dialog).getByText(fundsStrings.paymentChanged)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '$50' }));
    expect(within(dialog).queryByText(fundsStrings.paymentChanged)).toBeNull();
  });

  it('shows the summary as one Ledger: the wallet now and the balance after; the amount stands in its field above and is not said again', async () => {
    const { dialog } = await standalone();
    await waitFor(() =>
      expect(rows(dialog)).toEqual([
        [strings['top.sumNow'], '$42.50'],
        [strings['top.sumAfter'], '$62.50'],
      ]),
    );
    expect(dialog.querySelector('[data-drawer-body]')?.contains(ledger(dialog))).toBe(true);
  });

  it('the amount is one field that starts at $20: a quick amount fills it and the summary follows', async () => {
    const { dialog } = await standalone();
    expect(amountOf(dialog)).toHaveValue('20');
    expect(within(dialog).getByRole('button', { name: '$20' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByText(fill('top.bounds', { min: '$5.00', max: '$10,000.00' }))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: '$50' }));
    expect(amountOf(dialog)).toHaveValue('50');
    expect(rows(dialog).map((r) => r[1])).toEqual(['$42.50', '$92.50']);
    expect(goOf(dialog)).toHaveTextContent(strings['top.go']);
    await typeAmount(dialog, '12.5');
    expect(rows(dialog).map((r) => r[1])).toEqual(['$42.50', '$55.00']);
    expect(within(dialog).getByRole('button', { name: '$50' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('an amount outside the range: the field says the range, the summary shows no amount, Continue stays and says why', async () => {
    const { dialog } = await standalone();
    await typeAmount(dialog, '3');
    const why = fill('top.rangeError', { min: '$5.00', max: '$10,000.00' });
    expect(amountOf(dialog)).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getAllByText(why).length).toBeGreaterThan(0);
    expect(rows(dialog).map((r) => r[1])).toEqual(['$42.50', '—']);
    // Soft-disabled: it keeps its place and its focus, names the reason, and a press sends nothing.
    const go = goOf(dialog);
    expect(go).toHaveTextContent(strings['top.go']);
    expect(go).not.toHaveTextContent('$');
    expect(go).toHaveAttribute('aria-disabled', 'true');
    expect(go).toHaveAccessibleDescription(why);
    await userEvent.click(go);
    expect(within(dialog).queryByText(strings['top.leaveStatus'])).toBeNull();
    // An empty field is no amount either, and nothing reads as an error before anything is typed.
    await typeAmount(dialog, '');
    expect(amountOf(dialog)).not.toHaveAttribute('aria-invalid', 'true');
    expect(goOf(dialog)).toHaveAttribute('aria-disabled', 'true');
  });

  it('crypto: its own range, only the quick amounts it takes, and the balance after reads as an estimate', async () => {
    const { dialog } = await standalone();
    await userEvent.click(within(dialog).getByRole('radio', { name: new RegExp('^' + strings['top.crypto']) }));
    expect(within(dialog).getByText(fill('top.bounds', { min: '$10.00', max: '$5,000.00' }))).toBeInTheDocument();
    expect(rows(dialog).at(-1)).toEqual([strings['top.sumAfterEst'], '$62.50']);
    // What is added is a row here only, for what the network takes off.
    expect(rows(dialog)[0]?.[0]).toBe(strings['top.sumAdd']);
    expect(within(dialog).getByText(strings['top.sumCryptoNote'])).toBeInTheDocument();
    // The coin and its network are chosen on the provider's page: said once, with the coins; when it arrives, on its card.
    expect(within(dialog).getAllByText(fundsStrings.coinOptions)).toHaveLength(1);
    expect(within(dialog).getAllByText(fundsStrings.coinWhen)).toHaveLength(1);
  });

  it('after Continue the form gives way to the receipt: what was asked for, and the payment page as the way on', async () => {
    const { dialog } = await standalone();
    await userEvent.click(within(dialog).getByRole('button', { name: '$50' }));
    await userEvent.click(goOf(dialog));
    expect(await within(dialog).findByText(fill('top.leaveTitleCard', { amount: '$50.00' }))).toBeInTheDocument();
    expect(within(dialog).getByText(strings['top.leaveStatus'])).toBeInTheDocument();
    expect(within(dialog).getByText(strings['top.ledeLeaving'])).toBeInTheDocument();
    expect(within(dialog).queryByRole('textbox', { name: strings['top.amount'] })).toBeNull();
    expect(within(dialog).queryByRole('radio')).toBeNull();
    const receipt = [...dialog.querySelectorAll<HTMLElement>(`dl[aria-label="${strings['top.title']}"] > div`)].map((r) => [r.querySelector('dt')?.textContent, r.querySelector('dd')?.textContent]);
    expect(receipt).toEqual([
      [strings['top.sumAfter'], '$92.50'],
    ]);
    // The footer: Close, and the payment page as a link (never a second send).
    expect(names(footer(dialog))).toEqual([strings['action.close']]);
    expect(within(footer(dialog)).getByRole('link', { name: strings['top.open'] })).toHaveAttribute('href', expect.stringMatching(/^https:\/\//));
  });

  it('a balance that cannot be read says Unknown with its sentence, never an amount, and Continue stays as it was', async () => {
    const { dialog } = await standalone('widget-balance-error');
    await waitFor(() => expect(rows(dialog)[0]?.[0]).toBe(strings['top.sumNow']));
    expect(rows(dialog)[0]?.[1]).toBe(strings['top.unknownAmount']);
    // What is added is known, in its field; what the wallet will hold is not, so it is Unknown too.
    expect(amountOf(dialog)).toHaveValue('20');
    expect(rows(dialog)[1]).toEqual([strings['top.sumAfter'], strings['top.unknownAmount']]);
    expect(within(dialog).getByText(strings['mkt.balanceUnavailable'])).toBeInTheDocument();
    expect(dialog.textContent).not.toMatch(/\$0\.00/);
    await waitFor(() => expect(within(dialog).getByRole('button', { name: strings['top.go'] })).toBeEnabled());
  });

  it('"How adding funds works" is a closed Why that ends with the FAQ link', async () => {
    const { dialog } = await standalone();
    const why = within(dialog).getByRole('button', { name: strings['top.why.q'] });
    expect(why).toHaveAttribute('aria-expanded', 'false');
    expect(within(dialog).queryByRole('link', { name: strings['top.more'] })).toBeNull();
    await userEvent.click(why);
    expect(await within(dialog).findByRole('link', { name: strings['top.more'] })).toBeInTheDocument();
    expect(within(dialog).getByText(strings['top.why.a'])).toBeInTheDocument();
  });

  it('a clean form has Cancel and Continue to payment in the footer, nothing else', async () => {
    const { dialog } = await standalone();
    expect(names(footer(dialog))).toEqual([strings['action.cancel'], strings['top.go']]);
  });
});

describe('Add funds: a payment page that is not confirmed', () => {
  beforeEach(() => resetUnknownCheckouts());

  async function unknown() {
    const r = await standalone('topup-unknown');
    await userEvent.click(within(r.dialog).getByRole('button', { name: strings['top.go'] }));
    await within(r.dialog).findByText(lost.title);
    const banner = r.dialog.querySelector('[data-outcome="pending"]') as HTMLElement;
    expect(banner).not.toBeNull();
    return { ...r, banner };
  }
  /** Stop tracking, in the bar's own menu. */
  const stopTracking = async (banner: HTMLElement) => {
    await userEvent.click(within(banner).getByRole('button', { name: lost.more }));
    return screen.findByRole('menuitem', { name: states['err.stopTracking'] });
  };

  it('the footer has Cancel, the confirmed resend and Check again; the bar says what was sent and never that sending again is free of a charge', async () => {
    const { dialog, banner } = await unknown();
    expect(names(footer(dialog))).toEqual([strings['action.close'], lost.resend, strings['buy.checkAgain']]);
    expect(within(banner).queryByRole('button', { name: strings['buy.checkAgain'] })).toBeNull();
    expect(banner).toHaveTextContent(fundsStrings.sent.replace('{{amount}}', '$20.00'));
    expect(banner).toHaveTextContent(lost.only);
    expect(dialog).not.toHaveTextContent(lost.once);
  });

  it('the form gives way to a read-only receipt of the held request: no field invites a second payment', async () => {
    const { dialog } = await unknown();
    expect(within(dialog).getByText(fill('top.leaveTitleCard', { amount: '$20.00' }))).toBeInTheDocument();
    expect(within(dialog).getByText(strings['top.heldNote'])).toBeInTheDocument();
    expect(within(dialog).getByText(strings['top.ledeHeld'])).toBeInTheDocument();
    expect(within(dialog).queryByRole('textbox', { name: strings['top.amount'] })).toBeNull();
    expect(within(dialog).queryByRole('radio')).toBeNull();
    expect(within(dialog).queryByRole('link', { name: strings['top.open'] })).toBeNull();
  });

  it('the resend asks first and its press sends nothing', async () => {
    const { dialog, banner } = await unknown();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['co.resend'] }));
    const ask = await screen.findByRole('alertdialog');
    expect(within(ask).getByText(strings['co.resendTitle'])).toBeInTheDocument();
    // Declined: the hold is as it was.
    await userEvent.click(within(ask).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(banner).toHaveTextContent(fundsStrings.sent.replace('{{amount}}', '$20.00'));
  });

  it('Stop tracking in the menu of the bar asks first and only its confirm brings the form back', async () => {
    const { dialog, banner } = await unknown();
    await userEvent.click(await stopTracking(banner));
    const ask = await screen.findByRole('alertdialog');
    expect(within(ask).getByText(strings['top.forgetBody'])).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole('button', { name: strings['top.forgetConfirm'] }));
    await waitFor(() => expect(dialog.querySelector('[data-outcome="pending"]')).toBeNull());
    expect(await within(dialog).findByRole('button', { name: strings['top.go'] })).toBeInTheDocument();
  });

  it('a suspended account gets no resend anywhere in the drawer; Check again and Stop tracking stay', async () => {
    const { dialog, banner, queryClient } = await unknown();
    await ban(queryClient);
    await waitFor(() => expect(within(dialog).queryByRole('button', { name: strings['co.resend'] })).toBeNull());
    expect(within(dialog).getByRole('button', { name: strings['buy.checkAgain'] })).toBeEnabled();
    expect(within(dialog).queryByRole('button', { name: strings['top.go'] })).toBeNull();
    expect(await stopTracking(banner)).toBeInTheDocument();
  });
});

describe("Add funds: a checkout's funds step", () => {
  beforeEach(() => resetUnknownCheckouts());

  it('shows the wallet balance and what the purchase still needs, the amount the review was short by', async () => {
    const { dialog, short, reviewText } = await fromCheckout();
    await waitFor(() => expect(rows(dialog)).toHaveLength(3));
    const [balance, need] = rows(dialog);
    expect(balance?.[0]).toBe(strings['top.sumNow']);
    // The row names the purchase the review was for, not "this purchase".
    const named = /^Still needed for (.+)$/.exec(need?.[0] ?? '')?.[1] ?? '';
    expect(named).not.toBe('');
    expect(need?.[0]).not.toBe(strings['top.needed']);
    expect(reviewText).toContain(named);
    expect(need?.[1]).toBe(short);
  });

  it('keeps the shortfall pre-fill: the amount starts at what is missing, within the provider\'s bounds', async () => {
    const { dialog, short } = await fromCheckout();
    const field = (await within(dialog).findByRole('textbox', { name: strings['top.amount'] })) as HTMLInputElement;
    const missing = Number(short.replace(/[$,]/g, ''));
    expect(Number(field.value)).toBeGreaterThanOrEqual(missing);
    // The first quick amount fills exactly that, and shows pressed while the field holds it.
    const lead = within(dialog).getByRole('button', { name: new RegExp('^(Needed|Minimum) · ') });
    expect(lead).toHaveAttribute('aria-pressed', 'true');
    // The verdict under the "still needed" row: covered as prefilled, and with a larger quick amount.
    expect(within(dialog).getByText(/^Covers what you need for /)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: '$100' }));
    expect(lead).toHaveAttribute('aria-pressed', 'false');
    expect(within(dialog).getByText(/^Covers what you need for /)).toBeInTheDocument();
    await userEvent.click(lead);
    expect(Number(field.value)).toBeGreaterThanOrEqual(missing);
    expect(within(dialog).getByRole('button', { name: strings['top.go'] })).toBeEnabled();
  });

  it('shows the lede once and the same Why as the drawer', async () => {
    const { dialog } = await fromCheckout();
    const lede = within(dialog).getAllByText(strings['top.lede']);
    expect(lede).toHaveLength(1);
    // Under the step's title, as in the drawer; never a body line.
    expect(lede[0]!.closest('[data-drawer-body]')).toBeNull();
    const why = within(dialog).getByRole('button', { name: strings['top.why.q'] });
    expect(why).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(why);
    expect(await within(dialog).findByRole('link', { name: strings['top.more'] })).toBeInTheDocument();
  });
});

/** The receipt's rows as [label, amount], the total last. */
const receiptRows = (dialog: HTMLElement): string[][] =>
  [...dialog.querySelectorAll<HTMLElement>(`dl[aria-label="${strings['top.title']}"] > div`)].map((r) => [r.querySelector('dt')?.textContent ?? '', r.querySelector('dd')?.textContent ?? '']);
/** The page's balance read answers again, with `general` as the wallet. */
async function walletReadAgain(qc: Client, general: string) {
  await act(async () => {
    const qs = qc.getQueryCache().getAll().filter((q) => q.queryKey[0] === 'fx' && q.queryKey[2] === 'balance');
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) qc.setQueryData(q.queryKey, { ...(q.state.data as Record<string, string>), general });
  });
}
const plateValue = () => document.querySelector(`[role="group"][aria-label="${strings['balance.aria']}"] bdi`)?.textContent ?? null;

describe('Add funds: the receipt after Continue', () => {
  beforeEach(() => resetUnknownCheckouts());
  afterEach(() => vi.restoreAllMocks());

  it('keeps the balance after as projected at the press: a wallet read again with the payment in it is not counted twice', async () => {
    // Over the plans: their head shows the balance as an amount of its own.
    const { dialog, queryClient } = await standalone(undefined, '/billing?view=plans&sheet=funds');
    await waitFor(() => expect(rows(dialog).at(-1)).toEqual([strings['top.sumAfter'], '$62.50']));
    await userEvent.click(goOf(dialog));
    await within(dialog).findByText(fill('top.leaveTitleCard', { amount: '$20.00' }));
    expect(receiptRows(dialog).at(-1)).toEqual([strings['top.sumAfter'], '$62.50']);
    // The payment went through on the provider's page and the wallet is read again, the $20 in it.
    await walletReadAgain(queryClient, '62.50');
    await waitFor(() => expect(plateValue()).toBe('$62.50'));
    expect(receiptRows(dialog).at(-1)).toEqual([strings['top.sumAfter'], '$62.50']);
    expect(dialog.textContent).not.toContain('$82.50');
  });

  it('a wallet that was not read at the press projects nothing: the receipt has no balance after row', async () => {
    const { dialog } = await standalone('widget-balance-error');
    await waitFor(() => expect(goOf(dialog)).toBeEnabled());
    await userEvent.click(goOf(dialog));
    await within(dialog).findByText(fill('top.leaveTitleCard', { amount: '$20.00' }));
    expect(receiptRows(dialog)).toEqual([]);
  });

  it('a payment page address that holds an id is never put in the page: the way on is a button that opens it', async () => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { dialog } = await standalone('topup-id-link');
    await userEvent.click(goOf(dialog));
    await within(dialog).findByText(strings['top.leaveStatus']);
    expect(document.body.innerHTML).not.toContain('0123456789abcdef01234567');
    expect(within(footer(dialog)).queryByRole('link')).toBeNull();
    await userEvent.click(within(footer(dialog)).getByRole('button', { name: strings['top.open'] }));
    expect(opened).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_live_0123456789abcdef01234567', '_blank', 'noopener');
  });
});

describe('Add funds: an amount the provider refuses as out of range', () => {
  beforeEach(() => resetUnknownCheckouts());

  it('the field quotes the range the refusal states, never one that holds the refused amount, and the form follows that range', async () => {
    const { dialog, queryClient } = await standalone('topup-range');
    const limitsRead = () => queryClient.getQueryCache().getAll().filter((q) => q.queryKey[0] === 'fx' && q.queryKey[2] === 'availability').reduce((n, q) => n + q.state.dataUpdateCount, 0);
    const before = limitsRead();
    expect(within(dialog).getByText(fill('top.bounds', { min: '$5.00', max: '$10,000.00' }))).toBeInTheDocument();
    await userEvent.click(goOf(dialog));
    // $20 was refused: the range the provider gave is the one shown, in the error and under the field.
    const said = fill('top.rangeRefused', { min: '$25.00', max: '$500.00' });
    await waitFor(() => expect(amountOf(dialog)).toHaveAccessibleDescription(said));
    expect(amountOf(dialog)).toHaveValue('20');
    expect(amountOf(dialog)).toHaveAttribute('aria-invalid', 'true');
    expect(dialog.textContent).not.toContain('$10,000.00');
    expect(dialog.textContent).not.toContain('$5.00');
    // The method's limits are read again too; the stated range stays the one shown, whatever that read says.
    await waitFor(() => expect(limitsRead()).toBe(before + 1));
    await waitFor(() => expect(amountOf(dialog)).toHaveAccessibleDescription(said));
    // No banner repeats it, and the same amount is not sent again: Continue says why.
    expect(dialog.querySelector('[data-outcome]')).toBeNull();
    expect(goOf(dialog)).toHaveAttribute('aria-disabled', 'true');
    expect(goOf(dialog)).toHaveAccessibleDescription(said);
    // Only the quick amounts the stated range takes are left.
    expect(within(dialog).queryByRole('button', { name: '$20' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: '$50' })).toBeInTheDocument();
    // An amount inside the stated range is a new request.
    await typeAmount(dialog, '30');
    expect(amountOf(dialog)).not.toHaveAttribute('aria-invalid', 'true');
    expect(goOf(dialog)).not.toHaveAttribute('aria-disabled', 'true');
    // One below it gets the field's ordinary error, with the stated range.
    await typeAmount(dialog, '20');
    expect(within(dialog).getAllByText(fill('top.rangeError', { min: '$25.00', max: '$500.00' })).length).toBeGreaterThan(0);
  });

  it.each([
    ['states no range', 'topup-range-plain'],
    ['states a range that holds the refused amount', 'topup-range-same'],
  ])('a refusal that %s quotes none: the sentence, nothing charged, and the amount stays', async (_n, state) => {
    const { dialog, queryClient } = await standalone(state);
    const limitsRead = () => queryClient.getQueryCache().getAll().filter((q) => q.queryKey[0] === 'fx' && q.queryKey[2] === 'availability').reduce((n, q) => n + q.state.dataUpdateCount, 0);
    const before = limitsRead();
    expect(before).toBeGreaterThan(0);
    await userEvent.click(goOf(dialog));
    await waitFor(() => expect(amountOf(dialog)).toHaveAccessibleDescription(strings['top.rangeRefusedPlain']));
    expect(amountOf(dialog)).toHaveValue('20');
    expect(amountOf(dialog)).toHaveAttribute('aria-invalid', 'true');
    // The method's limits are read again: the refusal says they are not what the form holds.
    await waitFor(() => expect(limitsRead()).toBe(before + 1));
    // The error names no range beside the amount it holds.
    expect(dialog.textContent).not.toMatch(/Outside this method/);
    expect(goOf(dialog)).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(dialog).getByRole('button', { name: '$50' }));
    expect(amountOf(dialog)).not.toHaveAttribute('aria-invalid', 'true');
    expect(goOf(dialog)).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe("Add funds: a checkout's funds step, its starting amount refused as out of range", () => {
  beforeEach(() => resetUnknownCheckouts());

  it('the field keeps the amount that was sent, and the refusal names that amount only: no other amount is put in its place', async () => {
    const { dialog, queryClient } = await fromCheckout('wallet-short-range');
    const limitsRead = () => queryClient.getQueryCache().getAll().filter((q) => q.queryKey[0] === 'fx' && q.queryKey[2] === 'availability').reduce((n, q) => n + q.state.dataUpdateCount, 0);
    const before = limitsRead();
    // The step starts at the card minimum, which covers what the purchase is short by.
    await waitFor(() => expect(amountOf(dialog)).toHaveValue('5.00'));
    await waitFor(() => expect(goOf(dialog)).toBeEnabled());
    await userEvent.click(goOf(dialog));
    // $5.00 is refused: the stated range starts at $10. The field still holds $5.00, and the sentence is about it.
    const said = fill('top.rangeRefused', { min: '$10.00', max: '$10,000.00' });
    await waitFor(() => expect(amountOf(dialog)).toHaveAccessibleDescription(said));
    expect(amountOf(dialog)).toHaveValue('5.00');
    expect(amountOf(dialog)).toHaveAttribute('aria-invalid', 'true');
    expect(goOf(dialog)).toHaveAccessibleDescription(said);
    // The limits are read again, and the field is still the sent amount with the same sentence after that read.
    await waitFor(() => expect(limitsRead()).toBe(before + 1));
    await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
    expect(amountOf(dialog)).toHaveValue('5.00');
    expect(amountOf(dialog)).toHaveAccessibleDescription(said);
    // No amount nobody sent is called refused.
    expect(dialog.textContent).not.toContain(strings['top.rangeRefusedPlain']);
    // An amount the stated range takes is a new request.
    await userEvent.click(within(dialog).getByRole('button', { name: '$20' }));
    expect(amountOf(dialog)).toHaveValue('20');
    expect(amountOf(dialog)).not.toHaveAttribute('aria-invalid', 'true');
    expect(goOf(dialog)).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('the range the refusal states never widens what the method list allows: its higher maximum is not offered', async () => {
    const { dialog } = await fromCheckout('wallet-short-range');
    await waitFor(() => expect(goOf(dialog)).toBeEnabled());
    await userEvent.click(goOf(dialog));
    await waitFor(() => expect(amountOf(dialog)).toHaveAttribute('aria-invalid', 'true'));
    // The refusal states up to $50,000 for one payment; the method list allows $10,000.
    expect(dialog.textContent).not.toContain('$50,000.00');
    await typeAmount(dialog, '20000');
    const over = fill('top.rangeError', { min: '$10.00', max: '$10,000.00' });
    expect(amountOf(dialog)).toHaveAccessibleDescription(over);
    expect(goOf(dialog)).toHaveAttribute('aria-disabled', 'true');
    expect(dialog.textContent).not.toContain('$50,000.00');
    await typeAmount(dialog, '10000');
    expect(amountOf(dialog)).not.toHaveAttribute('aria-invalid', 'true');
    expect(goOf(dialog)).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe("Add funds: a checkout's funds step, entered again", () => {
  beforeEach(() => resetUnknownCheckouts());

  it('after a hand-off, Back to checkout and Add funds again give a fresh form: the amount field and Continue, no old receipt or link', async () => {
    const { dialog: first } = await fromCheckout();
    await waitFor(() => expect(goOf(first)).toBeEnabled());
    await userEvent.click(goOf(first));
    await within(first).findByRole('link', { name: strings['top.open'] });
    expect(within(first).queryByRole('textbox', { name: strings['top.amount'] })).toBeNull();
    await userEvent.click(within(footer(first)).getByRole('button', { name: strings['co.backToCheckout'] }));
    const review = await screen.findByRole('dialog');
    await userEvent.click(await within(review).findByRole('button', { name: strings.addFunds }));
    const dialog = await screen.findByRole('dialog');
    // The form, as on the first entry: the field, its Continue, and nothing of the earlier request.
    expect(await within(dialog).findByRole('textbox', { name: strings['top.amount'] })).toBeEnabled();
    expect(goOf(dialog)).toBeEnabled();
    expect(within(dialog).queryByRole('link', { name: strings['top.open'] })).toBeNull();
    expect(within(dialog).queryByText(strings['top.leaveStatus'])).toBeNull();
    expect(within(dialog).getByText(strings['top.lede'])).toBeInTheDocument();
  });

  it('crypto is never said to cover the purchase before it settles: the verdict is an estimate, at the exact amount and above it', async () => {
    const { dialog } = await fromCheckout();
    expect(within(dialog).getByText(/^Covers what you need for /)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: new RegExp('^' + strings['top.crypto']) }));
    await waitFor(() => expect(rows(dialog).at(-1)?.[0]).toBe(strings['top.sumAfterEst']));
    expect(within(dialog).queryByText(/^Covers what you need/)).toBeNull();
    expect(within(dialog).getByText(/^Should cover what you need for .+ once the payment settles\.$/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: '$100' }));
    expect(within(dialog).queryByText(/^Covers what you need/)).toBeNull();
    expect(within(dialog).getByText(/^Should cover what you need for /)).toBeInTheDocument();
    // Back on card the amount is exact, and so is the verdict.
    await userEvent.click(within(dialog).getByRole('radio', { name: new RegExp('^' + strings['top.card']) }));
    expect(within(dialog).getByText(/^Covers what you need for /)).toBeInTheDocument();
  });
});
