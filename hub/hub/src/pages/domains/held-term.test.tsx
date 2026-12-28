// Vitest: a held purchase or renewal shows its own term, the one sending it again repeats, even once the account's
// longest order is shorter than that term: the Term the drawer shows and the years sent again are the same.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { GATE_ARM } from '@kit/agent/gateArm';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

// Each case draws a drawer, sends twice and reads again: far over the default budget on a loaded host.
vi.setConfig({ testTimeout: 60000 });

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const lastButton = (scope: HTMLElement, name: string | RegExp) => within(scope).getAllByRole('button', { name }).at(-1)!;
const alert = async (name: string) => screen.findByRole('alertdialog', { name }).catch(() => screen.findByRole('dialog', { name }));
const AGREE = new RegExp(`^${strings['buy.agree'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const TERM = new RegExp(strings['quote.term']);
const WAIT = { timeout: 20000 };

/** The account's limits, with its longest order as `perOrder` says when read. */
function limitsRule(perOrder: { max: number }) {
  return reply(routes.limits, () => ok({ registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 2, max: 20 }, years_per_order: { max: perOrder.max }, dns_writes_enabled: true, point_enabled: true, purchase_enabled: true }));
}
/** A fake of `route` that keeps each body and answers every send as lost (held). */
function lost(route: typeof routes.register | typeof routes.renew) {
  const bodies: Record<string, unknown>[] = [];
  return { bodies, rule: reply(route, (req: FixtureRequest) => { bodies.push(req.body as Record<string, unknown>); return answers.pending5xx(502); }) };
}
async function pickTerm(dialog: HTMLElement, label: string) {
  const user = userEvent.setup();
  await user.click(await within(dialog).findByRole('button', { name: TERM }, WAIT));
  await user.click(await screen.findByRole('option', { name: label }));
  await waitFor(() => expect(within(dialog).getByRole('button', { name: TERM }).textContent).toContain(label));
}

/** The price of another term takes no press for a moment after it is drawn (useGateArm): waits that moment out. */
const armed = () => new Promise((res) => setTimeout(res, GATE_ARM.ms + 100));

describe('a held send shows its own term, and sending it again repeats exactly that term', () => {
  it('buy: held at 2 years, then the longest order is 1: the Term and the held facts say 2 years, and 2 is sent again', async () => {
    const perOrder = { max: 3 };
    const s = lost(routes.register);
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules: [limitsRule(perOrder), s.rule] as never });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, WAIT);
    await within(dialog).findByText('You pay now', undefined, WAIT);
    await pickTerm(dialog, '2 years');
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    const buy = await within(dialog).findByRole('button', { name: /^Buy ada-studio\.com for / }, WAIT);
    await armed();
    await user.click(buy);
    await within(dialog).findByText(strings['held.buy'], undefined, WAIT);
    expect(s.bodies[0]!.years).toBe(2);
    perOrder.max = 1;
    await invalidate(['limits']);
    await new Promise((res) => setTimeout(res, 300));
    expect(within(dialog).getByRole('button', { name: TERM }).textContent).toContain('2 years');
    expect(within(dialog).getAllByText('2 years').length).toBeGreaterThanOrEqual(2);
    await user.click(lastButton(dialog, strings['buy.again']));
    await user.click(within(await alert(say('buy.againTitle', { name: 'ada-studio.com' }))).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    expect(s.bodies[1]!.years).toBe(2);
    expect(s.bodies[1]!.idempotency_key).toBe(s.bodies[0]!.idempotency_key);
  });

  it('renew: held at 2 years, then the longest order is 1: the held facts say 2 years, and 2 is sent again', async () => {
    const perOrder = { max: 3 };
    const s = lost(routes.renew);
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [limitsRule(perOrder), s.rule] as never });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, WAIT);
    await within(dialog).findByRole('button', { name: /^Renew for / }, WAIT);
    await pickTerm(dialog, '2 years');
    const user = userEvent.setup();
    const renew = await within(dialog).findByRole('button', { name: /^Renew for / }, WAIT);
    await armed();
    await user.click(renew);
    await within(dialog).findByText(say('held.renew', { name: 'ada.dev' }), undefined, WAIT);
    expect(s.bodies[0]!.years).toBe(2);
    perOrder.max = 1;
    await invalidate(['limits']);
    await new Promise((res) => setTimeout(res, 300));
    // One term fits now, so no Term select: the held facts say the held term, never today's one year.
    expect(within(dialog).queryByRole('button', { name: TERM })).toBeNull();
    expect(within(dialog).getByText('2 years')).toBeInTheDocument();
    expect(within(dialog).queryByText('1 year')).toBeNull();
    await user.click(lastButton(dialog, strings['renew.again']));
    await user.click(within(await alert(say('renew.againTitle', { name: 'ada.dev' }))).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    expect(s.bodies[1]!.years).toBe(2);
  });
});
