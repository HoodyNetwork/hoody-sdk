// Vitest: the checkout's guards around a send whose answer was lost and around what the page shows next to it: a held
// order sent again after a reload is the same request (the owner's revision with it), the agreement follows the owner's
// revision, the owner choices name the email, the order is proved by its own name only, a held order keeps its band
// while buying is off, a send again that is not placed now never says the first try charged nothing, Add funds leaves
// the way back only when pressed, a full contact book is said before the press, a made purchase reads availability
// again, and a price whose read again failed is not sent.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { buyResendable, invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import { parseContacts } from './logic';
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
const AGREE = named(strings['buy.agree']);
const BUY = /^Buy \S+ for \$18\.99$/;
const NAME = 'ada-studio.com';
const SEEN = '2026-12-09T10:00:00.000Z';

/** A saved contact as the API's full view sends it: the email, and no masked one. */
const contactRow = (n: number, label: string, isDefault: boolean, o: Record<string, unknown> = {}) => ({
  id: hex('c7', n), label, is_default: isDefault, first_name: 'Ada', last_name: 'Example', organization: null, email: `c${n}@example.com`,
  phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-08T12:00:00.000Z', updated_at: SEEN, ...o,
});
const quote = (o: Record<string, unknown> = {}) => ({
  name: NAME, action: 'register', years: 1, total_cents: 1899, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: iso(Date.now() + 365 * DAY), grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term', ...o,
});
const NEW_ID = hex('d0', 0x501);
const ORDER_ID = hex('e1', 0x501);
const newDomain = {
  id: NEW_ID, name: NAME, tld: 'com', https_only: false, status: 'pending', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', country: 'CA' }, created_at: iso(Date.now()), registered_at: null,
  expires_at: null, transfer_lock: null, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'unverified', deadline_at: null, email_masked: null },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: null, wallet_coverage: null, years: null },
  dns: { zone_version: 1, etag: 'zone:v1', publish_status: 'published', published_at: iso(Date.now()) }, point: null, mail: null,
};
const newOrder = {
  id: ORDER_ID, kind: 'register', name: NAME, domain_id: NEW_ID, years: 1, status: 'submitted', outcome_pending: true, total_cents: 1899, refund: null,
  created_at: iso(Date.now()), completed_at: null,
};
const accepted = (): FixtureAnswer => ({ status: 202, body: { statusCode: 202, message: 'Domain order accepted', data: { order: newOrder, domain: newDomain, replayed: false } } });
/** A fake of one change route that keeps every body and answers each in turn (the last one again after that). */
function seq(route: Parameters<typeof reply>[0], ...turns: (FixtureAnswer | (() => FixtureAnswer))[]) {
  const bodies: Record<string, unknown>[] = [];
  const rule = reply(route, (req: FixtureRequest) => {
    bodies.push(req.body as Record<string, unknown>);
    const turn = turns[Math.min(bodies.length - 1, turns.length - 1)]!;
    return typeof turn === 'function' ? turn() : turn;
  });
  return { bodies, rule };
}
const openCheckout = async (rules: unknown[] = [], state?: string) => {
  const r = await renderPage(page, { path: `/domains/new?quote=${NAME}`, rules: rules as never, ...(state ? { state } : {}) });
  const dialog = await screen.findByRole('dialog', { name: `Buy ${NAME}` }, { timeout: 20000 });
  await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
  return { r, dialog };
};
const sendAgain = async (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) => {
  await user.click(lastButton(dialog, strings['buy.again']));
  const title = say('buy.againTitle', { name: NAME });
  const ask = await screen.findByRole('alertdialog', { name: title }).catch(() => screen.findByRole('dialog', { name: title }));
  await user.click(within(ask).getByRole('button', { name: strings['buy.againGo'] }));
};

describe('a held order sent again after a reload is the same request', () => {
  it('the saved owner goes again with the updated_at it was sent with (the API answers the first order)', async () => {
    const s = seq(routes.register, answers.pending5xx(502), accepted);
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Personal', true)] })), s.rule];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    expect(await within(dialog).findByText(say('held.buy', { name: NAME }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(s.bodies[0]).toMatchObject({ contact_id: hex('c7', 1), contact_updated_at: SEEN });
    // A reload: the checkout mounts again with no memory of its sends; the hold is core's.
    cleanup();
    await renderPage(page, { path: `/domains/new?quote=${NAME}`, rules: rules as never });
    const again = await screen.findByRole('dialog', { name: `Buy ${NAME}` }, { timeout: 20000 });
    await within(again).findByText(say('held.buy', { name: NAME }), undefined, { timeout: 10000 });
    await sendAgain(userEvent.setup(), again);
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    expect(s.bodies[1]).toEqual(s.bodies[0]);
  });

  it('a hold that kept no updated_at (an older tab) is not sent again; one that kept it, or none for a typed owner, is as before', () => {
    const base = { n: NAME, op: 'buy', key: 'hub-k-12345678', y: 1, max: 1899, ar: true, before: [] };
    expect(buyResendable({ ...base, c: hex('c7', 1) })).toBe(false);
    expect(buyResendable({ ...base, c: hex('c7', 1), u: SEEN })).toBe(true);
    expect(buyResendable({ ...base, c: hex('c7', 1), u: null })).toBe(true);
    expect(buyResendable({ ...base, c: 'new', u: null })).toBe(false);
  });
});

describe('the agreement follows the owner as shown', () => {
  it('after "the owner changed", the agreement is off while the contacts are read again, then asked again', async () => {
    let reads = 0;
    const rules = [
      reply(routes.contacts, () => {
        reads += 1;
        return reads === 1 ? ok({ items: [contactRow(1, 'Personal', true)] }) : { ...ok({ items: [contactRow(1, 'Personal', true, { updated_at: '2026-12-10T10:00:00.000Z' })] }), delayMs: 1500 };
      }),
      seq(routes.register, refused(400, 'DOMAIN_CONTACT_INVALID', { field: 'contact_updated_at' })).rule,
    ];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    expect(await within(dialog).findByText(named(strings['buy.ownerChanged']))).toBeTruthy();
    // While the new details are read: no agreement can be given.
    const box = () => within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement;
    await waitFor(() => expect(box().disabled).toBe(true));
    await waitFor(() => expect(box().disabled).toBe(false), { timeout: 10000 });
    expect(box().checked).toBe(false);
    expect(isOff(lastButton(dialog, BUY))).toBe(true);
  });

  it('the same contact read again with other details: an agreement given before is asked again', async () => {
    let updated = SEEN;
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Personal', true, { updated_at: updated })] }))];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    const box = () => within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement;
    await user.click(box());
    await waitFor(() => expect(box().checked).toBe(true));
    updated = '2026-12-10T10:00:00.000Z';
    await act(async () => {
      await invalidate(['contacts']);
    });
    await waitFor(() => expect(box().checked).toBe(false), { timeout: 10000 });
    expect(isOff(lastButton(dialog, BUY))).toBe(true);
  });
});

describe('the owner choices say whose email it is', () => {
  it('a full contact view (email, no email_masked): the choice shows the email masked as the API masks it', async () => {
    expect(parseContacts({ items: [contactRow(1, 'Personal', true)] })?.[0]?.emailMasked).toBe('c***@example.com');
    const rules = [reply(routes.contacts, () => ok({ items: [contactRow(1, 'Personal', true), contactRow(2, 'Work', false, { email: 'c1@example.org' })] }))];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['buy.owner.label']) }));
    expect((await screen.findByRole('option', { name: /^Personal/ })).textContent).toContain('c***@example.com');
    expect((await screen.findByRole('option', { name: /^Work/ })).textContent).toContain('c***@example.org');
  });
});

describe('a buy is proved by its own name, whatever the other reads say', () => {
  it('the contacts read failing after the press does not stop the name\'s read from proving the order', async () => {
    let made = false;
    let contactReads = 0;
    const newRow = { ...newDomain, status: 'active' };
    const rules = [
      reply(routes.contacts, () => {
        contactReads += 1;
        return contactReads === 1 ? ok({ items: [contactRow(1, 'Personal', true)] }) : answers.pending5xx(500);
      }),
      reply(routes.domain, (req: FixtureRequest) => (req.path.endsWith(`/${NAME}`) && made ? ok(newRow) : refused(404, 'DOMAIN_NOT_FOUND'))),
      reply(routes.register, () => {
        made = true;
        return answers.pending5xx(502);
      }),
    ];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    const check = await within(dialog).findAllByRole('button', { name: /Check again/ }, { timeout: 5000 }).catch(() => []);
    if (check[0] && screen.queryByRole('dialog', { name: `Buy ${NAME}` })) await user.click(check[0]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: `Buy ${NAME}` })).toBeNull(), { timeout: 10000 });
  });
});

describe('a held order keeps its band while buying is off', () => {
  it('buying switched off after a lost answer: the price-only view still offers Check again for the held order', async () => {
    const s = seq(routes.register, answers.pending5xx(502));
    const { dialog } = await openCheckout([s.rule]);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    expect(await within(dialog).findByText(say('held.buy', { name: NAME }), undefined, { timeout: 10000 })).toBeTruthy();
    cleanup();
    await renderPage(page, { state: 'salesOff', path: `/domains/new?quote=${NAME}`, rules: [s.rule] as never });
    const off = await screen.findByRole('dialog', { name: NAME }, { timeout: 20000 });
    expect(await within(off).findByText(say('held.buy', { name: NAME }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(within(off).getAllByRole('button', { name: /Check again/ }).length).toBeGreaterThan(0);
  });
});

describe('a held order sent again that is not placed now', () => {
  it('503 on the send again: never "nothing was charged" about the first try, and the held band stays', async () => {
    const s = seq(routes.register, answers.pending5xx(502), refused(503, 'DOMAINS_TEMPORARILY_UNAVAILABLE'));
    const { dialog } = await openCheckout([s.rule]);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    await within(dialog).findByText(say('held.buy', { name: NAME }), undefined, { timeout: 10000 });
    await sendAgain(user, dialog);
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    expect(await within(dialog).findByText(named(strings['refusal.heldNotNow']), undefined, { timeout: 10000 })).toBeTruthy();
    expect(within(dialog).queryByText(named(strings['refusal.moneyNotNow']))).toBeNull();
    expect(within(dialog).getByText(say('held.buy', { name: NAME }))).toBeTruthy();
  });
});

describe('a full contact book is said before the press', () => {
  const full = reply(routes.limits, () => ok({
    registrations_day: { used: 0, max: 5 }, domains_held: { used: 0, max: 50 }, contacts: { used: 20, max: 20 }, years_per_order: { max: 3 },
    dns_writes_enabled: true, point_enabled: true, purchase_enabled: true, apex_redirect_enabled: false,
  }));
  it('contacts 20 of 20 and someone new: "save as a contact" is unticked, off, and says why', async () => {
    const { dialog } = await openCheckout([full], 'empty');
    const save = within(dialog).getByRole('checkbox', { name: named(strings['buy.owner.save']) }) as HTMLInputElement;
    expect(save.checked).toBe(false);
    expect(save.disabled).toBe(true);
    expect(within(dialog).getByText(say('buy.owner.saveFull', { max: 20 }))).toBeTruthy();
  });

  it('the refusal of a full contact book keeps its limit: the box goes off and the sentence says to buy again', async () => {
    const s = seq(routes.register, refused(409, 'DOMAIN_LIMIT_REACHED', { limit: 'contacts', max: 20, used: 20 }));
    const { dialog } = await openCheckout([s.rule], 'empty');
    const user = userEvent.setup();
    const fill: [keyof typeof strings, string][] = [
      ['contact.f.firstName', 'Ada'], ['contact.f.lastName', 'Example'], ['contact.f.email', 'studio@example.com'], ['contact.f.phone', '+1.4165550123'],
      ['contact.f.address1', '1 Example Road'], ['contact.f.city', 'Toronto'], ['contact.f.postalCode', 'M5X 1A9'],
    ];
    for (const [k, v] of fill) {
      const box = within(dialog).getByRole('textbox', { name: named(strings[k]) });
      await user.clear(box);
      await user.type(box, v);
    }
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['contact.f.country']) }));
    await user.type(await screen.findByRole('textbox', { name: 'Search…' }), 'CA');
    await user.click(await screen.findByRole('option', { name: /\(CA\)/ }));
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    await waitFor(() => expect(s.bodies).toHaveLength(1));
    expect(s.bodies[0]!.save_contact).toBe(true);
    expect(await within(dialog).findByText(named(strings['buy.contactsFullRefused']), undefined, { timeout: 10000 })).toBeTruthy();
    expect((within(dialog).getByRole('checkbox', { name: named(strings['buy.owner.save']) }) as HTMLInputElement).checked).toBe(false);
  });
});

describe('a made purchase reads availability again', () => {
  it('bought, then the same name checked again within the minute: asked again, and no longer available', async () => {
    let made = false;
    const checks: string[] = [];
    const rules = [
      reply(routes.check, (req: FixtureRequest) => {
        checks.push(String(req.query.names));
        const items = String(req.query.names).split(',').map((name) => (made
          ? { name, status: 'taken', price: null, modes: [] }
          : { name, status: 'available', price: { register_cents: 1899, renew_cents: 1899, currency: 'USD', first_year_discount: null }, modes: ['own_name'] }));
        return ok({ items });
      }),
      reply(routes.register, () => {
        made = true;
        return accepted();
      }),
      reply(routes.order, () => ok(newOrder)),
    ];
    const { r, dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/domains/orders/${ORDER_ID}`), { timeout: 10000 });
    const before = checks.length;
    await r.router.navigate({ href: '/domains/new' } as never);
    await user.type(await screen.findByRole('textbox', { name: named(strings['find.names']) }, { timeout: 20000 }), NAME);
    await user.click(lastButton(document.body, strings['find.check']));
    await waitFor(() => expect(checks.length).toBeGreaterThan(before), { timeout: 10000 });
    expect(await screen.findByText(strings['check.status.taken'], undefined, { timeout: 10000 })).toBeTruthy();
  });
});

describe('a made purchase or renewal reads the prices kept for a minute again', () => {
  const available = (names: string) => ok({ items: names.split(',').map((name) => ({ name, status: 'available', price: { register_cents: 1899, renew_cents: 1899, currency: 'USD', first_year_discount: null }, modes: ['own_name'] })) });
  it('another name\'s price read before a purchase is read again after it (the wallet is lower now)', async () => {
    const quotes: string[] = [];
    const rules = [
      reply(routes.check, (req: FixtureRequest) => available(String(req.query.names))),
      reply(routes.quote, (req: FixtureRequest) => {
        quotes.push(String(req.query.name));
        return ok(quote({ name: String(req.query.name) }));
      }),
      reply(routes.register, accepted),
      reply(routes.order, () => ok(newOrder)),
    ];
    const r = await renderPage(page, { path: '/domains/new?quote=other-name.com', rules: rules as never });
    const other = await screen.findByRole('dialog', { name: 'Buy other-name.com' }, { timeout: 20000 });
    await within(other).findByText('You pay now', undefined, { timeout: 20000 });
    // Find opens a link's name only when it mounts: through the list, then the link of the name bought.
    await r.router.navigate({ href: '/domains' } as never);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy other-name.com' })).toBeNull());
    await r.router.navigate({ href: `/domains/new?quote=${NAME}` } as never);
    const dialog = await screen.findByRole('dialog', { name: `Buy ${NAME}` }, { timeout: 20000 });
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/domains/orders/${ORDER_ID}`), { timeout: 10000 });
    const before = quotes.filter((n) => n === 'other-name.com').length;
    await r.router.navigate({ href: '/domains/new?quote=other-name.com' } as never);
    const again = await screen.findByRole('dialog', { name: 'Buy other-name.com' }, { timeout: 20000 });
    await within(again).findByText('You pay now', undefined, { timeout: 20000 });
    await waitFor(() => expect(quotes.filter((n) => n === 'other-name.com').length).toBeGreaterThan(before), { timeout: 10000 });
  }, 60000);

  it('a renewal made: its price read again when Renew now opens again within the minute', async () => {
    const quotes: number[] = [];
    const dom = { ...newDomain, id: hex('d0', 1), name: 'ada.dev', tld: 'dev', status: 'active', expires_at: iso(Date.now() + 65 * DAY), transfer_lock: true, registered_at: iso(Date.now() - 300 * DAY),
      renewal: { auto_renew: true, renew_lead_days: 35, renews_at: iso(Date.now() + 30 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1 } };
    const renewOrder = { ...newOrder, id: hex('e1', 0x502), kind: 'renew', name: 'ada.dev', domain_id: hex('d0', 1) };
    const rules = [
      reply(routes.domain, () => ok(dom)),
      reply(routes.quote, (req: FixtureRequest) => {
        quotes.push(Date.now());
        return ok(quote({ name: 'ada.dev', action: 'renew', total_cents: 1699, renewal_charge_cents: 1699, years: Number(req.query.years ?? 1) }));
      }),
      reply(routes.renew, () => ({ status: 202, body: { statusCode: 202, message: 'Domain order accepted', data: { order: renewOrder, domain: dom, replayed: false } } })),
      reply(routes.order, () => ok(renewOrder)),
    ];
    const r = await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: rules as never });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/domains/orders/${renewOrder.id}`), { timeout: 10000 });
    const before = quotes.length;
    await r.router.navigate({ href: '/domains/ada.dev?renewal=now' } as never);
    await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    await waitFor(() => expect(quotes.length).toBeGreaterThan(before), { timeout: 10000 });
  }, 60000);
});

describe('a price whose read again failed is not sent', () => {
  it('CHARGE_EXCEEDS_MAX, then the quote read again fails: Buy is off', async () => {
    let quotes = 0;
    const rules = [
      reply(routes.quote, () => {
        quotes += 1;
        return quotes === 1 ? ok(quote()) : answers.pending5xx(500);
      }),
      seq(routes.register, refused(409, 'CHARGE_EXCEEDS_MAX')).rule,
    ];
    const { dialog } = await openCheckout(rules);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, BUY));
    await waitFor(() => expect(quotes).toBeGreaterThan(1));
    expect(await within(dialog).findByText(strings['buy.priceFailed'], undefined, { timeout: 10000 })).toBeTruthy();
    // No price is known, so the button names none.
    await waitFor(() => expect(isOff(lastButton(dialog, strings['buy.ctaNoPrice']))).toBe(true));
    expect(within(dialog).queryByRole('button', { name: BUY })).toBeNull();
  });
});

describe('Add funds leaves the way back only when pressed', () => {
  it('a renewal with a short wallet: shown, no record; Add funds pressed, the record names this renewal', async () => {
    const rules = [reply(routes.quote, (req: FixtureRequest) => ok({ ...quote({ name: 'ada.dev', action: 'renew', total_cents: 1699, renewal_charge_cents: 1699 }), wallet_coverage: 'covers_nothing', years: Number(req.query.years ?? 1) }))];
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: rules as never });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const help = say('buy.walletShortHelp', { price: '$16.99' });
    await within(dialog).findByText(help, undefined, { timeout: 20000 });
    expect(commerce.readBuyResume()).toBeNull();
    await userEvent.setup().click(within(dialog).getByRole('link', { name: strings['buy.addFunds'] }));
    await waitFor(() => expect(commerce.readBuyResume()).toMatchObject({ domain: expect.stringMatching(/^\/domains\/ada\.dev\?renewal=now&co=1$/), title: 'ada.dev' }));
  });
});
