// Vitest: the billing page in its fixture states, and the Checkout drawer's unknown-outcome rules end to end.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import { ADD, PAY } from './order/order.testing';
import page from './page';
import strings from './strings.en.json';

const BUY = '/billing?checkout=buy&plan=fam-plus';

async function openReview(state?: string, path = BUY) {
  resetUnknownCheckouts();
  const r = await renderPage(page, { state, path });
  const dialog = await screen.findByRole('dialog');
  const confirm = await within(dialog).findByRole('button', {
    name: PAY.buy,
  });
  // Buy a plan's Confirm is a reasoned (aria-disabled, action-less) button while its gate is closed and the real one
  // once it opens: they are different elements, so read it again after a change.
  const confirmNow = () => within(dialog).getByRole('button', { name: PAY.buy });
  return { ...r, dialog, confirm, confirmNow };
}

describe('billing page', () => {
  it.each(['many', 'buyer'])('opens on the wallet, never saying another page first (%s); the plans have a page of their own', async (state) => {
    await renderPage(page, { state });
    expect(screen.queryByRole('heading', { level: 1, name: strings['view.plans'] })).toBeNull();
    expect(await screen.findByRole('heading', { level: 1, name: strings['view.wallet'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: strings['subs.heading'] }, { timeout: 8000 })).toBeInTheDocument();
    cleanup();
    const { router } = await renderPage(page, { state, path: '/billing?view=plans#plans' });
    expect(await screen.findByRole('heading', { level: 1, name: strings['view.plans'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(router.state.location.href).toBe('/plans#plans');
    expect(screen.queryByRole('heading', { level: 1, name: strings['view.wallet'] })).toBeNull();
  });

  it('Documents is a view of its own: billing details, the documents and Past purchases; a command opens it', async () => {
    await renderPage(page, { path: '/billing?view=documents' });
    expect(await screen.findByRole('heading', { name: strings['doc.profile.title'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: strings['doc.buy.title'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(await screen.findByText('INV-20261217-000001', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: strings.plans })).toBeNull();
    const cmd = page.commands?.find((c) => c.id === 'documents');
    expect(cmd?.to).toBe('/billing?view=documents');
  });

  it('shows an error state with a retry', async () => {
    await renderPage(page, { state: 'error' });
    expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0);
  });

  it('offers Add funds, and opens its drawer', async () => {
    const { router } = await renderPage(page);
    const [button] = await screen.findAllByRole('button', {
      name: strings['addFunds.name'],
    });
    if (!button) throw new Error('no Add funds button');
    await userEvent.click(button);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sheet: 'funds' }));
  });
});

describe('checkout drawer', () => {
  it('opens with the consent box ticked; unticked, Confirm is off until it is ticked again', async () => {
    const { dialog, confirmNow } = await openReview();
    const box = within(dialog).getByRole('checkbox');
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(confirmNow()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(box);
    expect(confirmNow()).toBeEnabled();
    expect(confirmNow()).not.toHaveAttribute('aria-disabled');
  });

  it('offers no purchase while the wallet is short: the main button adds the missing money in place', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'wallet-short', path: BUY });
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('button', { name: ADD }, { timeout: 8000 })).toBeEnabled();
    expect(within(dialog).queryByRole('button', { name: PAY.buy })).toBeNull();
  });

  it('shows done only after the answer', async () => {
    const { dialog, confirmNow } = await openReview();
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(confirmNow());
    expect(
      await within(dialog).findByRole('button', {
        name: strings['action.done'],
      }),
    ).toBeInTheDocument();
  });

  it('locks while the charge is in flight: Escape does nothing', async () => {
    const { dialog, confirmNow, router } = await openReview('send-slow');
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(confirmNow());
    expect(await within(dialog).findByText(strings['mkt.posting'])).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ checkout: 'buy' });
  });

  it('says "may have gone through" on an unknown outcome and offers only a read-back', async () => {
    const { dialog, confirmNow } = await openReview('send-unknown');
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(confirmNow());
    expect(await within(dialog).findByText(strings['lost.buy'].replace('{{subject}}', 'Plus'))).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: PAY.buy })).toBeNull();
    expect(within(dialog).getByRole('button', { name: /^check again$/i })).toBeInTheDocument();
  });

  it('turns an unknown outcome into the result when the read-back finds it', async () => {
    const { dialog, confirmNow } = await openReview('send-unknown-resolves');
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(confirmNow());
    await userEvent.click(
      await within(dialog).findByRole('button', {
        name: /^check again$/i,
      }),
    );
    expect(
      await within(dialog).findByRole('button', {
        name: strings['action.done'],
      }),
    ).toBeInTheDocument();
  });

  it('unticks the consent when the price moves', async () => {
    const { dialog, confirmNow } = await openReview('send-requote');
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(confirmNow());
    await waitFor(() => expect(within(dialog).getByRole('checkbox')).not.toBeChecked());
    expect(within(dialog).getByRole('button', { name: PAY.buy })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('a charge whose setup failed', () => {
  it('gives the support reference when there is one', async () => {
    const { confirmNow, dialog } = await openReview('send-setup-failed');
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(confirmNow());
    expect(await within(dialog).findByText(strings['co.setupFailed'].replace('{{amount}}', '$10.00'))).toBeInTheDocument();
  });

  it('sends the person to support with the reference rather than printing a dash when the charge amount is missing', async () => {
    const { confirmNow, dialog } = await openReview('send-setup-failed-noamount');
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(confirmNow());
    const text = await within(dialog).findByText(/Give support this reference to check the charge/i);
    expect(text.textContent).not.toContain('—');
  });

  it('asks for the time of the purchase instead of a reference it cannot show', async () => {
    const { confirmNow, dialog } = await openReview('send-setup-failed-noref');
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(confirmNow());
    const text = await within(dialog).findByText(/Contact support and tell them the time/i);
    expect(text.textContent).not.toMatch(/reference/i);
  });
});

// "Other plans" puts the picked plan back; what stood on it (the price-changed band after a refusal) goes too,
// so the next plan's review never shows the first plan's new total.
describe('upgrade: Other plans after a price refusal', () => {
  const UP = '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01';
  const requoted = strings['co.requoted'].split('{{total}}')[0]!;
  async function pickFirst(dialog: HTMLElement, index: number) {
    const next = await within(dialog).findByRole('button', { name: strings['co.next'] });
    const radios = within(dialog).queryAllByRole('radio');
    if (radios.length > 0) await userEvent.click(radios[Math.min(index, radios.length - 1)]!);
    await userEvent.click(next);
    return within(dialog).findByRole('button', { name: PAY.upgrade });
  }

  it('the next plan picked shows no "price changed" band of the plan put back', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'send-requote', path: UP });
    const dialog = await screen.findByRole('dialog');
    await pickFirst(dialog, 0);
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: PAY.upgrade }));
    await waitFor(() => expect(dialog.textContent).toContain(requoted));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['up.back'] }));
    await pickFirst(dialog, 1);
    await within(dialog).findByRole('checkbox');
    expect(dialog.textContent).not.toContain(requoted);
  });

  it('control: without going back, the band stays on the plan refused', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'send-requote', path: UP });
    const dialog = await screen.findByRole('dialog');
    await pickFirst(dialog, 0);
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: PAY.upgrade }));
    await waitFor(() => expect(dialog.textContent).toContain(requoted));
  });
});
