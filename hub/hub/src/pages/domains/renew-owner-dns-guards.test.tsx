// Vitest: the renewal, owner, nameserver and record guards: "within the hour" only when the API says so, the settings
// drawer keeps what it opened with and stays off after a change made elsewhere and under a pause, a renewal sent again
// that is not placed now, a price whose read again failed, renewal bounds of an ending the catalogue no longer lists and
// of an account whose longest order is shorter, held contact and address edits proved by what the API stores, a refused
// nameserver move that left the lock off, the address banner after a later change, and the DNS and contact rules the
// API holds.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { contactLimits } from './contactChecks';
import { invalidate, table } from './data';
import { resetFixtureServer } from './fixtures';
import {
  EMPTY_CONTACT, addressChanges, addressFields, contactChanges, parseContacts, parseRecordLines, parseRegistrant, recordProblem, renewYears, renewalTerms, type ContactFields,
} from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const refused = (status: number, code: string, data?: unknown): FixtureAnswer => ({ status, body: { statusCode: status, error: code, message: code, ...(data !== undefined ? { data } : {}) } });
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const iso = (ms: number) => new Date(ms).toISOString();
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const named = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const lastButton = (scope: HTMLElement, name: string | RegExp) => within(scope).getAllByRole('button', { name }).at(-1)!;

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
function seq(route: Parameters<typeof reply>[0], ...turns: FixtureAnswer[]) {
  const bodies: Record<string, unknown>[] = [];
  const rule = reply(route, (req: FixtureRequest) => {
    bodies.push(req.body as Record<string, unknown>);
    return turns[Math.min(bodies.length - 1, turns.length - 1)]!;
  });
  return { bodies, rule };
}
const SETTINGS = say('renew.settingsTitle', { name: 'ada.dev' });
const RENEW = say('renew.title', { name: 'ada.dev' });
const setLead = async (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, days: string) => {
  const lead = within(dialog).getByRole('textbox', { name: named(strings['renew.leadField']) });
  await user.clear(lead);
  await user.type(lead, days);
  await user.tab();
};

describe('"within the hour" only when the API says so', () => {
  it('a lead that makes it due, the API says not within the hour, the wallet covers it: no "within the hour" and no add-funds note', async () => {
    const due = ada({ expires_at: iso(Date.now() + 30 * DAY), renewal: { auto_renew: true, renew_lead_days: 20, renews_at: iso(Date.now() + 10 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1 } });
    const rules = [reply(routes.domain, () => ok(due)), reply(routes.autoRenew, () => ok({ domain: due, renews_within_hour: false }))];
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings', rules });
    const dialog = await screen.findByRole('dialog', { name: SETTINGS }, { timeout: 20000 });
    const user = userEvent.setup();
    await setLead(user, dialog, '40');
    await user.click(lastButton(dialog, strings['renew.save']));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: SETTINGS })).toBeNull(), { timeout: 10000 });
    await new Promise((res) => setTimeout(res, 200));
    expect(screen.queryByText(say('renew.withinHour', { name: 'ada.dev' }))).toBeNull();
    expect(screen.queryByText(say('renew.dueShort', { name: 'ada.dev' }))).toBeNull();
  });
});

describe('the renewal settings keep what they opened with', () => {
  it('auto-renew turned off elsewhere and read while the drawer is open: a save of the lead never turns it back on', async () => {
    let dom = ada();
    let reads = 0;
    // The API compares the setting the save names with the one it has, and changes nothing when they differ.
    const s = seq(routes.autoRenew, refused(409, 'DOMAIN_AUTO_RENEW_CHANGED'));
    const domain = reply(routes.domain, () => {
      reads += 1;
      return ok(dom);
    });
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings', rules: [domain, s.rule] });
    const dialog = await screen.findByRole('dialog', { name: SETTINGS }, { timeout: 20000 });
    const user = userEvent.setup();
    await setLead(user, dialog, '40');
    // Another session turned auto-renew off; this tab reads the domain again while the drawer is open.
    dom = ada({ renewal: { ...(ada().renewal as object), auto_renew: false, will_renew: false, renews_at: null } });
    const before = reads;
    await act(async () => {
      await invalidate(['domain']);
    });
    await waitFor(() => expect(reads).toBeGreaterThan(before));
    await waitFor(() => expect(screen.getAllByText(strings['renew.auto']).length).toBeGreaterThan(0));
    await new Promise((res) => setTimeout(res, 200));
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await within(dialog).findByText(strings['renew.movedElsewhere'], undefined, { timeout: 10000 })).toBeTruthy();
    // The save names what the drawer opened with, not what was read since: that is what the API refuses it by.
    expect(s.bodies).toEqual([{ auto_renew: true, renew_lead_days: 40, expected_auto_renew: true }]);
  });

  it('after "changed somewhere else", Save stays off: a second press sends nothing', async () => {
    let dom = ada();
    const s = seq(routes.autoRenew, refused(409, 'DOMAIN_AUTO_RENEW_CHANGED'));
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings', rules: [reply(routes.domain, () => ok(dom)), s.rule] });
    const dialog = await screen.findByRole('dialog', { name: SETTINGS }, { timeout: 20000 });
    const user = userEvent.setup();
    dom = ada({ renewal: { ...(ada().renewal as object), auto_renew: false, will_renew: false, renews_at: null } });
    await setLead(user, dialog, '40');
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await within(dialog).findByText(strings['renew.movedElsewhere'], undefined, { timeout: 10000 })).toBeTruthy();
    await waitFor(() => expect(isOff(lastButton(dialog, strings['renew.save']))).toBe(true));
    await user.click(lastButton(dialog, strings['renew.save']));
    await new Promise((res) => setTimeout(res, 200));
    expect(s.bodies).toHaveLength(1);
  });

  it('paused (abuse hold) with auto-renew on: Save is off as "not while it\'s paused" and the lead can\'t be changed; turning it off can', async () => {
    const paused = ada({ holds: [{ kind: 'abuse', since: iso(Date.now() - DAY) }], renewal: { ...(ada().renewal as object), will_renew: false, renews_at: null } });
    await renderPage(page, { path: '/domains/ada.dev?renewal=settings', rules: [reply(routes.domain, () => ok(paused))] });
    const dialog = await screen.findByRole('dialog', { name: SETTINGS }, { timeout: 20000 });
    expect(isOff(lastButton(dialog, strings['renew.save']))).toBe(true);
    expect(within(dialog).getAllByText(strings['renew.notWhilePaused']).length).toBeGreaterThan(0);
    expect((within(dialog).getByRole('textbox', { name: named(strings['renew.leadField']) }) as HTMLInputElement).disabled).toBe(true);
    await userEvent.setup().click(within(dialog).getByRole('switch', { name: named(strings['renew.auto']) }));
    await waitFor(() => expect(isOff(lastButton(dialog, strings['renew.save']))).toBe(false));
  });
});

describe('a held renewal sent again that is not placed now', () => {
  it('503 on the send again: the first try is not said to have charged nothing, and the held band stays', async () => {
    const s = seq(routes.renew, answers.pending5xx(502), refused(503, 'DOMAINS_TEMPORARILY_UNAVAILABLE'));
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [s.rule] });
    const dialog = await screen.findByRole('dialog', { name: RENEW }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    await within(dialog).findByText(say('held.renew', { name: 'ada.dev' }), undefined, { timeout: 10000 });
    await user.click(lastButton(dialog, strings['renew.again']));
    const title = say('renew.againTitle', { name: 'ada.dev' });
    const ask = await screen.findByRole('alertdialog', { name: title }).catch(() => screen.findByRole('dialog', { name: title }));
    await user.click(within(ask).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    expect(await within(dialog).findByText(named(strings['refusal.heldNotNow']), undefined, { timeout: 10000 })).toBeTruthy();
    expect(within(dialog).queryByText(named(strings['refusal.moneyNotNow']))).toBeNull();
    expect(within(dialog).getByText(say('held.renew', { name: 'ada.dev' }))).toBeTruthy();
  });
});

describe('a renewal price whose read again failed is not sent', () => {
  it('CHARGE_EXCEEDS_MAX, then the quote read again fails: Renew is off', async () => {
    let quotes = 0;
    const s = seq(routes.renew, refused(409, 'CHARGE_EXCEEDS_MAX'));
    const rules = [
      reply(routes.quote, (req: FixtureRequest) => {
        quotes += 1;
        return quotes === 1
          ? ok({ name: 'ada.dev', action: 'renew', years: Number(req.query.years ?? 1), total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD', new_expires_at: iso(Date.now() + 430 * DAY), grace: false, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term' })
          : answers.pending5xx(500);
      }),
      s.rule,
    ];
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: rules as never });
    const dialog = await screen.findByRole('dialog', { name: RENEW }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    await waitFor(() => expect(quotes).toBeGreaterThan(1));
    expect(await within(dialog).findByText(strings['quote.failed'], undefined, { timeout: 10000 })).toBeTruthy();
    // No price is known, so the button names none.
    await waitFor(() => expect(isOff(lastButton(dialog, strings['renew.ctaNoPrice']))).toBe(true));
    expect(within(dialog).queryByRole('button', { name: 'Renew for $16.99' })).toBeNull();
  });

  /** Renew now of ada.dev with a price; `wallet.answer` (when set) answers the next price reads instead. */
  const renewing = async (coverage: 'covers_term' | 'covers_nothing') => {
    const wallet: { coverage: typeof coverage; answer: FixtureAnswer | null; reads: number } = { coverage, answer: null, reads: 0 };
    const s = seq(routes.renew, refused(402, 'INSUFFICIENT_BALANCE'));
    const quote = reply(routes.quote, (req: FixtureRequest) => {
      wallet.reads += 1;
      return wallet.answer ?? ok({ name: 'ada.dev', action: 'renew', years: Number(req.query.years ?? 1), total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD', new_expires_at: iso(Date.now() + 430 * DAY), grace: false, https_only: true, first_year_discount: null, wallet_coverage: wallet.coverage });
    });
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [quote, s.rule] as never });
    const dialog = await screen.findByRole('dialog', { name: RENEW }, { timeout: 20000 });
    await within(dialog).findByText(strings['renew.dueNow'], undefined, { timeout: 20000 });
    return { wallet, s, dialog, user: userEvent.setup() };
  };
  const funds = (dialog: HTMLElement) => within(dialog).queryByRole('link', { name: strings['buy.addFunds'] });

  it('Check again that fails: the wallet row stays, the focus stays on its button (now the one Try again), and it goes on from there', async () => {
    const { wallet, s, dialog, user } = await renewing('covers_nothing');
    const check = within(dialog).getByRole('button', { name: strings['buy.checkBalance'] });
    wallet.answer = answers.pending5xx(503);
    await user.click(check);
    await waitFor(() => expect(check.textContent).toBe(strings.tryAgain));
    expect(check.isConnected).toBe(true);
    expect(document.activeElement).toBe(check);
    expect(within(dialog).getAllByRole('button', { name: strings.tryAgain })).toHaveLength(1);
    expect(within(dialog).getByText(strings['quote.failed'])).toBeTruthy();
    expect(funds(dialog)).toBeTruthy();
    expect(isOff(lastButton(dialog, strings['renew.ctaNoPrice']))).toBe(true);
    // Read, and the wallet covers it: the row goes and Renew is on.
    wallet.answer = null;
    wallet.coverage = 'covers_term';
    await user.click(check);
    await waitFor(() => expect(isOff(lastButton(dialog, 'Renew for $16.99'))).toBe(false));
    expect(funds(dialog)).toBeNull();
    expect(within(dialog).queryByText(strings['quote.failed'])).toBeNull();
    expect(s.bodies).toEqual([]);
    // The pressed button went with the row: the heading that was over it has the focus.
    expect(check.isConnected).toBe(false);
    expect(document.activeElement).toBe(within(dialog).getByRole('heading', { name: strings['quote.facts'] }));
  }, 60_000);

  it('Check again refused for this domain: the row and the focus stay, with no top-up offered', async () => {
    const { wallet, dialog, user } = await renewing('covers_nothing');
    const check = within(dialog).getByRole('button', { name: strings['buy.checkBalance'] });
    wallet.answer = refused(409, 'DOMAIN_TLD_NOT_SUPPORTED');
    await user.click(check);
    expect(await within(dialog).findByText(strings['refusal.DOMAIN_TLD_NOT_SUPPORTED'])).toBeTruthy();
    expect(funds(dialog)).toBeNull();
    expect(document.activeElement).toBe(check);
  }, 60_000);

  it('Renew while the price is read again: off, and a press sends nothing', async () => {
    const { wallet, s, dialog, user } = await renewing('covers_term');
    const renew = () => lastButton(dialog, 'Renew for $16.99');
    await waitFor(() => expect(isOff(renew())).toBe(false));
    const at = wallet.reads;
    wallet.answer = answers.slow({ statusCode: 200, message: 'OK', data: {} }, 600_000);
    act(() => { void invalidate(['quote']); });
    await waitFor(() => expect(wallet.reads).toBe(at + 1));
    await waitFor(() => expect(isOff(renew())).toBe(true));
    expect(within(dialog).getAllByText(strings['buy.off.price']).length).toBeGreaterThan(0);
    await user.click(renew());
    await new Promise((r) => { setTimeout(r, 300); });
    expect(s.bodies).toEqual([]);
  }, 60_000);
});

describe('renewal bounds of an ending the catalogue no longer lists', () => {
  const legacy = (o: Record<string, unknown>) => ada({ id: hex('d0', 0x11), name: 'lumen-labs.legacy', tld: 'legacy', status: 'expired', expires_at: iso(Date.now() - 5 * DAY), ...o });
  it('expired, no grace renewal sold (no price on the domain): support, not Renew now; with a price: Renew now', async () => {
    const unsold = legacy({ renewal: { auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: false, wallet_coverage: null, years: null } });
    await renderPage(page, { path: '/domains/lumen-labs.legacy', rules: [reply(routes.domain, () => ok(unsold))] });
    expect(await screen.findByText(say('renew.graceSupport', { name: 'lumen-labs.legacy' }), undefined, { timeout: 15000 })).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: strings['renew.expiredAction'] })).toEqual([]);
    cleanup();
    resetFixtureServer();
    const sold = legacy({ renewal: { auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: 2999, will_renew: false, wallet_coverage: 'covers_term', years: 1 } });
    await renderPage(page, { path: '/domains/lumen-labs.legacy', rules: [reply(routes.domain, () => ok(sold))] });
    expect((await screen.findAllByRole('button', { name: strings['renew.expiredAction'] }, { timeout: 15000 })).length).toBeGreaterThan(0);
  }, 45000);

  it('active: one renewal adds at least the years the domain\'s own price is for', () => {
    const now = Date.parse('2026-12-10T00:00:00Z');
    const d = { status: 'active' as const, expiresAt: iso(now + 100 * DAY), renewal: { autoRenew: true, leadDays: 35, renewsAt: null, chargeCents: 15000, years: 2, willRenew: true, coverage: null } };
    expect(renewYears(d.expiresAt, renewalTerms(d, undefined, now), false, now)).toMatchObject({ min: 2 });
  });
});

describe('an account whose longest order is shorter than the ending\'s shortest renewal', () => {
  it('renewYears says why nothing fits (support renews it), not "close to 10 years"', () => {
    const now = Date.parse('2026-12-10T00:00:00Z');
    expect(renewYears(iso(now + 100 * DAY), { minYears: 2, maxYears: 10 }, false, now, 1)).toEqual({ min: 2, max: 0, why: 'accountCap' });
    expect(renewYears(iso(now + 100 * DAY), { minYears: 2, maxYears: 10 }, false, now, 3)).toMatchObject({ min: 2, max: 3 });
  });
  it('Renew now on a 2-year ending for an account capped at 1 year: says support renews it, never "close to 10 years"', async () => {
    const ai = ada({ id: hex('d0', 0x12), name: 'lumen-labs.ai', tld: 'ai', renewal: { auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: 13998, will_renew: false, wallet_coverage: 'covers_term', years: 2 } });
    const capped = reply(routes.limits, () => ok({
      registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 1, max: 20 }, years_per_order: { max: 1 },
      dns_writes_enabled: true, point_enabled: true, purchase_enabled: true, apex_redirect_enabled: false,
    }));
    await renderPage(page, { path: '/domains/lumen-labs.ai?renewal=now', rules: [reply(routes.domain, () => ok(ai)), capped] });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'lumen-labs.ai' }) }, { timeout: 20000 });
    expect(await within(dialog).findByText(say('renew.accountCap', { name: 'lumen-labs.ai' }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(within(dialog).getAllByText(strings['renew.off.graceSupport']).length).toBeGreaterThan(0);
    expect(within(dialog).queryByText(say('renew.tooLong', { name: 'lumen-labs.ai' }))).toBeNull();
  });
});

describe('a held contact or address edit is proved by what the API stores', () => {
  const start: ContactFields = { ...EMPTY_CONTACT, label: 'Personal', firstName: 'Ada', lastName: 'Obrien', email: 'ada@example.com', phone: '+1.4165550123', address1: '1 Example Road', city: 'Toronto', postalCode: 'M5X 1A9', country: 'CA' };
  const row = (o: Record<string, unknown>) => ({
    id: hex('c7', 1), label: 'Personal', is_default: true, first_name: 'Ada', last_name: 'Obrien', organization: null, email: 'ada@example.com', phone: '+1.4165550123',
    address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-08T12:00:00.000Z', updated_at: '2026-12-09T12:00:00.000Z', ...o,
  });
  it('"O’Brien" typed (a phone\'s apostrophe) is sent and remembered as "O\'Brien", which the read shows', () => {
    const changes = contactChanges(start, { ...start, lastName: 'O’Brien' });
    expect(changes).toEqual({ last_name: 'O\'Brien' });
    const id = table.changes.contactSet.identity({ id: hex('c7', 1), changes });
    expect(table.changes.contactSet.proves(id, [[parseContacts({ items: [row({ last_name: 'O\'Brien' })] })]])).toBe('applied');
  });
  it('an address with typographic marks, a decomposed accent and "N/A" as the postcode: proved by the read the API stores', () => {
    const reg = { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', phone: '+852.21234567', address1: '1 Example Road', address2: null, city: 'Hong Kong', state: null, postal_code: 'M5X 1A9', country: 'HK' };
    const from = addressFields(parseRegistrant(reg));
    const changes = addressChanges(from, { ...from, address1: 'Rue de l’Église 7–A', postalCode: 'N/A' });
    expect(changes).toEqual({ address1: 'Rue de l\'Église 7-A', postal_code: null });
    const id = table.changes.registrantSet.identity({ domain: 'ada.dev', kind: 'address', changes });
    const read = parseRegistrant({ ...reg, address1: 'Rue de l\'Église 7-A', postal_code: null });
    expect(table.changes.registrantSet.proves(id, [[{ domain: 'ada.dev', registrant: read }]])).toBe('applied');
  });
});

describe('a refused nameserver move that left the lock off says so', () => {
  it('400 DOMAIN_NAME_INVALID on a locked domain, read again with the lock off: the section says the lock is off', async () => {
    let lock = true;
    const custom = () => ada({ transfer_lock: lock, nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] } });
    const rules = [
      reply(routes.domain, () => ok(custom())),
      reply(routes.nameservers, () => {
        lock = false;
        return refused(400, 'DOMAIN_NAME_INVALID', { field: 'hosts', transfer_lock_restored: false });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1', rules: rules as never });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const hosts = within(dialog).getByRole('textbox', { name: named(strings['ns.hostsLabel']) });
    await user.clear(hosts);
    await user.type(hosts, 'ns1.bad.example{enter}ns2.bad.example');
    await user.click(lastButton(dialog, strings['renew.save']));
    // The answer's own news: nothing changed, the lock is off for now (never only the host sentence).
    expect(await within(dialog).findByText(named(strings['ns.refused.hostsLockOff']), undefined, { timeout: 10000 })).toBeTruthy();
    expect(within(dialog).queryByText(named(strings['ns.refused.hosts']))).toBeNull();
    await user.keyboard('{Escape}');
    expect(await screen.findByText(strings['ns.refusedLockOff'], undefined, { timeout: 10000 })).toBeTruthy();
  });

  it('the API says the lock was not put back on a domain whose lock read was unknown: read again, Transfer lock no longer On', async () => {
    let lock: boolean | null = null;
    let reads = 0;
    const custom = () => ada({ transfer_lock: lock, nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] } });
    const rules = [
      reply(routes.domain, () => {
        reads += 1;
        return ok(custom());
      }),
      reply(routes.nameservers, () => {
        lock = false;
        return refused(400, 'DOMAIN_NAME_INVALID', { field: 'hosts', transfer_lock_restored: false });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1', rules: rules as never });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const hosts = within(dialog).getByRole('textbox', { name: named(strings['ns.hostsLabel']) });
    await user.clear(hosts);
    await user.type(hosts, 'ns1.bad.example{enter}ns2.bad.example');
    const before = reads;
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await within(dialog).findByText(named(strings['ns.refused.hostsLockOff']), undefined, { timeout: 10000 })).toBeTruthy();
    await waitFor(() => expect(reads).toBeGreaterThan(before), { timeout: 10000 });
    await user.keyboard('{Escape}');
    expect(await screen.findByText(strings['ns.refusedLockOff'], undefined, { timeout: 10000 })).toBeTruthy();
  });
});

describe('the address banner follows the last change', () => {
  it('a first change answered "confirming", a second one applied at once: the confirming banner is gone', async () => {
    const s = seq(routes.registrantSet,
      ok({ registrant: { country: 'CA' }, change_status: 'confirming' }),
      ok({ registrant: { country: 'CA' }, change_status: 'applied' }));
    const r = await renderPage(page, { path: '/domains/ada.dev?owner=address', rules: [s.rule] });
    const user = userEvent.setup();
    const change = async (city: string) => {
      const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
      const field = await within(dialog).findByRole('textbox', { name: named(strings['contact.f.city']) }, { timeout: 20000 });
      await user.clear(field);
      await user.type(field, city);
      await user.click(lastButton(dialog, strings['renew.save']));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) })).toBeNull(), { timeout: 10000 });
    };
    await change('Ottawa');
    expect(await screen.findByText(strings['owner.addressConfirming'], undefined, { timeout: 10000 })).toBeTruthy();
    await r.router.navigate({ href: '/domains/ada.dev?owner=address' } as never);
    await change('Montreal');
    await waitFor(() => expect(screen.queryByText(strings['owner.addressConfirming'])).toBeNull());
  });
});

describe('the address banner ends when a read shows the change', () => {
  const ADDRESS = say('owner.addressTitle', { name: 'ada.dev' });
  const onRecord = { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', phone: '+1.4165550123', address1: '100 King Street West', address2: null, city: 'Toronto', state: 'ON', postal_code: 'M5X 1A9', country: 'CA' };
  const changeCity = async (user: ReturnType<typeof userEvent.setup>, city: string) => {
    const dialog = await screen.findByRole('dialog', { name: ADDRESS }, { timeout: 20000 });
    const field = await within(dialog).findByRole('textbox', { name: named(strings['contact.f.city']) }, { timeout: 20000 });
    await user.clear(field);
    await user.type(field, city);
    await user.click(lastButton(dialog, strings['renew.save']));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: ADDRESS })).toBeNull(), { timeout: 10000 });
  };

  it('"confirming", then the owner read shows the new address: the banner is gone', async () => {
    let reg = { ...onRecord };
    const rules = [
      reply(routes.registrant, () => ok(reg)),
      reply(routes.registrantSet, () => ok({ registrant: { country: 'CA' }, change_status: 'confirming' })),
    ];
    await renderPage(page, { path: '/domains/ada.dev?owner=address', rules: rules as never });
    await changeCity(userEvent.setup(), 'Ottawa');
    expect(await screen.findByText(strings['owner.addressConfirming'], undefined, { timeout: 10000 })).toBeTruthy();
    reg = { ...onRecord, city: 'Ottawa' };
    await act(async () => {
      await invalidate(['registrant']);
    });
    await waitFor(() => expect(screen.queryByText(strings['owner.addressConfirming'])).toBeNull(), { timeout: 10000 });
  });

  it('"confirming", then a later change held and proved by Check again: the banner is gone', async () => {
    let reg = { ...onRecord };
    let sets = 0;
    const rules = [
      reply(routes.registrant, () => ok(reg)),
      reply(routes.registrantSet, () => {
        sets += 1;
        return sets === 1 ? ok({ registrant: { country: 'CA' }, change_status: 'confirming' }) : answers.pending5xx(502);
      }),
    ];
    const r = await renderPage(page, { path: '/domains/ada.dev?owner=address', rules: rules as never });
    const user = userEvent.setup();
    await changeCity(user, 'Ottawa');
    expect(await screen.findByText(strings['owner.addressConfirming'], undefined, { timeout: 10000 })).toBeTruthy();
    await r.router.navigate({ href: '/domains/ada.dev?owner=address' } as never);
    await changeCity(user, 'Montreal');
    expect(await screen.findByText(say('held.owner', { name: 'ada.dev' }), undefined, { timeout: 10000 })).toBeTruthy();
    // The automatic read after the lost answer still showed the old address; now the record shows the change.
    await new Promise((res) => setTimeout(res, 300));
    expect(screen.getByText(strings['owner.addressConfirming'])).toBeTruthy();
    reg = { ...onRecord, city: 'Montreal' };
    await user.click(screen.getAllByRole('button', { name: /Check again/ })[0]!);
    await waitFor(() => expect(screen.queryByText(strings['owner.addressConfirming'])).toBeNull(), { timeout: 10000 });
  });

  it('"confirming", then a later change whose answer was lost and which the read at once proves: the banner is gone', async () => {
    let reg = { ...onRecord };
    let sets = 0;
    const rules = [
      reply(routes.registrant, () => ok(reg)),
      reply(routes.registrantSet, () => {
        sets += 1;
        if (sets === 1) return ok({ registrant: { country: 'CA' }, change_status: 'confirming' });
        reg = { ...onRecord, city: 'Montreal' };
        return answers.pending5xx(502);
      }),
    ];
    const r = await renderPage(page, { path: '/domains/ada.dev?owner=address', rules: rules as never });
    const user = userEvent.setup();
    await changeCity(user, 'Ottawa');
    expect(await screen.findByText(strings['owner.addressConfirming'], undefined, { timeout: 10000 })).toBeTruthy();
    await r.router.navigate({ href: '/domains/ada.dev?owner=address' } as never);
    await changeCity(user, 'Montreal');
    await waitFor(() => expect(screen.queryByText(strings['owner.addressConfirming'])).toBeNull(), { timeout: 10000 });
  });
});

describe('DNS values the API refuses are named before the save', () => {
  it('TXT: longer than 255, a quote or a bracket inside; A and AAAA: unspecified, loopback, multicast', () => {
    expect(recordProblem({ type: 'TXT', name: '@', value: 'x'.repeat(256) })?.key).toBe('dns.problem.txtLong');
    expect(recordProblem({ type: 'TXT', name: '@', value: 'it\'s verified' })?.key).toBe('dns.problem.txtMarks');
    expect(recordProblem({ type: 'TXT', name: '@', value: 'v=spf1 include:(x) -all' })?.key).toBe('dns.problem.txtMarks');
    expect(recordProblem({ type: 'A', name: '@', value: '127.0.0.1' })?.key).toBe('dns.problem.ipPublic');
    expect(recordProblem({ type: 'A', name: '@', value: '0.0.0.0' })?.key).toBe('dns.problem.ipPublic');
    expect(recordProblem({ type: 'A', name: '@', value: '224.0.0.1' })?.key).toBe('dns.problem.ipPublic');
    expect(recordProblem({ type: 'A', name: '@', value: '192.0.2.10' })).toBeNull();
    expect(recordProblem({ type: 'AAAA', name: '@', value: '::1' })?.key).toBe('dns.problem.ipPublic');
    expect(recordProblem({ type: 'AAAA', name: '@', value: '::' })?.key).toBe('dns.problem.ipPublic');
    expect(recordProblem({ type: 'AAAA', name: '@', value: 'ff02::1' })?.key).toBe('dns.problem.ipPublic');
    expect(recordProblem({ type: 'AAAA', name: '@', value: '::ffff:127.0.0.1' })?.key).toBe('dns.problem.ipPublic');
    expect(recordProblem({ type: 'AAAA', name: '@', value: '2001:db8::10' })).toBeNull();
    expect(recordProblem({ type: 'AAAA', name: '@', value: '::ffff:192.0.2.1' })).toBeNull();
  });
  it('a DKIM key pasted in quoted pieces that join past 255: one line problem', () => {
    const parsed = parseRecordLines(`k._domainkey TXT "${'a'.repeat(200)}" "${'b'.repeat(200)}"`);
    expect(parsed.problems).toEqual([{ line: 1, key: 'dns.problem.txtLong' }]);
  });
});

describe('a contact email is at most 254 characters', () => {
  it('255 is too long, 254 is fine', () => {
    const f = { ...EMPTY_CONTACT, label: 'x', firstName: 'Ada', lastName: 'Example', phone: '+1.4165550123', address1: '1 Main', city: 'Toronto', postalCode: 'M5X', country: 'CA' };
    const email = (n: number) => `${'a'.repeat(n - '@example.com'.length)}@example.com`;
    expect(contactLimits({ ...f, email: email(255) }).email).toEqual({ key: 'contact.problem.tooLong', vars: { max: 254 } });
    expect(contactLimits({ ...f, email: email(254) }).email).toBeUndefined();
  });
});
