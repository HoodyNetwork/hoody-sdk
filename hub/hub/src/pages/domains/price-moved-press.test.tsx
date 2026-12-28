// Vitest: Buy and Renew refused because the price rose while the drawer was open. The new total comes in by itself; a second press right
// then was meant for the price before, so it buys nothing. A press after that moment sends the new total, and Buy asks for its own tick.
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { GATE_ARM, withGateArm } from '@kit/agent/gateArm';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const T = { timeout: 20000 };
const pass = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const REFUSED: FixtureAnswer = { status: 409, body: { statusCode: 409, error: 'CHARGE_EXCEEDS_MAX', message: 'CHARGE_EXCEEDS_MAX' } };
const starts = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

/** The registrar's price is $4.00 higher from the first send on; every send is refused. */
function risen(route: typeof routes.register | typeof routes.renew, name: string, action: 'register' | 'renew', cents: number) {
  const sent: Record<string, unknown>[] = [];
  const quote = reply(routes.quote, (req: FixtureRequest) => {
    const total = cents + (sent.length ? 400 : 0);
    return ok({
      name, action, years: Number(req.query.years ?? 1), total_cents: total, renewal_charge_cents: total, currency: 'USD', new_expires_at: new Date(Date.now() + 430 * 86_400_000).toISOString(),
      grace: false, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term',
    });
  });
  const send = reply(route, (req: FixtureRequest) => {
    sent.push((req.body ?? {}) as Record<string, unknown>);
    return REFUSED;
  });
  return { sent, rules: [quote, send] as never };
}
const button = (d: HTMLElement, name: RegExp) => within(d).getAllByRole('button', { name }).at(-1)!;
const on = (d: HTMLElement, name: RegExp) => waitFor(() => expect(isOff(button(d, name))).toBe(false), T);

describe('a price that rose is agreed to anew', () => {
  it('Renew: a second press right after the new total sends nothing, a later one sends it', async () => {
    const { sent, rules } = risen(routes.renew, 'ada.dev', 'renew', 1699);
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules });
    const d = await screen.findByRole('dialog', { name: strings['renew.title'].replace('{{name}}', 'ada.dev') }, T);
    await within(d).findByRole('button', { name: 'Renew for $16.99' }, T);
    await on(d, /^Renew for \$16\.99$/);
    // The moment after the change is held open, however slow the test runs.
    const back = withGateArm(60_000);
    onTestFinished(back);
    await userEvent.click(button(d, /^Renew for \$16\.99$/));
    await within(d).findByRole('button', { name: 'Renew for $20.99' }, T);
    await on(d, /^Renew for \$20\.99$/);
    await userEvent.click(button(d, /^Renew for \$20\.99$/));
    await pass(300);
    expect(sent).toHaveLength(1);
    expect(within(d).getByText(strings['refusal.CHARGE_EXCEEDS_MAX'])).toBeInTheDocument();
    back();
    await pass(GATE_ARM.ms + 100);
    await userEvent.click(button(d, /^Renew for \$20\.99$/));
    await waitFor(() => expect(sent).toHaveLength(2), T);
    expect(sent.map((x) => x.max_charge_cents)).toEqual([1699, 2099]);
  }, 60_000);

  it('Buy: the tick is taken back with the old total; ticked again and pressed after the moment, the new total is sent', async () => {
    const { sent, rules } = risen(routes.register, 'ada-studio.com', 'register', 1899);
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules });
    const d = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, T);
    const agree = () => within(d).getByRole('checkbox', { name: starts(strings['buy.agree']) });
    await within(d).findByText('You pay now', undefined, T);
    await waitFor(() => expect(agree()).toBeEnabled(), T);
    await userEvent.click(agree());
    await on(d, /^Buy \S+ for \$18\.99$/);
    const back = withGateArm(60_000);
    onTestFinished(back);
    await userEvent.click(button(d, /^Buy \S+ for \$18\.99$/));
    await waitFor(() => expect(button(d, /^Buy \S+ for \$22\.99$/)).toBeInTheDocument(), T);
    expect(agree()).not.toBeChecked();
    expect(isOff(button(d, /^Buy \S+ for \$22\.99$/))).toBe(true);
    await waitFor(() => expect(agree()).toBeEnabled(), T);
    await userEvent.click(agree());
    await userEvent.click(button(d, /^Buy \S+ for \$22\.99$/));
    await pass(300);
    expect(sent).toHaveLength(1);
    back();
    await pass(GATE_ARM.ms + 100);
    await userEvent.click(button(d, /^Buy \S+ for \$22\.99$/));
    await waitFor(() => expect(sent).toHaveLength(2), T);
    expect(sent.map((x) => x.max_charge_cents)).toEqual([1899, 2299]);
  }, 60_000);
});
