// Vitest: a domain whose lock Hoody keeps and whose transfer code it gets on request, its WHOIS privacy, the record types
// its DNS takes, and what the catalogue says of an ending at checkout: the privacy switch (saved, held, refused, not
// offered), the lock shown as managed, the request for the code (made, shown again from the domain read, withdrawn only
// while the API offers it), the editor offering only the record types the domain takes, the checkout always sending the
// privacy choice (an ending without privacy asks first), a renewal price at least twice the first year's said louder,
// the receipt's privacy line and the ending's owner rules.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { formatDate } from '@kit';
import { contactLimits } from './contactChecks';
import { table } from './data';
import { detailsOf } from './details.testing';
import { resetFixtureServer } from './fixtures';
import { EMPTY_CONTACT, NS_MAX, nsProblem, parseDomain, parseRecordLines, priorityRange, recordProblem, registerBody, renewJumps, renewYears, renewalTerms } from './logic';
import page from './page';
import { receiptPrivacy } from './parts/Order';
import { privacyWords } from './parts/Owner';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const refused = (status: number, code: string, data?: unknown): FixtureAnswer => ({ status, body: { statusCode: status, error: code, message: code, ...(data !== undefined ? { data } : {}) } });
const lost: FixtureAnswer = { status: 502, body: { statusCode: 502, error: 'Bad Gateway', message: 'lost' } };
const iso = (ms: number) => new Date(ms).toISOString();
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const t = ((key: keyof typeof strings, vars?: Record<string, string | number>) => say(key, vars)) as never;
const lastButton = (scope: HTMLElement, name: string | RegExp) => within(scope).getAllByRole('button', { name }).at(-1)!;
/** Ticks the registration agreement; its box is off until the price and the owner are read. */
const agree = async (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) => {
  const box = within(dialog).getByRole('checkbox', { name: /I accept the domain registration agreement/ });
  await waitFor(() => expect(box).toBeEnabled(), { timeout: 20000 });
  await user.click(box);
};
const ID = 'd00000000000000000000901';
const REQ = 'f30000000000000000000901';
const ATLAS_ID = 'c0a7150000000000000000a1';

/** One domain as the API's view sends it, by request (its lock kept by Hoody), with what a case changes. */
const viewOf = (o: Record<string, unknown> = {}) => ({
  id: ID, name: 'brook-lane.dev', tld: 'dev', status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: null, country: 'CA' },
  created_at: iso(Date.now() - 100 * DAY), registered_at: iso(Date.now() - 100 * DAY), expires_at: iso(Date.now() + 265 * DAY), transfer_lock: null,
  nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'not_reported', deadline_at: null, email_masked: null },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: iso(Date.now() + 230 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1 },
  dns: { zone_version: 2, etag: 'zone:v2', publish_status: 'published', published_at: iso(Date.now() - DAY), record_types: ['A', 'CNAME', 'MX', 'TXT'] },
  point: null, mail: null,
  whois_privacy: { enabled: true, status: 'active' },
  transfer_out: { method: 'by_request', request: null },
  ...o,
});
const requestRow = (o: Record<string, unknown> = {}) => ({
  id: REQ, status: 'requested', requested_at: iso(Date.now() - 2 * DAY), due_at: iso(Date.now() + 3 * DAY), masked_recipient: 'a***@example.com', code_works_after_unlock: true, can_cancel: true, sent_at: null, ...o,
});
/** The domain read answering each view in turn (the last one again after that). */
const reads = (...views: Record<string, unknown>[]) => {
  let n = 0;
  return reply(routes.domain, () => ok(views[Math.min(n++, views.length - 1)]));
};

describe('WHOIS privacy of a domain', () => {
  it('the row says on; the switch turned off sends whois_privacy false and the row then says off', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev' });
    expect((await screen.findAllByText(strings['privacy.label'], undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['privacy.off'])).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: strings['privacy.change'] }));
    const dialog = await screen.findByRole('dialog', { name: say('privacy.drawerTitle', { name: 'ada.dev' }) });
    expect((within(dialog).getByRole('switch', { name: strings['privacy.switch'] }) as HTMLInputElement).checked).toBe(true);
    await user.click(within(dialog).getByRole('switch', { name: strings['privacy.switch'] }));
    expect(within(dialog).getByText(strings['privacy.offNote'])).toBeTruthy();
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(strings['privacy.off'])).toBeTruthy();
  });

  it('an answer that never came is held with Check again; a refusal keeps the drawer and says it is not offered', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?privacy=1', rules: [reply(routes.whoisPrivacy, () => lost)] });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: say('privacy.drawerTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    await user.click(within(dialog).getByRole('switch', { name: strings['privacy.switch'] }));
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(say('held.privacy', { name: 'ada.dev' }))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
  });

  it('refused as not offered: the drawer stays and says so', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?privacy=1', rules: [reply(routes.whoisPrivacy, () => refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'whois_privacy' }))] });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: say('privacy.drawerTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    await user.click(within(dialog).getByRole('switch', { name: strings['privacy.switch'] }));
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await within(dialog).findByText(strings['privacy.notOffered'])).toBeTruthy();
  });

  it('not available for a domain: said so, with no switch; being applied says so', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reads(viewOf({ whois_privacy: { enabled: false, status: 'unavailable' } }))] });
    expect(await screen.findByText(strings['privacy.unavailable'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['privacy.change'] })).toBeNull();
    expect(privacyWords(t, { enabled: true, status: 'updating' })).toBe(strings['privacy.updatingOn']);
    expect(privacyWords(t, { enabled: false, status: 'active' })).toBe(strings['privacy.off']);
  });

  it('an owner confirmation not reported to Hoody says to follow the email if one comes', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reads(viewOf())] });
    expect(await screen.findByText(say('verify.notReportedNote', { name: 'brook-lane.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
  });
});

describe('a domain whose transfer code is got on request', () => {
  it('the lock reads on, managed by Hoody, with no Unlock; no code is shown here', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?tab=transfer' });
    expect((await screen.findAllByText(strings['lock.managed'], undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: strings['transfer.unlock'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['transfer.getCode'] })).toBeNull();
    expect(screen.getByRole('button', { name: strings['request.action'] })).toBeTruthy();
  });

  it('the overview says the lock is on, managed by Hoody', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev' });
    expect(within(await detailsOf(strings['ov.registration'])).getAllByText(strings['lock.managed']).length).toBeGreaterThan(0);
  });

  it('requesting the code sends the password; the request then shows from the domain read, and again after a reload', async () => {
    const bodies: unknown[] = [];
    let made: Record<string, unknown> | null = null;
    const rules = [
      reply(routes.transferCodeRequest, (req: FixtureRequest) => {
        bodies.push(req.body);
        made = requestRow({ requested_at: iso(Date.now()), due_at: iso(Date.now() + 5 * DAY) });
        return ok({ request: made }, 201);
      }),
      reply(routes.domain, () => ok(viewOf({ transfer_out: { method: 'by_request', request: made } }))),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['request.action'] }, { timeout: 20000 }));
    const dialog = await screen.findByRole('dialog', { name: say('request.title', { name: 'brook-lane.dev' }) });
    expect(within(dialog).getByText(strings['request.body'])).toBeTruthy();
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, strings['request.send']));
    const line = say('request.requested', { date: new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date()), email: 'a***@example.com', due: '' }).split(' by ')[0]!;
    expect(await screen.findByText((s) => s.startsWith(line.slice(0, 20)))).toBeTruthy();
    expect(bodies).toEqual([{ current_password: 'example-password' }]);
    expect(screen.queryByRole('button', { name: strings['request.action'] })).toBeNull();
    // A reload: a fresh page reads the domain and shows the same request (nothing else remembers it).
    cleanup();
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules });
    expect(await screen.findByText((s) => s.startsWith(line.slice(0, 20)), undefined, { timeout: 20000 })).toBeTruthy();
  });

  it('a request whose answer never came is held with Check again', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer&code=request', rules: [reads(viewOf()), reply(routes.transferCodeRequest, () => lost)] });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: say('request.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, strings['request.send']));
    expect(await screen.findByText(say('held.codeRequest', { name: 'brook-lane.dev' }))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
  });

  it('Cancel request shows only while the API offers it; pressed, it withdraws the request', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow({ can_cancel: false, status: 'in_progress' }) } }))] });
    expect(await screen.findByText((s) => s.startsWith('Requested on'), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['request.cancel'] })).toBeNull();
    cleanup();
    const deletes: string[] = [];
    let open = true;
    await renderPage(page, {
      path: '/domains/brook-lane.dev?tab=transfer',
      rules: [
        reply(routes.domain, () => ok(viewOf({ transfer_out: { method: 'by_request', request: open ? requestRow() : null } }))),
        reply(routes.transferCodeCancel, (req: FixtureRequest) => {
          deletes.push(req.path);
          open = false;
          return ok({ request: null });
        }),
      ],
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['request.cancel'] }, { timeout: 20000 }));
    await waitFor(() => expect(screen.queryByText((s) => s.startsWith('Requested on'))).toBeNull());
    expect(deletes.length).toBe(1);
    expect(screen.getByRole('button', { name: strings['request.action'] })).toBeTruthy();
  });

  it('sent before the unlock: the line says the code works once the domain is unlocked', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow({ status: 'sent', code_works_after_unlock: true, can_cancel: false }) } }))] });
    expect(await screen.findByText(say('request.sentAfterUnlock', { email: 'a***@example.com' }), undefined, { timeout: 20000 })).toBeTruthy();
  });

  it('asking the code of such a domain where it was shown before: the refusal says to request it here', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?tab=transfer', rules: [reply(routes.domain, () => ok(viewOf({ name: 'ada.dev', transfer_out: null, transfer_lock: true })))] });
    expect(await screen.findByRole('button', { name: strings['transfer.getCode'] }, { timeout: 20000 })).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: strings['transfer.getCode'] }));
    const dialog = await screen.findByRole('dialog', { name: say('code.title', { name: 'ada.dev' }) });
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, 'Show the code'));
    expect(await within(dialog).findByText(strings['code.refusal.byRequest'])).toBeTruthy();
  });
});

describe('record types a domain\'s DNS takes', () => {
  it('the add form lets only those types be chosen; the others are off, each saying the domain does not take it', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?tab=dns&record=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['dns.addTitle'] }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('button', { name: /Type/ }));
    const options = await screen.findAllByRole('option');
    const off = (label: string) => options.find((o) => (o.textContent ?? '').startsWith(label))?.getAttribute('aria-disabled') === 'true';
    expect(off('AAAA')).toBe(true);
    expect(off('SRV')).toBe(true);
    expect(off('CNAME')).toBe(false);
    expect(off('TXT')).toBe(false);
    expect(options.find((o) => (o.textContent ?? '').startsWith('AAAA'))?.textContent).toContain(say('dns.typesMissing', { types: 'AAAA' }));
  });

  it('every type is offered when the domain read names none', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['dns.addTitle'] }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('button', { name: /Type/ }));
    const options = await screen.findAllByRole('option');
    expect(options.filter((o) => o.getAttribute('aria-disabled') === 'true')).toEqual([]);
  });

  it('a line of a type the domain does not take is a problem before Replace; every type when the read says none', () => {
    const lines = '@ A 192.0.2.1\napi AAAA 2001:db8::1';
    expect(parseRecordLines(lines, 'ada.dev', ['A', 'CNAME', 'MX', 'TXT']).problems).toEqual([{ line: 2, key: 'text.problem.typeNotHere' }]);
    expect(parseRecordLines(lines, 'ada.dev').problems).toEqual([]);
    expect(parseDomain(viewOf())?.dns?.recordTypes).toEqual(['A', 'CNAME', 'MX', 'TXT']);
    expect(parseDomain(viewOf({ dns: { zone_version: 1, publish_status: 'published', published_at: null } }))?.dns?.recordTypes).toBeNull();
  });
});

describe('checkout: WHOIS privacy and the renewal price', () => {
  const capture = () => {
    const bodies: Record<string, unknown>[] = [];
    return { bodies, rule: reply(routes.register, (req: FixtureRequest) => { bodies.push(req.body as Record<string, unknown>); return refused(400, 'INSUFFICIENT_BALANCE'); }) };
  };
  it('an ending with privacy: included, on by default and always sent; turned off, sent off', async () => {
    const c = capture();
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com', rules: [c.rule] });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const sw = within(dialog).getByRole('switch', { name: strings['buy.privacy.included'] });
    expect((sw as HTMLInputElement).checked).toBe(true);
    const user = userEvent.setup();
    await agree(user, dialog);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(false));
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    await waitFor(() => expect(c.bodies.length).toBe(1));
    expect(c.bodies[0]).toMatchObject({ whois_privacy: true });
    expect(c.bodies[0]).not.toHaveProperty('accept_public_whois');
    await user.click(within(dialog).getByRole('switch', { name: strings['buy.privacy.included'] }));
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(false));
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    await waitFor(() => expect(c.bodies.length).toBe(2));
    expect(c.bodies[1]).toMatchObject({ whois_privacy: false });
  });

  it('an ending without privacy: said so, Buy waits for the acceptance, which is sent', async () => {
    const c = capture();
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.me', rules: [c.rule] });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.me' }, { timeout: 20000 });
    expect(within(dialog).getByText(say('buy.privacy.none', { tld: 'me' }))).toBeTruthy();
    const user = userEvent.setup();
    await agree(user, dialog);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(true));
    await user.click(within(dialog).getByText(strings['buy.privacy.accept']));
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(false));
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    await waitFor(() => expect(c.bodies.length).toBe(1));
    expect(c.bodies[0]).toMatchObject({ whois_privacy: false, accept_public_whois: true });
  });

  it('a catalogue that says nothing of privacy: no switch, nothing sent for it', async () => {
    const c = capture();
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules: [c.rule] });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    expect(within(dialog).queryByRole('switch', { name: /WHOIS privacy/ })).toBeNull();
    const user = userEvent.setup();
    await agree(user, dialog);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(false));
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    await waitFor(() => expect(c.bodies.length).toBe(1));
    expect(c.bodies[0]).not.toHaveProperty('whois_privacy');
  });

  it('a held send goes again with the privacy choice it was sent with (and without it when it had none)', () => {
    const base = { name: 'ada-studio.com', years: 1, owner: { kind: 'saved' as const, id: 'c70000000000000000000001' }, autoRenew: true, maxCents: 1899, key: 'hub-key-00000001' };
    expect(registerBody({ ...base, whoisPrivacy: false, acceptPublicWhois: true })).toMatchObject({ whois_privacy: false, accept_public_whois: true });
    expect(registerBody(base)).not.toHaveProperty('whois_privacy');
  });

  it('the renewal price next to the first year, louder at twice the first year or more', async () => {
    expect(renewJumps(299, 3999)).toBe(true);
    expect(renewJumps(1899, 1899)).toBe(false);
    expect(renewJumps(null, 3999)).toBe(false);
    await renderPage(page, { path: '/domains/tlds' });
    expect((await screen.findAllByText('.shop', undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    // Louder: the words stand under the price; an equal renewal is the price alone.
    const cell = (price: string) => screen.getAllByText(price).map((x) => x.closest('td, [role="gridcell"]')?.textContent ?? '');
    expect(cell('$39.99').some((x) => x.includes(strings['price.renewJump']))).toBe(true);
    expect(cell('$18.99').some((x) => x.includes(strings['price.renewJump']))).toBe(false);
  });

  it('the price list marks the endings with privacy included, once the catalogue says it', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/tlds' });
    expect((await screen.findAllByText(strings['price.privacyIncluded'], undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/tlds' });
    expect((await screen.findAllByText('.shop', undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['price.privacyIncluded'])).toBeNull();
    // No empty column either.
    expect(screen.queryAllByText(strings['col.privacy'])).toEqual([]);
  });
});

describe('the receipt of a registration and the owner rules of an ending', () => {
  it('a registration done says its WHOIS privacy is requested, never that it is hidden', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com' });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await agree(user, dialog);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(false));
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    expect(await screen.findByText(strings['receipt.privacyRequested'], undefined, { timeout: 20000 })).toBeTruthy();
  });

  it('plain letters only: an accent is named with its plain spelling; the whole name and the postal code are held to the ending', () => {
    const rules = { asciiOnly: true, ownerNameMax: 20, postcodeRequired: true };
    const f = { ...EMPTY_CONTACT, firstName: 'Hoódy', lastName: 'Example', email: 'a@example.com', phone: '+1.4165550123', address1: '1 Road', city: 'Toronto', postalCode: 'M5X 1A9', country: 'CA' };
    expect(contactLimits(f, rules).firstName).toEqual({ key: 'contact.problem.plainLetters', vars: { plain: 'Hoody' } });
    expect(contactLimits(f, null).firstName).toBeUndefined();
    expect(contactLimits({ ...f, firstName: 'Adalberta Maria', lastName: 'Examplesson' }, rules).lastName).toEqual({ key: 'contact.problem.nameLong', vars: { max: 20 } });
    expect(contactLimits({ ...f, firstName: 'Ada', postalCode: 'M5X_1A9' }, rules).postalCode).toEqual({ key: 'contact.problem.postcodeShape' });
  });
});

describe('more of the same flows', () => {
  it('asked where the code was shown before: once refused, the domain is read again and the request is offered', async () => {
    // The domain shows its code here until the API has refused it once (then it reads as by request).
    let refusedOnce = false;
    const rules = [
      reply(routes.domain, () => ok(refusedOnce ? viewOf() : viewOf({ transfer_out: null, transfer_lock: true }))),
      reply(routes.authCode, () => {
        refusedOnce = true;
        return refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'transfer_code_by_request' });
      }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer&code=1', rules });
    const dialog = await screen.findByRole('dialog', { name: say('code.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, 'Show the code'));
    expect(await within(dialog).findByText(strings['code.refusal.byRequest'])).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('button', { name: strings['request.action'] }, { timeout: 10000 })).toBeTruthy();
  });

  it('within 60 days after an owner change, the request says the day it can be made', async () => {
    const until = iso(Date.now() + 20 * DAY);
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer&code=request', rules: [reads(viewOf()), reply(routes.transferCodeRequest, () => refused(409, 'DOMAIN_TRANSFER_PROHIBITED', { reason: 'change_of_registrant_lock', until }))] });
    const dialog = await screen.findByRole('dialog', { name: say('request.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, strings['request.send']));
    expect(await within(dialog).findByText((s) => s.startsWith('You can unlock it after'))).toBeTruthy();
  });

  it('a cancel too late (the domain is being unlocked) says so; one already withdrawn just reads the domain again', async () => {
    let state: 'late' | 'gone' = 'late';
    let open = true;
    const rules = [
      reply(routes.domain, () => ok(viewOf({ transfer_out: { method: 'by_request', request: open ? requestRow() : null } }))),
      reply(routes.transferCodeCancel, () => {
        if (state === 'late') return refused(409, 'DOMAIN_OPERATION_IN_PROGRESS');
        open = false;
        return refused(404, 'DOMAIN_NOT_FOUND');
      }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['request.cancel'] }, { timeout: 20000 }));
    expect(await screen.findByText(strings['request.cancelLate'])).toBeTruthy();
    state = 'gone';
    await user.click(screen.getByRole('button', { name: strings['request.cancel'] }));
    expect(await screen.findByRole('button', { name: strings['request.action'] }, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText(strings['refusal.DOMAIN_NOT_FOUND'])).toBeNull();
  });

  it('an ending without privacy the page did not know of: the refusal asks to accept the note, the catalogue is read again', async () => {
    let tldReads = 0;
    const rules = [
      reply(routes.tlds, () => { tldReads += 1; return ok({ items: [{ tld: 'com', modes: ['own_name'], currency: 'USD', register_cents: 1899, renew_cents: 1899, post_expiry_renew_cents: 1899, restore_cents: 9999, first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false }] }); }),
      reply(routes.register, () => refused(400, 'REGISTRATION_AGREEMENT_REQUIRED', { field: 'accept_public_whois' })),
    ];
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await agree(user, dialog);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(false));
    const before = tldReads;
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    expect(await within(dialog).findByText(strings['buy.privacy.acceptFirst'])).toBeTruthy();
    await waitFor(() => expect(tldReads).toBeGreaterThan(before));
  });

  it('a request refused because the code is shown here after all: never "request it on this tab"; the domain is read again', async () => {
    let shownHere = false;
    const rules = [
      reply(routes.domain, () => ok(shownHere ? viewOf({ transfer_out: { method: 'code', request: null }, transfer_lock: true }) : viewOf())),
      reply(routes.transferCodeRequest, () => {
        shownHere = true;
        return refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'transfer_code_request' });
      }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer&code=request', rules });
    const dialog = await screen.findByRole('dialog', { name: say('request.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, strings['request.send']));
    expect(await within(dialog).findByText(strings['refusal.DOMAIN_ACTION_NOT_OFFERED'])).toBeTruthy();
    expect(within(dialog).queryByText(strings['code.refusal.byRequest'])).toBeNull();
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('button', { name: strings['transfer.getCode'] }, { timeout: 10000 })).toBeTruthy();
  });

  it('the last request refused: one friendly line, no reason from the server, and a new request can be asked', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow({ status: 'refused', can_cancel: false }) } }))] });
    expect(await screen.findByText(strings['request.refusedLine'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(strings['request.lastStatus'])).toBeTruthy();
    // The label says "Your last request" once; the value does not say it again.
    expect(screen.getAllByText((s) => s.includes(strings['request.lastStatus'])).length).toBe(1);
    expect(screen.getByRole('button', { name: strings['request.action'] })).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['request.cancel'] })).toBeNull();
  });

  it('the code sent: "Sent to the owner\'s email on <date>", for a request done and one whose code was sent', async () => {
    const sentAt = iso(Date.now() - 3 * DAY);
    const date = new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(sentAt));
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow({ status: 'completed', can_cancel: false, code_works_after_unlock: false, sent_at: sentAt }) } }))] });
    const line = await screen.findByText((s) => s.startsWith("Sent to the owner's email on"), undefined, { timeout: 20000 });
    expect(line.textContent).toContain(date);
    expect(line.textContent).toBe(say('request.sentOn', { date: formatDate(sentAt) }));
    expect(screen.getByText(strings['request.lastStatus'])).toBeTruthy();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow({ status: 'sent', can_cancel: false, code_works_after_unlock: false, sent_at: sentAt }) } }))] });
    expect(await screen.findByText((s) => s.startsWith("Sent to the owner's email on"), undefined, { timeout: 20000 })).toBeTruthy();
    // A request whose code was sent is the last one (no longer being worked on).
    expect(screen.getByText(strings['request.lastStatus'])).toBeTruthy();
  });

  it('sent_at is required in a request: a read without it is not one the page reads', () => {
    const { sent_at: _s, ...noSentAt } = requestRow();
    expect(parseDomain(viewOf({ transfer_out: { method: 'by_request', request: noSentAt } }))).toBeNull();
    expect(parseDomain(viewOf({ transfer_out: { method: 'by_request', request: requestRow() } }))?.transferOut?.request?.sentAt).toBeNull();
  });

  it('the code sent, its date not in the read yet (sent_at null): the line without a date', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow({ status: 'sent', can_cancel: false, code_works_after_unlock: false }) } }))] });
    expect(await screen.findByText(say('request.sent', { email: 'a***@example.com' }), undefined, { timeout: 20000 })).toBeTruthy();
  });

  it('a paused domain: the request is off and says why', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ holds: [{ kind: 'abuse', since: iso(Date.now() - DAY) }] }))] });
    const b = await screen.findByRole('button', { name: strings['request.action'] }, { timeout: 20000 });
    expect(isOff(b)).toBe(true);
  });

  it('the privacy choice kept across Add funds comes back as it was chosen', async () => {
    await renderPage(page, { state: 'byRequest', path: `/domains/new?quote=ada-studio.com&co=${encodeURIComponent('1-1-w0-personal-0001')}` });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    expect((within(dialog).getByRole('switch', { name: strings['buy.privacy.offNote'] }) as HTMLInputElement).checked).toBe(false);
  });

  it('a held order sent again after a reload goes with the privacy choice it was sent with', async () => {
    const bodies: Record<string, unknown>[] = [];
    const rules = [reply(routes.register, (req: FixtureRequest) => { bodies.push(req.body as Record<string, unknown>); return lost; })];
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com', rules });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('switch', { name: strings['buy.privacy.included'] }));
    await agree(user, dialog);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(false));
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    expect(await within(dialog).findByText(say('held.buy', { name: 'ada-studio.com' }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(bodies[0]).toMatchObject({ whois_privacy: false });
    cleanup();
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com', rules });
    const again = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    await within(again).findByText(say('held.buy', { name: 'ada-studio.com' }), undefined, { timeout: 10000 });
    // The held order's own choice shows (off), not the default.
    expect((within(again).getByRole('switch', { name: strings['buy.privacy.offNote'] }) as HTMLInputElement).checked).toBe(false);
    const u2 = userEvent.setup();
    await u2.click(lastButton(again, strings['buy.again']));
    const title = say('buy.againTitle', { name: 'ada-studio.com' });
    const ask = await screen.findByRole('alertdialog', { name: title }).catch(() => screen.findByRole('dialog', { name: title }));
    await u2.click(within(ask).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toEqual(bodies[0]);
  });

  it('the louder renewal price shows in the checkout and in the check results too', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-labs.shop' });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-labs.shop' }, { timeout: 20000 });
    expect((await within(dialog).findAllByRole('button', { name: '$39.99' })).length).toBeGreaterThan(0);
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/new' });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Names' }, { timeout: 20000 }), 'ada-labs.shop ada-studio.com');
    await user.click(screen.getByRole('button', { name: 'Check' }));
    expect((await screen.findAllByRole('button', { name: '$39.99' }, { timeout: 10000 })).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: '$18.99' })).toEqual([]);
  });

  it('the check results mark the names whose ending includes WHOIS privacy, once the catalogue says it', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/new' });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Names' }, { timeout: 20000 }), 'ada-studio.com');
    await user.click(screen.getByRole('button', { name: 'Check' }));
    expect((await screen.findAllByText(strings['price.privacyIncluded'], undefined, { timeout: 10000 })).length).toBeGreaterThan(0);
  });

  it('a new owner at checkout is held to the ending\'s plain-letters rule before anything is sent', async () => {
    const bodies: unknown[] = [];
    const rules = [
      reply(routes.tlds, () => ok({ items: [{ tld: 'com', modes: ['own_name'], currency: 'USD', register_cents: 1899, renew_cents: 1899, post_expiry_renew_cents: 1899, restore_cents: 9999, first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false, whois_privacy: true, contact_rules: { ascii_only: true, owner_name_max: 128, postcode_required: true } }], whois_privacy_default: true })),
      reply(routes.register, (req: FixtureRequest) => { bodies.push(req.body); return lost; }),
    ];
    await renderPage(page, { state: 'empty', path: '/domains/new?quote=ada-studio.com', rules });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(await within(dialog).findByLabelText(strings['contact.f.firstName'], undefined, { timeout: 10000 }), 'Hoódy');
    await agree(user, dialog);
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    expect(await within(dialog).findByText(say('contact.problem.plainLetters', { plain: 'Hoody' }))).toBeTruthy();
    expect(bodies).toEqual([]);
  });

  it('an owner\'s address change is held to the ending\'s plain-letters rule', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?owner=address' });
    const dialog = await screen.findByRole('dialog', { name: /^Address of the owner of ada\.dev/ }, { timeout: 20000 });
    const user = userEvent.setup();
    const city = await within(dialog).findByLabelText(strings['contact.f.city']);
    await user.clear(city);
    await user.type(city, 'Zürich');
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await within(dialog).findByText(say('contact.problem.plainLetters', { plain: 'Zurich' }))).toBeTruthy();
  });
});

describe('back to Hoody DNS', () => {
  it('choosing Hoody DNS on a domain served by its own nameservers says it can take a few minutes; a domain already on Hoody DNS does not', async () => {
    await renderPage(page, { path: '/domains/granite-labs.net?nameservers=1' });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'granite-labs.net' }) }, { timeout: 20000 });
    expect(within(dialog).queryByText(strings['ns.backWait'])).toBeNull();
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: new RegExp(`^${strings['ns.hoody']}`) }));
    expect(await within(dialog).findByText(strings['ns.backWait'])).toBeTruthy();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1' });
    const own = await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    expect(within(own).queryByText(strings['ns.backWait'])).toBeNull();
    expect(within(own).getByText(strings['ns.hoodyNote'])).toBeTruthy();
  });
});

const rawRec = (n: number, type: string, name: string, value: string) => ({
  id: `d5${n.toString(16).padStart(22, '0')}`, type, name, value, priority: null, weight: null, port: null, ttl: 3600, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
});

describe('a request whose code was sent, and the lock words', () => {
  const sentRow = () => requestRow({ status: 'sent', can_cancel: false, code_works_after_unlock: false, sent_at: iso(Date.now() - DAY) });
  it('the code sent: a new request can be asked (one POST), the sent one shows as the last request', async () => {
    const posts: unknown[] = [];
    const rules = [
      reads(viewOf({ transfer_out: { method: 'by_request', request: sentRow() } })),
      reply(routes.transferCodeRequest, (req: FixtureRequest) => { posts.push(req.body); return ok({ request: requestRow({ id: 'f30000000000000000000902', requested_at: iso(Date.now()) }) }, 201); }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules });
    const b = await screen.findByRole('button', { name: strings['request.action'] }, { timeout: 20000 });
    expect(isOff(b)).toBe(false);
    expect(screen.getByText(strings['request.lastStatus'])).toBeTruthy();
    expect(screen.getByText(strings['request.step1Sent'])).toBeTruthy();
    const user = userEvent.setup();
    await user.click(b);
    const dialog = await screen.findByRole('dialog', { name: say('request.title', { name: 'brook-lane.dev' }) });
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, strings['request.send']));
    await waitFor(() => expect(posts).toHaveLength(1));
  });

  it('a new request held after a lost answer: a read still showing the sent one does not free it', async () => {
    const rules = [reads(viewOf({ transfer_out: { method: 'by_request', request: sentRow() } })), reply(routes.transferCodeRequest, () => lost)];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer&code=request', rules });
    const dialog = await screen.findByRole('dialog', { name: say('request.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, strings['request.send']));
    expect(await screen.findByText(say('held.codeRequest', { name: 'brook-lane.dev' }))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    await new Promise((res) => setTimeout(res, 300));
    expect(screen.getByText(say('held.codeRequest', { name: 'brook-lane.dev' }))).toBeTruthy();
  });

  it('a new request is proved only by one being worked on that is not the request shown at the press', () => {
    const ident = table.changes.transferCodeRequest.identity({ domain: 'brook-lane.dev', password: '', prior: REQ });
    expect(ident).toMatchObject({ prior: REQ });
    const read = (request: Record<string, unknown>) => parseDomain(viewOf({ name: 'brook-lane.dev', transfer_out: { method: 'by_request', request } }))!;
    expect(table.changes.transferCodeRequest.proves(ident, [[read(requestRow({ id: REQ, status: 'requested' }))]])).toBeUndefined();
    expect(table.changes.transferCodeRequest.proves(ident, [[read(sentRow())]])).toBeUndefined();
    expect(table.changes.transferCodeRequest.proves(ident, [[read(requestRow({ id: 'f30000000000000000000902' }))]])).toBe('applied');
  });

  it('unlocked for the transfer: never "managed" there; while worked on it reads managed by Hoody', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: sentRow() } }))] });
    expect(await screen.findByText(strings['lock.unlockedForTransfer'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(strings['transfer.lockNoteUnlocked'])).toBeTruthy();
    expect(screen.queryByText(strings['lock.managed'])).toBeNull();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow() } }))] });
    expect(await screen.findByText(strings['lock.managed'], undefined, { timeout: 20000 })).toBeTruthy();
  });

  it('Cancel names the request it withdraws; one changed elsewhere is said so and read again', async () => {
    const queries: Record<string, string>[] = [];
    let changed = false;
    const rules = [
      reply(routes.domain, () => ok(viewOf({ transfer_out: { method: 'by_request', request: changed ? requestRow({ id: 'f30000000000000000000903' }) : requestRow() } }))),
      reply(routes.transferCodeCancel, (req: FixtureRequest) => {
        queries.push(req.query as Record<string, string>);
        changed = true;
        return refused(409, 'DOMAIN_OPERATION_IN_PROGRESS', { reason: 'request_changed' });
      }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['request.cancel'] }, { timeout: 20000 }));
    expect(await screen.findByText(strings['request.cancelChanged'])).toBeTruthy();
    expect(queries[0]).toMatchObject({ request_id: REQ });
    expect(screen.queryByText(strings['request.cancelLate'])).toBeNull();
  });

  it('a cancel refused because the domain was unlocked for it says it is too late, never "changed" or "being sent", and reads the domain again', async () => {
    let domainReads = 0;
    let refusedAt = -1;
    const rules = [
      reply(routes.domain, () => { domainReads += 1; return ok(viewOf({ transfer_out: { method: 'by_request', request: requestRow() } })); }),
      reply(routes.transferCodeCancel, () => { refusedAt = domainReads; return refused(409, 'DOMAIN_OPERATION_IN_PROGRESS', { reason: 'unlocked_for_transfer' }); }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['request.cancel'] }, { timeout: 20000 }));
    expect(await screen.findByText(strings['request.cancelLate'])).toBeTruthy();
    expect(screen.queryByText(strings['request.cancelChanged'])).toBeNull();
    expect(screen.queryByText(strings['request.cancelSending'])).toBeNull();
    await waitFor(() => expect(domainReads).toBeGreaterThan(refusedAt));
  });
});

describe('privacy, receipt and renewal fixes', () => {
  it('privacy refused for good: the domain is read again and the switch goes', async () => {
    let refusedOnce = false;
    const rules = [
      reply(routes.domain, () => ok(viewOf(refusedOnce ? { whois_privacy: { enabled: true, status: 'unavailable' } } : {}))),
      reply(routes.whoisPrivacy, () => { refusedOnce = true; return refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'whois_privacy' }); }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?privacy=1', rules });
    const dialog = await screen.findByRole('dialog', { name: say('privacy.drawerTitle', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('switch', { name: strings['privacy.switch'] }));
    await user.click(lastButton(dialog, strings['renew.save']));
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['privacy.change'] })).toBeNull(), { timeout: 10000 });
    expect(await screen.findByText(strings['privacy.unavailable'])).toBeTruthy();
  });

  it('a registration with privacy declined: the receipt says off, also while it is being applied', () => {
    expect(receiptPrivacy(t, 'x.dev', { enabled: false, status: 'updating' })).toBe(strings['privacy.off']);
    expect(receiptPrivacy(t, 'x.dev', { enabled: true, status: 'updating' })).toBe(strings['receipt.privacyRequested']);
  });

  it('a renewal under way: no Renew now, the row leads to Orders; expired, a band says so instead of Renew now', async () => {
    const underway = { auto_renew: true, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: true, wallet_coverage: null, years: null, renewing: true };
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reads(viewOf({ renewal: underway }))] });
    expect(within(await detailsOf(strings['ov.renewal'])).getByText(strings['renew.underway'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['renew.now'] })).toBeNull();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reads(viewOf({ status: 'expired', expires_at: iso(Date.now() - 3 * DAY), renewal: underway }))] });
    expect(await screen.findByText(say('renew.underwayBand', { name: 'brook-lane.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['renew.expiredAction'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['renew.now'] })).toBeNull();
  });

  it('the domain\'s own renewal bounds win: an ending off the catalogue with a 5-year ceiling, 3 years held, renews at most 2', () => {
    const now = Date.now();
    const d = parseDomain(viewOf({
      expires_at: iso(now + 3 * 365 * DAY - 10 * DAY),
      renewal: { auto_renew: true, renew_lead_days: 35, renews_at: null, charge_cents: 1699, will_renew: true, wallet_coverage: null, years: 1, min_years: 1, max_years: 5, term_ceiling_years: 5, grace_days: 30, grace_renewal_online: null },
    }))!;
    const terms = renewalTerms(d, undefined, now);
    expect(terms?.maxYears).toBe(5);
    expect(terms?.ceilingYears).toBe(5);
    expect(renewYears(d.expiresAt, terms, false, now).max).toBe(2);
    // The longest order alone (5) is no ceiling: without the registry's, up to 5 more fit under today plus 10.
    expect(renewYears(d.expiresAt, { ...terms!, ceilingYears: null }, false, now).max).toBe(5);
  });
});

describe('owner rules, nameservers and DNS limits', () => {
  const catalogueRules = () => reply(routes.tlds, () => ok({
    items: [{ tld: 'com', modes: ['own_name'], currency: 'USD', register_cents: 1899, renew_cents: 1899, post_expiry_renew_cents: 1899, restore_cents: 9999, first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false, whois_privacy: true, contact_rules: { ascii_only: true, owner_name_max: 128, postcode_required: true } }],
    whois_privacy_default: true,
  }));
  const savedJose = () => reply(routes.contacts, () => ok({ items: [{
    id: 'c70000000000000000000009', label: 'Personal', is_default: true, first_name: 'José', last_name: 'Example', organization: null, email: 'jose@example.com', phone: '+1.4165550123',
    address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
  }] }));
  it('a saved owner the ending\'s rules refuse: Buy is off before the press, the field is named with its plain spelling', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules: [catalogueRules(), savedJose()] });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    expect(await within(dialog).findByText(say('buy.owner.rulesProblem', { field: strings['contact.f.firstName'], problem: say('contact.problem.plainLetters', { plain: 'Jose' }) }))).toBeTruthy();
    const user = userEvent.setup();
    await agree(user, dialog);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(true));
    expect(within(dialog).getAllByText(strings['buy.off.ownerRules']).length).toBeGreaterThan(0);
  });

  it('a contact detail refused by the API: the field is named, never the generic advice', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules: [reply(routes.register, () => refused(400, 'DOMAIN_CONTACT_INVALID', { field: 'first_name' }))] });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await agree(user, dialog);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy \S+ for/))).toBe(false));
    await user.click(lastButton(dialog, /^Buy \S+ for/));
    expect(await within(dialog).findByText(say('buy.ownerFieldRefused', { field: strings['contact.f.firstName'] }))).toBeTruthy();
  });

  it('nameservers: the domain\'s own most (6) is checked before sending; a refusal naming it says the count', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?nameservers=1', rules: [reads(viewOf({ nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'], max_hosts: 6 } }))] });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    expect(within(dialog).getByText(say('ns.hostsHelp', { min: 2, max: 6 }))).toBeTruthy();
    const box = within(dialog).getByRole('textbox', { name: /^Nameservers/ }) as HTMLTextAreaElement;
    const user = userEvent.setup();
    await user.clear(box);
    await user.type(box, Array.from({ length: 7 }, (_, i) => `ns${i + 1}.example.net`).join('\n'));
    await user.click(lastButton(dialog, strings['renew.save']));
    expect((await within(dialog).findAllByText(say('ns.problem.many', { max: 6 }))).length).toBeGreaterThan(0);
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/brook-lane.dev?nameservers=1', rules: [reads(viewOf({ nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] } })), reply(routes.nameservers, () => refused(400, 'DOMAIN_NAME_INVALID', { field: 'hosts', max: 6 }))] });
    const again = await screen.findByRole('dialog', { name: say('ns.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const box2 = within(again).getByRole('textbox', { name: /^Nameservers/ }) as HTMLTextAreaElement;
    await user.clear(box2);
    await user.type(box2, Array.from({ length: 7 }, (_, i) => `ns${i + 1}.example.net`).join('\n'));
    await user.click(lastButton(again, strings['renew.save']));
    expect(await within(again).findByText(say('ns.problem.many', { max: 6 }))).toBeTruthy();
    expect(within(again).queryByText(strings['ns.refused.hosts'])).toBeNull();
  });

  it('the nameservers\' most is read from `nameservers.max_hosts`; without it the page keeps 13', () => {
    const read = (ns: Record<string, unknown>) => parseDomain(viewOf({ nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'], ...ns } }))!;
    expect(read({ max_hosts: 6 }).nameservers?.maxHosts).toBe(6);
    expect(read({}).nameservers?.maxHosts ?? NS_MAX).toBe(13);
    const seven = Array.from({ length: 7 }, (_, i) => `ns${i + 1}.example.net`);
    expect(nsProblem(seven, read({ max_hosts: 6 }).nameservers?.maxHosts ?? NS_MAX)?.key).toBe('ns.problem.many');
    expect(nsProblem(seven, read({}).nameservers?.maxHosts ?? NS_MAX)).toBeNull();
  });

  it('MX priority: the domain\'s range (1 to 32767) is checked in the form and the text editor', async () => {
    const range = { min: 1, max: 32767 };
    expect(recordProblem({ type: 'MX', name: '@', value: 'mx.example.net', priority: 0 }, 'x.dev', range)?.key).toBe('dns.problem.priority');
    expect(recordProblem({ type: 'MX', name: '@', value: 'mx.example.net', priority: 0 }, 'x.dev')).toBeNull();
    expect(parseRecordLines('@ MX 0 mx.example.net', 'x.dev', undefined, range).problems).toEqual([{ line: 1, key: 'dns.problem.priority' }]);
    expect(priorityRange(parseDomain(viewOf({ dns: { zone_version: 2, publish_status: 'published', published_at: null, record_types: ['A', 'CNAME', 'MX', 'TXT'], priority_min: 1, priority_max: 32767 } }))!)).toEqual(range);
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=dns&records=text', rules: [
      reads(viewOf({ dns: { zone_version: 2, etag: 'zone:v2', publish_status: 'published', published_at: null, record_types: ['A', 'CNAME', 'MX', 'TXT'], priority_min: 1, priority_max: 32767 } })),
      reply(routes.records, () => ok({ items: [], zone_version: 2, etag: 'zone:v2' })),
    ] });
    const dialog = await screen.findByRole('dialog', { name: strings['text.title'] }, { timeout: 20000 });
    const box = within(dialog).getByRole('textbox', { name: /^Records/ }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: '@ MX 0 mx.example.net' } });
    expect(await within(dialog).findByText(say('dns.problem.priority', { min: 1, max: 32767 }))).toBeTruthy();
  });

  it('a replace over the zone\'s most: the refusal says to remove lines, with the most', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text', rules: [reply(routes.recordsReplace, () => refused(409, 'DNS_RECORD_LIMIT_REACHED', { max: 20 }))] });
    const dialog = await screen.findByRole('dialog', { name: strings['text.title'] }, { timeout: 20000 });
    const box = within(dialog).getByRole('textbox', { name: /^Records/ }) as HTMLTextAreaElement;
    await waitFor(() => expect(box.value).toContain('mx1.example.net'));
    fireEvent.change(box, { target: { value: `${box.value}\nfiles A 192.0.2.21` } });
    const user = userEvent.setup();
    await user.click(lastButton(dialog, strings['text.replace']));
    expect(await within(dialog).findByText(say('text.refused.limit', { max: 20 }))).toBeTruthy();
  });

  it('a proved held replace keeps a half-typed line: the editor stays open with it', async () => {
    let items = [rawRec(1, 'A', 'files', '192.0.2.1')];
    let zone = 8;
    let landed: (() => void) | null = null;
    const rules = [
      reply(routes.records, () => ok({ items, zone_version: zone, etag: `zone:v${zone}` })),
      reply(routes.recordsReplace, (req: FixtureRequest) => {
        const b = req.body as { records: { type: string; name: string; value: string }[] };
        landed = () => {
          items = b.records.map((x, i) => rawRec(50 + i, x.type, x.name, x.value));
          zone = 9;
        };
        return lost;
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text', rules });
    const dialog = await screen.findByRole('dialog', { name: strings['text.title'] }, { timeout: 20000 });
    const user = userEvent.setup();
    const box = within(dialog).getByRole('textbox', { name: /^Records/ }) as HTMLTextAreaElement;
    await waitFor(() => expect(box.value).toContain('files A 192.0.2.1'));
    await user.type(box, '{End}{Enter}docs A 192.0.2.2');
    await user.click(lastButton(dialog, strings['text.replace']));
    await screen.findAllByText(/^Check again$/, undefined, { timeout: 10000 });
    const area = () => document.querySelector('textarea') as HTMLTextAreaElement | null;
    // A line that is not a record yet (no value): it leaves the records sent unchanged.
    await user.type(area()!, '{End}{Enter}mail MX');
    (landed as (() => void) | null)?.();
    await user.click(screen.getAllByText(/^Check again$/).at(-1)!.closest('button')!);
    await waitFor(() => expect(screen.queryAllByText(/^Check again$/)).toHaveLength(0), { timeout: 10000 });
    await new Promise((res) => setTimeout(res, 300));
    expect(area()).not.toBeNull();
    expect(area()!.value).toContain('mail MX');
  });

  it('pointing refused because the domain\'s DNS is full: one friendly line with the most', async () => {
    const rules = [reply(routes.point, () => refused(409, 'DNS_RECORD_LIMIT_REACHED', { max: 20 }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: strings['point.port'] }, { timeout: 20000 }), '{Control>}a{/Control}8080');
    await user.tab();
    const go = () => screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
    await waitFor(() => expect(isOff(go())).toBe(false), { timeout: 5000 });
    await user.click(go());
    expect(await screen.findByText(say('point.dnsFull', { max: 20 }))).toBeTruthy();
  });

  it('a held point sent with no path is not proved by a read of the same point at a path', () => {
    const ident = table.changes.point.identity({ domain: 'brook-lane.dev', computerId: ATLAS_ID, port: 3000, apex: 'none', replaceConflicts: false, program: 'http', prev: null });
    expect(ident).toMatchObject({ path: null });
    const atApp = parseDomain(viewOf({ point: { computer_id: ATLAS_ID, host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: '/app' } }))!;
    const atRoot = parseDomain(viewOf({ point: { computer_id: ATLAS_ID, host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: null } }))!;
    expect(table.changes.point.proves(ident, [[atApp]])).toBeUndefined();
    expect(table.changes.point.proves(ident, [[atRoot]])).toBe('applied');
  });
});
