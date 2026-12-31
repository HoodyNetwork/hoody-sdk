// Each card of the Servers page says how many mailboxes come with it, and how many own domains, from GET /mail/plans (the
// fixture answers the API's own example), never from the plan's name. While the read is on its way or when it failed, the
// line is left out and the cards are drawn as ever, with no error. The emails a day stand in the comparison
// (parts/included).
import { renderPage, screen, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAIL_PLANS } from './fixtures';
import type { MailPlanLimits, MailPlans } from './mail-plans';
import page from './page';

const fx = vi.hoisted(() => ({ mail: null as { data: unknown } | null }));
vi.mock('./data', async (orig) => {
  const o = await orig<Record<string, unknown>>();
  const real = o.useMailPlans as () => unknown;
  return { ...o, useMailPlans: () => (fx.mail ? { ...fx.mail, isPending: false, isError: false, refetch: () => undefined } : real()) };
});

beforeEach(() => {
  fx.mail = null;
});

const PATH = '/billing?view=plans';
const card = (name: string) => screen.findByRole('region', { name }, { timeout: 15_000 });
/** The card's line about mailboxes, or null when it has none. */
const mail = (el: HTMLElement) => [...el.querySelectorAll('li')].find((x) => /mailbox/.test(x.textContent ?? ''))?.textContent ?? null;
const alertTexts = () => screen.queryAllByRole('alert').map((a) => a.textContent ?? '').sort();
const SUB = MAIL_PLANS.subserver_plan as MailPlanLimits;
const RENT = MAIL_PLANS.server_rental as MailPlanLimits;

describe('the mailboxes on the cards', () => {
  it('each card says its own numbers, as the API answers them', async () => {
    await renderPage(page, { path: PATH });
    const plus = await card('Plus');
    await waitFor(() => expect(mail(plus)).toMatch(/^5 mailboxes · 1 own domain$/));
    expect(mail(await card('Pro'))).toMatch(/^10 mailboxes · 3 own domains$/);
    expect(mail(await card('Bare metal'))).toMatch(/^100 mailboxes · \d+ own domains$/);
  });

  it('own domains follow the answer: not allowed, or a count of 0, says nothing about them', async () => {
    fx.mail = { data: { ...MAIL_PLANS, paid_plans: undefined, subserver_plan: { ...SUB, custom_domains_allowed: true, max_custom_domains: 0 }, server_rental: { ...RENT, custom_domains_allowed: false } } satisfies MailPlans };
    await renderPage(page, { path: PATH });
    expect(mail(await card('Plus'))).toMatch(/^\d+ mailboxes$/);
    expect(mail(await card('Bare metal'))).toMatch(/^\d+ mailboxes$/);
  });

  it('a plan the answer leaves out reads the limits of all shared plans; the other keeps its own', async () => {
    fx.mail = { data: { ...MAIL_PLANS, paid_plans: { pro: MAIL_PLANS.paid_plans?.pro }, subserver_plan: { ...SUB, max_mailboxes: 7 } } satisfies MailPlans };
    await renderPage(page, { path: PATH });
    expect(mail(await card('Plus'))).toMatch(/^7 mailboxes/);
    expect(mail(await card('Pro'))).toMatch(/^10 mailboxes/);
  });

  it.each(['plans-email-pending', 'plans-email-error'])('%s: no line, the cards drawn as ever, and no error', async (state) => {
    const def = await renderPage(page, { path: PATH });
    await card('Plus');
    const before = alertTexts();
    def.unmount();
    await renderPage(page, { state, path: PATH });
    for (const name of ['Plus', 'Pro', 'Bare metal']) expect(mail(await card(name))).toBeNull();
    expect(screen.getByRole('button', { name: 'Get Plus' })).toBeEnabled();
    expect(alertTexts()).toEqual(before);
  });
});
