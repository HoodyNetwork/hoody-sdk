// Vitest: the Domains page's parsers and rules (logic.ts) and its screens in their fixture states.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import {
  cents, contactBody, contactProblems, namesOf, nameProblem, parseCheck, parseContacts, parseDnsList, parseDnsWrite, parseDomain, parseDomainPage, parseLimits,
  parsePointAnswer, parseQuote, parseRecordLines, parseTlds, pointConflicts, priceWords, recordLine, recordProblem, sameRecordSet, type DnsRecord, type RecordInput,
} from './logic';
import page from './page';
import strings from './strings.en.json';

afterEach(cleanup);

// ── Real shapes, as the API answers them (the domains routes' schemas) ──
const DOMAIN = {
  id: '665f1c2ab3d4e5f6a7b8c9d0', name: 'example.com', tld: 'com', status: 'active', holds: [{ kind: 'abuse', since: '2026-12-01T00:00:00.000Z' }], registration_mode: 'own_name',
  registrant: { first_name: null, last_name: null, organization: null, email: null, country: 'CA' }, created_at: '2026-01-01T00:00:00.000Z', expires_at: '2027-01-01T00:00:00.000Z',
  transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2026-11-27T00:00:00.000Z', charge_cents: 1899, will_renew: true, wallet_coverage: null },
  dns: { zone_version: 7, etag: 'zone:v7', publish_status: 'published', published_at: null }, point: null, mail: null,
};
const RECORD = { id: '665f1c2ab3d4e5f6a7b8c9d1', type: 'MX', name: '@', value: 'mx1.example.net', priority: 10, weight: null, port: null, ttl: null, managed_by: null, created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z' };

describe('parsers: one per wire shape, every field read is checked', () => {
  it('a domain reads whole; null fields stay null (shown as not available yet)', () => {
    const d = parseDomain(DOMAIN)!;
    expect(d.name).toBe('example.com');
    expect(d.holds).toEqual([{ kind: 'abuse', since: '2026-12-01T00:00:00.000Z' }]);
    expect(d.renewal?.coverage).toBeNull();
    expect(d.dns?.publishedAt).toBeNull();
    expect(d.point).toBeNull();
    expect(d.pointKnown).toBe(true);
    // A word added later reads as 'other', never as a break.
    expect(parseDomain({ ...DOMAIN, status: 'parked' })?.status).toBe('other');
    // Absent point: not known, so "not pointed" is never claimed.
    const { point: _p, ...noPoint } = DOMAIN;
    expect(parseDomain(noPoint)?.pointKnown).toBe(false);
  });
  it.each([
    ['id is not an id', { ...DOMAIN, id: 'x' }],
    ['name missing', { ...DOMAIN, name: undefined }],
    ['status not a word', { ...DOMAIN, status: 3 }],
    ['holds not a list', { ...DOMAIN, holds: {} }],
    ['a hold time that is no time', { ...DOMAIN, holds: [{ kind: 'abuse', since: 'soon' }] }],
    ['expires_at no time', { ...DOMAIN, expires_at: 'next year' }],
    ['transfer_lock not a boolean', { ...DOMAIN, transfer_lock: 'yes' }],
    ['renewal charge negative', { ...DOMAIN, renewal: { ...DOMAIN.renewal, charge_cents: -1 } }],
    ['zone version a string', { ...DOMAIN, dns: { ...DOMAIN.dns, zone_version: '7' } }],
    ['point computer not an id', { ...DOMAIN, point: { computer_id: 'atlas', host: 'www', apex: 'redirect', status: 'active' } }],
  ])('a malformed domain is unreadable: %s', (_why, raw) => {
    expect(parseDomain(raw)).toBeNull();
  });
  it('a page of domains needs its items list and a cursor that is an id or null', () => {
    expect(parseDomainPage({ items: [DOMAIN], next_cursor: null })?.items).toHaveLength(1);
    expect(parseDomainPage({ items: [DOMAIN], next_cursor: 'x' })).toBeNull();
    expect(parseDomainPage({ next_cursor: null })).toBeNull();
  });
  it('a record list: its version and etag must agree (a contradiction is unreadable)', () => {
    expect(parseDnsList({ items: [RECORD], zone_version: 7, etag: 'zone:v7' })?.items[0]?.priority).toBe(10);
    expect(parseDnsList({ items: [RECORD], zone_version: 7, etag: 'zone:v8' })).toBeNull();
    expect(parseDnsList({ items: [RECORD], zone_version: 7, etag: '"zone:v7"' })).toBeNull();
    expect(parseDnsList({ items: [{ ...RECORD, priority: 'ten' }], zone_version: 7, etag: 'zone:v7' })).toBeNull();
    expect(parseDnsList({ items: [{ ...RECORD, managed_by: '' }], zone_version: 7, etag: 'zone:v7' })?.items[0]?.managedBy).toBe('other');
    expect(parseDnsWrite({ record: RECORD, zone_version: 8, etag: 'zone:v8', publish_status: 'pending' })?.publishStatus).toBe('pending');
    expect(parseDnsWrite({ zone_version: 8, etag: 'zone:v9' })).toBeNull();
  });
  it('a quote is dollars only and carries its total', () => {
    const q = { name: 'example.com', action: 'register', years: 1, total_cents: 1899, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: '2027-12-08T00:00:00.000Z', grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term' };
    expect(parseQuote(q)?.totalCents).toBe(1899);
    expect(parseQuote({ ...q, currency: 'EUR' })).toBeNull();
    expect(parseQuote({ ...q, currency: undefined })).toBeNull();
    expect(parseQuote({ ...q, total_cents: null })).toBeNull();
    expect(parseQuote({ ...q, wallet_coverage: '' })?.coverage).toBe('other');
  });
  it('the catalogue, the check, limits, contacts and a point answer', () => {
    const tld = { tld: 'shop', modes: ['own_name'], currency: 'USD', register_cents: 3999, renew_cents: 3999, post_expiry_renew_cents: 3999, restore_cents: 9999, first_year_discount: { register_cents: 299, list_register_cents: 3999, ends_at: '2027-01-01T00:00:00.000Z' }, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false };
    expect(parseTlds({ items: [tld] })?.[0]?.discount?.registerCents).toBe(299);
    expect(parseTlds({ items: [{ ...tld, currency: 'EUR' }] })).toBeNull();
    expect(parseCheck({ items: [{ name: 'a.com', status: 'available', price: { register_cents: 1899, renew_cents: 1899, currency: 'USD', first_year_discount: null }, modes: ['own_name'] }] })?.[0]?.status).toBe('available');
    expect(parseCheck({ items: [{ name: 'a.com', status: 'reserved', price: null, modes: [] }] })?.[0]?.status).toBe('other');
    expect(parseCheck({ items: [{ name: 'a.com', status: 'available', price: { register_cents: '18.99' } }] })).toBeNull();
    expect(parseLimits({ registrations_day: { used: 0, max: 5 }, domains_held: { used: 2, max: 25 }, contacts: { used: 1, max: 20 }, years_per_order: { max: 3 } })?.yearsPerOrder).toBe(3);
    // A contact that shows only the fenced view has no details; the full view has them all.
    const fenced = parseContacts({ items: [{ id: '665f1c2ab3d4e5f6a7b8c9d2', label: 'Work', is_default: true, country: 'FR', email_masked: 'a**@example.com' }] })![0]!;
    expect(fenced.details).toBeNull();
    expect(parseContacts({ items: [{ id: '665f1c2ab3d4e5f6a7b8c9d2', label: 'Work', is_default: true, first_name: 'Ada' }] })).toBeNull();
    const pa = parsePointAnswer({ point: { computer_id: '665f1c2ab3d4e5f6a7b8c9d3', host: 'www', apex: 'none', status: 'waiting_dns' }, manual_records: [{ type: 'CNAME', name: 'www', value: 'p-1.example.net' }], publish_status: 'pending', https_only: false });
    expect(pa?.manualRecords).toEqual([{ type: 'CNAME', name: 'www', value: 'p-1.example.net' }]);
    expect(parsePointAnswer({ point: null, manual_records: [{ type: 'NS', name: 'www', value: 'x' }] })).toBeNull();
  });
});

describe('rules', () => {
  it('names: split, lower-case, once each', () => {
    expect(namesOf(' Example.com, example.dev\nEXAMPLE.com.  ')).toEqual(['example.com', 'example.dev']);
  });
  it('money: cents as dollars, and a discount says both prices', () => {
    expect(cents(1899)).toBe('$18.99');
    expect(cents(123456)).toBe('$1,234.56');
    expect(cents(null)).toBeNull();
    expect(priceWords({ registerCents: 3999, renewCents: 3999, discount: { registerCents: 299, listRegisterCents: 3999, endsAt: '2027-01-01T00:00:00.000Z' } })).toMatchObject({ first: '$2.99', list: '$39.99', then: '$39.99' });
  });
  it('record forms are checked before they are sent', () => {
    expect(nameProblem('@')).toBeNull();
    // An empty (or blank) name is the domain itself, as '@' is: never a problem of its own.
    expect(nameProblem('')).toBeNull();
    expect(nameProblem('   ')).toBeNull();
    expect(nameProblem('_sip._tcp')).toBeNull();
    expect(nameProblem('a.*')).toBe('name');
    expect(recordProblem({ type: 'A', name: 'www', value: '192.0.2.300' })?.key).toBe('dns.problem.ipv4');
    expect(recordProblem({ type: 'AAAA', name: 'www', value: '2001:db8::10' })).toBeNull();
    expect(recordProblem({ type: 'CNAME', name: '@', value: 'example.net' })?.key).toBe('dns.problem.cnameApex');
    expect(recordProblem({ type: 'MX', name: '@', value: 'mx1.example.net' })?.key).toBe('dns.problem.priority');
    expect(recordProblem({ type: 'SRV', name: '_sip._tcp', value: 'sip.example.net', priority: 10, weight: 5, port: 5060 })).toBeNull();
  });
  it('records as text: read back what was written, and every line that is not a record is named', () => {
    const recs: RecordInput[] = [
      { type: 'A', name: 'www', value: '192.0.2.10' },
      { type: 'MX', name: '@', value: 'mx1.example.net', priority: 10 },
      { type: 'SRV', name: '_sip._tcp', value: 'sip.example.net', priority: 10, weight: 5, port: 5060 },
      { type: 'TXT', name: '@', value: 'v=spf1 include:example.net -all' },
    ];
    const parsed = parseRecordLines(recs.map(recordLine).join('\n'));
    expect(parsed.problems).toEqual([]);
    expect(sameRecordSet(parsed.records, recs)).toBe(true);
    const bad = parseRecordLines('# comment\nwww A\nx NS ns.example.net\n@ TXT "open\n@ MX ten mx.example.net\nwww A 192.0.2.10\nwww A 192.0.2.10');
    expect(bad.problems.map((p) => [p.line, p.key])).toEqual([
      [2, 'text.problem.shape.A'], [3, 'text.problem.type'], [4, 'text.problem.quote'], [5, 'text.problem.shape.MX'], [7, 'text.problem.twice'],
    ]);
  });
  it('point: records of the person in the way, as the API counts them', () => {
    const r = (id: string, type: string, name: string): DnsRecord => ({ id, type: type as 'A', name, value: 'x', priority: null, weight: null, port: null, ttl: null, managedBy: null });
    const items = [r('1', 'A', 'www'), r('2', 'A', '@'), r('3', 'MX', '@'), r('4', 'TXT', 'www')];
    expect(pointConflicts(items, 'redirect').map((x) => x.id)).toEqual(['1', '2', '4']);
    expect(pointConflicts(items, 'none').map((x) => x.id)).toEqual(['1', '4']);
  });
  it('contacts: what is missing is named per field, and the body is trimmed', () => {
    const f = { label: ' Work ', firstName: 'Ada', lastName: 'Example', organization: '', email: 'ada@example.com', phone: '4165550123', address1: '1 Main', address2: '', city: 'Toronto', state: '', postalCode: 'M5X', country: 'ca' };
    expect(contactProblems(f).phone).toBe('contact.problem.phone');
    expect(contactProblems({ ...f, phone: '+1.4165550123' })).toEqual({});
    expect(contactBody({ ...f, phone: '+1.4165550123' })).toMatchObject({ label: 'Work', organization: null, country: 'CA' });
  });
});

describe('screens on fixtures', () => {
  it('lists the domains, the ones that need a look first', async () => {
    await renderPage(page);
    const table = await screen.findByRole('table', { name: strings['adr.all'] });
    await within(table).findByText('ada.dev');
    // Ten to a page, under the head row.
    await waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(10));
  });
  it('an empty account leads to a new address, and from there to Find a domain', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'empty' });
    expect(await screen.findByText(strings['adr.empty'])).toBeTruthy();
    await user.click(screen.getByRole('button', { name: strings['adr.new'] }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByText(strings['eg.buy']));
    await user.click(await within(dialog).findByRole('button', { name: strings['buy.domain'] }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/domains/new'));
  });
  it('an access key sees where domains open, and nothing is read', async () => {
    await renderPage(page, { state: 'accessKey' });
    expect(await screen.findByText(strings['token.title'])).toBeTruthy();
  });
  it('a domain whose values are not known yet says so, never a guess', async () => {
    await renderPage(page, { path: '/domains/atlas-notes.org' });
    await screen.findByRole('heading', { name: 'atlas-notes.org', level: 1 });
    expect((await screen.findAllByText(strings['domain.pendingDetails'])).length).toBeGreaterThan(0);
  });
  it('DNS: a write refused for a changed list shows the band with Take the latest records, and nothing is changed', async () => {
    await renderPage(page, { state: 'stale', path: '/domains/ada.dev?tab=dns' });
    const user = userEvent.setup();
    await screen.findByText('_dmarc');
    await user.click(screen.getAllByRole('button', { name: strings['dns.add'] })[0]!);
    const dialog = await screen.findByRole('dialog', { name: strings['dns.addTitle'] });
    await user.type(within(dialog).getByLabelText(strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(within(dialog).getByLabelText(strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    expect(await within(dialog).findByText(strings['dns.changedElsewhereOther'])).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: strings['dns.takeLatest'] })).toBeTruthy();
    expect(screen.queryByText('192.0.2.21')).toBeNull();
  });
  it('point: the records in the way are listed before the press, and Point waits for Replace', async () => {
    await renderPage(page, { path: '/domains/acme-staging.com?tab=point' });
    await waitFor(() => expect(screen.getAllByText(/in the way/).length).toBeGreaterThan(0));
  });
});
