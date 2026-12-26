// Vitest: buying, renewing and their receipts, the owner and its contacts, nameservers, records and pointing: one
// describe per behaviour.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { COUNTRY_CODES, contactLimits, isCountryCode, withoutOptionalPostcode } from './contactChecks';
import { REGISTER_TIMEOUT_MS, RENEW_TIMEOUT_MS, invalidate, renewReached, table } from './data';
import { resetFixtureServer } from './fixtures';
import { EMPTY_CONTACT, byHandle, contactHandle, contactProblems, graceNeedsSupport, parseDomain, recordHandle, renewYears, renewalWindowClosed } from './logic';
import page from './page';
import { answerOutdated } from './parts/Point';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const refused = (status: number, code: string, data?: unknown, headers?: Record<string, string>): FixtureAnswer => ({ status, body: { statusCode: status, error: code, message: code, ...(data !== undefined ? { data } : {}) }, ...(headers ? { headers } : {}) });
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const named = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const lastButton = (scope: HTMLElement, name: string | RegExp) => within(scope).getAllByRole('button', { name }).at(-1)!;
const iso = (ms: number) => new Date(ms).toISOString();
const AGREE = named(strings['buy.agree']);
const ATLAS = 'c0a7150000000000000000a1';

function ada(o: Record<string, unknown> = {}) {
  return {
    id: hex('d0', 1), name: 'ada.dev', tld: 'dev', https_only: true, status: 'active', holds: [], registration_mode: 'own_name',
    registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', country: 'CA' }, created_at: iso(Date.now() - 300 * DAY), registered_at: iso(Date.now() - 300 * DAY),
    expires_at: iso(Date.now() + 65 * DAY), transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
    renewal: { auto_renew: true, renew_lead_days: 35, renews_at: iso(Date.now() + 30 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1 },
    dns: { zone_version: 8, etag: 'zone:v8', publish_status: 'published', published_at: iso(Date.now() - DAY) }, point: null, mail: null,
    ...o,
  };
}
const order = (o: Record<string, unknown>) => ({
  id: hex('e1', 0x700), kind: 'register', name: 'ada.dev', domain_id: hex('d0', 1), years: 1, status: 'completed', outcome_pending: false, total_cents: 1899, refund: null,
  created_at: iso(Date.now() - DAY), completed_at: iso(Date.now() - DAY), ...o,
});
const quote = (o: Record<string, unknown> = {}) => ({
  name: 'ada-studio.com', action: 'register', years: 1, total_cents: 1899, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: iso(Date.now() + 365 * DAY), grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term', ...o,
});
const contactRow = (n: number, label: string, isDefault: boolean, o: Record<string, unknown> = {}) => ({
  id: hex('c7', n), label, is_default: isDefault, first_name: 'Ada', last_name: 'Example', organization: null, email: `c${n}@example.com`, email_masked: `c${n}**@example.com`,
  phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-08T12:00:00.000Z', updated_at: '2026-12-08T12:00:00.000Z', ...o,
});
const rawRec = (n: number, type: string, name: string, value: string, o: Record<string, unknown> = {}) => ({
  id: hex('d5', n), type, name, value, priority: null, weight: null, port: null, ttl: 3600, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', ...o,
});
const openCheckout = async (rules: unknown[] = [], path = '/domains/new?quote=ada-studio.com', state?: string) => {
  const r = await renderPage(page, { path, rules: rules as never, ...(state ? { state } : {}) });
  const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
  return { r, dialog };
};
function seq(route: typeof routes.register | typeof routes.renew, ...turns: (FixtureAnswer | (() => FixtureAnswer))[]) {
  const bodies: Record<string, unknown>[] = [];
  const rule = reply(route, (req: FixtureRequest) => {
    bodies.push(req.body as Record<string, unknown>);
    const turn = turns[Math.min(bodies.length - 1, turns.length - 1)]!;
    return typeof turn === 'function' ? turn() : turn;
  });
  return { bodies, rule };
}
async function fillOwner(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
  for (const [k, v] of [['contact.f.firstName', 'Bea'], ['contact.f.lastName', 'Typed'], ['contact.f.email', 'bea@example.com']] as const) {
    await user.type(within(dialog).getByRole('textbox', { name: named(strings[k]) }), v);
  }
}

describe('Try again after a failed contacts read keeps the typed owner', () => {
  it('the owner typed during the failure stays the owner once the contacts read', async () => {
    let fail = true;
    const rules = [reply(routes.contacts, () => (fail ? answers.pending5xx(500) : ok({ items: [contactRow(1, 'Personal', true)] })))];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await within(dialog).findByRole('textbox', { name: named(strings['contact.f.firstName']) }, { timeout: 20000 });
    await fillOwner(user, dialog);
    fail = false;
    await user.click(within(dialog).getByRole('button', { name: strings.tryAgain }));
    await waitFor(() => expect(within(dialog).queryByText(strings['buy.owner.failed'])).toBeNull());
    expect((within(dialog).getByRole('textbox', { name: named(strings['contact.f.firstName']) }) as HTMLInputElement).value).toBe('Bea');
  });
  it('another owner picked: the agreement is asked again', async () => {
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Personal', true), contactRow(2, 'Work', false)] }))];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    expect((within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement).checked).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['buy.owner.label']) }));
    await user.click(await screen.findByRole('option', { name: /^Work/ }));
    await waitFor(() => expect((within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement).checked).toBe(false));
  });
});

describe('the owner option shows what the registry gets', () => {
  it('a saved contact names its organisation and its masked email', async () => {
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Client', true, { organization: 'Acme Example Ltd' })] }))];
    const { dialog } = await openCheckout(rules);
    const pick = await within(dialog).findByRole('button', { name: new RegExp(strings['buy.owner.label']) }, { timeout: 20000 });
    await waitFor(() => expect(pick.textContent).toContain('Acme Example Ltd'));
    expect(pick.textContent).toContain('c1**@example.com');
  });
});

describe('a buy and a renewal give up after the API budget', () => {
  it('register sends 45 s, renew 35 s as the call timeout', () => {
    const owner = { kind: 'saved' as const, id: hex('c7', 1) };
    const reg = table.changes.register.input!({ name: 'a.com', years: 1, owner, autoRenew: true, maxCents: 1, key: 'hub-k-12345678', before: [] } as never);
    const ren = table.changes.renew.input!({ domain: 'a.com', years: 1, expected: iso(Date.now()), maxCents: 1, key: 'hub-k-12345678' } as never);
    expect(reg.timeoutMs).toBe(REGISTER_TIMEOUT_MS);
    expect(REGISTER_TIMEOUT_MS).toBe(45_000);
    expect(ren.timeoutMs).toBe(RENEW_TIMEOUT_MS);
    expect(RENEW_TIMEOUT_MS).toBe(35_000);
  });
});

describe('an expired .ai is renewed by support', () => {
  const ai = () => ada({ id: hex('d0', 0x10), name: 'lumen-labs.ai', tld: 'ai', status: 'expired', expires_at: iso(Date.now() - 5 * DAY) });
  it('renewYears says why nothing fits in grace', () => {
    expect(renewYears(iso(Date.now() - DAY), { minYears: 2, maxYears: 10 }, true)).toEqual({ min: 1, max: 0, why: 'graceTerm' });
  });
  it('the banner offers support, not Renew now; the drawer does not say "close to 10 years"', async () => {
    await renderPage(page, { path: '/domains/lumen-labs.ai?renewal=now', rules: [reply(routes.domain, () => ok(ai()))] });
    expect(await screen.findByText(say('renew.graceSupport', { name: 'lumen-labs.ai' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['renew.expiredAction'] })).toBeNull();
    expect(screen.queryByText(say('renew.tooLong', { name: 'lumen-labs.ai' }))).toBeNull();
  });
});

describe('a buy is proved by its own name only', () => {
  it('another name read as missing does not stop Check again from proving the buy', async () => {
    let made = false;
    // Made as sent: 1 year from its registration.
    const newRow = ada({ id: hex('d0', 0x77), name: 'ada-studio.com', tld: 'com', created_at: iso(Date.now()), registered_at: iso(Date.now()), expires_at: iso(Date.now() + 365 * DAY) });
    const rules = [
      reply(routes.domain, (req: FixtureRequest) => (req.path.endsWith('/ada-studio.com') && made ? ok(newRow) : refused(404, 'DOMAIN_NOT_FOUND'))),
      reply(routes.register, () => {
        made = true;
        return answers.pending5xx(502);
      }),
    ];
    // A checkout of another name first: its read (missing) stays cached.
    const r = await renderPage(page, { path: '/domains/new?quote=other-name.com', rules: rules as never });
    await screen.findByRole('dialog', { name: 'Buy other-name.com' }, { timeout: 20000 });
    cleanup();
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules: rules as never });
    void r;
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, 'Buy ada-studio.com for $18.99'));
    // Proved by the read-back (automatic or Check again): the checkout closes.
    const check = await within(dialog).findAllByRole('button', { name: /Check again/ }).catch(() => []);
    if (check[0] && screen.queryByRole('dialog', { name: 'Buy ada-studio.com' })) await user.click(check[0]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada-studio.com' })).toBeNull(), { timeout: 10000 });
  });
});

describe('a due renewal with a short wallet says to add funds', () => {
  it('a lead that makes it due with covers_nothing: the add-funds note, not "within the hour"', async () => {
    const short = ada({ renewal: { auto_renew: true, renew_lead_days: 35, renews_at: iso(Date.now() + 30 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_nothing', years: 1 } });
    // The API answers as it does for a short wallet: not within the hour, the domain as it is now.
    const rules = [reply(routes.domain, () => ok(short)), reply(routes.autoRenew, () => ok({ domain: short, renews_within_hour: false }))];
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const lead = within(dialog).getByRole('textbox', { name: named(strings['renew.leadField']) });
    await user.clear(lead);
    await user.type(lead, '70');
    await user.tab();
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(say('renew.dueShort', { name: 'ada.dev' }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText(say('renew.withinHour', { name: 'ada.dev' }))).toBeNull();
  });
});

describe('a registration receipt says the owner email as the Overview does', () => {
  it('a stopped owner email: no "within 15 days"; the domain read failed: no owner-email sentence', async () => {
    const stopped = ada({ verification: { status: 'suspended', deadline_at: iso(Date.now() - DAY), email_masked: 'a**@example.com' } });
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0x700)}`, rules: [reply(routes.order, () => ok(order({}))), reply(routes.domain, () => ok(stopped))] });
    expect(await screen.findByText(/This domain stopped working because the owner email/, undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(/within 15 days/)).toBeNull();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0x700)}`, rules: [reply(routes.order, () => ok(order({}))), reply(routes.domain, () => answers.pending5xx(500))] });
    expect(await screen.findByText(say('order.band.registered', { name: 'ada.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(/Confirm the owner email/)).toBeNull();
  });
});

describe('a renewal receipt shows its own result', () => {
  it('without the order\'s own result date it names no date (never the domain\'s current expiry)', async () => {
    let reads = 0;
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0x700)}`, rules: [reply(routes.order, () => ok(order({ kind: 'renew' }))), reply(routes.domain, () => { reads += 1; return ok(ada()); })] });
    expect(await screen.findByText(say('order.band.renewedUndated', { name: 'ada.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    // Once the domain (with its current expiry) has been read, the band still names no date.
    await waitFor(() => expect(reads).toBeGreaterThan(0));
    await act(() => new Promise<void>((res) => setTimeout(res, 300)));
    expect(screen.queryByText(/is renewed until/)).toBeNull();
    expect(screen.getByText(say('order.band.renewedUndated', { name: 'ada.dev' }))).toBeTruthy();
  });
});

describe('a receipt for a domain no longer on the account', () => {
  it('transferred out: the registration was completed, never "is yours"', async () => {
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0x700)}`, rules: [reply(routes.order, () => ok(order({}))), reply(routes.domain, () => ok(ada({ status: 'transferred_out' })))] });
    expect(await screen.findByText(say('order.band.registeredEnded', { name: 'ada.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(/is yours/)).toBeNull();
  });
});

describe('a held purchase is reachable from Find', () => {
  it('closed checkout, the name checked again answers taken: its row offers the held order', async () => {
    let taken = false;
    const rules = [
      reply(routes.register, () => {
        taken = true;
        return answers.pending5xx(502);
      }),
      reply(routes.check, () => ok({ items: [taken ? { name: 'ada-studio.com', status: 'taken', price: null, modes: [] } : { name: 'ada-studio.com', status: 'available', price: { register_cents: 1899, renew_cents: 1899, currency: 'USD', first_year_discount: null }, modes: ['own_name'] }] })),
    ];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, 'Buy ada-studio.com for $18.99'));
    await within(dialog).findByText(strings['held.buy']);
    // Find again with no checkout in the address (a reload of /domains/new): core still holds the order.
    cleanup();
    await renderPage(page, { path: '/domains/new', rules: rules as never });
    const user2 = userEvent.setup();
    const box = await screen.findByRole('textbox', { name: named(strings['find.names']) }, { timeout: 20000 });
    await user2.type(box, 'ada-studio.com{Enter}');
    expect(await screen.findByRole('button', { name: strings['find.reviewHeld'] }, { timeout: 10000 })).toBeTruthy();
  });
});

describe('Add funds comes back to the same choices', () => {
  it('the return address restores the term, auto-renew and the owner; the agreement is asked again', async () => {
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Personal', true), contactRow(2, 'Work', false)] })), reply(routes.limits, () => ok({ registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 2, max: 20 }, years_per_order: { max: 3 }, dns_writes_enabled: true, point_enabled: true, purchase_enabled: true }))];
    const handle = contactHandle({ id: hex('c7', 2), label: 'Work' });
    const { dialog } = await openCheckout(rules, `/domains/new?quote=ada-studio.com&co=${encodeURIComponent(`3-0-${handle}`)}`);
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await waitFor(() => expect(within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }).textContent).toContain('3'));
    expect(within(dialog).getByRole('button', { name: new RegExp(strings['buy.owner.label']) }).textContent).toContain('Work');
    expect((within(dialog).getByRole('checkbox', { name: say('buy.renewal.auto', { days: 35 }) }) as HTMLInputElement).checked).toBe(false);
    expect((within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement).checked).toBe(false);
  });
});

describe('a not-found answer to a held send proves nothing', () => {
  it('buy: the same key answered 404 DOMAIN_CONTACT_NOT_FOUND keeps the hold', async () => {
    const s = seq(routes.register, answers.pending5xx(502), refused(404, 'DOMAIN_CONTACT_NOT_FOUND'));
    const { dialog } = await openCheckout([s.rule]);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, 'Buy ada-studio.com for $18.99'));
    await within(dialog).findByText(strings['held.buy']);
    await user.click(lastButton(dialog, strings['buy.again']));
    await user.click(within(await screen.findByRole('alertdialog', { name: say('buy.againTitle', { name: 'ada-studio.com' }) })).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    await act(() => new Promise<void>((res) => setTimeout(res, 300)));
    expect(within(dialog).getByText(strings['held.buy'])).toBeTruthy();
  });
  it('renew: the same key answered 404 DOMAIN_NOT_FOUND keeps the hold', async () => {
    const s = seq(routes.renew, answers.pending5xx(502), refused(404, 'DOMAIN_NOT_FOUND'));
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [s.rule] });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    await within(dialog).findByText(say('held.renew', { name: 'ada.dev' }));
    await user.click(lastButton(dialog, strings['renew.again']));
    await user.click(within(await screen.findByRole('alertdialog', { name: say('renew.againTitle', { name: 'ada.dev' }) })).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    await act(() => new Promise<void>((res) => setTimeout(res, 300)));
    expect(within(dialog).getByText(say('held.renew', { name: 'ada.dev' }))).toBeTruthy();
  });
});

describe('contacts but no default: the buyer picks the owner', () => {
  it('Buy is off with "choose an owner" until a pick', async () => {
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Personal', false), contactRow(2, 'Work', false)] }))];
    const { dialog } = await openCheckout(rules);
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    // Beside the picker, and as the footer's reason.
    await waitFor(() => expect(within(dialog).getAllByText(strings['buy.owner.pick']).length).toBeGreaterThan(1));
    expect(isOff(lastButton(dialog, 'Buy ada-studio.com for $18.99'))).toBe(true);
  });
});

describe('a renewal quote is read again after the expiry moved', () => {
  it('reopened after a renewal moved the expiry: a new quote read', async () => {
    let quotes = 0;
    let dom = ada();
    const rules = [
      reply(routes.domain, () => ok(dom)),
      reply(routes.quote, () => {
        quotes += 1;
        return ok(quote({ name: 'ada.dev', action: 'renew', total_cents: 1699, new_expires_at: iso(Date.parse(dom.expires_at as string) + 365 * DAY) }));
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules });
    await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    await waitFor(() => expect(quotes).toBe(1));
    dom = ada({ expires_at: iso(Date.now() + 430 * DAY) });
    await act(() => invalidate(['domain']));
    await waitFor(() => expect(quotes).toBe(2), { timeout: 10000 });
  });
});

describe('a short wallet can be read again from the checkout', () => {
  it('Check balance again reads the quote; a covered one lets Buy on', async () => {
    let coverage = 'covers_nothing';
    const { dialog } = await openCheckout([reply(routes.quote, () => ok(quote({ wallet_coverage: coverage })))]);
    const user = userEvent.setup();
    const again = await within(dialog).findByRole('button', { name: strings['buy.checkBalance'] }, { timeout: 20000 });
    coverage = 'covers_term';
    await user.click(again);
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await waitFor(() => expect(isOff(lastButton(dialog, 'Buy ada-studio.com for $18.99'))).toBe(false), { timeout: 10000 });
  });
});

describe('"switched off" only when buying is off', () => {
  it('purchases on, register 503 DOMAINS_TEMPORARILY_UNAVAILABLE: "couldn\'t be placed right now"', async () => {
    const { dialog } = await openCheckout([reply(routes.register, () => refused(503, 'DOMAINS_TEMPORARILY_UNAVAILABLE', undefined, { 'retry-after': '60' }))]);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, 'Buy ada-studio.com for $18.99'));
    expect(await within(dialog).findByText(named(strings['refusal.moneyNotNow']))).toBeTruthy();
    expect(within(dialog).queryByText(named(strings['refusal.moneyOff']))).toBeNull();
  });
});

describe('a failed registration is not "refused by the registry"', () => {
  it('the receipt says it did not go through, and the money is back', async () => {
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0x700)}`, rules: [reply(routes.order, () => ok(order({ status: 'failed', completed_at: null, refund: { status: 'completed', amount_cents: 1899 } })))] });
    expect(await screen.findByText(say('order.band.refused', { price: '$18.99' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(/registry refused/)).toBeNull();
  });
});

describe('a buy the automatic read-back proves opens its order', () => {
  it('a lost answer proved at once: the checkout closes without Check again', async () => {
    let made = false;
    // Made as sent: 1 year from its registration.
    const newRow = ada({ id: hex('d0', 0x78), name: 'ada-studio.com', tld: 'com', created_at: iso(Date.now()), registered_at: iso(Date.now()), expires_at: iso(Date.now() + 365 * DAY) });
    const rules = [
      reply(routes.domain, (req: FixtureRequest) => (req.path.endsWith('/ada-studio.com') && made ? ok(newRow) : refused(404, 'DOMAIN_NOT_FOUND'))),
      reply(routes.register, () => {
        made = true;
        return answers.pending5xx(502);
      }),
    ];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, 'Buy ada-studio.com for $18.99'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada-studio.com' })).toBeNull(), { timeout: 10000 });
  });
});

describe('the price-only checkout has no Add funds', () => {
  it('buying off and a short wallet: no funds link', async () => {
    await renderPage(page, { state: 'salesOff', path: '/domains/new?quote=ada-studio.com', rules: [reply(routes.quote, () => ok(quote({ wallet_coverage: 'covers_nothing' })))] });
    const dialog = await screen.findByRole('dialog', { name: 'ada-studio.com' }, { timeout: 20000 });
    await within(dialog).findByText(strings['quote.dueNow']);
    expect(within(dialog).queryAllByRole('link').filter((a) => (a.getAttribute('href') ?? '').includes('sheet=funds'))).toHaveLength(0);
  });
});

describe('nameservers can change in grace', () => {
  it('an expired domain offers Change nameservers and the drawer opens', async () => {
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1', rules: [reply(routes.domain, () => ok(ada({ status: 'expired', expires_at: iso(Date.now() - 3 * DAY) })))] });
    expect(await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 })).toBeTruthy();
  });
});

describe('an unconfirmed move that left the lock off says so', () => {
  it('a held nameserver move sent with the lock on, read with it off: the relock warning', async () => {
    const custom = { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] };
    let dom = ada({ nameservers: custom });
    const rules = [
      reply(routes.domain, () => ok(dom)),
      reply(routes.nameservers, () => {
        dom = ada({ nameservers: custom, transfer_lock: false });
        return refused(503, 'DOMAIN_CHANGE_UNCONFIRMED', { retry_after_seconds: 60, transfer_lock_restored: false }, { 'retry-after': '60' });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1', rules });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: named(strings['ns.hoody']) }));
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(strings['ns.relockFailed'], undefined, { timeout: 10000 })).toBeTruthy();
  });
});

describe('the owner email can be sent again in grace', () => {
  it('an expired domain with an unconfirmed owner email shows Send it again', async () => {
    await renderPage(page, { path: '/domains/ada.dev', rules: [reply(routes.domain, () => ok(ada({ status: 'expired', expires_at: iso(Date.now() - 3 * DAY), verification: { status: 'pending', deadline_at: iso(Date.now() + 5 * DAY), email_masked: 'a**@example.com' } })))] });
    expect(await screen.findByText(strings['verify.band.expired'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['verify.resend'] })).toBeTruthy();
  });
});

describe('a record in the way that changed type needs a new choice', () => {
  it('the same id and text, TXT then A: Replace the record resets to Keep it', async () => {
    let type = 'TXT';
    const rules = [reply(routes.records, () => ok({ items: [rawRec(20, type, 'www', '192.0.2.44')], zone_version: 3, etag: 'zone:v3' }))];
    await renderPage(page, { state: 'apexRedirect', path: '/domains/acme-storefront.com?tab=point', rules });
    const user = userEvent.setup();
    const radio = async () => (await screen.findByRole('radio', { name: named(say('point.replaceChoice_one')) }, { timeout: 20000 })) as HTMLInputElement;
    await user.click(await radio());
    await waitFor(async () => expect((await radio()).checked).toBe(true));
    type = 'A';
    await act(() => invalidate(['records']));
    await waitFor(() => expect(screen.getAllByRole('cell', { name: 'A' }).length).toBeGreaterThan(0), { timeout: 10000 });
    await waitFor(async () => expect((await radio()).checked).toBe(false));
  });
});

describe('a point is proved with its program', () => {
  const proves = table.changes.point.proves!;
  const read = (o: Record<string, unknown>) => [[parseDomain(ada({ point: { computer_id: ATLAS, host: 'www', apex: 'none', status: 'active', target_path: null, port: 4000, ...o } }))]];
  it('https sent, the read says http on the same port: not proved; https: proved', () => {
    const identity = { d: 'ada.dev', op: 'point', c: ATLAS, apex: 'none', port: 4000, prog: 'https' };
    expect(proves(identity, read({ program: 'http' }))).toBeUndefined();
    expect(proves(identity, read({ program: 'https' }))).toBe('applied');
  });
});

describe('a re-point elsewhere outdates the shown answer', () => {
  it('the same computer, a newer records read with another www CNAME: outdated', () => {
    const answer = { computer: ATLAS, apex: 'none', manual: [{ type: 'CNAME' as const, name: 'www', value: 'p-aaaa.example.net' }], until: null, at: 1000 };
    const point = parseDomain(ada({ point: { computer_id: ATLAS, host: 'www', apex: 'none', status: 'active', target_path: null, port: 80, program: 'http' } }))!.point;
    expect(answerOutdated(answer, point, 2000, { records: [{ type: 'CNAME', name: 'www', value: 'p-bbbb.example.net' }], at: 2000 })).toBe(true);
    expect(answerOutdated(answer, point, 2000, { records: [{ type: 'CNAME', name: 'www', value: 'p-aaaa.example.net.' }], at: 2000 })).toBe(false);
  });
});

describe('a proved held replace keeps text typed since', () => {
  it('pending replace, more typed, then the read proves it: the editor stays open with the new text', async () => {
    let items = [rawRec(1, 'A', 'files', '192.0.2.1')];
    let zone = 8;
    // The replace lands only when the test says so (after more was typed): until then reads show the records before it.
    let landed: (() => void) | null = null;
    const rules = [
      reply(routes.records, () => ok({ items, zone_version: zone, etag: `zone:v${zone}` })),
      reply(routes.recordsReplace, (req: FixtureRequest) => {
        const b = req.body as { records: { type: string; name: string; value: string }[] };
        landed = () => {
          items = b.records.map((x, i) => rawRec(50 + i, x.type, x.name, x.value));
          zone = 9;
        };
        return answers.pending5xx(502);
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text', rules });
    const dialog = await screen.findByRole('dialog', { name: strings['text.title'] }, { timeout: 20000 });
    const user = userEvent.setup();
    const box = within(dialog).getByRole('textbox', { name: named(strings['text.label']) }) as HTMLTextAreaElement;
    await waitFor(() => expect(box.value).toContain('files A 192.0.2.1'));
    await user.type(box, '{End}{Enter}docs A 192.0.2.2');
    await user.click(lastButton(dialog, strings['text.replace']));
    await screen.findAllByText(/^Check again$/, undefined, { timeout: 10000 });
    // The box as it is now (the editor may draw it again once the send is held).
    const area = () => document.querySelector('textarea') as HTMLTextAreaElement | null;
    await user.type(area()!, '{End}{Enter}more A 192.0.2.3');
    (landed as (() => void) | null)?.();
    // The drawer's own band (the last one: the tab's band behind the drawer takes no press).
    await user.click(screen.getAllByText(/^Check again$/).at(-1)!.closest('button')!);
    // The read proved the replace: its held band is gone (the path this row is about), and the editor is still open.
    await waitFor(() => expect(screen.queryAllByText(/^Check again$/)).toHaveLength(0), { timeout: 10000 });
    await act(() => new Promise<void>((res) => setTimeout(res, 300)));
    expect(area()).not.toBeNull();
    expect(area()!.value).toContain('more A 192.0.2.3');
  });
});

describe('a longer renewal from elsewhere does not prove this one', () => {
  it('sent for 1 year, the expiry moved 2 years: not this renewal', () => {
    const exp = '2027-01-27T00:00:00.000Z';
    expect(renewReached({ exp, y: 1 }, '2028-01-27T00:00:00.000Z')).toBe(true);
    expect(renewReached({ exp, y: 1 }, '2029-01-27T00:00:00.000Z')).toBe(false);
  });
});

describe('a phone of another country than the address is accepted', () => {
  it('Hong Kong with +1 or +852 is fine; a malformed +1 length is refused', () => {
    const f = { ...EMPTY_CONTACT, country: 'HK', phone: '+1.4165550123' };
    expect(contactLimits(f).phone).toBeUndefined();
    expect(contactLimits({ ...f, phone: '+852.21234567' }).phone).toBeUndefined();
    expect(contactLimits({ ...f, phone: '+1.416555' }).phone).toEqual({ key: 'contact.problem.phoneNanp' });
  });
});

describe('two records whose ids end the same have their own handles', () => {
  it('each handle names its own row', () => {
    const a = { id: 'aaaaaaaaaaaaaaaaaa11beef', name: '@', type: 'A' as const };
    const b = { id: 'bbbbbbbbbbbbbbbbbb22beef', name: '@', type: 'A' as const };
    const rows = [a, b];
    const ha = recordHandle(a, rows);
    const hb = recordHandle(b, rows);
    expect(ha).not.toBe(hb);
    expect(byHandle(rows, ha, (x) => recordHandle(x, rows))).toBe(a);
    expect(byHandle(rows, hb, (x) => recordHandle(x, rows))).toBe(b);
  });
});

describe('a link with another case opens the checkout', () => {
  it('?quote=Ada-Studio.COM opens the checkout of ada-studio.com', async () => {
    await renderPage(page, { path: '/domains/new?quote=Ada-Studio.COM' });
    expect(await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 })).toBeTruthy();
  });
});

describe('MF is not offered (the registry refuses it)', () => {
  it('MF is no country here', () => {
    expect(COUNTRY_CODES.includes('MF')).toBe(false);
    expect(isCountryCode('MF')).toBe(false);
  });
});

describe('auto-renew can be turned off while buying is off', () => {
  it('purchases off, auto-renew on: Turn off auto-renew sends it off', async () => {
    const bodies: unknown[] = [];
    await renderPage(page, { state: 'salesOff', path: '/domains/ada.dev', rules: [reply(routes.autoRenew, (req: FixtureRequest) => { bodies.push(req.body); return ok({ auto_renew: false, renew_lead_days: 35, renews_within_hour: false }); })] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['renew.turnOff'] }, { timeout: 20000 }));
    // The section's note says turning off still works (never "can't be changed here").
    expect(screen.getByText(strings['ov.renewalNoteOff'])).toBeTruthy();
    await user.click(within(await screen.findByRole('alertdialog', { name: say('renew.turnOffTitle', { name: 'ada.dev' }) })).getByRole('button', { name: strings['renew.turnOffGo'] }));
    await waitFor(() => expect(bodies).toEqual([{ auto_renew: false }]));
  });
});

describe('a lead-time save does not undo auto-renew switched elsewhere', () => {
  it('auto-renew turned off in another session: a save of the lead alone names the setting it opened with, changes nothing and says so', async () => {
    let dom = ada();
    const bodies: unknown[] = [];
    const rules = [
      reply(routes.domain, () => ok(dom)),
      // As the API: a save that names another setting than the stored one is refused, and nothing changes.
      reply(routes.autoRenew, (req: FixtureRequest) => { bodies.push(req.body); return refused(409, 'DOMAIN_AUTO_RENEW_CHANGED'); }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    dom = ada({ renewal: { ...(ada().renewal as object), auto_renew: false, will_renew: false, renews_at: null } });
    const lead = within(dialog).getByRole('textbox', { name: named(strings['renew.leadField']) });
    await user.clear(lead);
    await user.type(lead, '40');
    await user.tab();
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await within(dialog).findByText(strings['renew.movedElsewhere'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(bodies).toEqual([{ auto_renew: true, renew_lead_days: 40, expected_auto_renew: true }]);
  });
});

describe('the owner change list uses the same owner words as checkout', () => {
  it('the new-owner choices name the organisation and the masked email, never a {{placeholder}}', async () => {
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Client', false, { organization: 'Acme Example Ltd' })] }))];
    await renderPage(page, { path: '/domains/ada.dev?owner=change', rules });
    const user = userEvent.setup();
    const pick = await screen.findByRole('button', { name: new RegExp(strings['owner.newOwnerLabel']) }, { timeout: 20000 });
    await user.click(pick);
    const option = await screen.findByRole('option', { name: /^Client/ });
    expect(option.textContent).toContain('Acme Example Ltd');
    expect(option.textContent).toContain('c1**@example.com');
    expect(document.body.textContent).not.toContain('{{');
  });
});

describe('a +1 phone has 10 digits; "N/A" is no postal code', () => {
  it('+1 with 9 digits is refused on the field; "N/A" is missing where a postcode is required, fine in Hong Kong', () => {
    const f = { ...EMPTY_CONTACT, label: 'x', firstName: 'Ada', lastName: 'Example', email: 'a@example.com', phone: '+1.416555012', address1: '1 Main', city: 'Toronto', postalCode: 'M5X', country: 'CA' };
    expect(contactLimits(f).phone).toEqual({ key: 'contact.problem.phoneNanp' });
    expect(contactLimits({ ...f, phone: '+1.4165550123' }).phone).toBeUndefined();
    const gb = { ...f, phone: '+44.2071234567', country: 'GB', postalCode: 'N/A' };
    expect(withoutOptionalPostcode(contactProblems(gb), gb).postalCode).toBe('contact.problem.required');
    const hk = { ...f, phone: '+852.21234567', country: 'HK', postalCode: 'n/a' };
    expect(withoutOptionalPostcode(contactProblems(hk), hk).postalCode).toBeUndefined();
  });
});

describe('past its grace days nothing renews it', () => {
  it('expired 40 days ago on a 30-day grace: closed, no Support renewal either; 5 days ago: online', () => {
    const now = Date.parse('2026-12-10T00:00:00Z');
    const tld = { minYears: 1, graceDays: 30 };
    expect(graceNeedsSupport({ status: 'expired', expiresAt: iso(now - 40 * DAY) }, tld, now)).toBe(false);
    expect(renewalWindowClosed({ status: 'expired', expiresAt: iso(now - 40 * DAY), renewal: null }, tld, now)).toBe(true);
    expect(graceNeedsSupport({ status: 'expired', expiresAt: iso(now - 5 * DAY) }, tld, now)).toBe(false);
    expect(renewalWindowClosed({ status: 'expired', expiresAt: iso(now - 5 * DAY), renewal: null }, tld, now)).toBe(false);
  });
});

describe('while a first-year discount runs, only the shortest term', () => {
  it('a discounted name: the term is fixed to its shortest', async () => {
    const discount = { register_cents: 499, list_register_cents: 1899, ends_at: iso(Date.now() + 20 * DAY) };
    const rules = [reply(routes.check, () => ok({ items: [{ name: 'ada-studio.com', status: 'available', price: { register_cents: 499, renew_cents: 1899, currency: 'USD', first_year_discount: discount }, modes: ['own_name'] }] }))];
    const { dialog } = await openCheckout(rules);
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    expect(isOff(within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }))).toBe(true);
  });
});

describe('the API says "within the hour" only when the wallet covers it', () => {
  it('due by the new lead, renews_within_hour false, wallet short: the add-funds note', async () => {
    const short = ada({ expires_at: iso(Date.now() + 30 * DAY), renewal: { auto_renew: true, renew_lead_days: 20, renews_at: iso(Date.now() + 10 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_nothing', years: 1 } });
    const rules = [reply(routes.domain, () => ok(short)), reply(routes.autoRenew, () => ok({ domain: short, renews_within_hour: false }))];
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const lead = within(dialog).getByRole('textbox', { name: named(strings['renew.leadField']) });
    await user.clear(lead);
    await user.type(lead, '40');
    await user.tab();
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(say('renew.dueShort', { name: 'ada.dev' }), undefined, { timeout: 10000 })).toBeTruthy();
  });
});

describe('the order says the registry refused only when it did', () => {
  it('failure refused: the registry did not accept the registration (the name is not blamed); failure not_sent: the neutral words', async () => {
    const failed = (failure: string) => order({ status: 'failed', completed_at: null, refund: { status: 'completed', amount_cents: 1899 }, failure });
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0x700)}`, rules: [reply(routes.order, () => ok(failed('refused')))] });
    expect(await screen.findByText(say('order.band.registryRefused', { price: '$18.99' }), undefined, { timeout: 20000 })).toBeTruthy();
    // The order does not say whether the name or the owner's details were refused: the words blame neither.
    expect(screen.queryByText(/this name/)).toBeNull();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0x700)}`, rules: [reply(routes.order, () => ok(failed('not_sent')))] });
    expect(await screen.findByText(say('order.band.refused', { price: '$18.99' }), undefined, { timeout: 20000 })).toBeTruthy();
  });
});

describe('a refund that paid off credit owed says how much went back to the wallet', () => {
  it('refund 18.99 with 5.00 to the debt: 13.99 back, and the 5.00 named', async () => {
    const o = order({ status: 'failed', completed_at: null, refund: { status: 'completed', amount_cents: 1899 }, refund_debt_paid_cents: 500, failure: 'not_sent' });
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0x700)}`, rules: [reply(routes.order, () => ok(o))] });
    expect(await screen.findByText((text) => text.startsWith(say('order.band.refused', { price: '$13.99' })) && text.includes(say('order.band.debtPaid', { debt: '$5.00' })), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(say('order.refund.backWithDebt', { price: '$13.99', debt: '$5.00' }))).toBeTruthy();
  });
});

describe('a saved owner goes with the version the buyer saw', () => {
  it('the body sends contact_updated_at; the API refusing a changed contact asks for the owner and the agreement again', async () => {
    const s = seq(routes.register, refused(400, 'DOMAIN_CONTACT_INVALID', { field: 'contact_updated_at' }));
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Personal', true, { updated_at: '2026-12-09T10:00:00.000Z' })] })), s.rule];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, 'Buy ada-studio.com for $18.99'));
    await waitFor(() => expect(s.bodies).toHaveLength(1));
    expect(s.bodies[0]).toMatchObject({ contact_id: hex('c7', 1), contact_updated_at: '2026-12-09T10:00:00.000Z' });
    expect(await within(dialog).findByText(named(strings['buy.ownerChanged']))).toBeTruthy();
    expect((within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement).checked).toBe(false);
  });
});

describe('Replace goes with the records it was given on', () => {
  it('the point sends records_etag; a 412 (records moved) deletes nothing, unticks Replace and says so', async () => {
    const bodies: Record<string, unknown>[] = [];
    const point = { computer_id: ATLAS, host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: null };
    const rules = [
      reply(routes.domain, () => ok(ada({ point }))),
      reply(routes.records, () => ok({ items: [rawRec(20, 'A', 'www', '192.0.2.44')], zone_version: 3, etag: 'zone:v3' })),
      reply(routes.point, (req: FixtureRequest) => { bodies.push(req.body as Record<string, unknown>); return refused(412, 'PRECONDITION_FAILED', { zone_version: 4, etag: 'zone:v4' }); }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    const radio = () => screen.getByRole('radio', { name: named(say('point.replaceChoice_one')) }) as HTMLInputElement;
    await user.click(await screen.findByRole('radio', { name: named(say('point.replaceChoice_one')) }, { timeout: 20000 }));
    await waitFor(() => expect(radio().checked).toBe(true));
    await user.type(screen.getByRole('textbox', { name: strings['point.port'] }), '{Control>}a{/Control}8080');
    await user.tab();
    const save = () => screen.getAllByRole('button', { name: new RegExp(`^(${strings['point.go']}|${strings['point.goAgain']})$`) }).at(-1)!;
    await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 10000 });
    await user.click(save());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ replace_record_ids: [hex('d5', 20)], records_etag: 'zone:v3' });
    expect(await screen.findByText(named(strings['point.recordsMoved']))).toBeTruthy();
    await waitFor(() => expect(radio().checked).toBe(false));
  });
});

describe('Add funds from checkout leaves the way back for the payment-return band', () => {
  it('a short wallet in checkout: Add funds pressed, core keeps a domain resume record for this account, with the choices in its path', async () => {
    const { dialog } = await openCheckout([reply(routes.quote, () => ok(quote({ wallet_coverage: 'covers_nothing' })))]);
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    // Only shown: no record (a checkout only looked at never takes over a later top-up's way back).
    expect(commerce.readBuyResume()).toBeNull();
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('link', { name: strings['buy.addFunds'] }));
    await waitFor(() => expect(commerce.readBuyResume()).toMatchObject({ domain: expect.stringMatching(/^\/domains\/new\?quote=ada-studio\.com&co=1-1-/), title: 'ada-studio.com' }));
  });
});

describe('REGISTRANT_CHANGE_UNAVAILABLE with reason transfer_lock_opt_out (the registry keeps the 60-day lock)', () => {
  const open = async (first: FixtureAnswer, bodies: Record<string, unknown>[]) => {
    let n = 0;
    const rules = [reply(routes.registrantSet, (req: FixtureRequest) => {
      bodies.push(req.body as Record<string, unknown>);
      n += 1;
      return n === 1 ? first : ok({ registrant: { country: 'CA' }, change_status: 'confirming' });
    })];
    await renderPage(page, { state: 'ownerChange', path: '/domains/ada.dev?owner=change', rules });
    const dialog = await screen.findByRole('dialog', { name: say('owner.changeTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: named(strings['owner.optOut']) }));
    // Once the owner's read is in: it names the agreement.
    const box = within(dialog).getByRole('checkbox', { name: named(strings['owner.agree']) });
    await waitFor(() => expect(box).toBeEnabled(), { timeout: 20000 });
    await user.click(box);
    await user.type(within(dialog).getByLabelText(named(strings['code.password'])), 'correct horse');
    await user.click(lastButton(dialog, strings['owner.change']));
    return { dialog, user };
  };

  it('says the lock stays, turns the opt-out off, and the change goes through when sent again without it', async () => {
    const bodies: Record<string, unknown>[] = [];
    const { dialog, user } = await open(refused(409, 'REGISTRANT_CHANGE_UNAVAILABLE', { reason: 'transfer_lock_opt_out' }), bodies);
    expect(await within(dialog).findByText(strings['owner.lockKept'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(within(dialog).queryByText(strings['owner.notYet'])).toBeNull();
    const optOut = within(dialog).getByRole('radio', { name: named(strings['owner.optOut']) }) as HTMLInputElement;
    expect(optOut.checked).toBe(false);
    expect(optOut.disabled).toBe(true);
    expect(bodies[0]?.opt_out_transfer_lock).toBe(true);
    await user.type(within(dialog).getByLabelText(named(strings['code.password'])), 'correct horse');
    await user.click(lastButton(dialog, strings['owner.change']));
    expect(await screen.findByText(strings['owner.confirming'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(bodies).toHaveLength(2);
    expect(bodies[1]?.opt_out_transfer_lock).not.toBe(true);
  });

  it('any other reason (or none) still says a change of owner is not available yet', async () => {
    const bodies: Record<string, unknown>[] = [];
    const { dialog } = await open(refused(409, 'REGISTRANT_CHANGE_UNAVAILABLE', { reason: 'something_else' }), bodies);
    expect(await within(dialog).findByText(strings['owner.notYet'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(within(dialog).queryByText(strings['owner.lockKept'])).toBeNull();
  });
});
