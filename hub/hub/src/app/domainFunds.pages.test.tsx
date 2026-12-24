// Add funds from a domain's checkout and from Renew now, with both pages served (Domains and Billing), as in the app. The
// way back Billing offers after a payment is stored only once this page is really left: not at the press, not while
// "Discard changes?" is open, and not for a press that opens Billing elsewhere (Ctrl) and leaves this page where it is.
// Leaving ends on Billing and stays there.
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import { bootFixtureCore, capture, commerce, queryClient, reply, type FixtureRequest } from '@core';
import billing from '../pages/billing/page';
import billingStrings from '../pages/billing/strings.en.json';
import { resetFixtureServer } from '../pages/domains/fixtures';
import domains from '../pages/domains/page';
import { routes } from '../pages/domains/routes';
import strings from '../pages/domains/strings.en.json';
import { PagesProvider } from '../shell/pageLinks';
import { pageReady } from '../shell/preload';
import { fixtureStore, loadCoreRules } from './fixtures';
import { buildPageRouter } from './pageRouter';

const WAIT = { timeout: 30_000 };
const DAY = 86_400_000;
const EARLIER = '/domains/an-earlier.dev?renewal=now&co=1';
const earlier = { domain: EARLIER, title: 'an-earlier.dev' };

afterEach(() => {
  cleanup();
  resetFixtureServer();
  sessionStorage.clear();
});

const CONTACT = (n: number, label: string, isDefault: boolean) => ({
  id: `c7${String(n).padStart(22, '0')}`, label, is_default: isDefault, first_name: 'Ada', last_name: 'Example', organization: null, email: `c${n}@example.com`, email_masked: `c${n}**@example.com`,
  phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-08T12:00:00.000Z', updated_at: '2026-12-08T12:00:00.000Z',
});
const contacts = reply(routes.contacts, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: { items: [CONTACT(1, 'Personal', true), CONTACT(2, 'Work', false)] } } }));

/** The page at `path` with an empty wallet, in a Hub that serves `pages`. */
async function draw(path: string, title: string, pages = [domains, billing]) {
  fixtureStore.set({ state: 'walletShort', latency: 'instant' });
  const quote = reply(routes.quote, (req: FixtureRequest) => {
    const years = Number(req.query.years ?? 1);
    const cents = 1899 * years;
    return {
      status: 200,
      body: {
        statusCode: 200, message: 'OK',
        data: {
          name: String(req.query.name), action: String(req.query.action ?? 'register'), years, total_cents: cents, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: new Date(Date.now() + years * 365 * DAY).toISOString(),
          grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_nothing',
        },
      },
    };
  });
  await Promise.all([pageReady(domains), pageReady(billing)]);
  bootFixtureCore({ rules: [quote, contacts, ...(await loadCoreRules(['domains'], 'walletShort')), ...(await loadCoreRules(['billing'], null))] });
  queryClient.clear();
  const router = buildPageRouter(pages, { queryClient, history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><PagesProvider pages={pages}><RouterProvider router={router} /></PagesProvider></QueryClientProvider>);
    await router.load();
  });
  const dialog = await screen.findByRole('dialog', { name: title }, WAIT);
  await within(dialog).findByRole('button', { name: strings['buy.checkBalance'] }, WAIT);
  return { router, dialog, user: userEvent.setup() };
}
/** Both pages at `path`, and an earlier way back (another domain's) already stored. */
async function open(path: string, title: string) {
  const r = await draw(path, title);
  const add = await within(r.dialog).findByRole('link', { name: strings['buy.addFunds'] }, WAIT);
  expect(commerce.writeDomainResume(commerce.shownOwner(capture()), EARLIER, 'an-earlier.dev')).toBe(true);
  return { ...r, add };
}
/** Billing's Add funds is drawn, and the address is still Billing's a moment later (nothing brought the person back). */
async function staysOnBilling(router: Awaited<ReturnType<typeof open>>['router']) {
  await screen.findByRole('dialog', { name: billingStrings['top.title'] }, WAIT);
  await act(() => new Promise<void>((r) => { setTimeout(r, 1000); }));
  expect(router.state.location.pathname).toBe('/billing');
  expect((router.state.location.search as Record<string, unknown>).sheet).toBe('funds');
}

describe('a checkout with something changed', () => {
  it('Add funds, then Discard: the earlier way back stays while it asks; leaving stores this checkout and ends on Billing', async () => {
    const { router, dialog, add, user } = await open('/domains/new?quote=ada-studio.com', 'Buy ada-studio.com');
    await user.click(within(dialog).getByRole('checkbox', { name: (n) => n.startsWith(strings['buy.agree']) }));
    await user.click(add);
    await screen.findByText('Discard changes?', undefined, WAIT);
    expect(router.state.location.pathname).toBe('/domains/new');
    expect(commerce.readBuyResume()).toMatchObject(earlier);
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await staysOnBilling(router);
    expect(commerce.readBuyResume()).toMatchObject({ domain: expect.stringMatching(/^\/domains\/new\?quote=ada-studio\.com&co=1-1-/), title: 'ada-studio.com' });
  }, 120_000);
});

describe('the browser\'s Back from Billing', () => {
  it('opens the checkout with the term and the contact chosen before Add funds, the agreement asked again, nothing in the address', async () => {
    const { router, dialog, user } = await open('/domains/new?quote=ada-studio.com', 'Buy ada-studio.com');
    const owner = (d: HTMLElement) => within(d).getByRole('button', { name: new RegExp(strings['buy.owner.label']) });
    const term = (d: HTMLElement) => within(d).getByRole('button', { name: new RegExp(strings['quote.term']) });
    await waitFor(() => expect(owner(dialog).textContent).toContain('Personal'), WAIT);
    await user.click(owner(dialog));
    await user.click(await screen.findByRole('option', { name: /^Work/ }, WAIT));
    await user.click(term(dialog));
    await user.click(await screen.findByRole('option', { name: /^2/ }, WAIT));
    await waitFor(() => expect(term(dialog).textContent).toContain('2'), WAIT);
    await user.click(await within(dialog).findByRole('link', { name: strings['buy.addFunds'] }, WAIT));
    await staysOnBilling(router);
    await act(async () => { router.history.back(); });
    const back = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, WAIT);
    await waitFor(() => expect(owner(back).textContent).toContain('Work'), WAIT);
    expect(term(back).textContent).toContain('2');
    expect((within(back).getByRole('checkbox', { name: (n) => n.startsWith(strings['buy.agree']) }) as HTMLInputElement).checked).toBe(false);
    expect(router.state.location.href).toBe('/domains/new?quote=ada-studio.com');
  }, 120_000);
});

describe('a Hub without Billing', () => {
  it.each([
    ['the checkout', '/domains/new?quote=ada-studio.com', 'Buy ada-studio.com', '$18.99'],
    ['Renew now', '/domains/ada.dev?renewal=now', strings['renew.title'].replace('{{name}}', 'ada.dev'), '$18.99'],
  ])('%s: the short wallet is said, with Check again and no Add funds that leads nowhere', async (_what, path, title, price) => {
    const { dialog } = await draw(path, title, [domains]);
    expect(within(dialog).getByText(strings['buy.walletShortHelp'].replace('{{price}}', price))).toBeTruthy();
    expect(within(dialog).queryByRole('link', { name: (n) => n.startsWith(strings['buy.addFunds']) })).toBeNull();
  }, 120_000);
});

describe('Renew now (nothing to type, so it never asks before leaving)', () => {
  const RENEW = strings['renew.title'].replace('{{name}}', 'ada.dev');

  it('Add funds opened elsewhere (Ctrl): the renewal stays open and the earlier way back stays, also once it is closed', async () => {
    const { router, dialog, add, user } = await open('/domains/ada.dev?renewal=now', RENEW);
    const at = router.state.location.href;
    await user.keyboard('{Control>}');
    await user.click(add);
    await user.keyboard('{/Control}');
    expect(router.state.location.href).toBe(at);
    expect(dialog.isConnected).toBe(true);
    expect(commerce.readBuyResume()).toMatchObject(earlier);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: RENEW })).toBeNull(), WAIT);
    expect(commerce.readBuyResume()).toMatchObject(earlier);
  }, 120_000);

  it('Add funds: leaving stores this renewal and ends on Billing', async () => {
    const { router, add, user } = await open('/domains/ada.dev?renewal=now', RENEW);
    await user.click(add);
    await staysOnBilling(router);
    expect(commerce.readBuyResume()).toMatchObject({ domain: expect.stringMatching(/^\/domains\/ada\.dev\?renewal=now&co=1$/), title: 'ada.dev' });
  }, 120_000);
});
