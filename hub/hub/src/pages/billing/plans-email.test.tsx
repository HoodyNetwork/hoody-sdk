// The Plans offers say what email each plan includes, from GET /mail/plans (the fixture answers the API's own example):
// an email line (the mail glyph, mailboxes and sending) on every offer just before its included AI line (Free = a free
// server's plan, the paid offers = a subserver plan's, the Bare metal band = a rented server's), its tip with the rest
// and a way to the account's own limits, and one quiet line under the offers for an account with no server. While the
// read is on its way or when it failed, the line is a dash and the offers are drawn as ever, with no error. A plan whose
// email may use the account's own domains says so on a second line in plain sight, read from the answer, never from
// the plan's name; a plan without them adds nothing.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAIL_PLANS } from './fixtures';
import type { MailPlanLimits, MailPlans } from './mail-plans';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ mail: null as { data: unknown } | null }));
vi.mock('./data', async (orig) => {
  const o = await orig<Record<string, unknown>>();
  const real = o.useMailPlans as () => unknown;
  return { ...o, useMailPlans: () => (fx.mail ? { ...fx.mail, isPending: false, isError: false, refetch: () => undefined } : real()) };
});

beforeEach(() => {
  fx.mail = null;
});

const card = (name: string) => screen.findByRole('group', { name }, { timeout: 15_000 });
/** An offer's email line (EmailLine). */
const line = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-fact="email"]')!;
/** An offer's own-domain email line (EmailLine), or null when the plan has none. */
const ownDomain = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-fact="ownDomain"]');
/** The own-domain line's words, the address form as is. */
const OWN = /^Email on your own domain: you@yourdomain\.com$/;
/** The email line's value: the words, or a dash. */
const fact = (el: HTMLElement) => line(el).querySelector<HTMLElement>('[data-fact-value]')!;
/** The open tip's rows once it shows: the label, the value and, where it has one, the small second line. */
const tipRows = async () => {
  const labels = await within(await screen.findByRole('dialog')).findAllByRole('term');
  for (const dt of labels) expect(dt).toBeVisible();
  return labels.map((dt) => [dt, ...(dt.nextElementSibling?.childNodes ?? [])].map((n) => n.textContent ?? ''));
};
/** An offer's included AI line. */
const aiLine = (el: HTMLElement) => within(el).getByText('Included Hoody AI').closest('div')!;
/** The texts of every alert on the screen, sorted. */
const alertTexts = () => screen.queryAllByRole('alert').map((a) => a.textContent ?? '').sort();

describe('the email line on the plan offers', () => {
  it('every offer says its plan\'s email, just before included AI, in the API\'s numbers', async () => {
    await renderPage(page, { path: '/billing' });
    const free = await card(strings['plans.free']);
    const plus = await card('Plus');
    const pro = await card('Pro');
    const bare = await card(strings['plans.bareMetal']);
    await waitFor(() => expect(fact(free)).toHaveTextContent(/^3 mailboxes @hoody\.email · 5 emails a day$/));
    // Each paid offer says its own plan's limits (the answer's paid_plans, by the plan's ai_tier).
    expect(fact(plus)).toHaveTextContent(/^10 mailboxes @hoody\.email · 50 emails a day$/);
    expect(fact(pro)).toHaveTextContent(/^10 mailboxes @hoody\.email · 250 emails a day$/);
    expect(fact(bare)).toHaveTextContent(/^100 mailboxes @hoody\.email · 2,000 emails a day$/);
    // Named "Email" for a screen reader: the mail glyph carries the name.
    for (const c of [free, plus, bare]) expect(within(line(c)).getByRole('img', { name: strings['plans.email'] })).toBeTruthy();
    // A paid offer: the email line, its own-domain line, then its included AI line.
    expect(line(plus).nextElementSibling).toBe(ownDomain(plus));
    expect(ownDomain(plus)!.nextElementSibling).toBe(aiLine(plus));
    // The Bare metal band has no included AI line: its email line comes right after Instant delivery.
    expect(line(bare).previousElementSibling).toHaveTextContent(strings['bare.instant']);
  });

  it('the row\'s tip opens from the keyboard too (Enter)', async () => {
    await renderPage(page, { path: '/billing' });
    const free = await card(strings['plans.free']);
    (await within(fact(free)).findByRole('button', { name: /3 mailboxes/ })).focus();
    await userEvent.keyboard('{Enter}');
    expect(await tipRows()).toEqual([
      ['Addresses', 'you@hoody.email'], ['Sending', 'Up to 5 emails a day'], ['Storage', expect.stringMatching(/^\d+\u00a0MB per mailbox$/)],
      ['Own domains', 'Not included'], ['Forwarding', 'No'], ['Mail kept', '180 days'],
    ]);
  });

  it('a plan with own domains says it in plain sight on its own line: the paid offers and the Bare metal band, not Free', async () => {
    await renderPage(page, { path: '/billing' });
    const free = await card(strings['plans.free']);
    const plus = await card('Plus');
    const bare = await card(strings['plans.bareMetal']);
    await waitFor(() => expect(fact(free)).toHaveTextContent(/^3 mailboxes/));
    for (const c of [plus, bare]) {
      expect(ownDomain(c)).toHaveTextContent(OWN);
      expect(ownDomain(c)).toBeVisible();
      // Its own line, outside the tip's trigger: read without opening anything.
      expect(fact(c).contains(ownDomain(c))).toBe(false);
    }
    // Free has no own domains (the API's answer): nothing new on its card; its tip says "not included".
    expect(ownDomain(free)).toBeNull();
    expect(strings['plans.emailOwnDomain']).toMatch(OWN);
  });

  it('the line follows the API\'s answer, never the plan\'s name: allowed with a count above 0, or no limit', async () => {
    const SUB = MAIL_PLANS.subserver_plan as MailPlanLimits;
    const FREE = MAIL_PLANS.free_server as MailPlanLimits;
    const RENT = MAIL_PLANS.server_rental as MailPlanLimits;
    // Free allowed with one domain, the paid plans allowed but with 0 domains, Bare metal not allowed (a count of 50).
    // No paid_plans here: the paid offers read the subserver plan's limits.
    fx.mail = { data: { ...MAIL_PLANS, paid_plans: undefined, free_server: { ...FREE, custom_domains_allowed: true, max_custom_domains: 1 }, subserver_plan: { ...SUB, custom_domains_allowed: true, max_custom_domains: 0 }, server_rental: { ...RENT, custom_domains_allowed: false } } satisfies MailPlans };
    const view = await renderPage(page, { path: '/billing' });
    const free = await card(strings['plans.free']);
    const plus = await card('Plus');
    const bare = await card(strings['plans.bareMetal']);
    await waitFor(() => expect(ownDomain(free)).toHaveTextContent(OWN));
    expect(ownDomain(plus)).toBeNull();
    expect(ownDomain(bare)).toBeNull();
    view.unmount();
    // No limit counts as included.
    fx.mail = { data: { ...MAIL_PLANS, paid_plans: undefined, subserver_plan: { ...SUB, custom_domains_allowed: true, max_custom_domains: 'none' } } satisfies MailPlans };
    await renderPage(page, { path: '/billing' });
    const plus2 = await card('Plus');
    await waitFor(() => expect(ownDomain(plus2)).toHaveTextContent(OWN));
  });

  it('the row\'s tip gives storage, own domains, forwarding and how long mail is kept, and links to the email limits', async () => {
    await renderPage(page, { path: '/billing' });
    const plus = await card('Plus');
    await userEvent.click(await within(fact(plus)).findByRole('button', { name: /10 mailboxes/ }));
    // Plus sends up to 50 a day from the start (its ramp starts at its limit): no second line under it.
    expect(await tipRows()).toEqual([
      ['Addresses', 'you@hoody.email'], ['Sending', 'Up to 50 emails a day'], ['Storage', '2\u00a0GB per mailbox'],
      ['Own domains', '1'], ['Forwarding', 'Yes'], ['Mail kept', 'Until you delete it'],
    ]);
    expect(screen.getByRole('link', { name: strings['plans.emailUsage'] })).toHaveAttribute('href', expect.stringMatching(/\/mail\/usage$/));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText('Storage', { selector: 'dt' })).toBeNull());
  });

  it('Pro\'s tip gives Pro\'s own limits: 250 a day, starting at 50 for new accounts, and 3 own domains', async () => {
    await renderPage(page, { path: '/billing' });
    const pro = await card('Pro');
    await userEvent.click(await within(fact(pro)).findByRole('button', { name: /10 mailboxes/ }));
    const rows = await tipRows();
    expect(rows[1]).toEqual(['Sending', 'Up to 250 emails a day', 'New accounts start at 50 a day']);
    expect(rows[3]).toEqual(['Own domains', '3']);
  });

  it('without paid_plans in the answer, each paid offer says the subserver plan\'s limits, as before', async () => {
    const SUB = MAIL_PLANS.subserver_plan as MailPlanLimits;
    fx.mail = { data: { ...MAIL_PLANS, paid_plans: undefined, subserver_plan: { ...SUB, sends_per_account_per_day: 500 } } satisfies MailPlans };
    await renderPage(page, { path: '/billing' });
    const plus = await card('Plus');
    const pro = await card('Pro');
    await waitFor(() => expect(fact(plus)).toHaveTextContent(/^10 mailboxes @hoody\.email · 500 emails a day$/));
    expect(fact(pro)).toHaveTextContent(/^10 mailboxes @hoody\.email · 500 emails a day$/);
  });

  it('a plan paid_plans leaves out reads the subserver plan\'s limits; the other keeps its own', async () => {
    const SUB = MAIL_PLANS.subserver_plan as MailPlanLimits;
    fx.mail = { data: { ...MAIL_PLANS, paid_plans: { pro: MAIL_PLANS.paid_plans?.pro }, subserver_plan: { ...SUB, sends_per_account_per_day: 40 } } satisfies MailPlans };
    await renderPage(page, { path: '/billing' });
    const plus = await card('Plus');
    const pro = await card('Pro');
    await waitFor(() => expect(fact(plus)).toHaveTextContent(/^10 mailboxes @hoody\.email · 40 emails a day$/));
    expect(fact(pro)).toHaveTextContent(/^10 mailboxes @hoody\.email · 250 emails a day$/);
  });

  it('the receiving no-server plan (the API\'s default answer) reads one mailbox, receive only, in the quiet line', async () => {
    await renderPage(page, { path: '/billing' });
    await card(strings['plans.free']);
    expect(await screen.findByText(/^Without a server: 1 mailbox @hoody\.email · receive only$/)).toBeVisible();
    expect(screen.queryByText(/^Without a server: no email$/)).toBeNull();
  });

  it('a no-server plan with no mailbox still says no email in that line', async () => {
    const NONE = MAIL_PLANS.no_server as MailPlanLimits;
    fx.mail = { data: { ...MAIL_PLANS, no_server: { ...NONE, max_mailboxes: 0 } } satisfies MailPlans };
    await renderPage(page, { path: '/billing' });
    await card(strings['plans.free']);
    expect(await screen.findByText(/^Without a server: no email$/)).toBeVisible();
    expect(screen.queryByText(/^Without a server: 0 mailboxes/)).toBeNull();
  });

  for (const state of ['plans-email-pending', 'plans-email-error']) {
    it(`${state}: a dash in the line, the offers drawn as ever, and no error`, async () => {
      // The page's own alerts in the default state (its on-hold band is one): the state may add none to them.
      const def = await renderPage(page, { path: '/billing' });
      await card(strings['plans.free']);
      const baseline = alertTexts();
      def.unmount();
      await renderPage(page, { state, path: '/billing' });
      const free = await card(strings['plans.free']);
      const plus = await card('Plus');
      for (const c of [free, plus]) expect(fact(c)).toHaveTextContent(/^—$/);
      // No answer, no own-domain line: it never says more than the API did.
      for (const c of [free, plus]) expect(ownDomain(c)).toBeNull();
      expect(aiLine(plus)).toBeVisible();
      expect(within(free).getByRole('link', { name: strings['plans.freeDetails'] })).toBeVisible();
      expect(screen.queryByText(/^Without a server:/)).toBeNull();
      expect(alertTexts()).toEqual(baseline);
    });
  }
});
