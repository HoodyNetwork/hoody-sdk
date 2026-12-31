// Vitest: how the Domains page sends, proves and words its changes, and its publish state (never a doubled "Published").
// Screens run on the page's fixtures, whose refusals have the API's wire shape of today (a 412 names no
// code; the DNS write switch answers 503 with a Retry-After); a few cases add their own rules in front of them.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, isOff, renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { table, type DomainRecords } from './data';
import {
  canonicalRecord, contactBody, contactChanges, contactHandle, byHandle, diffRecordSets, parseDomain, parseLimits, parsePointAnswer, parseRecordLines, pillOf, recordHandle, recordKey,
  recordLine, recordProblem, tldFor, type DnsRecord, type Domain, type RecordInput,
} from './logic';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import { detailsOf } from './details.testing';
import { changedElsewhere, useRefusal } from './parts/common';

// Each case starts from the fixtures' own account (a write in one case never leaks into the next).
afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const rawRec = (n: number, type: string, name: string, value: string, o: Record<string, unknown> = {}) => ({
  id: hex('d5', n), type, name, value, priority: null, weight: null, port: null, ttl: null, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', ...o,
});
const rec = (id: string, type: string, name: string, value: string, managedBy: DnsRecord['managedBy'] = null): DnsRecord => ({ id, type: type as 'A', name, value, priority: null, weight: null, port: null, ttl: null, managedBy });
const DOMAIN = {
  id: '665f1c2ab3d4e5f6a7b8c9d0', name: 'example.com', tld: 'com', status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: null, last_name: null, organization: null, email: null, country: 'CA' }, created_at: '2026-01-01T00:00:00.000Z', expires_at: '2027-01-01T00:00:00.000Z',
  transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2026-11-27T00:00:00.000Z', charge_cents: 1899, will_renew: true, wallet_coverage: null },
  dns: { zone_version: 7, etag: 'zone:v7', publish_status: 'published', published_at: null }, point: null, mail: null,
};
const domainWith = (o: Record<string, unknown>): Domain => {
  const d = parseDomain({ ...DOMAIN, ...o });
  if (!d) throw new Error('unreadable domain');
  return d;
};
const dialogNamed = (name: string) => screen.findByRole('dialog', { name });
/** The limits as read just before the switch went off (a race: the write itself then meets the 503). */
const LIMITS_ON = { registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 3, max: 20 }, years_per_order: { max: 3 }, dns_writes_enabled: true, point_enabled: true, purchase_enabled: true };
const switchesOnAtRead = reply(routes.limits, () => ok(LIMITS_ON));
const fieldIn = (dialog: HTMLElement, label: string) => within(dialog).getByLabelText(label) as HTMLInputElement;
/** Fills one contact field; the country is picked from its list (a kit Select) by its code. */
async function fillContact(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, key: string, value: string) {
  if (key !== 'contact.f.country') {
    const box = fieldIn(dialog, strings[key as keyof typeof strings]);
    await user.clear(box);
    return user.type(box, value);
  }
  await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['contact.f.country']) }));
  await user.type(await screen.findByRole('combobox', { name: /^Search:/ }), value);
  await user.click(await screen.findByRole('option', { name: new RegExp(`\\(${value}\\)`) }));
}
/** A row's own actions menu (the ⋯ button on the row that shows `text`). */
async function rowMenu(text: string): Promise<void> {
  const trigger = /^(Row actions|More actions for |More for )/;
  const rowOf = () => screen.queryAllByText(text).map((n) => n.closest<HTMLElement>('li, tr, [role="row"]')).find((r) => r && within(r).queryByRole('button', { name: trigger }));
  await waitFor(() => expect(rowOf()).toBeTruthy());
  await userEvent.click(within(rowOf()!).getByRole('button', { name: trigger }));
}

describe('switched-off DNS writes are refused, never "may have gone through"', () => {
  it('a record write met by the switch says nothing was changed and when to try again; nothing is held', async () => {
    await renderPage(page, { state: 'writesOff', path: '/domains/ada.dev?tab=dns&record=new', rules: [switchesOnAtRead] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    expect(await within(dialog).findByText(/nothing was changed\. Try again in about 60 minutes\./)).toBeTruthy();
    expect(screen.queryByText(/may have gone through/)).toBeNull();
  });
});

describe('a 412 is read by its status, in the shape the API sends today', () => {
  it('status 412 or 428 with no code is a changed list; a code alone also is (the API may add one)', () => {
    expect(changedElsewhere({ outcome: 'failed', status: 412 })).toBe(true);
    expect(changedElsewhere({ outcome: 'failed', status: 428 })).toBe(true);
    expect(changedElsewhere({ outcome: 'failed', status: 409, code: 'PRECONDITION_FAILED' })).toBe(true);
    expect(changedElsewhere({ outcome: 'failed', status: 409, code: 'DNS_RECORD_CONFLICT' })).toBe(false);
  });
  it('a 412 without a code (the API before its fix) still shows the changed-elsewhere band', async () => {
    const rules = [reply(routes.recordAdd, () => ({ status: 412, body: { statusCode: 412, error: 'Precondition Failed', message: 'changed', data: { zone_version: 9, etag: 'zone:v9' } } }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    expect(await within(dialog).findByText(strings['dns.changedElsewhereOther'])).toBeTruthy();
  });
  it('the add form shows the changed-elsewhere band for the API\'s 412 (PRECONDITION_FAILED)', async () => {
    await renderPage(page, { state: 'stale', path: '/domains/ada.dev?tab=dns&record=new' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    expect(await within(dialog).findByText(strings['dns.changedElsewhereOther'])).toBeTruthy();
  });
});

describe('a form keeps the version it opened with; nothing re-bases by itself', () => {
  it('after a 412 Save stays off, also once the list is read again, until "Use the latest version"; then the other change survives', async () => {
    await renderPage(page, { state: 'stale', path: '/domains/ada.dev?tab=dns&record=apex-mx-0003' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.editTitle']);
    const value = fieldIn(dialog, strings['dns.f.value.MX']);
    expect(value.value).toBe('mx1.example.net');
    await user.type(value, '{Control>}a{/Control}mx9.example.net');
    const save = () => within(dialog).getByRole('button', { name: strings['dns.save'] });
    await user.click(save());
    await within(dialog).findByText(strings['dns.changedElsewhereOther']);
    // The list is read again (the other change shows behind the form) and Save is still off.
    await screen.findByText('added-from-another-tab');
    expect(isOff(save())).toBe(true);
    expect(fieldIn(dialog, strings['dns.f.value.MX']).value).toBe('mx9.example.net');
    const latest = within(dialog).getByRole('button', { name: strings['dns.takeLatest'] });
    await waitFor(() => expect(isOff(latest)).toBe(false));
    await user.click(latest);
    await waitFor(() => expect(isOff(save())).toBe(false));
    await user.click(save());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['dns.editTitle'] })).toBeNull());
    expect(await screen.findByText(/mx9\.example\.net/)).toBeTruthy();
    expect(screen.getByText('added-from-another-tab')).toBeTruthy();
  });
  it('the text editor: after a 412 Replace stays off; "Start again from the latest" takes the new records and keeps the old text to copy', async () => {
    await renderPage(page, { state: 'stale', path: '/domains/ada.dev?tab=dns&records=text' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['text.title']);
    const box = fieldIn(dialog, strings['text.label']);
    const typed = `${box.value}\nfiles A 192.0.2.21`;
    fireEvent.change(box, { target: { value: typed } });
    const replace = () => within(dialog).getByRole('button', { name: strings['text.replace'] });
    await user.click(replace());
    await within(dialog).findByText(strings['dns.changedElsewhereForm']);
    expect(isOff(replace())).toBe(true);
    const again = within(dialog).getByRole('button', { name: strings['dns.startAgain'] });
    await waitFor(() => expect(isOff(again)).toBe(false));
    await user.click(again);
    await waitFor(() => expect(fieldIn(dialog, strings['text.label']).value).toContain('added-from-another-tab'));
    expect(fieldIn(dialog, strings['text.earlier']).value).toBe(typed);
  });
  it('a record deleted elsewhere keeps its open form and what was typed; Save is off and it can be added as new', async () => {
    let gone = false;
    const a = rawRec(31, 'A', 'files', '192.0.2.31');
    const b = rawRec(32, 'A', 'docs', '192.0.2.32');
    const rules = [reply(routes.records, () => ok({ items: gone ? [b] : [a, b], zone_version: gone ? 9 : 8, etag: gone ? 'zone:v9' : 'zone:v8' }))];
    const r = await renderPage(page, { path: `/domains/ada.dev?tab=dns&record=${recordHandle({ id: a.id, name: 'files', type: 'A' })}`, rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.editTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '{Control>}a{/Control}192.0.2.99');
    gone = true;
    await act(async () => {
      await r.queryClient.invalidateQueries();
    });
    expect(await within(dialog).findByText(strings['dns.recordGone'])).toBeTruthy();
    expect(fieldIn(dialog, strings['dns.f.value.A']).value).toBe('192.0.2.99');
    expect(isOff(within(dialog).getByRole('button', { name: strings['dns.save'] }))).toBe(true);
    expect(within(dialog).getByRole('button', { name: strings['dns.addAsNew'] })).toBeTruthy();
  });
});

describe('replacing the records says what it deletes and asks first', () => {
  it('the diff counts deletes, adds and unchanged records', () => {
    const was: RecordInput[] = [{ type: 'A', name: 'www', value: '192.0.2.10' }, { type: 'TXT', name: '@', value: 'x' }];
    const now: RecordInput[] = [{ type: 'A', name: 'WWW', value: '192.0.2.10' }, { type: 'A', name: 'api', value: '192.0.2.11' }];
    const d = diffRecordSets(was, now);
    expect(d.deletes.map(recordLine)).toEqual([recordLine({ type: 'TXT', name: '@', value: 'x' })]);
    expect(d.adds.map((r) => r.name)).toEqual(['api']);
    expect(d.unchanged).toBe(1);
  });
  it('a replace that deletes a record asks in a danger dialog that names it; confirming replaces', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['text.title']);
    const box = fieldIn(dialog, strings['text.label']);
    const lines = box.value.split('\n');
    const dmarc = lines.find((l) => l.startsWith('_dmarc'))!;
    fireEvent.change(box, { target: { value: lines.filter((l) => l !== dmarc).join('\n') } });
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    const ask = await screen.findByRole('alertdialog', { name: strings['text.confirmTitle_one'].replace('{{count}}', '1') }).catch(() => dialogNamed(strings['text.confirmTitle_one'].replace('{{count}}', '1')));
    expect(within(ask).getByText(dmarc)).toBeTruthy();
    await user.click(within(ask).getByRole('button', { name: strings['text.confirm'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['text.title'] })).toBeNull());
    await waitFor(() => expect(screen.queryByText('_dmarc')).toBeNull());
  });
  it('the text editor is off when one of the person\'s records has a type the page cannot write', async () => {
    const rules = [reply(routes.records, () => ok({ items: [rawRec(41, 'A', 'www', '192.0.2.41'), rawRec(42, 'CAA', '@', '0 issue "example.net"')], zone_version: 3, etag: 'zone:v3' }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns', rules });
    await screen.findByText('www');
    const more = screen.queryByRole('button', { name: strings['dns.asText'] });
    if (more) expect(isOff(more)).toBe(true);
    else expect(screen.getByText(strings['text.otherType'], { exact: false })).toBeTruthy();
  });
});

describe('a running discount shows its list price and end date at every width', () => {
  it('Find shows the list price and end date beside the first-year price', async () => {
    await renderPage(page, { path: '/domains/new' });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: strings['find.names'] }), 'ada-labs.shop');
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    expect(await screen.findByText('$2.99')).toBeTruthy();
    expect(screen.getByText(/^Normally \$39\.99 · Offer ends /)).toBeTruthy();
  });
  it('Prices words the discount as one wrapping phrase', async () => {
    await renderPage(page, { path: '/domains/tlds' });
    expect(await screen.findByText(/^Normally \$39\.99 · Offer ends /)).toBeTruthy();
  });
});

describe('a re-point keeps the port or asks for it', () => {
  it('a point whose read has no port starts with an empty, required port; typing one turns Point on', async () => {
    const atlas = fixtureWorld.computer('atlas').id;
    const raw = { ...DOMAIN, id: hex('d0', 1), name: 'ada.dev', tld: 'dev', point: { computer_id: atlas, host: 'www', apex: 'redirect', status: 'active' } };
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules: [reply(routes.domain, () => ok(raw))] });
    const user = userEvent.setup();
    const port = (await screen.findByRole('textbox', { name: strings['point.port'] })) as HTMLInputElement;
    expect(port.value).toBe('');
    const go = screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
    expect(isOff(go)).toBe(true);
    await user.type(port, '8080');
    await user.tab();
    await waitFor(() => expect(isOff(screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!)).toBe(false));
  });
  it('the port the read carries is used, and program and path go out as read', () => {
    const d = domainWith({ point: { computer_id: '665f1c2ab3d4e5f6a7b8c9d9', host: 'www', apex: 'none', status: 'active', port: 3000, program: 'https', target_path: '/app' } });
    expect(d.point).toMatchObject({ port: 3000, program: 'https', targetPath: '/app' });
    const body = table.changes.point.input({ domain: 'example.com', computerId: 'c', port: 3000, apex: 'none', replaceConflicts: false, program: 'https', targetPath: '/app' }).body;
    expect(body).toMatchObject({ port: 3000, program: 'https', target_path: '/app' });
  });
});

describe('a point is proven only by the exact target', () => {
  const proves = table.changes.point.proves;
  const C1 = hex('aa', 1);
  const C2 = hex('aa', 2);
  const read = (point: Record<string, unknown> | null) => [[domainWith({ point })]];
  it('the same computer and redirect as before (no port in the read) is never proven: the band offers only Stop tracking', () => {
    const id = table.changes.point.identity({ domain: 'example.com', computerId: C1, port: 8080, apex: 'redirect', replaceConflicts: false, prev: { computerId: C1, apex: 'redirect', port: null } });
    expect(id.same).toBe(true);
    expect(proves(id, read({ computer_id: C1, host: 'www', apex: 'redirect', status: 'active' }))).toBeUndefined();
  });
  it('an unknown redirect in the read is not a match', () => {
    const id = table.changes.point.identity({ domain: 'example.com', computerId: C2, port: 8080, apex: 'redirect', replaceConflicts: false, prev: null });
    expect(proves(id, read({ computer_id: C2, host: 'www', apex: null, status: 'active' }))).toBeUndefined();
    expect(proves(id, read({ computer_id: C2, host: 'www', apex: 'redirect', status: 'active' }))).toBe('applied');
  });
});

describe('proofs compare the stored form the API keeps', () => {
  it('records go out canonical: lower-case names and hosts, no trailing dot, IPv6 in its short form', () => {
    expect(canonicalRecord({ type: 'AAAA', name: 'WWW', value: '2001:DB8:0:0:0:0:0:10' })).toEqual({ type: 'AAAA', name: 'www', value: '2001:db8::10' });
    expect(canonicalRecord({ type: 'CNAME', name: 'Shop', value: 'Example.NET.' })).toEqual({ type: 'CNAME', name: 'shop', value: 'example.net' });
    expect(recordKey({ type: 'AAAA', name: 'api', value: '2001:db8:0::10' })).toBe(recordKey({ type: 'AAAA', name: 'api', value: '2001:db8::10' }));
    expect(table.changes.recordAdd.input({ domain: 'example.com', etag: 'zone:v1', record: { type: 'MX', name: '@', value: 'MX1.example.net.', priority: 10 } }).body).toMatchObject({ value: 'mx1.example.net' });
  });
  it('an added record is proven only by one of the person\'s own that was not there before', () => {
    const add = { domain: 'example.com', etag: 'zone:v1', record: { type: 'A' as const, name: 'www', value: '192.0.2.10' }, before: ['old1'] };
    const id = table.changes.recordAdd.identity(add);
    const list = (items: DnsRecord[]): DomainRecords[] => [{ items, zoneVersion: 2, etag: 'zone:v2', domain: 'example.com' }];
    expect(table.changes.recordAdd.proves(id, [list([rec('old1', 'A', 'www', '192.0.2.10')])])).toBeUndefined();
    expect(table.changes.recordAdd.proves(id, [list([rec('m1', 'A', 'www', '192.0.2.10', 'point')])])).toBeUndefined();
    expect(table.changes.recordAdd.proves(id, [list([rec('new1', 'A', 'www', '192.0.2.10')])])).toBe('applied');
  });
  it('contact details are sent with runs of spaces collapsed, as the API keeps them', () => {
    expect(contactBody({ label: ' Home  office ', firstName: 'Ada', lastName: 'Example', organization: '', email: 'a@example.com', phone: '+1.4165550123', address1: '1  Main   St', address2: '', city: 'Toronto', state: '', postalCode: 'M5X 1A9', country: 'ca' })).toMatchObject({ label: 'Home office', address1: '1 Main St' });
  });
});

describe('a contact add that may have gone through offers no check that cannot prove it', () => {
  it('the band says no check can tell and has no Check again', async () => {
    await renderPage(page, { state: 'writeUnknown', path: '/domains/contacts?contact=new' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['contact.addTitle']);
    const fill: [string, string][] = [
      ['contact.f.label', 'Studio'], ['contact.f.firstName', 'Ada'], ['contact.f.lastName', 'Example'], ['contact.f.email', 'studio@example.com'], ['contact.f.phone', '+1.4165550123'],
      ['contact.f.address1', '1 Example Road'], ['contact.f.city', 'Toronto'], ['contact.f.postalCode', 'M5X 1A9'], ['contact.f.country', 'CA'],
    ];
    for (const [k, v] of fill) await fillContact(user, dialog, k, v);
    await user.click(within(dialog).getByRole('button', { name: strings['contact.add'] }));
    // The form stays open with what was typed: its band says a resend is safe (the Idempotency-Key), no Check again.
    expect(await within(dialog).findByText(strings['held.contactAddRetry'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: /check again/i })).toBeNull();
    expect(fieldIn(dialog, strings['contact.f.label']).value).toBe('Studio');
  });
});

describe('every page of the list is read; ended domains only under All', () => {
  // The own domains alone: the free and the short addresses stand in the same list. A filtered list says "33 of 41".
  const counted = (n: number) => screen.findByText((_, el) => el?.children.length === 0 && new RegExp(`(^|\\D)${n}(\\D|$)`).test(el.textContent ?? '') && /address/.test(el.textContent ?? ''));
  it('the list follows the cursor past the first page and hides ended rows by default', async () => {
    await renderPage(page, { path: '/domains?kind=own' });
    expect(await counted(33)).toBeTruthy();
    expect(screen.queryByText('quill-press.net')).toBeNull();
  });
  it('All adds the ended ones', async () => {
    await renderPage(page, { path: '/domains?show=all&kind=own' });
    expect(await counted(35)).toBeTruthy();
  });
});

describe('the overview never shows a value it has not got', () => {
  it('a registering domain: "Added to your account", one pending-details note, no "Confirm by"', async () => {
    await renderPage(page, { path: '/domains/atlas-notes.org' });
    expect(within(await detailsOf(strings['ov.registration'])).getByText(strings['ov.created'])).toBeTruthy();
    expect(screen.getAllByText(strings['domain.pendingDetails']).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['verify.deadline'])).toBeNull();
  });
  it('a confirmed owner has no deadline row; a hidden wallet answer is said only when there is a price', async () => {
    await renderPage(page, { path: '/domains/ada.dev' });
    const owner = within(await detailsOf(strings['ov.owner']));
    expect(owner.getByText(strings['verify.onRecord'])).toBeTruthy();
    expect(owner.queryByText(strings['verify.deadline'])).toBeNull();
  });
  it('a suspended owner email and its pause show as one band', async () => {
    await renderPage(page, { path: '/domains/cedar-builds.xyz' });
    expect(await screen.findByText(/stopped working because the owner email/)).toBeTruthy();
    expect(screen.queryByText(/paused until the owner email is confirmed/)).toBeNull();
  });
});

describe('the publish state, never a doubled word', () => {
  it('own nameservers: custom notice only, never "Published"', async () => {
    await renderPage(page, { path: '/domains/granite-labs.net?tab=dns' });
    expect(await screen.findByText(strings['dns.customNotice'])).toBeTruthy();
    expect(screen.queryByText(/^Published /)).toBeNull();
  });
  it('a published zone shows relative publish time in the records description, not "Published" twice', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns' });
    await screen.findByText('_dmarc');
    expect(screen.getByText(/^Published /)).toBeTruthy();
    expect(screen.queryByText(/^Published Published/)).toBeNull();
  });
});

describe('a pause turns the forms off before a refusal, and one pill rule', () => {
  it('a domain under a report review: Add record and Point are off', async () => {
    await renderPage(page, { path: '/domains/ember-lab.com?tab=dns' });
    // Once the records are read (no records: the read-only empty words), Add record is still off.
    await screen.findByText(strings['dns.emptyReadOnly']);
    expect(isOff(screen.getAllByRole('button', { name: strings['dns.add'] })[0]!)).toBe(true);
  });
  it('a payment dispute restricts owner changes; it does not pause the domain', () => {
    expect(pillOf({ status: 'active', holds: [{ kind: 'payment_dispute', since: null }] }).key).toBe('restricted');
    expect(pillOf({ status: 'active', holds: [{ kind: 'abuse', since: null }] }).key).toBe('paused');
    expect(pillOf({ status: 'active', holds: [] }).key).toBe('status');
  });
});

describe('a delete dialog is bound to its record', () => {
  it('the dialog closes when its record leaves the list', async () => {
    let gone = false;
    const a = rawRec(51, 'A', 'files', '192.0.2.51');
    const b = rawRec(52, 'A', 'docs', '192.0.2.52');
    const rules = [reply(routes.records, () => ok({ items: gone ? [b] : [a, b], zone_version: gone ? 9 : 8, etag: gone ? 'zone:v9' : 'zone:v8' }))];
    const r = await renderPage(page, { path: '/domains/ada.dev?tab=dns', rules });
    await rowMenu('files');
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['dns.deleteMenu']}`) }));
    await screen.findByText(strings['dns.deleteTitle']);
    gone = true;
    await act(async () => {
      await r.queryClient.invalidateQueries();
    });
    await waitFor(() => expect(screen.queryByText(strings['dns.deleteTitle'])).toBeNull());
  });
});

describe('a point conflict the page did not show is said, and Replace asks again', () => {
  it('a 409 with nothing in the way on a fresh read shows its own band', async () => {
    const rules = [reply(routes.point, () => ({ status: 409, body: { statusCode: 409, error: 'DOMAIN_POINT_CONFLICT', message: 'records in the way', data: { record_ids: [], records: [], replaceable: true } } }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: strings['point.port'] }), '{Control>}a{/Control}8080');
    await user.tab();
    const go = screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
    await waitFor(() => expect(isOff(go)).toBe(false));
    await user.click(go);
    expect(await screen.findByText(strings['point.conflictUnseen'], { exact: false })).toBeTruthy();
  });
  it('switching the redirect clears a Replace choice', async () => {
    // The redirect of the domain itself is offered (apex_redirect_enabled), so the checkbox shows.
    await renderPage(page, { state: 'apexRedirect', path: '/domains/acme-staging.com?tab=point' });
    const user = userEvent.setup();
    const pick = () => screen.getByRole('radio', { name: /^Replace the/ }) as HTMLInputElement;
    await user.click(await screen.findByRole('radio', { name: /^Replace the/ }));
    expect(pick().checked).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: strings['point.apexLabel'].replaceAll('{{name}}', 'acme-staging.com') }));
    await waitFor(() => expect(pick().checked).toBe(false));
  });
  it('a port is a whole number (the field steps by one)', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=point' });
    const user = userEvent.setup();
    const port = (await screen.findByRole('textbox', { name: strings['point.port'] })) as HTMLInputElement;
    await user.type(port, '{Control>}a{/Control}80.5');
    await user.tab();
    await waitFor(() => expect(port.value).toMatch(/^\d+$/));
  });
});

describe('Find has one error surface with Try again', () => {
  it('a check that cannot be answered shows one band with Try again, not also the table\'s failure', async () => {
    await renderPage(page, { state: 'checkDown', path: '/domains/new' });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: strings['find.names'] }), 'ada-labs.shop');
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    expect(await screen.findByRole('button', { name: strings.tryAgain })).toBeTruthy();
    expect(screen.getAllByText(strings['find.down']).length).toBe(1);
    expect(screen.queryByText(/The server had a problem/)).toBeNull();
  });
});

describe('an old link that still filters the endings by HTTPS shows them all', () => {
  const tld = (t: string, https: boolean | null) => ({
    tld: t, modes: ['own_name'], currency: 'USD', register_cents: 1000, renew_cents: 1000, post_expiry_renew_cents: 1000, restore_cents: 9999,
    first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: https,
  });
  const rules = [reply(routes.tlds, () => ok({ items: [tld('com', false), tld('dev', true), tld('zz', null)] }))];
  it.each(['/domains/tlds?https=yes', '/domains/tlds?https=no', '/domains/new?https=yes'])('%s', async (path) => {
    await renderPage(page, { path, rules });
    for (const name of ['.com', '.dev', '.zz']) expect((await screen.findAllByText(name)).length, name).toBeGreaterThan(0);
    expect(screen.queryByText(/HTTPS/)).toBeNull();
  });
});

describe('an empty add form says what it needs', () => {
  it('Add contact reads "Fill in the contact\'s details", not "No changes yet"', async () => {
    await renderPage(page, { path: '/domains/contacts?contact=new' });
    const dialog = await dialogNamed(strings['contact.addTitle']);
    expect(within(dialog).getAllByText(strings['contact.fillIn']).length).toBeGreaterThan(0);
    expect(within(dialog).queryByText(strings['contact.noChanges'])).toBeNull();
  });
  it('Add record reads "Fill in the record"', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new' });
    const dialog = await dialogNamed(strings['dns.addTitle']);
    expect(within(dialog).getAllByText(strings['dns.fillIn']).length).toBeGreaterThan(0);
  });
});

describe('the address carries short handles, never whole ids', () => {
  it('handles resolve one item only', () => {
    const items = [rec(hex('d5', 3), 'MX', '@', 'mx1.example.net'), rec(hex('d5', 7), 'A', 'api', '192.0.2.10')];
    expect(recordHandle(items[0]!)).toBe('apex-mx-0003');
    expect(byHandle(items, 'api-a-0007', recordHandle)?.id).toBe(hex('d5', 7));
    expect(byHandle([...items, rec(hex('e5', 7), 'A', 'api', '192.0.2.11')], 'api-a-0007', recordHandle)).toBeNull();
    expect(contactHandle({ id: hex('c7', 1), label: 'Personal' })).toBe('personal-0001');
  });
  it('a record and a contact open from their handles', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=apex-mx-0003' });
    const dialog = await dialogNamed(strings['dns.editTitle']);
    expect(fieldIn(dialog, strings['dns.f.value.MX']).value).toBe('mx1.example.net');
    cleanup();
    await renderPage(page, { path: '/domains/contacts?contact=personal-0001' });
    expect(await dialogNamed(strings['contact.editTitle'].replace('{{label}}', 'Personal'))).toBeTruthy();
  });
  it('a page opened by an id the account does not hold shows the masked id', async () => {
    await renderPage(page, { path: '/domains/d0ffffffffffffffffff0abc' });
    expect(await screen.findByRole('heading', { name: 'd0ff…0abc', level: 1 })).toBeTruthy();
  });
  it('a price link checks its name again after a reload', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-labs.shop' });
    expect(await dialogNamed('Buy ada-labs.shop')).toBeTruthy();
  });
});

describe('the quote', () => {
  it('the longest ending wins', () => {
    const tlds = [{ tld: 'au' }, { tld: 'com.au' }] as never;
    expect(tldFor('shop.com.au', tlds)?.tld).toBe('com.au');
    expect(tldFor('shop.au', tlds)?.tld).toBe('au');
  });
  it('a discounted name says its first-year price, the usual price and the end date', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-labs.shop' });
    const dialog = await dialogNamed('Buy ada-labs.shop');
    expect(await within(dialog).findByText('$2.99')).toBeTruthy();
    expect(within(dialog).getByText(/^Offer until .*, normally \$39\.99$/)).toBeTruthy();
  });
});

describe('an ended row opens by its id', () => {
  it('quill-press.net (failed) opens /domains/<id> and shows its name', async () => {
    const r = await renderPage(page, { path: '/domains?show=all&status=failed' });
    const user = userEvent.setup();
    // The free and the short addresses are read after the domains and draw the rows anew: press the row that is there then.
    await waitFor(async () => {
      if (r.router.state.location.pathname === '/domains') await user.click(screen.getByText('quill-press.net'));
      expect(r.router.state.location.pathname).toBe(`/domains/${hex('d0', 9)}`);
    }, { timeout: 10000 });
    expect(await screen.findByRole('heading', { name: 'quill-press.net', level: 1 })).toBeTruthy();
  });
});

describe('a contact edit sends only what changed', () => {
  it('contactChanges keeps the changed keys only', () => {
    const start = { label: 'Work', firstName: 'Ada', lastName: 'Example', organization: '', email: 'a@example.com', phone: '+1.4165550123', address1: '1 Main', address2: '', city: 'Toronto', state: '', postalCode: 'M5X', country: 'CA' };
    expect(contactChanges(start, { ...start, label: 'Home', organization: 'Acme' })).toEqual({ label: 'Home', organization: 'Acme' });
    expect(contactChanges(start, { ...start, organization: '  ' })).toEqual({});
  });
  it('saving a new label sends the label alone', async () => {
    const bodies: unknown[] = [];
    const rules = [reply(routes.contactSet, (req: FixtureRequest) => {
      bodies.push(req.body);
      return ok({});
    })];
    await renderPage(page, { path: '/domains/contacts?contact=personal-0001', rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['contact.editTitle'].replace('{{label}}', 'Personal'));
    await user.type(fieldIn(dialog, strings['contact.f.label']), '{Control>}a{/Control}Home');
    await user.click(within(dialog).getByRole('button', { name: strings['contact.save'] }));
    await waitFor(() => expect(bodies).toEqual([{ label: 'Home' }]));
  });
});

describe('a point answer\'s old-route date shows', () => {
  it('previous_route_until is read and said', async () => {
    expect(parsePointAnswer({ point: null, publish_status: 'published', https_only: false, previous_route_until: '2026-12-09T12:00:00.000Z' })?.previousRouteUntil).toBe('2026-12-09T12:00:00.000Z');
    const rules = [reply(routes.point, () => ok({ point: { computer_id: hex('aa', 1), host: 'www', apex: 'redirect', status: 'active' }, publish_status: 'published', https_only: true, previous_route_until: '2026-12-09T12:00:00.000Z' }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: strings['point.port'] }), '{Control>}a{/Control}8080');
    await user.tab();
    const go = screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
    await waitFor(() => expect(isOff(go)).toBe(false));
    await user.click(go);
    // Kept, not "keeps answering": while the DNS change spreads a visitor can meet either computer, or neither.
    expect((await screen.findByText(/^Its old route is kept until /)).textContent).toMatch(/, then removed\. While the DNS change spreads, some visitors can still reach the old computer or briefly get a 'not found' page\.$/);
  });
});

describe('deleting the default contact says it leaves no default', () => {
  it('the dialog for the default contact has its own sentence', async () => {
    await renderPage(page, { path: '/domains/contacts' });
    await rowMenu('Personal');
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['contact.deleteMenu']}`) }));
    expect(await screen.findByText(strings['contact.deleteBodyDefault'])).toBeTruthy();
  });
});

describe('a change core did not send is said', () => {
  it('not sent (an earlier change may have gone through) shows a band', () => {
    const { result } = renderHook(() => useRefusal());
    act(() => {
      result.current.settle('Saving', { outcome: 'not_sent', code: 'READ_BACK_FIRST' } as never);
    });
    expect(result.current.shown?.title).toBe('Saving');
  });
  it('a contact that is gone is read again (its row leaves)', async () => {
    let reads = 0;
    const row = {
      id: hex('c7', 61), label: 'Gone', is_default: false, first_name: 'Ada', last_name: 'Example', organization: null, email: 'gone@example.com', email_masked: 'g**@example.com',
      phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
    };
    const rules = [
      reply(routes.contacts, () => {
        reads += 1;
        return ok({ items: reads === 1 ? [row] : [] });
      }),
      reply(routes.contactSet, () => ({ status: 404, body: { statusCode: 404, error: 'DOMAIN_CONTACT_NOT_FOUND', message: 'gone' } })),
    ];
    await renderPage(page, { path: `/domains/contacts?contact=${contactHandle({ id: row.id, label: 'Gone' })}`, rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['contact.editTitle'].replace('{{label}}', 'Gone'));
    await user.type(fieldIn(dialog, strings['contact.f.label']), '{Control>}a{/Control}Still here');
    await user.click(within(dialog).getByRole('button', { name: strings['contact.save'] }));
    await waitFor(() => expect(reads).toBeGreaterThan(1));
  });
});

describe('TXT values as the API takes them', () => {
  it('quoted parts join with nothing (long DKIM keys); a TTL and IN are skipped; mixed parts are refused', () => {
    expect(parseRecordLines('dkim._domainkey 3600 IN TXT "v=DKIM1; k=rsa; p=AAAA" "BBBB"').records).toEqual([{ type: 'TXT', name: 'dkim._domainkey', value: 'v=DKIM1; k=rsa; p=AAAABBBB' }]);
    expect(parseRecordLines('@ TXT v=spf1 -all').records[0]?.value).toBe('v=spf1 -all');
    expect(parseRecordLines('@ TXT "a" b').problems.map((p) => p.key)).toEqual(['text.problem.txtMixed']);
  });
  it('the record form refuses quotes and line breaks in a TXT value', () => {
    expect(recordProblem({ type: 'TXT', name: '@', value: '"v=spf1 -all"' })?.key).toBe('dns.problem.txtQuoted');
    // A quote inside the text: the API refuses it too (its own sentence, not the "without quotes around it" one).
    expect(recordProblem({ type: 'TXT', name: '@', value: 'say "hi"' })?.key).toBe('dns.problem.txtMarks');
    expect(recordProblem({ type: 'TXT', name: '@', value: 'one\ntwo' })?.key).toBe('dns.problem.txtChars');
  });
});

describe('words', () => {
  it('a write that may have gone through says so', async () => {
    await renderPage(page, { state: 'writeUnknown', path: '/domains/ada.dev?tab=dns&record=new' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    expect(await screen.findByText('Adding files A 192.0.2.21 may have gone through.')).toBeTruthy();
  });
  it('registering promises a notification, an expired domain points to support', async () => {
    await renderPage(page, { path: '/domains/atlas-notes.org' });
    expect(await screen.findByText(/you'll see a notification when it's done/)).toBeTruthy();
    cleanup();
    // Renewing switched off: an expired domain points to support; on, its band offers Renew now.
    await renderPage(page, { state: 'salesOff', path: '/domains/borealis.dev' });
    expect(await screen.findByText(/Contact support soon if you'd like to keep it\./)).toBeTruthy();
    cleanup();
    await renderPage(page, { path: '/domains/borealis.dev' });
    expect(await screen.findByRole('button', { name: strings['renew.expiredAction'] })).toBeTruthy();
    expect(screen.queryByText(/Contact support soon if you'd like to keep it\./)).toBeNull();
  });
});

describe('limits: the switches are read when the API sends them', () => {
  it('dns_writes_enabled and point_enabled', () => {
    const l = parseLimits({ registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 0, max: 20 }, years_per_order: { max: 3 }, dns_writes_enabled: false, point_enabled: true });
    expect(l).toMatchObject({ dnsWrites: false, pointing: true });
    const today = parseLimits({ registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 0, max: 20 }, years_per_order: { max: 3 } });
    expect(today?.dnsWrites).toBeNull();
  });
  it('with DNS writes switched off, Add record is off before any press', async () => {
    const rules = [reply(routes.limits, () => ok({ registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 0, max: 20 }, years_per_order: { max: 3 }, dns_writes_enabled: false, point_enabled: false }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns', rules });
    await screen.findByText('_dmarc');
    await waitFor(() => expect(isOff(screen.getAllByRole('button', { name: strings['dns.add'] })[0]!)).toBe(true));
  });
});

describe('numbers in forms', () => {
  it('an SRV port reads 5060, never 5,060', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=sip-tcp-srv-0009' });
    const dialog = await dialogNamed(strings['dns.editTitle']);
    expect((within(dialog).getByRole('textbox', { name: strings['dns.f.port'] }) as HTMLInputElement).value).toBe('5060');
  });
});

describe('fields the API adds are taken when present (today\'s answers lack them)', () => {
  it('registered_at on a domain', () => {
    expect(domainWith({ registered_at: '2026-02-01T00:00:00.000Z' })).toMatchObject({ registeredAt: '2026-02-01T00:00:00.000Z' });
    expect(domainWith({})).toMatchObject({ registeredAt: null });
  });
  it('a point read that carries its port fills the port, so a re-point keeps it', async () => {
    const atlas = fixtureWorld.computer('atlas').id;
    const raw = { ...DOMAIN, id: hex('d0', 1), name: 'ada.dev', tld: 'dev', point: { computer_id: atlas, host: 'www', apex: 'redirect', status: 'active', port: 8080, program: 'http', target_path: null } };
    const rules = [reply(routes.domain, () => ok(raw))];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    const port = (await screen.findByRole('textbox', { name: strings['point.port'] })) as HTMLInputElement;
    await waitFor(() => expect(port.value).toBe('8080'));
  });
});

describe('the API features the page uses', () => {
  const atlas = () => fixtureWorld.computer('atlas').id;
  it('Replace sends exactly the ids of the records in the way it showed', async () => {
    const bodies: Record<string, unknown>[] = [];
    const raw = { ...DOMAIN, id: hex('d0', 2), name: 'acme-staging.com', tld: 'com', point: { computer_id: atlas(), host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: null } };
    const rules = [
      reply(routes.domain, () => ok(raw)),
      reply(routes.point, (req: FixtureRequest) => {
        bodies.push(req.body as Record<string, unknown>);
        return ok({ point: raw.point, publish_status: 'published', https_only: false });
      }),
    ];
    await renderPage(page, { path: '/domains/acme-staging.com?tab=point', rules });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: /^Replace the/ }));
    const go = screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
    await waitFor(() => expect(isOff(go)).toBe(false));
    await user.click(go);
    await waitFor(() => expect(bodies.length).toBe(1));
    expect(bodies[0]).toMatchObject({ replace_record_ids: [hex('d5', 20)], replace_conflicts: false, port: 3000, program: 'http' });
  });
  it('nothing in the way: no ids are sent', () => {
    const body = table.changes.point.input({ domain: 'example.com', computerId: 'c', port: 80, apex: 'none', replaceConflicts: false }).body;
    expect(body).not.toHaveProperty('replace_record_ids');
  });
  it('a program without a port (a terminal) goes back as it came: no port field, port null', async () => {
    const bodies: Record<string, unknown>[] = [];
    const raw = { ...DOMAIN, id: hex('d0', 1), name: 'ada.dev', tld: 'dev', point: { computer_id: atlas(), host: 'www', apex: 'redirect', status: 'active', port: null, program: 'terminal-2', target_path: null } };
    const rules = [
      reply(routes.domain, () => ok(raw)),
      reply(routes.point, (req: FixtureRequest) => {
        bodies.push(req.body as Record<string, unknown>);
        return ok({ point: raw.point, publish_status: 'published', https_only: true });
      }),
    ];
    await renderPage(page, { state: 'apexRedirect', path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    // Said twice: in what it points to now, and in the form as the program that stays.
    expect(await screen.findAllByText('terminal-2')).toHaveLength(2);
    expect(screen.queryByRole('textbox', { name: strings['point.port'] })).toBeNull();
    // A re-point needs a change: the redirect is switched off.
    await user.click(await screen.findByRole('checkbox', { name: strings['point.apexLabel'].replaceAll('{{name}}', 'ada.dev') }));
    const go = screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
    await waitFor(() => expect(isOff(go)).toBe(false));
    await user.click(go);
    await waitFor(() => expect(bodies.length).toBe(1));
    expect(bodies[0]).toMatchObject({ port: null, program: 'terminal-2' });
  });
  // The button is drawn again once the computers are read: always press the one on screen now.
  const goNow = () => screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
  it('DOMAIN_POINT_INTERRUPTED may have gone through: held, and read back', async () => {
    const interrupted = [reply(routes.point, () => ({ status: 503, body: { statusCode: 503, error: 'DOMAIN_POINT_INTERRUPTED', message: 'interrupted' }, headers: { 'retry-after': '30' } }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules: interrupted });
    const user = userEvent.setup();
    // A re-point needs a change: another port.
    await user.type(await screen.findByRole('textbox', { name: strings['point.port'] }), '{Control>}a{/Control}8080');
    await user.tab();
    await screen.findAllByRole('button', { name: strings['point.goAgain'] });
    await waitFor(() => expect(isOff(goNow())).toBe(false), { timeout: 5000 });
    await user.click(goNow());
    expect(await screen.findByText(strings['held.point'])).toBeTruthy();
  });
  it('the switch-off 503 on point changed nothing: a refusal, not a hold', async () => {
    // Another domain than the case above (a held point of a domain outlives the render until a read-back frees it).
    const raw = { ...DOMAIN, id: hex('d0', 2), name: 'acme-staging.com', tld: 'com', point: { computer_id: atlas(), host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: null } };
    await renderPage(page, { state: 'writesOff', path: '/domains/acme-staging.com?tab=point', rules: [reply(routes.domain, () => ok(raw)), switchesOnAtRead] });
    await userEvent.click(await screen.findByRole('radio', { name: /^Replace the/ }));
    await screen.findAllByRole('button', { name: strings['point.goAgain'] });
    await waitFor(() => expect(isOff(goNow())).toBe(false), { timeout: 5000 });
    await userEvent.click(goNow());
    expect(await screen.findByText(/nothing was changed/)).toBeTruthy();
    expect(screen.queryByText(strings['held.point'])).toBeNull();
  });
  it('contact create: a retry while the lost try is held sends its key; after Stop tracking the kit warns, and a new key goes', async () => {
    const keys: (string | undefined)[] = [];
    const made = {
      id: hex('c7', 71), label: 'Studio', is_default: false, first_name: 'Ada', last_name: 'Example', organization: null, email: 'studio@example.com', email_masked: 's**@example.com',
      phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-08T12:00:00.000Z', updated_at: '2026-12-08T12:00:00.000Z',
    };
    // Every other answer is lost (502), the rest return the contact.
    const rules = [reply(routes.contactAdd, (req: FixtureRequest) => {
      keys.push(req.idem);
      return keys.length % 2 === 1 ? { status: 502, body: { statusCode: 502, error: 'Bad Gateway', message: 'lost' } } : { ...ok(made, 201), headers: { 'idempotent-replayed': 'true' } };
    })];
    await renderPage(page, { path: '/domains/contacts?contact=new', rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['contact.addTitle']);
    const fill: [string, string][] = [
      ['contact.f.label', 'Studio'], ['contact.f.firstName', 'Ada'], ['contact.f.lastName', 'Example'], ['contact.f.email', 'studio@example.com'], ['contact.f.phone', '+1.4165550123'],
      ['contact.f.address1', '1 Example Road'], ['contact.f.city', 'Toronto'], ['contact.f.postalCode', 'M5X 1A9'], ['contact.f.country', 'CA'],
    ];
    for (const [k, v] of fill) await fillContact(user, dialog, k, v);
    const add = () => within(dialog).getByRole('button', { name: strings['contact.add'] });
    await user.click(add());
    await within(dialog).findByText(strings['held.contactAddRetry']);
    // Pressed again while the try is held: the same key, and the contact the first try made comes back.
    await waitFor(() => expect(isOff(add())).toBe(false));
    await user.click(add());
    await waitFor(() => expect(keys.length).toBe(2));
    expect(keys[0]).toMatch(/^hub-/);
    expect(keys[1]).toBe(keys[0]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['contact.addTitle'] })).toBeNull());
    // Another lost try, then Stop tracking: the kit's warning stands (a second may be made), and the next press is new.
    cleanup();
    await renderPage(page, { path: '/domains/contacts?contact=new', rules });
    const user2 = userEvent.setup();
    const dialog2 = await dialogNamed(strings['contact.addTitle']);
    for (const [k, v] of fill) await fillContact(user2, dialog2, k, v);
    await user2.click(within(dialog2).getByRole('button', { name: strings['contact.add'] }));
    await within(dialog2).findByText(strings['held.contactAddRetry']);
    await user2.click(within(dialog2).getByRole('button', { name: 'Stop tracking' }));
    expect(await screen.findByText(/sending again makes a second one/)).toBeTruthy();
    await user2.click(await screen.findByRole('button', { name: 'Stop tracking anyway' }));
    const add2 = () => within(dialog2).getByRole('button', { name: strings['contact.add'] });
    await waitFor(() => expect(within(dialog2).queryByText(strings['held.contactAddRetry'])).toBeNull());
    await user2.click(add2());
    await waitFor(() => expect(keys.length).toBe(4));
    expect(keys[3]).not.toBe(keys[2]);
  });
});

describe('a lost contact add, a record deleted elsewhere, and the latest version', () => {
  const FILL: [string, string][] = [
    ['contact.f.label', 'Studio'], ['contact.f.firstName', 'Ada'], ['contact.f.lastName', 'Example'], ['contact.f.email', 'studio@example.com'], ['contact.f.phone', '+1.4165550123'],
    ['contact.f.address1', '1 Example Road'], ['contact.f.city', 'Toronto'], ['contact.f.postalCode', 'M5X 1A9'], ['contact.f.country', 'CA'],
  ];
  /** A contacts API that made the contact on the first send but whose answer was lost (502); a key it knows answers that
   *  contact with the same details, 422 with others. */
  function lostFirstAnswer() {
    const keys: (string | undefined)[] = [];
    const made = new Map<string, { body: string; row: Record<string, unknown> }>();
    const rule = reply(routes.contactAdd, (req: FixtureRequest) => {
      keys.push(req.idem);
      const body = JSON.stringify(req.body);
      const seen = req.idem ? made.get(req.idem) : undefined;
      if (seen) return seen.body === body ? { ...ok(seen.row, 201), headers: { 'idempotent-replayed': 'true' } } : { status: 422, body: { statusCode: 422, error: 'IDEMPOTENCY_KEY_REUSED', message: 'other details' } };
      const b = req.body as Record<string, unknown>;
      const row = { ...b, id: hex('c7', 90 + keys.length), email_masked: 's**@example.com', created_at: '2026-12-08T12:00:00.000Z', updated_at: '2026-12-08T12:00:00.000Z' };
      if (req.idem) made.set(req.idem, { body, row });
      return keys.length === 1 ? { status: 502, body: { statusCode: 502, error: 'Bad Gateway', message: 'lost' } } : ok(row, 201);
    });
    return { keys, rule };
  }
  async function fillAndAdd(user: ReturnType<typeof userEvent.setup>, label = 'Studio') {
    const dialog = await dialogNamed(strings['contact.addTitle']);
    for (const [k, v] of FILL) await fillContact(user, dialog, k, k === 'contact.f.label' ? label : v);
    await user.click(within(dialog).getByRole('button', { name: strings['contact.add'] }));
    return dialog;
  }
  it('after a reload, the same details typed again go out with the lost try\'s key and return the same contact', async () => {
    const api = lostFirstAnswer();
    await renderPage(page, { path: '/domains/contacts?contact=new', rules: [api.rule] });
    let user = userEvent.setup();
    let dialog = await fillAndAdd(user);
    await within(dialog).findByText(strings['held.contactAddRetry']);
    // A reload: the page and its form start again; core still holds the try (and its key).
    cleanup();
    await renderPage(page, { path: '/domains/contacts?contact=new', rules: [api.rule] });
    user = userEvent.setup();
    dialog = await dialogNamed(strings['contact.addTitle']);
    await within(dialog).findByText(strings['held.contactAddRetry']);
    await fillAndAdd(user);
    await waitFor(() => expect(api.keys.length).toBe(2));
    expect(api.keys[0]).toMatch(/^hub-/);
    expect(api.keys[1]).toBe(api.keys[0]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['contact.addTitle'] })).toBeNull());
    await waitFor(() => expect(screen.queryByText(strings['held.contactAddOnly'])).toBeNull());
  });
  it('other details with the lost try\'s key: told the first try made a contact, then the next press is a new one', async () => {
    const api = lostFirstAnswer();
    await renderPage(page, { path: '/domains/contacts?contact=new', rules: [api.rule] });
    const user = userEvent.setup();
    const dialog = await fillAndAdd(user);
    await within(dialog).findByText(strings['held.contactAddRetry']);
    await user.type(fieldIn(dialog, strings['contact.f.label']), '{Control>}a{/Control}Studio two');
    await user.click(within(dialog).getByRole('button', { name: strings['contact.add'] }));
    expect(await within(dialog).findByText(strings['contact.firstTryMade'])).toBeTruthy();
    expect(api.keys[1]).toBe(api.keys[0]);
    await user.click(within(dialog).getByRole('button', { name: strings['contact.add'] }));
    await waitFor(() => expect(api.keys.length).toBe(3));
    expect(api.keys[2]).not.toBe(api.keys[0]);
  });
  it('a record deleted elsewhere, refused 412: "Add it as a new record" lets Save add it', async () => {
    let gone = false;
    const added: unknown[] = [];
    const a = rawRec(71, 'A', 'files', '192.0.2.71');
    const b = rawRec(72, 'A', 'docs', '192.0.2.72');
    const etag = () => (gone ? 'zone:v9' : 'zone:v8');
    const rules = [
      reply(routes.records, () => ok({ items: gone ? [b] : [a, b], zone_version: gone ? 9 : 8, etag: etag() })),
      reply(routes.recordSet, () => ({ status: 412, body: { statusCode: 412, error: 'PRECONDITION_FAILED', message: 'changed', data: { zone_version: 9, etag: 'zone:v9' } } })),
      reply(routes.recordAdd, (req: FixtureRequest) => {
        added.push({ body: req.body, ifMatch: req.ifMatch });
        return ok({ record: rawRec(73, 'A', 'files', '192.0.2.99'), zone_version: 10, etag: 'zone:v10', publish_status: 'published' }, 201);
      }),
    ];
    await renderPage(page, { path: `/domains/ada.dev?tab=dns&record=${recordHandle({ id: a.id, name: 'files', type: 'A' })}`, rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.editTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '{Control>}a{/Control}192.0.2.99');
    gone = true;
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    await user.click(await within(dialog).findByRole('button', { name: strings['dns.addAsNew'] }));
    const save = () => within(dialog).getByRole('button', { name: strings['dns.add'] });
    await waitFor(() => expect(isOff(save())).toBe(false));
    await user.click(save());
    // ada.dev's DNS takes a cache time: a record read without one is sent with the default
    await waitFor(() => expect(added).toEqual([{ body: { type: 'A', name: 'files', value: '192.0.2.99', ttl: 3600 }, ifMatch: 'zone:v9' }]));
  });
  it('"Use the latest version" takes the latest value of fields not changed here and keeps the person\'s own; Latest stays until Save', async () => {
    let changed = false;
    const sent: unknown[] = [];
    const mx = (priority: number) => rawRec(61, 'MX', '@', 'mx1.example.net', { priority });
    const rules = [
      reply(routes.records, () => ok({ items: [changed ? mx(5) : mx(10)], zone_version: changed ? 9 : 8, etag: changed ? 'zone:v9' : 'zone:v8' })),
      reply(routes.recordSet, (req: FixtureRequest) => {
        if (req.ifMatch !== 'zone:v9') return { status: 412, body: { statusCode: 412, error: 'PRECONDITION_FAILED', message: 'changed', data: { zone_version: 9, etag: 'zone:v9' } } };
        sent.push(req.body);
        return ok({ record: mx(5), zone_version: 10, etag: 'zone:v10', publish_status: 'published' });
      }),
    ];
    await renderPage(page, { path: `/domains/ada.dev?tab=dns&record=${recordHandle({ id: hex('d5', 61), name: '@', type: 'MX' })}`, rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.editTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.value.MX']), '{Control>}a{/Control}mx9.example.net');
    // Somewhere else, the same record's priority changes (a field this form did not touch).
    changed = true;
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    await within(dialog).findByText(strings['dns.changedElsewhereRecord']);
    const latest = within(dialog).getByRole('button', { name: strings['dns.takeLatest'] });
    await waitFor(() => expect(isOff(latest)).toBe(false));
    await user.click(latest);
    const prio = within(dialog).getByRole('textbox', { name: strings['dns.f.priority'] }) as HTMLInputElement;
    await waitFor(() => expect(prio.value).toBe('5'));
    expect(fieldIn(dialog, strings['dns.f.value.MX']).value).toBe('mx9.example.net');
    expect(within(dialog).getByText('@ MX 5 mx1.example.net')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    await waitFor(() => expect(sent).toEqual([{ type: 'MX', name: '@', value: 'mx9.example.net', priority: 5, ttl: 3600 }]));
  });
});
