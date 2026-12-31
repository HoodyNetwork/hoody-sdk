// Vitest: buying and renewing: the checkout (owner, auto-renew, the agreement, the total and the wallet, one
// idempotency key kept across a retry and never sent twice by a double press, a new key after a refusal), the order's own
// screen, Renew now (and in the grace period), the renewal settings, a domain's orders, and every control off while the API
// says buying and renewing are switched off.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, reply,type FixtureAnswer, type FixtureRequest } from '@core';
import { writeChanges } from '@core/change-store';
import * as C from '@core/changes';
import { resetFixtureServer } from './fixtures';
import { parseAccepted, parseLimits, parseOrder, registerBody, renewYears, EMPTY_CONTACT } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
  // An order whose answer never comes stays out: the next test's Buy would rightly wait for it.
  C.resetChanges();
  writeChanges([]);
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const refused = (status: number, code: string): FixtureAnswer => ({ status, body: { statusCode: status, error: code, message: code } });
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
// A kit checkbox is named by its label and its description together.
const AGREE = new RegExp(`^${strings['buy.agree'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const BUY = 'Buy ada-studio.com for $18.99';

const NEW_ID = hex('d0', 0x500);
const ORDER_ID = hex('e1', 0x500);
const newDomain = {
  id: NEW_ID, name: 'ada-studio.com', tld: 'com', https_only: false, status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', country: 'CA' }, created_at: '2026-12-09T00:00:00.000Z', registered_at: '2026-12-09T00:00:00.000Z',
  expires_at: '2027-12-09T00:00:00.000Z', transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'pending', deadline_at: '2026-12-24T00:00:00.000Z', email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2027-11-04T00:00:00.000Z', charge_cents: 1899, will_renew: true, wallet_coverage: 'covers_term', years: 1 },
  dns: { zone_version: 1, etag: 'zone:v1', publish_status: 'published', published_at: '2026-12-09T00:00:00.000Z' }, point: null, mail: null,
};
const newOrder = {
  id: ORDER_ID, kind: 'register', name: 'ada-studio.com', domain_id: NEW_ID, years: 1, status: 'completed', outcome_pending: false, total_cents: 1899, refund: null,
  created_at: '2026-12-09T00:00:00.000Z', completed_at: '2026-12-09T00:00:10.000Z',
};
/** A register fake that keeps every body it got and answers each in turn (the last one again after that). */
function registerSeq(...turns: (FixtureAnswer | 'accept')[]) {
  const bodies: Record<string, unknown>[] = [];
  const rule = reply(routes.register, (req: FixtureRequest) => {
    bodies.push(req.body as Record<string, unknown>);
    const turn = turns[Math.min(bodies.length - 1, turns.length - 1)]!;
    return turn === 'accept' ? ok({ order: newOrder, domain: newDomain, replayed: bodies.length > 1 }, 202) : turn;
  });
  return { bodies, rules: [rule, reply(routes.order, () => ok(newOrder)), reply(routes.domain, (req: FixtureRequest) => (req.path.endsWith('/ada-studio.com') || req.path.endsWith(`/${NEW_ID}`) ? ok(newDomain) : refused(404, 'DOMAIN_NOT_FOUND')))] };
}
const openCheckout = async (path = '/domains/new?quote=ada-studio.com', o: { state?: string; rules?: unknown[] } = {}) => {
  const r = await renderPage(page, { path, ...(o.state ? { state: o.state } : {}), ...(o.rules ? { rules: o.rules as never } : {}) });
  const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
  await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
  return { r, dialog };
};

describe('the checkout', () => {
  it('opens on the default contact, auto-renew on, and keeps Buy off until the agreement is accepted', async () => {
    const { dialog } = await openCheckout();
    const user = userEvent.setup();
    const buy = within(dialog).getAllByRole('button', { name: BUY }).at(-1)!;
    expect(isOff(buy)).toBe(true);
    expect(within(dialog).getAllByText(strings['buy.off.agree']).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole('button', { name: /Registered to/ }).textContent).toContain('Personal: Ada Example');
    expect((within(dialog).getByRole('checkbox', { name: say('buy.renewal.auto', { days: 35 }) }) as HTMLInputElement).checked).toBe(true);
    // The footer's line leads to the box and ticks nothing.
    await user.click(within(dialog).getByRole('button', { name: strings['buy.off.agree'] }));
    expect(within(dialog).getByRole('checkbox', { name: AGREE })).toHaveFocus();
    expect(within(dialog).getByRole('checkbox', { name: AGREE })).not.toBeChecked();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await waitFor(() => expect(isOff(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!)).toBe(false));
  });

  it('reads in the shared order: what you buy, the owner, what you pay now with every later price, then the agreement', async () => {
    const { dialog } = await openCheckout();
    // What is bought is the window's own head: its name, and what comes with it.
    const item = within(dialog).getByRole('heading', { name: 'Buy ada-studio.com' });
    const owner = within(dialog).getByRole('button', { name: /Registered to/ });
    const pay = within(dialog).getByRole('group', { name: 'You pay now' });
    const agree = within(dialog).getByRole('checkbox', { name: AGREE });
    expect(within(dialog).getByText(strings['buy.dnsNote'])).toBeVisible();
    const parts = [item, owner, pay, agree];
    for (let i = 1; i < parts.length; i += 1) expect(parts[i - 1]!.compareDocumentPosition(parts[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The price, what it is for, and each year after; the wallet as the quote says it, never an amount the quote has not.
    expect(pay).toHaveTextContent('$18.99');
    expect(pay).toHaveTextContent('ada-studio.com · 1 year');
    expect(pay).toHaveTextContent(`${strings['quote.thenYear']} $18.99`);
    // Until when it runs, and the wallet's line, are in the price box, as for a plan: nothing stands loose under it.
    expect(within(pay).getByText(strings['col.expires'])).toBeVisible();
    expect(within(pay).getByText(/^[A-Z][a-z]{2} \d{1,2}, 20\d\d$/)).toBeVisible();
    // Each choice stands under a title of the same level.
    for (const title of ['How many years?', 'Who will own it?']) expect(within(within(dialog).getByRole('group', { name: title })).getByRole('heading', { name: title })).toBeVisible();
    expect(within(pay).getByText(strings['quote.wallet'])).toBeVisible();
    expect(within(pay).getByText(strings['quote.covers'])).toBeVisible();
    expect(within(dialog).getAllByText(strings['quote.wallet'])).toHaveLength(1);
    expect(within(dialog).queryByText('Wallet balance now')).toBeNull();
    // What being late costs is one press away.
    const late = within(dialog).getByRole('button', { name: 'If you renew late' });
    expect(late).toHaveAttribute('aria-expanded', 'false');
    await userEvent.setup().click(late);
    expect(late).toHaveAttribute('aria-expanded', 'true');
    expect(within(dialog).getByText(strings['col.lateRenew'])).toBeVisible();
    expect(within(dialog).getByText(strings['col.restore'])).toBeVisible();
  });

  it('a long name leaves the button to the price alone, so it stays on one line on a phone', async () => {
    const name = 'a-rather-long-name-for-a-studio.com';
    await renderPage(page, { path: `/domains/new?quote=${name}` });
    const dialog = await screen.findByRole('dialog', { name: `Buy ${name}` }, { timeout: 20000 });
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    expect(within(dialog).getAllByRole('button', { name: /^Buy for \$/ }).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole('heading', { name: `Buy ${name}` })).toBeVisible();
  });

  it('Buy sends the shown total as the most it may charge, the saved owner and the agreement, then opens the order', async () => {
    const seq = registerSeq('accept');
    const { r, dialog } = await openCheckout(undefined, { rules: seq.rules });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/domains/orders/${ORDER_ID}`));
    expect(seq.bodies).toHaveLength(1);
    expect(seq.bodies[0]).toMatchObject({ name: 'ada-studio.com', years: 1, contact_id: hex('c7', 1), auto_renew: true, accept_registration_agreement: true, max_charge_cents: 1899, registration_mode: 'own_name' });
    expect(String(seq.bodies[0]!.idempotency_key)).toMatch(/^[A-Za-z0-9._:-]{8,128}$/);
    // The receipt: whose it is until when, then the owner email as the Overview says it (no fixed "15 days").
    const yours = say('order.band.yoursPlain', { name: 'ada-studio.com', date: 'Dec 9, 2027' });
    expect(await screen.findByText((text) => text.startsWith(yours) && text.includes('a**@example.com'))).toBeTruthy();
  });

  it('a double press sends one order', async () => {
    const seq = registerSeq('accept');
    const { dialog } = await openCheckout(undefined, { rules: seq.rules });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.dblClick(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    await waitFor(() => expect(seq.bodies.length).toBeGreaterThan(0));
    await new Promise((res) => setTimeout(res, 300));
    expect(seq.bodies).toHaveLength(1);
  });

  // Enter held down is one keydown and then repeats of it, each to whatever has the focus by then.
  const hold = async (first: boolean) => {
    for (let i = 0; i < 20; i += 1) {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Enter', code: 'Enter', repeat: !first || i > 0 });
      await new Promise((res) => setTimeout(res, 10));
    }
    fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Enter', code: 'Enter' });
    await new Promise((res) => setTimeout(res, 100));
  };

  it('Enter three times on Buy in one moment, nothing drawn between them, sends one order', async () => {
    const seq = registerSeq({ status: 202, body: {}, delayMs: 3_600_000 });
    const { dialog } = await openCheckout(undefined, { rules: seq.rules });
    await userEvent.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    const buy = within(dialog).getAllByRole('button', { name: BUY }).at(-1)!;
    buy.focus();
    // One act: the page is drawn again only after it, so the checkout's own memory stops the second press. Were it left to
    // core's lock on the name (order-elsewhere.test.tsx), the panel would say that a second one was refused.
    act(() => {
      for (let i = 0; i < 3; i += 1) {
        fireEvent.keyDown(buy, { key: 'Enter', code: 'Enter' });
        fireEvent.keyUp(buy, { key: 'Enter', code: 'Enter' });
      }
    });
    await waitFor(() => expect(seq.bodies.length).toBeGreaterThan(0));
    await act(() => new Promise<void>((res) => setTimeout(res, 300)));
    expect(seq.bodies).toHaveLength(1);
    expect(within(dialog).queryByText(strings['refusal.BUSY'])).toBeNull();
  });

  it('Enter pressed again and held as the checkout opens sends nothing', async () => {
    const seq = registerSeq('accept');
    const { dialog } = await openCheckout(undefined, { rules: seq.rules });
    await userEvent.keyboard('{Enter}');
    await hold(false);
    expect(seq.bodies).toHaveLength(0);
    expect(within(dialog).getByRole('checkbox', { name: AGREE })).not.toBeChecked();
  });

  it('Enter twice on Buy, and Enter held on it, send one order', async () => {
    const seq = registerSeq('accept');
    const { r, dialog } = await openCheckout(undefined, { rules: seq.rules });
    await userEvent.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    within(dialog).getAllByRole('button', { name: BUY }).at(-1)!.focus();
    await userEvent.keyboard('{Enter}{Enter}');
    await hold(false);
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/domains/orders/${ORDER_ID}`));
    await hold(false);
    expect(seq.bodies).toHaveLength(1);
  });

  it('the answer never comes: Enter twice more at once, held and pressed again sends one order', async () => {
    const seq = registerSeq({ status: 202, body: {}, delayMs: 3_600_000 });
    const { dialog } = await openCheckout(undefined, { rules: seq.rules });
    await userEvent.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    within(dialog).getAllByRole('button', { name: BUY }).at(-1)!.focus();
    await userEvent.keyboard('{Enter}{Enter}{Enter}');
    await waitFor(() => expect(seq.bodies).toHaveLength(1));
    await hold(false);
    await userEvent.keyboard('{Enter}{Enter}');
    await hold(true);
    expect(seq.bodies).toHaveLength(1);
  });

  it('a lost answer: Enter pressed again and held on what stands in Buy\'s place sends nothing by itself', async () => {
    const seq = registerSeq(answers.pending5xx(502), 'accept');
    const { dialog } = await openCheckout(undefined, { rules: seq.rules });
    await userEvent.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    within(dialog).getAllByRole('button', { name: BUY }).at(-1)!.focus();
    await userEvent.keyboard('{Enter}');
    expect(await within(dialog).findByText(say('held.buy', { name: 'ada-studio.com' }))).toBeTruthy();
    await hold(false);
    expect(seq.bodies).toHaveLength(1);
    // Check again by Enter, and Enter twice more at once: only reads.
    within(dialog).getByRole('button', { name: 'Check again' }).focus();
    await userEvent.keyboard('{Enter}{Enter}{Enter}');
    await hold(false);
    expect(seq.bodies).toHaveLength(1);
    // A new press on what stands in Buy's place asks first; asking sends nothing.
    within(dialog).getAllByRole('button', { name: strings['buy.again'] }).at(-1)!.focus();
    await userEvent.keyboard('{Enter}');
    await hold(false);
    expect(seq.bodies).toHaveLength(1);
  });

  it('a lost answer is held; "Send the same order again" repeats it with the same key and the same choices', async () => {
    const seq = registerSeq(answers.pending5xx(502), 'accept');
    const { r, dialog } = await openCheckout(undefined, { rules: seq.rules });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    expect(await within(dialog).findByText(say('held.buy', { name: 'ada-studio.com' }))).toBeTruthy();
    await user.click(within(dialog).getAllByRole('button', { name: strings['buy.again'] }).at(-1)!);
    const ask = await screen.findByRole('alertdialog', { name: say('buy.againTitle', { name: 'ada-studio.com' }) }).catch(() => screen.findByRole('dialog', { name: say('buy.againTitle', { name: 'ada-studio.com' }) }));
    await user.click(within(ask).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/domains/orders/${ORDER_ID}`));
    expect(seq.bodies).toHaveLength(2);
    expect(seq.bodies[1]).toEqual(seq.bodies[0]);
  });

  it('a refusal says why, and the next press uses a new key (the API keeps a refusal under its key)', async () => {
    const seq = registerSeq(refused(409, 'CHARGE_EXCEEDS_MAX'), 'accept');
    const { r, dialog } = await openCheckout(undefined, { rules: seq.rules });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    expect(await within(dialog).findByText(strings['refusal.CHARGE_EXCEEDS_MAX'])).toBeTruthy();
    // The tick was given for the price before: asked again.
    const agree = within(dialog).getByRole('checkbox', { name: AGREE });
    await waitFor(() => { expect(agree).not.toBeChecked(); expect(agree).toBeEnabled(); });
    await user.click(agree);
    await user.click(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/domains/orders/${ORDER_ID}`));
    expect(seq.bodies).toHaveLength(2);
    expect(seq.bodies[1]!.idempotency_key).not.toBe(seq.bodies[0]!.idempotency_key);
  });

  it('not placed now (503 before any charge, buying on): said as money, and the key is kept for the next press', async () => {
    const off: FixtureAnswer = { status: 503, body: { statusCode: 503, error: 'DOMAINS_TEMPORARILY_UNAVAILABLE', message: 'x' }, headers: { 'retry-after': '120' } };
    const seq = registerSeq(off, 'accept');
    const { dialog } = await openCheckout(undefined, { rules: seq.rules });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    // "Switched off" only when limits say buying is off; with buying on it couldn't be placed now.
    expect(await within(dialog).findByText(new RegExp(strings['refusal.moneyNotNow'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeTruthy();
    await user.click(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    await waitFor(() => expect(seq.bodies).toHaveLength(2));
    expect(seq.bodies[1]!.idempotency_key).toBe(seq.bodies[0]!.idempotency_key);
  });

  it('a short wallet: the wallet row leads to Add funds and Buy is off with its reason', async () => {
    const { dialog } = await openCheckout(undefined, { state: 'walletShort' });
    const says = await within(dialog).findByText(say('buy.walletShortHelp', { price: '$18.99' }));
    const add = within(dialog).getByRole('link', { name: strings['buy.addFunds'] });
    // The row stands under the term, before the owner; the price box doesn't say it a second time.
    const pay = within(dialog).getByRole('group', { name: 'You pay now' });
    expect(pay).not.toContainElement(says);
    expect(pay).not.toContainElement(add);
    expect(within(pay).queryByText(strings['quote.wallet'])).toBeNull();
    expect(within(dialog).getByRole('button', { name: strings['buy.checkBalance'] })).toBeEnabled();
    expect(within(dialog).getAllByText(strings['buy.off.wallet']).length).toBeGreaterThan(0);
    expect(isOff(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!)).toBe(true);
    const user = userEvent.setup();
    expect(commerce.readBuyResume()).toBeNull();
    // Once the agreement is ticked, leaving would lose it: the footer's line is only said, and leads nowhere.
    const agree = within(dialog).getByRole('checkbox', { name: AGREE });
    await user.click(agree);
    await waitFor(() => expect(within(dialog).queryByRole('button', { name: strings['buy.off.wallet'] })).toBeNull());
    expect(commerce.readBuyResume()).toBeNull();
    await user.click(agree);
    // With nothing to lose, it is a way to Add funds too, and leaves the same way back.
    await user.click(await within(dialog).findByRole('button', { name: strings['buy.off.wallet'] }));
    await waitFor(() => expect(commerce.readBuyResume()).toMatchObject({ domain: expect.stringMatching(/^\/domains\/new\?quote=ada-studio\.com&co=1-1-/), title: 'ada-studio.com' }));
  });

  it('no saved contact: the owner is someone new, every field is asked, and nothing is sent until they are filled', async () => {
    const seq = registerSeq('accept');
    const { dialog } = await openCheckout(undefined, { state: 'empty', rules: seq.rules });
    const user = userEvent.setup();
    expect(within(dialog).getByRole('checkbox', { name: new RegExp(`^${strings['buy.owner.save']}`) })).toBeTruthy();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    expect((await within(dialog).findAllByText(strings['contact.problem.required'])).length).toBeGreaterThan(3);
    expect(seq.bodies).toHaveLength(0);
    // A first correction asks the agreement again, and the footer still says what is left first: the marked fields.
    await user.type(within(dialog).getByRole('textbox', { name: new RegExp(`^${strings['contact.f.firstName']}`) }), 'Ada');
    expect(within(dialog).getByRole('checkbox', { name: AGREE })).not.toBeChecked();
    // The button and the footer give the same reason.
    expect(within(dialog).getAllByText(strings['contact.fixFields']).length).toBeGreaterThan(0);
    expect(within(dialog).queryByText(strings['buy.off.agree'])).toBeNull();
  });

  it('buying switched off: the price shows, Buy is off and says it opens soon', async () => {
    await renderPage(page, { state: 'salesOff', path: '/domains/new?quote=ada-studio.com' });
    const dialog = await screen.findByRole('dialog', { name: 'ada-studio.com' }, { timeout: 20000 });
    await within(dialog).findByText(strings['quote.dueNow']);
    expect(within(dialog).getAllByText(strings['quote.buyNotOpen']).length).toBeGreaterThan(0);
    expect(within(dialog).queryByRole('checkbox', { name: AGREE })).toBeNull();
  });
});

describe('the body and the parsers', () => {
  it('a typed owner goes as contact (no label: the API names a saved one), a saved one as contact_id', () => {
    const fields = { ...EMPTY_CONTACT, label: 'x', firstName: 'Ada', lastName: 'Example', email: 'Ada@Example.COM', phone: '+1.4165550123', address1: '1 Main', city: 'Toronto', postalCode: 'M5X', country: 'ca' };
    const b = registerBody({ name: 'a.com', years: 2, owner: { kind: 'new', fields, save: true }, autoRenew: false, maxCents: 3798, key: 'hub-key-12345' });
    expect(b).toMatchObject({ contact: { first_name: 'Ada', email: 'Ada@example.com', country: 'CA' }, save_contact: true, auto_renew: false, years: 2, max_charge_cents: 3798 });
    expect((b.contact as Record<string, unknown>).label).toBeUndefined();
    expect(registerBody({ name: 'a.com', years: 1, owner: { kind: 'saved', id: hex('c7', 1) }, autoRenew: true, maxCents: 1, key: 'hub-key-12345' })).toMatchObject({ contact_id: hex('c7', 1) });
  });
  it('an order without the money keys reads as hidden; a failed one shows its refund', () => {
    const { total_cents: _t, refund: _r, ...bare } = newOrder;
    expect(parseOrder(bare)).toMatchObject({ totalCents: null, refund: 'hidden' });
    expect(parseOrder({ ...newOrder, status: 'failed', refund: { status: 'completed', amount_cents: 1899 } })?.refund).toEqual({ status: 'completed', amountCents: 1899 });
    expect(parseAccepted({ order: newOrder, domain: newDomain, replayed: true })?.replayed).toBe(true);
  });
  it('purchase_enabled is read (null when an older API leaves it out)', () => {
    const L = { registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 0, max: 20 }, years_per_order: { max: 3 } };
    expect(parseLimits({ ...L, purchase_enabled: false })?.purchase).toBe(false);
    expect(parseLimits(L)?.purchase).toBeNull();
  });
  it('renewing fits under 10 years from today, within the ending; in grace exactly 1', () => {
    const now = Date.parse('2026-12-09T00:00:00Z');
    expect(renewYears('2027-12-09T00:00:00Z', { minYears: 1, maxYears: 10 }, false, now)).toEqual({ min: 1, max: 9 });
    expect(renewYears('2036-06-09T00:00:00Z', { minYears: 1, maxYears: 10 }, false, now)).toEqual({ min: 1, max: 0 });
    expect(renewYears('2028-12-09T00:00:00Z', { minYears: 2, maxYears: 10 }, false, now)).toEqual({ min: 2, max: 8 });
    expect(renewYears('2026-12-01T00:00:00Z', undefined, true, now)).toEqual({ min: 1, max: 1 });
    // An ending whose least term is longer: not renewable online in its grace period.
    expect(renewYears('2026-12-01T00:00:00Z', { minYears: 2, maxYears: 10 }, true, now)).toEqual({ min: 1, max: 0, why: 'graceTerm' });
  });
});

describe('renewing', () => {
  it('Renew now: the total, the expiry before and after, then the order', async () => {
    const r = await renderPage(page, { path: '/domains/ada.dev?renewal=now' });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const go = await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$16.99' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(go);
    await waitFor(() => expect(r.router.state.location.pathname).toMatch(/^\/domains\/orders\/e1[0-9a-f]{22}$/));
    // The receipt names the order's own result date only (this API sends none yet): no date.
    expect(await screen.findByText(say('order.band.renewedUndated', { name: 'ada.dev' }))).toBeTruthy();
  });

  it('in the grace period: 1 year at the late price, the name itself says Expired and offers Renew now', async () => {
    await renderPage(page, { path: '/domains/borealis.dev' });
    const way = await screen.findByRole('list', { name: strings['way.label'] }, { timeout: 20000 });
    expect(await within(way).findByRole('button', { name: strings['renew.expiredAction'] }, { timeout: 20000 })).toBeTruthy();
    expect(way).toHaveTextContent(strings['status.expired']);
    cleanup();
    await renderPage(page, { path: '/domains/borealis.dev?renewal=now' });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'borealis.dev' }) }, { timeout: 20000 });
    expect(await within(dialog).findByText(strings['renew.late'])).toBeTruthy();
    expect(await within(dialog).findByText(say('quote.years_one', { count: 1 }))).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Term/ })).toBeNull();
  });

  it('the settings: auto-renew off is saved and shown', async () => {
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings' });
    const dialog = await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('switch', { name: strings['renew.auto'] }));
    await user.click(within(dialog).getAllByRole('button', { name: strings['renew.save'] }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada.dev' }) })).toBeNull());
    // The row of the renewal says it at once.
    expect(await screen.findByText((text) => text.startsWith(`${strings['renew.auto']}: ${strings.off}`), undefined, { timeout: 10000 })).toBeTruthy();
  });

  it('a lead time that makes it due says it renews within the hour', async () => {
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings' });
    const dialog = await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const field = within(dialog).getByRole('textbox', { name: strings['renew.leadField'] });
    await user.clear(field);
    await user.type(field, '120');
    await user.tab();
    await user.click(within(dialog).getAllByRole('button', { name: strings['renew.save'] }).at(-1)!);
    expect(await screen.findByText(say('renew.withinHour', { name: 'ada.dev' }))).toBeTruthy();
  });

  it('switched off: the facts and the sentence, no Renew now or settings', async () => {
    await renderPage(page, { state: 'salesOff', path: '/domains/ada.dev' });
    // Auto-renew is on here, so the sentence says turning it off still works (the only action offered).
    expect(await screen.findByText(strings['ov.renewalNoteOff'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['renew.now'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['renew.settings'] })).toBeNull();
  });
});

describe('orders', () => {
  it("a domain's Orders tab lists its registration and renewal; a row opens the order", async () => {
    const r = await renderPage(page, { path: '/domains/ada.dev?tab=orders' });
    expect(await screen.findByText('Renewal, 1 year', undefined, { timeout: 20000 })).toBeTruthy();
    // Its registration is on the account's second page of orders, read next.
    expect(await screen.findByText('Registration, 1 year', undefined, { timeout: 20000 })).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByText('Renewal, 1 year'));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/domains/orders/${hex('e1', 900)}`));
  });

  it('a refused registration: refunded, said once on its order', async () => {
    await renderPage(page, { path: `/domains/orders/${hex('e1', 901)}` });
    expect(await screen.findByText(say('order.band.refused', { price: '$19.99' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(strings['order.status.failed'])).toBeTruthy();
    expect(screen.queryByText(say('order.refund.back', { price: '$19.99' }))).toBeNull();
  });

  it('an order that is not on the account says so', async () => {
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0xfff)}` });
    expect(await screen.findByText(strings['order.goneTitle'], undefined, { timeout: 20000 })).toBeTruthy();
  });
});
