// Vitest: leaving the checkout asks first when something would be lost that the way back from Add funds does not bring:
// the tick for public owner details (an ending without WHOIS privacy) and an unticked "Save these details as a contact".
// While it would ask, the footer's line about the wallet is only words: it never leaves in the same tab.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest } from '@core';
import kitStrings from '@kit/strings.en.json';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const ASKS = 'Discard changes?';
const short = reply(routes.quote, (req: FixtureRequest) => {
  const years = Number(req.query.years ?? 1);
  return ok({
    name: 'ada-studio.com', action: 'register', years, total_cents: 1899 * years, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: new Date(Date.now() + years * 365 * DAY).toISOString(),
    grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_nothing',
  });
});

async function open(state: string, name: string, rules: unknown[]) {
  await renderPage(page, { state, path: `/domains/new?quote=${name}`, rules: rules as never });
  const dialog = await screen.findByRole('dialog', { name: `Buy ${name}` }, { timeout: 20000 });
  await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
  return dialog;
}

describe('leaving the checkout asks when a choice would be lost', () => {
  it('"Save these details as a contact" unticked: the wallet line no longer leads away, and Escape asks', async () => {
    const dialog = await open('empty', 'ada-studio.com', [reply(routes.contacts, () => ok({ items: [] })), short]);
    const user = userEvent.setup();
    const line = () => within(dialog).queryByRole('button', { name: strings['buy.off.wallet'] });
    await waitFor(() => expect(line()).not.toBeNull(), { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: strings['buy.owner.save'] }));
    await waitFor(() => expect(line()).toBeNull());
    expect(within(dialog).getAllByText(strings['buy.off.wallet']).length).toBeGreaterThan(0);
    await user.keyboard('{Escape}');
    expect(await screen.findByText(ASKS)).toBeInTheDocument();
  }, 60000);

  it('public owner details accepted (an ending without WHOIS privacy): Escape asks', async () => {
    const dialog = await open('byRequest', 'ada-studio.me', []);
    const user = userEvent.setup();
    await user.click(within(dialog).getByText(strings['buy.privacy.accept']));
    await user.keyboard('{Escape}');
    expect(await screen.findByText(ASKS)).toBeInTheDocument();
  }, 60000);

  it('a new owner\'s details typed, then a saved owner chosen: Escape still asks, and Keep editing keeps what was typed', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com' });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const owner = async (option: RegExp) => {
      await user.click(await within(dialog).findByRole('button', { name: new RegExp(strings['buy.owner.label']) }, { timeout: 20000 }));
      await user.click(await screen.findByRole('option', { name: option }, { timeout: 20000 }));
    };
    const city = () => within(dialog).queryByLabelText(strings['contact.f.city']) as HTMLInputElement | null;
    const someoneNew = new RegExp(`^${strings['buy.owner.new']}`);
    await owner(someoneNew);
    await waitFor(() => expect(city()).not.toBeNull(), { timeout: 20000 });
    await user.type(city()!, 'Fixtureville');
    await owner(/^Personal/);
    await waitFor(() => expect(city()).toBeNull(), { timeout: 20000 });
    await user.keyboard('{Escape}');
    expect(await screen.findByText(ASKS)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: kitStrings['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByText(ASKS)).toBeNull());
    await owner(someoneNew);
    await waitFor(() => expect(city()?.value).toBe('Fixtureville'), { timeout: 20000 });
  }, 60000);

  it('nothing chosen: Escape closes at once', async () => {
    await open('byRequest', 'ada-studio.me', []);
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada-studio.me' })).toBeNull());
    expect(screen.queryByText(ASKS)).toBeNull();
  }, 60000);
});
