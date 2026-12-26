// Vitest: where the billing questions show up. Wallet & usage lists its ten under "Questions", Plans its own nine
// (choosing, Free, paying, cancelling, trust); the wallet lines, the AI usage and
// subscriptions sections open their question in place (the page root shows the list); the Add funds and upgrade drawers are
// overlays, so their links peek the answer over the drawer.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openQuestions } from '@kit/layouts/faq.testkit';
import { type planQuestions, walletQuestions } from './logic';
import page from './page';
import strings from './strings.en.json';

const q = (id: (typeof planQuestions)[number] | (typeof walletQuestions)[number]) => strings[`faq.${id}.q` as const];

const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};

describe('billing questions', () => {
  it('opens the free server question on a legacy deep link once the status arrives', async () => {
    await renderPage(page, { path: '/billing#faq-freeServer' });
    await waitFor(() => expect(screen.getByRole('button', { name: q('freeServer') })).toHaveAttribute('aria-expanded', 'true'));
    expect(screen.getByText(strings['faq.freeServer.a'])).toBeVisible();
  });

  it('omits both Free questions on a buyer deep link and keeps the paid questions', async () => {
    await renderPage(page, { path: '/billing#faq-freeServer', state: 'buyer', realm: 'all', computer: false });
    // The link names a question a buyer does not have, so nothing opens the section by itself.
    await screen.findByRole('heading', { name: kitStrings['faq.title'] });
    openQuestions();
    await screen.findByRole('button', { name: q('planShared') });
    for (const id of ['freeServer', 'planFree'] as const) {
      expect(screen.queryByRole('button', { name: q(id) })).toBeNull();
      expect(document.getElementById('faq-' + id)).toBeNull();
    }
  });

  it('Wallet & usage lists its ten questions, each closed, under the kit "Questions" heading; choosing a plan stays on Plans', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    await screen.findByRole('heading', { name: kitStrings['faq.title'] });
    openQuestions();
    for (const id of ['planShared', 'planRun'] as const) expect(screen.queryByRole('button', { name: q(id) })).toBeNull();
    for (const id of walletQuestions) expect(await screen.findByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', 'false');
  });

  it('the questions use the quiet well on Plans and on Wallet & usage (the page leads with its own marks)', async () => {
    for (const path of ['/billing', '/billing?view=wallet']) {
      const { unmount } = await renderPage(page, { path });
      await screen.findByRole('heading', { name: kitStrings['faq.title'] });
      expect(document.getElementById('faq')?.className).toMatch(/quiet/);
      unmount();
    }
  });

  it('Plans lists its own nine questions in order (choosing, Free, paying, cancelling, trust), with the billing contact', async () => {
    await renderPage(page, { path: '/billing' });
    await screen.findByRole('heading', { name: kitStrings['faq.title'] });
    openQuestions();
    const order = ['planShared', 'planRun', 'planFree', 'freeServer', 'upgrade', 'planPay', 'autoRenew', 'aiAllowance', 'planData'] as const;
    const buttons = await Promise.all(order.map((id) => screen.findByRole('button', { name: q(id) })));
    for (const [i, b] of buttons.entries()) {
      if (i > 0) expect(buttons[i - 1]!.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // The wallet-only questions stay on Wallet & usage.
    for (const id of ['addFunds', 'retrySafe', 'walletCredit'] as const) expect(screen.queryByRole('button', { name: q(id) })).toBeNull();
    await userEvent.click(buttons[5]!);
    expect(await screen.findByText(/billing@hoody\.com/)).toBeVisible();
  });

  it('the AI usage section links to where the allowance comes from, and its question opens in the list', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    await userEvent.click(await screen.findByRole('link', { name: strings['aiu.allowanceMore'] }));
    expect(await screen.findByRole('button', { name: q('aiAllowance') })).toHaveAttribute('aria-expanded', 'true');
  });

  it('the subscriptions section links to what auto-renew does, and its question opens in the list', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    await userEvent.click(await screen.findByRole('link', { name: strings['subs.renewMore'] }));
    expect(await screen.findByRole('button', { name: q('autoRenew') })).toHaveAttribute('aria-expanded', 'true');
  });

  it('a wallet with Referral credit links to what the amounts are, and its question opens in the list', async () => {
    await renderPage(page, { state: 'wallet-referral', path: '/billing?view=wallet' });
    // The amount is on the wallet card and on the header plate.
    await waitFor(() => expect(screen.getAllByText('$42.50').length).toBeGreaterThan(0));
    await userEvent.click(await screen.findByRole('link', { name: strings['credit.more'] }));
    expect(await screen.findByRole('button', { name: q('walletCredit') })).toHaveAttribute('aria-expanded', 'true');
  });

  it('a wallet with neither Referral credit nor an owed amount shows no such link', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    // The amount is on the wallet card and on the header plate.
    await waitFor(() => expect(screen.getAllByText('$42.50').length).toBeGreaterThan(0));
    expect(screen.queryByRole('link', { name: strings['credit.more'] })).toBeNull();
  });

  it('the Add funds drawer links to how adding funds works, and the answer opens over the drawer', async () => {
    await renderPage(page, { path: '/billing?sheet=funds' });
    const dlg = await screen.findByRole('dialog');
    // The link ends the drawer's one Why (a closed disclosure): open it, then follow the link.
    await userEvent.click(await within(dlg).findByRole('button', { name: strings['top.why.q'] }));
    await userEvent.click(await within(dlg).findByRole('link', { name: strings['top.more'] }));
    const peek = await peekOf();
    expect(within(peek).getByText(/Choose an amount and pay on the provider's page/)).toBeInTheDocument();
    expect(within(peek).getByText('Check again never starts a second payment, nor does Stop tracking. Adding funds again can charge you twice: check your balance first.')).toBeInTheDocument();
  });

  it('the upgrade drawer links to what an upgrade does, and the answer opens over the drawer', async () => {
    await renderPage(page, { path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01' });
    const dlg = await screen.findByRole('dialog');
    await userEvent.click(await within(dlg).findByRole('link', { name: strings['up.more'] }, { timeout: 20000 }));
    const peek = await peekOf();
    expect(within(peek).getByText(/you pay the difference for the rest of the period, then the new price/)).toBeInTheDocument();
    expect(within(peek).getByText("can't be undone")).toBeInTheDocument();
  });
});
