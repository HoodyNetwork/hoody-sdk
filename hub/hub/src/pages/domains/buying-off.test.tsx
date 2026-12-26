// Vitest: Domains while buying is switched off (limits purchase_enabled false), as a released page shows it until buying
// opens. The path a person takes: Find a domain, a check, See the price. The price drawer says buying opens soon, its
// Register stays off with that reason, a press on it sends nothing, and Close leaves; no Buy button, agreement or Add
// funds shows anywhere on the way. The control case takes the same path with buying on, where the row says Buy, and gets
// the Buy drawer, so the off case cannot pass on a drawer that never changed. The page is served without ?preview=1: app/pages.mailpreview.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureRequest } from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const NAME = 'ada-labs.shop';
const AGREE = new RegExp(`^${strings['buy.agree'].slice(0, 20)}`);

/** Find a domain, a check of NAME, then the button of its row: Buy while buying is on, else See the price. The results
 *  offer the one of the two that is true, never the other (`never`). */
async function openFromRow(user: ReturnType<typeof userEvent.setup>, button: string, never: RegExp) {
  await user.type(await screen.findByRole('textbox', { name: strings['find.names'] }), NAME);
  await user.click(screen.getByRole('button', { name: strings['find.check'] }));
  const row = (await screen.findByText(NAME, undefined, { timeout: 20000 })).closest('tr, [role="row"]') as HTMLElement;
  const press = await within(row).findByRole('button', { name: button }, { timeout: 20000 });
  expect(screen.queryByRole('button', { name: never })).toBeNull();
  await user.click(press);
}

describe('buying switched on: the control', () => {
  it('the same path, by Buy, opens the Buy drawer with the agreement, and no word that buying opens soon', async () => {
    await renderPage(page, { path: '/domains/new' });
    await openFromRow(userEvent.setup(), strings['buy.ctaNoPrice'], new RegExp(`^${strings['find.seePrice']}`));
    const dialog = await screen.findByRole('dialog', { name: `Buy ${NAME}` }, { timeout: 20000 });
    await within(dialog).findByText('You pay now');
    expect(within(dialog).getByRole('checkbox', { name: AGREE })).toBeTruthy();
    expect(within(dialog).queryByText(strings['quote.buyNotOpen'])).toBeNull();
    expect(within(dialog).queryByRole('button', { name: strings['quote.register'] })).toBeNull();
  });
});

describe('buying switched off, on the released page', () => {
  it('the manifest is ready and its description says buying is not open', () => {
    expect(page.status).toBe('ready');
    expect(page.description).toMatch(/Buying is not open yet\.$/);
  });

  it('Find a domain, a check, See the price: it opens soon, Register is off, a press sends nothing, Close leaves', async () => {
    const sent: unknown[] = [];
    const register = reply(routes.register, (req: FixtureRequest) => {
      sent.push(req.body);
      return { status: 503, body: { statusCode: 503, error: 'DOMAINS_TEMPORARILY_UNAVAILABLE', message: 'off' } };
    });
    await renderPage(page, { state: 'salesOff', path: '/domains/new', rules: [register] });
    const user = userEvent.setup();
    await openFromRow(user, strings['find.seePrice'], /^Buy\b/);

    const dialog = await screen.findByRole('dialog', { name: NAME }, { timeout: 20000 });
    await within(dialog).findByText(strings['quote.dueNow']);
    expect(within(dialog).getByText(strings['quote.subtitle'])).toBeTruthy();
    expect(within(dialog).getAllByText(strings['quote.buyNotOpen']).length).toBeGreaterThan(0);
    // Register is there, off, with the reason; nothing that buys or pays is offered.
    const registerButton = within(dialog).getByRole('button', { name: strings['quote.register'] });
    expect(isOff(registerButton)).toBe(true);
    expect(within(dialog).queryByRole('button', { name: /^Buy\b/ })).toBeNull();
    expect(within(dialog).queryByRole('checkbox', { name: AGREE })).toBeNull();
    expect(within(dialog).queryAllByRole('link').filter((a) => (a.getAttribute('href') ?? '').includes('sheet=funds'))).toHaveLength(0);
    // A press on the off Register sends nothing.
    fireEvent.click(registerButton);
    await new Promise((r) => setTimeout(r, 200));
    expect(sent).toEqual([]);
    // Close leaves the drawer: the way out is always there.
    const closes = within(dialog).getAllByRole('button').filter((b) => b.textContent?.trim() === strings.close);
    expect(closes.length).toBeGreaterThan(0);
    await user.click(closes.at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: NAME })).toBeNull());
    expect(sent).toEqual([]);
  });
});
