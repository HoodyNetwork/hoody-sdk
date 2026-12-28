// Vitest: the Hub's write side. A registrar write's 503 may have changed something (held, read back), a lost
// nameserver relock is never dropped, a held money send whose own refusal comes back is settled, a held send can always be
// repeated and is found again, a moved expiry is renewed against, renewal terms fit the account, a held address change
// can be proved, a no-postcode owner can save, a domain in grace can be moved away, a missing order is not polled, an
// order's words fit its owner and kind, the transfer code's 503 says the wait, a contacts read that failed still lets
// the owner be typed, an address change being confirmed says so, a held send shows its own figures, a price refusal reads
// the quote once, the checkout says the later prices, a lost renewal is proved only by its own years, and an address
// edit sends only what was typed.
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { findDialog } from '@app/testing.either';
import { answers, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { GATE_ARM, withGateArm } from '@kit/agent/gateArm';
import { invalidate, table } from './data';
import { resetFixtureServer } from './fixtures';
import { parseDomain, renewYears } from './logic';
import page from './page';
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
const alert = (name: string) => findDialog({ name });
const AGREE = named(strings['buy.agree']);
const iso = (ms: number) => new Date(ms).toISOString();

/** ada.dev as the API answers it, with overrides. */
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
  id: hex('e1', 0x700), kind: 'register', name: 'ada-studio.com', domain_id: hex('d0', 0x700), years: 1, status: 'completed', outcome_pending: false, total_cents: 1899, refund: null,
  created_at: iso(Date.now()), completed_at: iso(Date.now()), ...o,
});
const openCheckout = async (rules: unknown[] = [], name = 'ada-studio.com', state?: string) => {
  const r = await renderPage(page, { path: `/domains/new?quote=${name}`, rules: rules as never, ...(state ? { state } : {}) });
  const dialog = await screen.findByRole('dialog', { name: `Buy ${name}` }, { timeout: 20000 });
  return { r, dialog };
};

describe('a registrar write whose outcome is unconfirmed may have changed something', () => {
  it('unlock answered 503 DOMAIN_CHANGE_UNCONFIRMED: held (Check again reads the domain), never "nothing was changed"', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=transfer', rules: [reply(routes.transferLock, () => refused(503, 'DOMAIN_CHANGE_UNCONFIRMED', { retry_after_seconds: 60 }, { 'retry-after': '60' }))] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['transfer.unlock'] }, { timeout: 20000 }));
    await user.click(within(await alert(say('transfer.unlockTitle', { name: 'ada.dev' }))).getByRole('button', { name: strings['transfer.unlock'] }));
    expect(await screen.findByText(say('held.lock', { name: 'ada.dev' }))).toBeTruthy();
    expect(screen.queryByText(named(strings['refusal.DOMAINS_TEMPORARILY_UNAVAILABLE']))).toBeNull();
  });

  it('unlock answered 503 DOMAINS_TEMPORARILY_UNAVAILABLE: a definite refusal, nothing held, said as "nothing was changed"', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=transfer', rules: [reply(routes.transferLock, () => refused(503, 'DOMAINS_TEMPORARILY_UNAVAILABLE', undefined, { 'retry-after': '60' }))] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['transfer.unlock'] }, { timeout: 20000 }));
    await user.click(within(await alert(say('transfer.unlockTitle', { name: 'ada.dev' }))).getByRole('button', { name: strings['transfer.unlock'] }));
    expect(await screen.findByText(named(strings['refusal.DOMAINS_TEMPORARILY_UNAVAILABLE']))).toBeTruthy();
    expect(screen.queryByText(say('held.lock', { name: 'ada.dev' }))).toBeNull();
  });

  it('a nameserver change answered 503 DOMAIN_CHANGE_UNCONFIRMED after it applied: the domain is read back and shows the new nameservers', async () => {
    let dom = ada();
    const rules = [
      reply(routes.domain, () => ok(dom)),
      reply(routes.nameservers, () => {
        dom = ada({ nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] }, transfer_lock: false });
        return refused(503, 'DOMAIN_CHANGE_UNCONFIRMED', { retry_after_seconds: 60, transfer_lock_restored: false });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1', rules });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: named(strings['ns.custom']) }));
    await user.type(within(dialog).getByRole('textbox', { name: named(strings['ns.hostsLabel']) }), 'ns1.example.net{enter}ns2.example.net');
    await user.click(lastButton(dialog, strings['renew.save']));
    await user.click(within(await alert(say('ns.awayTitle', { name: 'ada.dev' }))).getByRole('button', { name: strings['ns.awayGo'] }));
    expect((await screen.findAllByText('ns1.example.net', undefined, { timeout: 10000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(named(strings['refusal.DOMAINS_TEMPORARILY_UNAVAILABLE']))).toBeNull();
  });
});

describe('the nameserver refusals in the page\'s words', () => {
  const tryHosts = async (answer: FixtureAnswer) => {
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1', rules: [reply(routes.nameservers, () => answer)] });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: named(strings['ns.custom']) }));
    await user.type(within(dialog).getByRole('textbox', { name: named(strings['ns.hostsLabel']) }), 'ns1.example.net{enter}ns2.example.net');
    await user.click(lastButton(dialog, strings['renew.save']));
    await user.click(within(await alert(say('ns.awayTitle', { name: 'ada.dev' }))).getByRole('button', { name: strings['ns.awayGo'] }));
    return dialog;
  };
  it('a host the API will not take (Hoody\'s own given as custom): said as such, not "not a valid domain name"', async () => {
    const dialog = await tryHosts(refused(400, 'DOMAIN_NAME_INVALID', { field: 'hosts', index: 0 }));
    expect(await within(dialog).findByText(strings['ns.refused.hosts'])).toBeTruthy();
  });
  it('a domain being restored or deleted: said as such, not "uses your own nameservers"', async () => {
    const dialog = await tryHosts(refused(409, 'DNS_ZONE_INACTIVE', { reason: 'domain_status' }));
    expect(await within(dialog).findByText(strings['ns.refused.inactive'])).toBeTruthy();
  });
});

describe('a relock that failed is never dropped', () => {
  it('moved to custom nameservers, the lock not turned back on: closing by Escape still shows it on the Overview', async () => {
    const rules = [reply(routes.nameservers, () => ok({ nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] }, transfer_lock: false, relock: 'failed', manual_records: [{ type: 'A', name: 'api', value: '192.0.2.10' }] }))];
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1', rules });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: named(strings['ns.custom']) }));
    await user.type(within(dialog).getByRole('textbox', { name: named(strings['ns.hostsLabel']) }), 'ns1.example.net{enter}ns2.example.net');
    await user.click(lastButton(dialog, strings['renew.save']));
    await user.click(within(await alert(say('ns.awayTitle', { name: 'ada.dev' }))).getByRole('button', { name: strings['ns.awayGo'] }));
    expect(await within(dialog).findByText(strings['ns.manualRelockFailed'])).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(await screen.findByText(strings['ns.relockFailed'])).toBeTruthy();
  });
});

/** A register fake: each body kept, answered in turn. */
function seq(route: typeof routes.register | typeof routes.renew, ...turns: (FixtureAnswer | (() => FixtureAnswer))[]) {
  const bodies: Record<string, unknown>[] = [];
  const rule = reply(route, (req: FixtureRequest) => {
    bodies.push(req.body as Record<string, unknown>);
    const turn = turns[Math.min(bodies.length - 1, turns.length - 1)]!;
    return typeof turn === 'function' ? turn() : turn;
  });
  return { bodies, rule };
}
const accepted = () => ok({ order: order({}), domain: ada({ id: hex('d0', 0x700), name: 'ada-studio.com', tld: 'com' }), replayed: false }, 202);

describe('a held send whose own refusal comes back is settled', () => {
  it('buy: the resend answers the first try\'s recorded refusal: the hold goes, Buy is back, the next press has a new key', async () => {
    const s = seq(routes.register, answers.pending5xx(502), refused(409, 'CHARGE_EXCEEDS_MAX'), accepted);
    const { dialog } = await openCheckout([s.rule, reply(routes.order, () => ok(order({})))]);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, /^Buy \S+ for \$18\.99$/));
    await within(dialog).findByText(strings['held.buy']);
    await user.click(lastButton(dialog, strings['buy.again']));
    await user.click(within(await alert(say('buy.againTitle', { name: 'ada-studio.com' }))).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(within(dialog).queryByText(strings['held.buy'])).toBeNull());
    // The tick was given for the price before: asked again.
    const agree = within(dialog).getByRole('checkbox', { name: AGREE });
    await waitFor(() => { expect(agree).not.toBeChecked(); expect(agree).toBeEnabled(); });
    await user.click(agree);
    await user.click(await within(dialog).findByRole('button', { name: /^Buy \S+ for \$18\.99$/ }, { timeout: 10000 }).catch(() => lastButton(dialog, /^Buy \S+ for \$18\.99$/)));
    await waitFor(() => expect(s.bodies).toHaveLength(3));
    expect(s.bodies[1]!.idempotency_key).toBe(s.bodies[0]!.idempotency_key);
    expect(s.bodies[2]!.idempotency_key).not.toBe(s.bodies[0]!.idempotency_key);
  });

  it('renew: the same for a held renewal', async () => {
    const s = seq(routes.renew, answers.pending5xx(502), refused(409, 'CHARGE_EXCEEDS_MAX'));
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [s.rule] });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    await within(dialog).findByText(say('held.renew', { name: 'ada.dev' }));
    await user.click(lastButton(dialog, strings['renew.again']));
    await user.click(within(await alert(say('renew.againTitle', { name: 'ada.dev' }))).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(within(dialog).queryByText(say('held.renew', { name: 'ada.dev' }))).toBeNull());
    expect(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 10000 })).toBeTruthy();
  });
});

describe('a held buy can always be repeated, and is found again', () => {
  it('the wallet is short now: "Send the same order again" stays on', async () => {
    let coverage = 'covers_term';
    let quotes = 0;
    const quote = reply(routes.quote, () => {
      quotes += 1;
      return ok({ name: 'ada-studio.com', action: 'register', years: 1, total_cents: 1899, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: iso(Date.now() + 365 * DAY), grace: false, https_only: false, first_year_discount: null, wallet_coverage: coverage });
    });
    const s = seq(routes.register, answers.pending5xx(502));
    const { dialog } = await openCheckout([quote, s.rule]);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, /^Buy \S+ for \$18\.99$/));
    await within(dialog).findByText(strings['held.buy']);
    coverage = 'covers_nothing';
    const asked = quotes;
    await invalidate(['quote']);
    // The short wallet is read (a new quote answer), and the resend stays on.
    await waitFor(() => expect(quotes).toBeGreaterThan(asked));
    await new Promise((res) => setTimeout(res, 300));
    expect(isOff(lastButton(dialog, strings['buy.again']))).toBe(false);
  });

  it('the name now reads "taken" (the order took it): its checkout still opens on the held order', async () => {
    let status = 'available';
    const check = reply(routes.check, () => ok({ items: [{ name: 'ada-studio.com', status, price: status === 'available' ? { register_cents: 1899, renew_cents: 1899, currency: 'USD', first_year_discount: null } : null, modes: status === 'available' ? ['own_name'] : [] }] }));
    const s = seq(routes.register, answers.pending5xx(502));
    const { r, dialog } = await openCheckout([check, s.rule]);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, /^Buy \S+ for \$18\.99$/));
    await within(dialog).findByText(strings['held.buy']);
    status = 'taken';
    // Closed (a held send asks nothing: it keeps its own choices), the name checked again: it reads Taken now.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada-studio.com' })).toBeNull());
    await user.click(lastButton(document.body, strings['find.check']));
    expect(await screen.findByText(strings['check.status.taken'], undefined, { timeout: 10000 })).toBeTruthy();
    // Opened again by its link: the held order's checkout, whatever the check answers now.
    await r.router.navigate({ href: '/domains/new?quote=ada-studio.com' } as never);
    const again = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    expect(await within(again).findByText(strings['held.buy'])).toBeTruthy();
  });
});

describe('a moved expiry is renewed against', () => {
  /** ada.dev's Renew now panel, Renew pressed once. */
  async function pressed(rules: unknown[]) {
    const r = await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: rules as never });
    const name = say('renew.title', { name: 'ada.dev' });
    const dialog = await screen.findByRole('dialog', { name }, { timeout: 20000 });
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    const gone = () => waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull(), { timeout: 20000 });
    return { r, name, dialog, gone };
  }

  it('moved by just the year asked for: it is renewed already, so the panel says so and closes, and invites no second year', async () => {
    const at = Date.now() + 65 * DAY;
    const later = iso(at).replace(/^\d{4}/, (y) => String(Number(y) + 1));
    const s = seq(routes.renew, refused(409, 'DOMAIN_EXPIRY_CHANGED', { expires_at: later }));
    const { gone } = await pressed([reply(routes.domain, () => ok(ada({ expires_at: s.bodies.length ? later : iso(at) }))), s.rule]);
    await gone();
    expect(await screen.findByText(say('renew.proved', { name: 'ada.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(strings['refusal.DOMAIN_EXPIRY_CHANGED'])).toBeNull();
    expect(s.bodies).toHaveLength(1);
  }, 60_000);

  it('refused because a renewal from elsewhere is under way: the domain is read again, and the panel closes for good', async () => {
    const at = Date.now() + 65 * DAY;
    const later = iso(at).replace(/^\d{4}/, (y) => String(Number(y) + 1));
    let through = false;
    const s = seq(routes.renew, refused(409, 'DOMAIN_OPERATION_IN_PROGRESS'));
    const before = ada({ expires_at: iso(at) });
    const { r, name, gone } = await pressed([
      reply(routes.domain, () => ok(through ? ada({ expires_at: later }) : s.bodies.length ? { ...before, renewal: { ...before.renewal, renewing: true } } : before)),
      s.rule,
    ]);
    await gone();
    await waitFor(() => expect(r.router.state.location.href).not.toContain('renewal=now'), { timeout: 20000 });
    through = true;
    await invalidate(['domain']);
    await new Promise((res) => setTimeout(res, 300));
    expect(screen.queryByRole('dialog', { name })).toBeNull();
    expect(s.bodies).toHaveLength(1);
  }, 60_000);

  // Two years further, one asked for: not this renewal, so the date is said and the next press is a new one.
  it('409 DOMAIN_EXPIRY_CHANGED names the current expiry: the next press is sent against it', async () => {
    const moved = iso(Date.now() + 795 * DAY);
    const s = seq(routes.renew, refused(409, 'DOMAIN_EXPIRY_CHANGED', { expires_at: moved }), refused(409, 'CHARGE_EXCEEDS_MAX'));
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [s.rule] });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    // The moment after the change is held open, however slow the test runs.
    const back = withGateArm(60_000);
    onTestFinished(back);
    await user.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    await within(dialog).findByText(strings['refusal.DOMAIN_EXPIRY_CHANGED']);
    await waitFor(() => expect(isOff(lastButton(dialog, 'Renew for $16.99'))).toBe(false));
    // A second press right then was meant for the expiry before: it buys no further year.
    await user.click(lastButton(dialog, 'Renew for $16.99'));
    await new Promise((res) => setTimeout(res, 300));
    expect(s.bodies).toHaveLength(1);
    back();
    await new Promise((res) => setTimeout(res, GATE_ARM.ms + 100));
    await user.click(lastButton(dialog, 'Renew for $16.99'));
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    expect(s.bodies[1]!.expected_expires_at).toBe(moved);
  });
});

describe('renewal terms fit the account and the grace period', () => {
  it('the longest order caps a renewal; the 10-year ceiling still counts', () => {
    const now = Date.parse('2026-12-09T00:00:00Z');
    expect(renewYears('2027-06-09T00:00:00Z', { minYears: 1, maxYears: 10 }, false, now, 3)).toEqual({ min: 1, max: 3 });
    expect(renewYears('2035-06-09T00:00:00Z', { minYears: 1, maxYears: 10 }, false, now, 3)).toEqual({ min: 1, max: 1 });
  });
  it('an active row past its expiry (before the hourly run marks it) renews for 1 year only', async () => {
    const expired = iso(Date.now() - DAY);
    // The price of that same row, as the API answers it: in grace once the expiry passed, whatever the status; 1 year only.
    const quote = reply(routes.quote, (req: FixtureRequest) => (Number(req.query.years ?? 1) !== 1 ? refused(400, 'DOMAIN_RENEW_TOO_LONG', { max_years: 1 }) : ok({
      name: 'ada.dev', action: 'renew', years: 1, total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD', base_expires_at: expired,
      new_expires_at: iso(Date.now() + 364 * DAY), grace: true, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term',
    })));
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [reply(routes.domain, () => ok(ada({ expires_at: expired }))), quote] });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    expect(await within(dialog).findByText(say('quote.years_one', { count: 1 }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Term/ })).toBeNull();
    expect(within(dialog).getByText(strings['renew.subtitleGrace'])).toBeTruthy();
  });
});

describe('the owner\'s address', () => {
  const regBase = { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', phone: '+1.4165550123', address1: '100 King Street West', address2: null, city: 'Toronto', state: 'ON', postal_code: 'M5X 1A9', country: 'CA' };

  it('a held address change is proved by a read of the owner, even with every cached read gone', async () => {
    let reg = { ...regBase };
    const rules = [
      reply(routes.registrant, () => ok(reg)),
      reply(routes.registrantSet, (req: FixtureRequest) => {
        reg = { ...reg, ...((req.body as { contact?: Record<string, string> }).contact ?? {}) };
        return answers.pending5xx(502);
      }),
    ];
    const r = await renderPage(page, { path: '/domains/ada.dev?owner=address', rules });
    const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const city = await within(dialog).findByRole('textbox', { name: named(strings['contact.f.city']) }, { timeout: 20000 });
    await user.clear(city);
    await user.type(city, 'Ottawa');
    await user.click(lastButton(dialog, strings['renew.save']));
    const held = await screen.findByText(say('held.owner', { name: 'ada.dev' }));
    // A reload: no cached read of the owner is left.
    r.queryClient.removeQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('registrant') });
    await user.click(within(held.closest('[role="status"], section, div')! as HTMLElement).getAllByRole('button', { name: /Check again/ })[0]!);
    await waitFor(() => expect(screen.queryByText(say('held.owner', { name: 'ada.dev' }))).toBeNull(), { timeout: 10000 });
  });

  it('an owner in a country without postal codes saves a phone change', async () => {
    const bodies: unknown[] = [];
    const rules = [
      reply(routes.registrant, () => ok({ ...regBase, city: 'Hong Kong', state: null, postal_code: null, country: 'HK' })),
      reply(routes.registrantSet, (req: FixtureRequest) => {
        bodies.push(req.body);
        return ok({ registrant: { country: 'HK' }, change_status: 'applied' });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?owner=address', rules });
    const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const phone = await within(dialog).findByRole('textbox', { name: named(strings['contact.f.phone']) }, { timeout: 20000 });
    await user.clear(phone);
    await user.type(phone, '+852.21234567');
    await user.click(lastButton(dialog, strings['renew.save']));
    await waitFor(() => expect(bodies).toEqual([{ contact: { phone: '+852.21234567' } }]));
  });

  it('an address change being confirmed says so on the Overview', async () => {
    const rules = [reply(routes.registrantSet, () => ok({ registrant: { country: 'CA' }, change_status: 'confirming' }))];
    await renderPage(page, { path: '/domains/ada.dev?owner=address', rules });
    const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const city = await within(dialog).findByRole('textbox', { name: named(strings['contact.f.city']) }, { timeout: 20000 });
    await user.clear(city);
    await user.type(city, 'Ottawa');
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(strings['owner.addressConfirming'])).toBeTruthy();
  });

  it('a read that lands after the first edit never turns another session\'s change into fields sent back', async () => {
    let city = 'Toronto';
    const bodies: unknown[] = [];
    const rules = [
      reply(routes.registrant, () => ok({ ...regBase, city })),
      reply(routes.registrantSet, (req: FixtureRequest) => {
        bodies.push(req.body);
        return ok({ registrant: { country: 'CA' }, change_status: 'applied' });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?owner=address', rules });
    const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const phone = await within(dialog).findByRole('textbox', { name: named(strings['contact.f.phone']) }, { timeout: 20000 });
    await user.clear(phone);
    await user.type(phone, '+1.4165550199');
    // Another session moved the city; this drawer's read lands now.
    city = 'Montreal';
    await invalidate(['registrant']);
    await new Promise((res) => setTimeout(res, 300));
    await user.click(lastButton(dialog, strings['renew.save']));
    await waitFor(() => expect(bodies).toEqual([{ contact: { phone: '+1.4165550199' } }]));
  });
});

describe('a domain in its grace period can be moved away', () => {
  it('expired: Unlock, the transfer code and Update address are offered', async () => {
    await renderPage(page, { path: '/domains/borealis.shop?tab=transfer' });
    const unlock = await screen.findByRole('button', { name: strings['transfer.unlock'] }, { timeout: 20000 });
    expect(isOff(unlock)).toBe(false);
    expect(screen.getByRole('button', { name: strings['transfer.getCode'] })).toBeTruthy();
    cleanup();
    await renderPage(page, { path: '/domains/borealis.shop?tab=transfer&code=1' });
    expect(await screen.findByRole('dialog', { name: say('code.title', { name: 'borealis.shop' }) }, { timeout: 20000 })).toBeTruthy();
    cleanup();
    await renderPage(page, { path: '/domains/borealis.shop' });
    expect(await screen.findByRole('button', { name: strings['owner.address'] }, { timeout: 20000 })).toBeTruthy();
  });
});

describe('the order screen', () => {
  it('an order that is not on the account is read once, never polled', async () => {
    let reads = 0;
    await renderPage(page, { path: `/domains/orders/${hex('e1', 0xfff)}`, rules: [reply(routes.order, () => { reads += 1; return refused(404, 'DOMAIN_ORDER_NOT_FOUND'); })] });
    await screen.findByText(strings['order.goneTitle'], undefined, { timeout: 20000 });
    const first = reads;
    await new Promise((res) => setTimeout(res, 9000));
    expect(reads).toBe(first);
  }, 30000);

  it('a registration whose owner is confirmed is not told to confirm the email', async () => {
    await renderPage(page, { path: `/domains/orders/${hex('e1', 100)}` });
    await screen.findByText(/^ada\.dev is yours until /, undefined, { timeout: 20000 });
    expect(screen.queryByText(/within 15 days/)).toBeNull();
  });

  it('an order that finishes while open shows the fresh expiry of its own row', async () => {
    const { dialog } = await openCheckout([], 'wait-for-it.com');
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, /^Buy \S+ for \$18\.99$/));
    await screen.findByText(say('order.band.registering', { name: 'wait-for-it.com' }), undefined, { timeout: 20000 });
    expect(await screen.findByText(/^wait-for-it\.com is yours until /, undefined, { timeout: 20000 })).toBeTruthy();
  }, 40000);
});

describe('the transfer code\'s 503 says the wait', () => {
  it('503 with Retry-After: the refusal with its wait, not "we couldn\'t tell whether a code was given"', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=transfer&code=1', rules: [reply(routes.authCode, () => refused(503, 'DOMAINS_TEMPORARILY_UNAVAILABLE', undefined, { 'retry-after': '60' }))] });
    const dialog = await screen.findByRole('dialog', { name: say('code.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(named(strings['code.password'])), 'correct horse');
    await user.click(lastButton(dialog, strings['code.show']));
    expect(await within(dialog).findByText(/Try again in about 1 minute\./)).toBeTruthy();
    expect(within(dialog).queryByText(strings['code.lost'])).toBeNull();
  });
});

describe('contacts that could not be read', () => {
  it('the owner is typed here: the fields show', async () => {
    const { dialog } = await openCheckout([reply(routes.contacts, () => answers.pending5xx(500))]);
    expect(await within(dialog).findByRole('textbox', { name: named(strings['contact.f.firstName']) }, { timeout: 20000 })).toBeTruthy();
  });
});

describe('a held send shows its own figures', () => {
  it('the drawer and the question name the held total, not today\'s quote', async () => {
    let total = 2999;
    const quote = reply(routes.quote, () => ok({ name: 'ada-studio.com', action: 'register', years: 1, total_cents: total, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: iso(Date.now() + 365 * DAY), grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term' }));
    const s = seq(routes.register, answers.pending5xx(502));
    const { dialog } = await openCheckout([quote, s.rule]);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, /^Buy \S+ for \$29\.99$/));
    await within(dialog).findByText(strings['held.buy']);
    total = 1999;
    await invalidate(['quote']);
    await new Promise((res) => setTimeout(res, 300));
    expect(within(dialog).getByText(strings['buy.heldMax'])).toBeTruthy();
    expect(within(dialog).getByText('$29.99')).toBeTruthy();
    expect(within(dialog).queryByText('$19.99')).toBeNull();
    await user.click(lastButton(dialog, strings['buy.again']));
    const ask = await alert(say('buy.againTitle', { name: 'ada-studio.com' }));
    expect(ask.textContent).toContain('$29.99');
  });
});

describe('a price refusal reads the quote once', () => {
  it('409 CHARGE_EXCEEDS_MAX: one more quote read, not a loop', async () => {
    let quotes = 0;
    const quote = reply(routes.quote, () => {
      quotes += 1;
      return ok({ name: 'ada-studio.com', action: 'register', years: 1, total_cents: 1899, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: iso(Date.now() + 365 * DAY + quotes), grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term' });
    });
    const s = seq(routes.register, refused(409, 'CHARGE_EXCEEDS_MAX'));
    const { dialog } = await openCheckout([quote, s.rule]);
    const user = userEvent.setup();
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    const before = quotes;
    await user.click(lastButton(dialog, /^Buy \S+ for \$18\.99$/));
    await within(dialog).findByText(strings['refusal.CHARGE_EXCEEDS_MAX']);
    await new Promise((res) => setTimeout(res, 1500));
    expect(quotes - before).toBe(1);
  });
});

describe('the checkout says the later prices', () => {
  it('an ending that renews every 2 years: the 2-year renewal, renewing after expiry and restoring', async () => {
    const { dialog } = await openCheckout([], 'new-lab.ai');
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    expect(within(dialog).getByText(say('quote.renewsEvery_other', { count: 2 }))).toBeTruthy();
    // Due now (2 years) and one renewal (every 2 years) are the same total here.
    expect(within(dialog).getAllByText('$139.98')).toHaveLength(2);
    expect(within(dialog).getByText(strings['col.lateRenew'])).toBeTruthy();
    expect(within(dialog).getByText(strings['col.restore'])).toBeTruthy();
    // No restore can be made at any ending today: the API sends no restore price, so it is not offered (never "not yet")
    expect(within(dialog).getByText(strings['price.notOffered'])).toBeTruthy();
    expect(within(dialog).queryByText('$99.99')).toBeNull();
  });
});

describe('a lost renewal is proved only by its own years', () => {
  it('a move by another term proves nothing; the years asked for do', () => {
    const exp = '2027-01-27T00:00:00.000Z';
    const proves = table.changes.renew.proves;
    const read = (expires: string) => [[parseDomain(ada({ expires_at: expires }))]];
    const identity = { d: 'ada.dev', op: 'renew', key: 'hub-k1', y: 3, max: 5097, exp };
    expect(proves(identity, read('2028-01-27T00:00:00.000Z'))).toBeUndefined();
    expect(proves(identity, read('2030-01-27T00:00:00.000Z'))).toBe('applied');
  });
});

describe('a lost renewal a read proves closes the drawer and says so', () => {
  it('Renew answered 502 after it applied: the read proves it, the drawer closes, the renewal is said', async () => {
    let dom = ada();
    const rules = [
      reply(routes.domain, () => ok(dom)),
      reply(routes.renew, (req: FixtureRequest) => {
        const b = req.body as { years: number };
        dom = ada({ expires_at: iso(Date.parse(dom.expires_at as string) + b.years * 366 * DAY) });
        return answers.pending5xx(502);
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    const band = await within(dialog).findByText(say('held.renew', { name: 'ada.dev' })).catch(() => null);
    if (band && screen.queryByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) })) {
      const check = within(dialog).queryAllByRole('button', { name: /Check again/ })[0];
      if (check) await user.click(check);
    }
    expect(await screen.findByText(say('renew.proved', { name: 'ada.dev' }), undefined, { timeout: 10000 })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) })).toBeNull());
  });
});
