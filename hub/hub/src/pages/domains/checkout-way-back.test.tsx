// Vitest: the way to Add funds and back. The way back is stored only when the person really leaves: a press taken back at
// the leave question leaves an earlier stored one as it was. Back with a saved contact that is not found any more (renamed or
// deleted meanwhile), nobody is chosen: the default never takes its place, and Buy waits for a new choice.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, capture, commerce, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import { contactHandle } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
  // eslint-disable-next-line no-restricted-globals -- a stored way back never reaches the next test
  sessionStorage.clear();
});

const DAY = 86_400_000;
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const named = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const AGREE = named(strings['buy.agree']);
/** strings buy.owner.gone, as the person reads it. */
const GONE = 'The contact you chose was renamed or deleted. Choose who owns it.';
const OWNER = new RegExp(strings['buy.owner.label']);
const contact = (n: number, label: string, isDefault: boolean) => ({
  id: hex('c7', n), label, is_default: isDefault, first_name: 'Ada', last_name: 'Example', organization: null, email: `c${n}@example.com`, email_masked: `c${n}**@example.com`,
  phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-08T12:00:00.000Z', updated_at: '2026-12-08T12:00:00.000Z',
});
const contactsRule = (...items: ReturnType<typeof contact>[]) => reply(routes.contacts, () => ok({ items }));
const quoteRule = (coverage: 'covers_term' | 'covers_nothing') => reply(routes.quote, (req: FixtureRequest) => {
  const years = Number(req.query.years ?? 1);
  return ok({
    name: 'ada-studio.com', action: 'register', years, total_cents: 1899 * years, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: new Date(Date.now() + years * 365 * DAY).toISOString(),
    grace: false, https_only: false, first_year_discount: null, wallet_coverage: coverage,
  });
});
const back = (owner: string) => `/domains/new?quote=ada-studio.com&co=${encodeURIComponent(`1-1-${owner}`)}`;
const open = async (rules: unknown[], path = '/domains/new?quote=ada-studio.com') => {
  const r = await renderPage(page, { path, rules: rules as never });
  const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
  await within(dialog).findByText('You pay now',undefined, { timeout: 20000 });
  return { r, dialog };
};
const buy = (dialog: HTMLElement) => within(dialog).getAllByRole('button', { name: /^Buy \S+ for/ }).at(-1)!;
const owner = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: OWNER });
const work = contactHandle({ id: hex('c7', 2), label: 'Work' });

describe('back from funding with a chosen contact', () => {
  it.each([
    ['deleted', [contact(1, 'Personal', true)]],
    ['renamed', [contact(1, 'Personal', true), contact(2, 'Office', false)]],
  ])('%s meanwhile: nobody is chosen, the page says so, and Buy waits for a new choice', async (_how, items) => {
    const { dialog } = await open([contactsRule(...items), quoteRule('covers_term')], back(work));
    const user = userEvent.setup();
    // The contacts are in: the choice can be opened (off while they load).
    await waitFor(() => expect(isOff(owner(dialog))).toBe(false));
    expect(owner(dialog).textContent).not.toContain('Personal');
    expect(within(dialog).getAllByText(GONE).length).toBeGreaterThan(0);
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    expect(isOff(buy(dialog))).toBe(true);
    expect(within(dialog).getAllByText(strings['buy.owner.pick']).length).toBeGreaterThan(0);
    // Chosen again: the sentence goes, and with the agreement given for this owner Buy is on.
    await user.click(owner(dialog));
    await user.click(await screen.findByRole('option', { name: /^Personal/ }));
    await waitFor(() => expect(within(dialog).queryByText(GONE)).toBeNull());
    const agree = within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement;
    if (!agree.checked) await user.click(agree);
    await waitFor(() => expect(isOff(buy(dialog))).toBe(false));
  }, 60_000);

  it('a second trip to Add funds keeps saying it: the default does not slip in on the next return', async () => {
    const { r, dialog } = await open([contactsRule(contact(1, 'Personal', true)), quoteRule('covers_nothing')], back(work));
    await waitFor(() => expect(isOff(owner(dialog))).toBe(false));
    await userEvent.setup().click(await within(dialog).findByRole('link', { name: strings['buy.addFunds'] }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/billing'));
    expect((r.router.state.location.search as Record<string, string>).from).toMatch(new RegExp(`${work}$`));
  }, 60_000);

  it.each([
    ['still being read', () => answers.slow({ statusCode: 200, data: { items: [] } }, 600_000)],
    ['not read (the read failed)', () => answers.pending5xx(503)],
  ])('Add funds again while the contacts are %s: the chosen contact is still the choice on the next return', async (_how, contacts) => {
    const { r, dialog } = await open([reply(routes.contacts, contacts as never), quoteRule('covers_nothing')], back(work));
    await userEvent.setup().click(await within(dialog).findByRole('link', { name: strings['buy.addFunds'] }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/billing'));
    const from = (r.router.state.location.search as Record<string, string>).from!;
    expect(from).toMatch(new RegExp(`${work}$`));
    cleanup();
    const next = await open([contactsRule(contact(1, 'Personal', true), contact(2, 'Work', false)), quoteRule('covers_term')], from);
    await waitFor(() => expect(owner(next.dialog).textContent).toContain('Work'));
  }, 60_000);

  it('a contact picked here that then leaves the list: the next return has nobody chosen, never the default', async () => {
    let items = [contact(1, 'Personal', true), contact(2, 'Work', false)];
    const { r, dialog } = await open([reply(routes.contacts, () => ok({ items })), quoteRule('covers_nothing')]);
    const user = userEvent.setup();
    await waitFor(() => expect(owner(dialog).textContent).toContain('Personal'));
    await user.click(owner(dialog));
    await user.click(await screen.findByRole('option', { name: /^Work/ }));
    await waitFor(() => expect(owner(dialog).textContent).toContain('Work'));
    items = [contact(1, 'Personal', true)];
    await act(() => invalidate(['contacts']));
    await waitFor(() => expect(owner(dialog).textContent).not.toContain('Work'));
    await user.click(await within(dialog).findByRole('link', { name: strings['buy.addFunds'] }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/billing'));
    const from = (r.router.state.location.search as Record<string, string>).from!;
    cleanup();
    const next = await open([contactsRule(contact(1, 'Personal', true)), quoteRule('covers_term')], from);
    await waitFor(() => expect(within(next.dialog).getAllByText(GONE).length).toBeGreaterThan(0));
    expect(owner(next.dialog).textContent).not.toContain('Personal');
  }, 60_000);

  it('still there: it stays the choice', async () => {
    const { dialog } = await open([contactsRule(contact(1, 'Personal', true), contact(2, 'Work', false)), quoteRule('covers_term')], back(work));
    await waitFor(() => expect(owner(dialog).textContent).toContain('Work'));
    expect(within(dialog).queryByText(GONE)).toBeNull();
  });

  it.each([['no return at all', undefined], ['a return with no owner yet', back('none')]])('%s: the default contact is used', async (_how, path) => {
    const { dialog } = await open([contactsRule(contact(1, 'Personal', true), contact(2, 'Work', false)), quoteRule('covers_term')], path);
    await waitFor(() => expect(owner(dialog).textContent).toContain('Personal'));
    expect(within(dialog).queryByText(GONE)).toBeNull();
  });
});

describe('the stored way back', () => {
  const EARLIER = '/domains/ada.dev?renewal=now&co=1';

  it('Add funds, then Keep editing: an earlier way back stays as it was', async () => {
    const { r, dialog } = await open([quoteRule('covers_nothing')]);
    expect(commerce.writeDomainResume(commerce.shownOwner(capture()), EARLIER, 'ada.dev')).toBe(true);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(await within(dialog).findByRole('link', { name: strings['buy.addFunds'] }));
    await screen.findByText('Discard changes?');
    expect(commerce.readBuyResume()).toMatchObject({ domain: EARLIER, title: 'ada.dev' });
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByText('Discard changes?')).toBeNull());
    expect(r.router.state.location.pathname).toBe('/domains/new');
    // Closed for good later, without going to Billing: still the earlier one.
    cleanup();
    expect(commerce.readBuyResume()).toMatchObject({ domain: EARLIER, title: 'ada.dev' });
  }, 60_000);

  it('Add funds with nothing to ask about: leaving stores this checkout', async () => {
    const { r, dialog } = await open([quoteRule('covers_nothing')]);
    commerce.writeDomainResume(commerce.shownOwner(capture()), EARLIER, 'ada.dev');
    await userEvent.setup().click(await within(dialog).findByRole('link', { name: strings['buy.addFunds'] }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/billing'));
    await waitFor(() => expect(commerce.readBuyResume()).toMatchObject({ domain: expect.stringMatching(/^\/domains\/new\?quote=ada-studio\.com&co=1-1-/), title: 'ada-studio.com' }));
  });

  // The browser's Back from Billing opens the checkout by its address alone; the choices it was left with are in the record.
  const left = (owner: string, name = 'ada-studio.com') => commerce.writeDomainResume(commerce.shownOwner(capture()), `/domains/new?quote=${name}&co=${encodeURIComponent(`2-1-${owner}`)}`, name);
  const term = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }).textContent;
  const both = [contact(1, 'Personal', true), contact(2, 'Work', false)];
  /** The page without a checkout (a new start of the test's core clears the storage), the record stored, then the checkout by its plain address. */
  const again = async (store: () => boolean, items: ReturnType<typeof contact>[]) => {
    const r = await renderPage(page, { path: '/domains/new', rules: [contactsRule(...items), quoteRule('covers_term')] as never });
    expect(store()).toBe(true);
    await act(async () => { r.router.history.push('/domains/new?quote=ada-studio.com'); });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    await within(dialog).findByText('You pay now',undefined, { timeout: 20000 });
    await waitFor(() => expect(isOff(owner(dialog))).toBe(false));
    return { r, dialog };
  };

  it('back by the plain address: the term and the contact it was left with, the agreement asked again', async () => {
    const { r, dialog } = await again(() => left(work), both);
    await waitFor(() => expect(owner(dialog).textContent).toContain('Work'));
    expect(term(dialog)).toContain('2');
    expect((within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement).checked).toBe(false);
    expect((r.router.state.location.search as Record<string, string>).co).toBeUndefined();
  }, 60_000);

  it('back by the plain address, the contact gone meanwhile: nobody is chosen, never the default', async () => {
    const { dialog } = await again(() => left(work), [contact(1, 'Personal', true)]);
    await waitFor(() => expect(within(dialog).getAllByText(GONE).length).toBeGreaterThan(0));
    expect(owner(dialog).textContent).not.toContain('Personal');
  }, 60_000);

  it('the record is another name\'s: this checkout starts as new', async () => {
    const { dialog } = await again(() => left(work, 'another-name.com'), both);
    await waitFor(() => expect(owner(dialog).textContent).toContain('Personal'));
    expect(term(dialog)).toContain('1');
  }, 60_000);

  it('the record is another account\'s: none of its choices show, and it is deleted', async () => {
    const KEY = 'hub_buy_resume';
    const theirs = () => {
      if (!left(work)) return false;
      /* eslint-disable no-restricted-globals -- the record as another account left it in this tab */
      sessionStorage.setItem(KEY, JSON.stringify({ ...(JSON.parse(sessionStorage.getItem(KEY)!) as object), user: hex('ee', 9) }));
      return sessionStorage.getItem(KEY)!.includes(hex('ee', 9));
    };
    const { dialog } = await again(theirs, both);
    await waitFor(() => expect(owner(dialog).textContent).toContain('Personal'));
    expect(term(dialog)).toContain('1');
    expect(sessionStorage.getItem(KEY)).toBeNull();
    /* eslint-enable no-restricted-globals */
  }, 60_000);
});
