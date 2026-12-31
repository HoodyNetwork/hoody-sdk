// Vitest: Point serves www only until the API offers the redirect of the domain itself (limits apex_redirect_enabled),
// and the cases beside it (email host case, address1 length, the old route's date after a re-point).
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { contactLimits, withoutOptionalPostcode } from './contactChecks';
import { table } from './data';
import { detailsOf } from './details.testing';
import { resetFixtureServer } from './fixtures';
import { contactBody, contactChanges, contactProblems, parseContacts, parseDomain, parseLimits, type ContactFields } from './logic';
import page from './page';
import { answerOutdated } from './parts/Point';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const LIMITS = { registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 3, max: 20 }, years_per_order: { max: 3 }, dns_writes_enabled: true, point_enabled: true, purchase_enabled: true };
const ADA = (apex: 'redirect' | 'none') => ({
  id: hex('d0', 1), name: 'ada.dev', tld: 'dev', https_only: true, status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: null, last_name: null, organization: null, email: null, country: 'CA' }, created_at: '2026-01-01T00:00:00.000Z', registered_at: '2026-01-01T00:00:00.000Z',
  expires_at: '2027-01-27T00:00:00.000Z', transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2026-12-23T00:00:00.000Z', charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term' },
  dns: { zone_version: 8, etag: 'zone:v8', publish_status: 'published', published_at: '2026-12-06T12:00:00.000Z' },
  point: { computer_id: fixtureWorld.computer('atlas').id, host: 'www', apex, status: 'active', port: 3000, program: 'http', target_path: null }, mail: null,
});
const rec = (n: number, type: string, name: string, value: string, managed: string | null = null) => ({
  id: hex('d5', n), type, name, value, priority: null, weight: null, port: null, ttl: null, managed_by: managed, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
});
const goNow = () => screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
const portField = () => screen.findByRole('textbox', { name: strings['point.port'] });

describe('Point serves www only until the redirect is offered', () => {
  it('parses apex_redirect_enabled (null when an older API leaves it out)', () => {
    expect(parseLimits({ ...LIMITS, apex_redirect_enabled: false })?.apexRedirect).toBe(false);
    expect(parseLimits({ ...LIMITS, apex_redirect_enabled: true })?.apexRedirect).toBe(true);
    expect(parseLimits(LIMITS)?.apexRedirect).toBeNull();
  });

  it('not offered: no checkbox, the page says www only, an own @ A record is not in the way, and the press sends apex none', async () => {
    const bodies: Record<string, unknown>[] = [];
    const rules = [
      reply(routes.limits, () => ok({ ...LIMITS, apex_redirect_enabled: false })),
      reply(routes.domain, () => ok(ADA('none'))),
      reply(routes.records, () => ok({ items: [rec(1, 'A', '@', '192.0.2.9'), rec(2, 'CNAME', 'www', 'p-1.example.net', 'point')], zone_version: 8, etag: 'zone:v8' })),
      reply(routes.point, (req: FixtureRequest) => {
        bodies.push(req.body as Record<string, unknown>);
        return ok({ point: ADA('none').point, publish_status: 'published', https_only: true });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    expect(await screen.findByText(strings['point.wwwOnly'].replaceAll('{{name}}', 'ada.dev'))).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: strings['point.apexLabel'].replaceAll('{{name}}', 'ada.dev') })).toBeNull();
    expect(screen.getByText(strings['point.apex.notServed'])).toBeTruthy();
    expect(screen.queryByText(/in the way/)).toBeNull();
    await user.type(await portField(), '{Control>}a{/Control}8080');
    await user.tab();
    await waitFor(() => expect(isOff(goNow())).toBe(false), { timeout: 5000 });
    await user.click(goNow());
    await waitFor(() => expect(bodies.length).toBe(1));
    expect(bodies[0]).toMatchObject({ apex: 'none', port: 8080 });
  });

  it('offered: the checkbox shows and starts from the point (Sends ada.dev to www.ada.dev)', async () => {
    await renderPage(page, { state: 'apexRedirect', path: '/domains/ada.dev?tab=point' });
    const box = (await screen.findByRole('checkbox', { name: strings['point.apexLabel'].replaceAll('{{name}}', 'ada.dev') })) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(screen.getByText(strings['point.apex.redirect'].replaceAll('{{name}}', 'ada.dev'))).toBeTruthy();
    expect(screen.queryByText(strings['point.wwwOnly'].replaceAll('{{name}}', 'ada.dev'))).toBeNull();
  });

  it('a 409 DOMAIN_APEX_REDIRECT_UNAVAILABLE says so in its own sentence', async () => {
    const rules = [reply(routes.point, () => ({ status: 409, body: { statusCode: 409, error: 'DOMAIN_APEX_REDIRECT_UNAVAILABLE', message: 'Redirecting the domain itself to www is not offered yet.' } }))];
    await renderPage(page, { state: 'apexRedirect', path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    await user.type(await portField(), '{Control>}a{/Control}8080');
    await user.tab();
    await waitFor(() => expect(isOff(goNow())).toBe(false), { timeout: 5000 });
    await user.click(goNow());
    // This domain already has the redirect, so the sentence is the one for an existing redirect.
    expect(await screen.findByText("The redirect can't be saved again right now, so nothing was changed. Untick it to save the rest; it can't be added back for now.")).toBeTruthy();
  });
});

describe('a re-point keeps the old route\'s date until a newer read shows another point', () => {
  it('answerOutdated: a read older than the answer never drops it', () => {
    const answer = { computer: 'B', apex: 'none', manual: [], until: '2026-12-09T12:15:00.000Z', at: 1000 };
    const pointA = { computerId: 'A', host: 'www', apex: 'redirect' as const, status: 'active' as const, port: 3000, program: 'http', targetPath: null };
    expect(answerOutdated(answer, pointA, 900)).toBe(false);
    expect(answerOutdated(answer, pointA, 1100)).toBe(true);
    expect(answerOutdated(answer, { ...pointA, computerId: 'B', apex: 'none' }, 1100)).toBe(false);
  });

  it('the "old route is kept until" band survives the refetch that follows the point', async () => {
    let pointed = false;
    const rules = [
      reply(routes.domain, () => ok(ADA(pointed ? 'none' : 'redirect'))),
      reply(routes.point, () => {
        pointed = true;
        return ok({ point: ADA('none').point, publish_status: 'published', https_only: true, previous_route_until: '2026-12-09T12:15:00.000Z' });
      }),
    ];
    await renderPage(page, { state: 'apexRedirect', path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: strings['point.apexLabel'].replaceAll('{{name}}', 'ada.dev') }));
    await waitFor(() => expect(isOff(goNow())).toBe(false), { timeout: 5000 });
    await user.click(goNow());
    expect(await screen.findByText(/old route is kept until/)).toBeTruthy();
    await screen.findByText(strings['point.apex.none']);
    expect(screen.getByText(/old route is kept until/)).toBeTruthy();
  });
});

describe('contacts: what the API keeps', () => {
  it('an edit of the email\'s host case is proven by the stored, lower-case host', () => {
    const start: ContactFields = { label: 'Work', firstName: 'Ada', lastName: 'Example', organization: '', email: 'ada@old.example', phone: '+1.4165550123', address1: '1 Main', address2: '', city: 'Toronto', state: '', postalCode: 'M5X', country: 'CA' };
    const changes = contactChanges(start, { ...start, email: 'Ada@Example.COM' });
    expect(changes).toEqual({ email: 'Ada@example.com' });
    const id = table.changes.contactSet.identity({ id: hex('c7', 1), changes });
    const read = parseContacts({ items: [{ id: hex('c7', 1), label: 'Work', is_default: true, first_name: 'Ada', last_name: 'Example', organization: null, email: 'Ada@example.com', email_masked: 'A**@example.com', phone: '+1.4165550123', address1: '1 Main', address2: null, city: 'Toronto', state: null, postal_code: 'M5X', country: 'CA', created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z' }] });
    expect(table.changes.contactSet.proves(id, [[read]])).toBe('applied');
  });

  it('address1 takes at most 100 characters (the registrar refuses more)', () => {
    const f: ContactFields = { label: 'Work', firstName: 'Ada', lastName: 'Example', organization: '', email: 'a@example.com', phone: '+1.4165550123', address1: 'x'.repeat(101), address2: '', city: 'Toronto', state: '', postalCode: 'M5X', country: 'CA' };
    expect(contactLimits(f).address1).toBeTruthy();
    expect(contactLimits({ ...f, address1: 'x'.repeat(100) }).address1).toBeUndefined();
  });
});


describe('a renewal term longer than a year', () => {
  it('parses renewal.years (null when an older API leaves it out)', () => {
    const raw = ADA('none');
    expect(parseDomain({ ...raw, renewal: { ...raw.renewal, charge_cents: 13998, years: 2 } })?.renewal).toMatchObject({ chargeCents: 13998, years: 2 });
    expect(parseDomain(raw)?.renewal?.years).toBeNull();
  });
  it('a 2-year ending shows the whole term\'s price ("for 2 years"); a 1-year one keeps "a year"', async () => {
    await renderPage(page, { path: '/domains/lumen-labs.ai' });
    expect(within(await detailsOf(strings['ov.renewal'])).getByText(strings['renew.priceTerm'].replace('{{price}}', '$139.98').replace('{{years}}', '2'))).toBeTruthy();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/ada.dev' });
    expect(within(await detailsOf(strings['ov.renewal'])).getByText(strings['renew.priceYear'].replace('{{price}}', '$16.99'))).toBeTruthy();
  });
});

describe('a country without postal codes (the API keeps postal_code null there)', () => {
  const row = (postal: string | null, country: string) => ({ id: hex('c7', 9), label: 'HK office', is_default: false, first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', email_masked: 'a**@example.com', phone: '+852.21234567', address1: '1 Queen\'s Road', address2: null, city: 'Hong Kong', state: null, postal_code: postal, country, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z' });
  it('a contact with a null postal code is read (the list stays readable), empty in the form', () => {
    const read = parseContacts({ items: [row(null, 'HK')] });
    expect(read).not.toBeNull();
    expect(read?.[0]?.details?.postalCode).toBe('');
  });
  it('Hong Kong needs no postal code and sends null; Canada still needs one', () => {
    const f: ContactFields = { label: 'HK office', firstName: 'Ada', lastName: 'Example', organization: '', email: 'ada@example.com', phone: '+852.21234567', address1: '1 Queen\'s Road', address2: '', city: 'Hong Kong', state: '', postalCode: '', country: 'HK' };
    expect(withoutOptionalPostcode(contactProblems(f), f).postalCode).toBeUndefined();
    expect(contactBody(f).postal_code).toBeNull();
    const ca = { ...f, country: 'CA' };
    expect(withoutOptionalPostcode(contactProblems(ca), ca).postalCode).toBe('contact.problem.required');
  });
});
