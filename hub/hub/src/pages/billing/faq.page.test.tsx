// Vitest: where the billing questions show up. Wallet & usage lists its ten under "Questions", Plans its own nine
// (choosing, Free, paying, cancelling, trust) and those of the card at its end (answers/); the wallet lines, the AI usage and
// subscriptions sections open their question in place (the page root shows the list); the Add funds and upgrade drawers are
// overlays, so their links peek the answer over the drawer.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import kitStrings from '@kit/strings.en.json';
import answers from './answers/strings.en.json';
import { documentQuestions } from './faq';
import rich from './faqRich.strings.en.json';
import { type planQuestions, walletQuestions } from './logic';
import page from './page';
import strings from './strings.en.json';

const q = (id: (typeof planQuestions)[number] | (typeof walletQuestions)[number]) => strings[`faq.${id}.q` as const];

const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};

/** The questions stand behind the "?" of the page's head. */
const openQuestions = async () => {
  await userEvent.click(await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: 10_000 }));
  await waitFor(() => expect(document.querySelector('[data-hub-overlay="questions"]')).not.toBeNull());
};
/** The panel behind the "?": Plans has some of its questions in the card at its end as well. */
const panel = () => within(document.querySelector<HTMLElement>('[data-hub-overlay="questions"]')!);
/** An open question says so; its answer stands under it. */
const answered = (id: Parameters<typeof q>[0]) => screen.findByRole('button', { name: q(id), expanded: true }, { timeout: 10_000 });

describe('billing questions', () => {
  it('opens the free server question on a legacy deep link once the status arrives', async () => {
    await renderPage(page, { path: '/billing#faq-freeServer' });
    await answered('freeServer');
    // In full, as faqRich.ts writes it.
    expect(document.getElementById('faq-freeServer')).toHaveTextContent(answerLines(rich['keep.short'])[0]!);
  });

  it('omits both Free questions on a buyer deep link and keeps the paid questions', async () => {
    await renderPage(page, { path: '/billing#faq-freeServer', state: 'buyer', realm: 'all', computer: false });
    // The link names a question a buyer does not have, so nothing opens the panel by itself.
    await openQuestions();
    await panel().findByRole('button', { name: q('planPay') });
    expect(panel().queryByRole('button', { name: answers['whoFree.q'] })).toBeNull();
    for (const id of ['freeServer', 'planFree'] as const) {
      expect(panel().queryByRole('button', { name: q(id) })).toBeNull();
      expect(document.getElementById('faq-' + id)).toBeNull();
    }
  });

  it('Wallet & usage lists its ten questions, the first one open, behind the "?"; choosing a plan stays on Plans', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    await openQuestions();
    await screen.findByRole('button', { name: q('planPay') });
    for (const id of ['planShared', 'planRun'] as const) expect(screen.queryByRole('button', { name: q(id) })).toBeNull();
    for (const id of walletQuestions) expect(await screen.findByRole('button', { name: q(id) })).toBeInTheDocument();
    for (const [n, id] of walletQuestions.entries()) expect(screen.getByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', String(n === 0));
  });

  it('Documents lists its own three and how to pay, and an answer opens under its question', async () => {
    await renderPage(page, { path: '/billing?view=documents' });
    await openQuestions();
    for (const id of documentQuestions) expect(await screen.findByRole('button', { name: strings[`faq.${id}.q`] })).toBeInTheDocument();
    for (const id of ['addFunds', 'planShared'] as const) expect(screen.queryByRole('button', { name: q(id) })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['faq.docMissing.q'] }));
    expect(await screen.findByRole('button', { name: strings['faq.docMissing.q'], expanded: true })).toBeInTheDocument();
    expect(document.getElementById('faq-docMissing')).toHaveTextContent(answerLines(strings['faq.docMissing.a'])[0]!);
  });

  it('Plans lists its own nine questions in order, and those of its card (choosing, Free, paying, cancelling, trust), with the billing contact', async () => {
    await renderPage(page, { path: '/billing?view=plans' });
    await openQuestions();
    const order = ['planShared', 'planRun', 'planFree', 'freeServer', 'upgrade', 'planPay', 'autoRenew', 'aiAllowance', 'planData'] as const;
    const buttons = await Promise.all(order.map((id) => panel().findByRole('button', { name: q(id) })));
    expect(panel().getByRole('button', { name: answers['refund.q'] })).toBeInTheDocument();
    for (const [i, b] of buttons.entries()) {
      if (i > 0) expect(buttons[i - 1]!.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // The wallet-only questions stay on Wallet & usage.
    for (const id of ['addFunds', 'retrySafe', 'walletCredit'] as const) expect(screen.queryByRole('button', { name: q(id) })).toBeNull();
    await userEvent.click(buttons[5]!);
    expect(await screen.findByText(/billing@hoody\.com/)).toBeVisible();
  });

  // From the old address too: the question takes the anchor's place, and the page behind stays AI usage.
  it.each(['/billing?view=wallet&show=usage', '/billing?view=wallet#usage'])('%s links to where the allowance comes from; its question opens and the page stays', async (path) => {
    await renderPage(page, { path });
    await userEvent.click(await screen.findByRole('link', { name: strings['aiu.allowanceMore'] }, { timeout: 10_000 }));
    await answered('aiAllowance');
    expect(document.querySelector('[data-section="usage"]')).not.toBeNull();
  });

  it('the page menu leads to how to cancel a server, and the question about auto-renew opens', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    // The page's own menu stands in its head, before those of the servers.
    const menus = await screen.findAllByRole('button', { name: 'More actions' }, { timeout: 10_000 });
    await userEvent.click(menus[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['subs.renewMore'] }));
    await answered('autoRenew');
  });

  it('a wallet with Referral credit links to what the amounts are, and its question opens in the list', async () => {
    await renderPage(page, { state: 'wallet-referral', path: '/billing?view=wallet' });
    await userEvent.click(await screen.findByRole('link', { name: strings['credit.more'] }, { timeout: 10_000 }));
    await answered('walletCredit');
  });

  it('a wallet with neither Referral credit nor an owed amount shows no such link', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    // The balance is read once the statement names an amount.
    const statement = await screen.findByRole('region', { name: strings['st.title'] }, { timeout: 10_000 });
    await waitFor(() => expect(statement.textContent).toMatch(/\$\d/), { timeout: 10_000 });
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
    for (const line of ['Check again never starts a second payment, nor does Stop tracking', 'Adding funds again can charge you twice: check your balance first']) expect(peek).toHaveTextContent(line);
  });

  it('the upgrade drawer links to what an upgrade does, and the answer opens over the drawer', async () => {
    await renderPage(page, { state: 'many', path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01' });
    const dlg = await screen.findByRole('dialog');
    await userEvent.click(await within(dlg).findByRole('link', { name: strings['up.more'] }, { timeout: 20000 }));
    const peek = await peekOf();
    expect(within(peek).getByText(/you pay the difference for the rest of the period, then the new price/)).toBeInTheDocument();
    expect(within(peek).getByText("can't be undone")).toBeInTheDocument();
  });
});
