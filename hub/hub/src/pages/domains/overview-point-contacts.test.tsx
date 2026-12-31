// Vitest: one domain's screens and Contacts: the overview, Point at a
// computer and the contact list and form.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { flagged } from '@kit';
import { contactLimits, countryChoices, mergeProblems } from './contactChecks';
import { resetFixtureServer } from './fixtures';
import { EMPTY_CONTACT, contactHandle, contactProblems } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import { detailsOf } from './details.testing';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const HOUR = 3_600_000;
const DOMAIN = {
  id: hex('d0', 1), name: 'ada.dev', tld: 'dev', status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: null, last_name: null, organization: null, email: null, country: 'CA' }, created_at: '2026-01-01T00:00:00.000Z', registered_at: '2026-01-01T00:00:00.000Z',
  expires_at: '2027-06-01T00:00:00.000Z', transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2027-04-27T00:00:00.000Z', charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term' },
  dns: { zone_version: 8, etag: 'zone:v8', publish_status: 'published', published_at: null }, point: null, mail: null,
};
const domainRule = (o: Record<string, unknown>) => reply(routes.domain, () => ok({ ...DOMAIN, ...o }));
const rawRec = (n: number, type: string, name: string, value: string) => ({
  id: hex('d5', n), type, name, value, priority: null, weight: null, port: null, ttl: null, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
});
const ATLAS = 'c0a7150000000000000000a1';
const dialogNamed = (name: string) => screen.findByRole('dialog', { name });
const fieldIn = (dialog: HTMLElement, label: string) => within(dialog).getByLabelText(label) as HTMLInputElement;
/** The words a control's off reason says (its hidden description). */
const reasonOf = (el: Element): string => (el.getAttribute('aria-describedby') ?? '').split(/\s+/).map((id) => (id ? document.getElementById(id)?.textContent ?? '' : '')).join(' ');
const sub = (s: string, vars: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');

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
const FILL: [string, string][] = [
  ['contact.f.label', 'Studio'], ['contact.f.firstName', 'Ada'], ['contact.f.lastName', 'Example'], ['contact.f.email', 'studio@example.com'], ['contact.f.phone', '+1.4165550123'],
  ['contact.f.address1', '1 Example Road'], ['contact.f.city', 'Toronto'], ['contact.f.postalCode', 'M5X 1A9'], ['contact.f.country', 'CA'],
];
const editPersonal = () => dialogNamed(strings['contact.editTitle'].replace('{{label}}', 'Personal'));

describe('contacts', () => {
  it('the API\'s own checks are made before Save (lengths, calling code, 15 digits, an assigned country)', () => {
    const f = { ...EMPTY_CONTACT, label: 'L'.repeat(65), firstName: 'Ada', lastName: 'Example', email: 'a@b_c.com', phone: '+0.4165550123', address1: '1 Main', city: 'Toronto', postalCode: 'M5X', country: 'UK' };
    const p = contactLimits(f);
    expect(p.label).toEqual({ key: 'contact.problem.tooLong', vars: { max: 64 } });
    expect(p.phone?.key).toBe('contact.problem.phone');
    expect(p.email?.key).toBe('contact.problem.email');
    expect(p.country?.key).toBe('contact.problem.countryUnknown');
    expect(contactLimits({ ...f, phone: '+123.12345678901234' }).phone?.key).toBe('contact.problem.phoneLong');
    expect(contactLimits({ ...f, phone: '+44.2071234567', country: 'gb' }).phone).toBeUndefined();
    expect(contactLimits({ ...f, country: 'gb' }).country).toBeUndefined();
    // The first checks keep their problem: an empty field says "Fill this in", never a length.
    expect(mergeProblems(contactProblems({ ...f, city: '' }), contactLimits(f)).city?.key).toBe('contact.problem.required');
    // MF (Saint Martin) is left out; the registry refuses it.
    expect(countryChoices('en').length).toBe(248);
  });
  it('a calling code that starts with 0 is named on the field, and nothing is sent', async () => {
    const bodies: unknown[] = [];
    await renderPage(page, { path: '/domains/contacts?contact=personal-0001', rules: [reply(routes.contactSet, (req: FixtureRequest) => { bodies.push(req.body); return ok({}); })] });
    const user = userEvent.setup();
    const dialog = await editPersonal();
    await user.type(fieldIn(dialog, strings['contact.f.phone']), '{Control>}a{/Control}+0.4165550123');
    await user.click(within(dialog).getByRole('button', { name: strings['contact.save'] }));
    expect(await within(dialog).findByText(strings['contact.problem.phone'])).toBeTruthy();
    expect(bodies).toEqual([]);
  });
  it('a trailing space is no change: Save stays off', async () => {
    await renderPage(page, { path: '/domains/contacts?contact=personal-0001' });
    const user = userEvent.setup();
    const dialog = await editPersonal();
    await user.type(fieldIn(dialog, strings['contact.f.label']), ' ');
    expect(fieldIn(dialog, strings['contact.f.label']).value).toBe('Personal ');
    expect(isOff(within(dialog).getByRole('button', { name: strings['contact.save'] }))).toBe(true);
  });
  it('Save with fields to fix focuses the first one and says so at the foot', async () => {
    await renderPage(page, { path: '/domains/contacts?contact=new' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['contact.addTitle']);
    await user.type(fieldIn(dialog, strings['contact.f.label']), 'Studio');
    await user.click(within(dialog).getByRole('button', { name: strings['contact.add'] }));
    await waitFor(() => expect(document.activeElement).toBe(fieldIn(dialog, strings['contact.f.firstName'])));
    expect(within(dialog).getAllByText(strings['contact.fixFields']).length).toBeGreaterThan(0);
  });
  it('a contact deleted elsewhere keeps the form and what was typed, says so, and Save is off', async () => {
    let reads = 0;
    const row = {
      id: hex('c7', 61), label: 'Gone', is_default: false, first_name: 'Ada', last_name: 'Example', organization: null, email: 'gone@example.com', email_masked: 'g**@example.com',
      phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
    };
    const rules = [
      reply(routes.contacts, () => { reads += 1; return ok({ items: reads === 1 ? [row] : [] }); }),
      reply(routes.contactSet, () => ({ status: 404, body: { statusCode: 404, error: 'DOMAIN_CONTACT_NOT_FOUND', message: 'gone' } })),
    ];
    await renderPage(page, { path: `/domains/contacts?contact=${contactHandle({ id: row.id, label: 'Gone' })}`, rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['contact.editTitle'].replace('{{label}}', 'Gone'));
    await user.type(fieldIn(dialog, strings['contact.f.label']), '{Control>}a{/Control}Still here');
    await user.click(within(dialog).getByRole('button', { name: strings['contact.save'] }));
    expect(await within(dialog).findByText(strings['contact.gone'])).toBeTruthy();
    expect(fieldIn(dialog, strings['contact.f.label']).value).toBe('Still here');
    expect(isOff(within(dialog).getByRole('button', { name: strings['contact.save'] }))).toBe(true);
  });
  it('the form\'s fields rest while a save is on its way', async () => {
    const rules = [reply(routes.contactSet, answers.slow({ statusCode: 200, message: 'OK', data: {} }, 600_000))];
    await renderPage(page, { path: '/domains/contacts?contact=personal-0001', rules });
    const user = userEvent.setup();
    const dialog = await editPersonal();
    expect(fieldIn(dialog, strings['contact.f.label']).disabled).toBe(false);
    await user.type(fieldIn(dialog, strings['contact.f.label']), '{Control>}a{/Control}Home');
    await user.click(within(dialog).getByRole('button', { name: strings['contact.save'] }));
    await waitFor(() => expect(fieldIn(dialog, strings['contact.f.city']).disabled).toBe(true));
  });
  it('at the contact cap the add form says so and Add is off', async () => {
    const rules = [reply(routes.limits, () => ok({ registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 3, max: 3 }, years_per_order: { max: 3 } }))];
    await renderPage(page, { path: '/domains/contacts?contact=new', rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['contact.addTitle']);
    expect(await within(dialog).findByText(strings['contact.full'].replace('{{max}}', '3'))).toBeTruthy();
    await user.type(fieldIn(dialog, strings['contact.f.label']), 'Studio');
    expect(isOff(within(dialog).getByRole('button', { name: strings['contact.add'] }))).toBe(true);
  });
  it('a cap refusal on Add says how to make room, not "try again later"', async () => {
    const rules = [reply(routes.contactAdd, () => ({ status: 409, body: { statusCode: 409, error: 'DOMAIN_LIMIT_REACHED', message: 'cap' } }))];
    await renderPage(page, { path: '/domains/contacts?contact=new', rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['contact.addTitle']);
    for (const [k, v] of FILL) await fillContact(user, dialog, k, v);
    await user.click(within(dialog).getByRole('button', { name: strings['contact.add'] }));
    expect(await within(dialog).findByText(strings['contact.fullGeneric'])).toBeTruthy();
  });
  it('the country is picked by name, and the list shows its name', async () => {
    await renderPage(page, { path: '/domains/contacts' });
    expect(await screen.findByText(/Canada/)).toBeTruthy();
    cleanup();
    await renderPage(page, { path: '/domains/contacts?contact=personal-0001' });
    const dialog = await editPersonal();
    expect(within(dialog).getByRole('button', { name: new RegExp(strings['contact.f.country']) }).textContent).toContain('Canada (CA)');
  });
});

describe('a domain\'s overview', () => {
  it('a paused domain says Paused under its name and never Active; its renewal says it waits', async () => {
    await renderPage(page, { path: '/domains/ember-lab.com' });
    expect(await screen.findByText((text) => text.includes(strings['renew.autoPaused']))).toBeTruthy();
    expect(screen.getAllByText(strings['pause.paused']).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(strings['status.active'])).toBeNull();
  });
  it('under a day left, a passed deadline and no deadline each have their own band, with Contact support', async () => {
    const at = (ms: number | null) => domainRule({ verification: { status: 'pending', deadline_at: ms === null ? null : new Date(Date.now() + ms).toISOString(), email_masked: 'o**@example.com' } });
    await renderPage(page, { path: '/domains/ada.dev', rules: [at(3 * HOUR)] });
    expect(await screen.findByText(/less than a day left/)).toBeTruthy();
    expect(screen.queryByText(/0 days left/)).toBeNull();
    expect(screen.getAllByRole('link', { name: strings.contactSupport }).length).toBeGreaterThan(0);
    cleanup();
    await renderPage(page, { path: '/domains/ada.dev', rules: [at(-3 * HOUR)] });
    expect(await screen.findByText(sub(strings['verify.band.overdue'], { email: 'o**@example.com' }))).toBeTruthy();
    cleanup();
    await renderPage(page, { path: '/domains/ada.dev', rules: [at(null)] });
    expect(await screen.findByText(sub(strings['verify.band.pendingUndated'], { email: 'o**@example.com' }))).toBeTruthy();
  });
  it('a failed registration has no Renewal section, no expiry reads None, and its band says so', async () => {
    await renderPage(page, { path: '/domains/quill-press.net' });
    expect(await screen.findByText(strings['domain.failedBand'])).toBeTruthy();
    expect(screen.queryByText(strings['ov.renewal'])).toBeNull();
    expect(within(await detailsOf(strings['ov.registration'])).getAllByText(strings.none).length).toBeGreaterThan(0);
  });
  it('a domain with no renewal date says Not scheduled, never "Not available yet"', async () => {
    await renderPage(page, { path: '/domains/ada.dev', rules: [domainRule({ renewal: { ...DOMAIN.renewal, renews_at: null } })] });
    expect(await screen.findByText((text) => text.includes(strings['renew.autoOnUnscheduled']))).toBeTruthy();
    expect(within(await detailsOf(strings['ov.renewal'])).queryByText(strings.notYet)).toBeNull();
  });
  it('no band, no banner: nothing stands between the head and what the name is about', async () => {
    await renderPage(page, { path: '/domains/ada.dev' });
    await screen.findByText(strings['about.title']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Renew it soon to keep it\./)).toBeNull();
  });
  it('owner email shows the recipient in the top band while waiting, and "Email on record" once confirmed', async () => {
    await renderPage(page, { path: '/domains/acme-staging.com' });
    expect(await screen.findByText(/o\*\*@example\.com/)).toBeTruthy();
    const waiting = within(await detailsOf(strings['ov.owner']));
    expect(waiting.getByText(strings['verify.pending'])).toBeTruthy();
    expect(waiting.queryByText(strings['verify.onRecord'])).toBeNull();
    expect(waiting.queryByText(strings['verify.sentTo'])).toBeNull();
    cleanup();
    await renderPage(page, { path: '/domains/ada.dev' });
    const confirmed = within(await detailsOf(strings['ov.owner']));
    expect(confirmed.getByText(strings['verify.onRecord'])).toBeTruthy();
    expect(confirmed.queryByText(strings['verify.sentTo'])).toBeNull();
  });
  it('own nameservers say who manages them, also with no host listed', async () => {
    await renderPage(page, { path: '/domains/granite-labs.net' });
    const own = within(await detailsOf(strings['ov.nameservers']));
    expect(own.getByText(strings['ns.managedBy'])).toBeTruthy();
    expect(own.getByText(strings['ns.custom'])).toBeTruthy();
    expect(own.getByText('ns1.example.net')).toBeTruthy();
    cleanup();
    await renderPage(page, { path: '/domains/ada.dev', rules: [domainRule({ nameservers: { mode: 'custom', hosts: [] } })] });
    // Said in the list of what hangs on the name and in the facts of the nameservers.
    expect((await screen.findAllByText(strings['ns.custom'])).length).toBeGreaterThan(0);
  });
  it('redemption and release each have a band', async () => {
    // No restore can be made: said plainly, no Support
    await renderPage(page, { path: '/domains/ada.dev', rules: [domainRule({ status: 'redemption' })] });
    expect(await screen.findByText(sub(strings['domain.closedBand'], { name: 'ada.dev' }))).toBeTruthy();
    expect(screen.queryByText(strings['domain.redemptionBand'])).toBeNull();
    cleanup();
    // One can: the band asks Support
    await renderPage(page, { path: '/domains/ada.dev', rules: [domainRule({ status: 'redemption', renewal: { ...DOMAIN.renewal, restore_available: true } })] });
    expect(await screen.findByText(strings['domain.redemptionBand'])).toBeTruthy();
    cleanup();
    await renderPage(page, { path: '/domains/ada.dev', rules: [domainRule({ status: 'pending_delete' })] });
    expect(await screen.findByText(strings['domain.pendingDeleteBand'])).toBeTruthy();
  });
  it('"Added to your account" shows only when it differs from "Registered on"', async () => {
    await renderPage(page, { path: '/domains/ada.dev', rules: [domainRule({})] });
    const same = within(await detailsOf(strings['ov.registration']));
    expect(same.getByText(strings['ov.registeredAt'])).toBeTruthy();
    expect(same.queryByText(strings['ov.created'])).toBeNull();
    cleanup();
    await renderPage(page, { path: '/domains/ada.dev', rules: [domainRule({ created_at: '2025-12-20T00:00:00.000Z' })] });
    expect(within(await detailsOf(strings['ov.registration'])).getByText(strings['ov.created'])).toBeTruthy();
  });
  it('the transfer lock says what it does', async () => {
    await renderPage(page, { path: '/domains/ada.dev' });
    const lock = within(await detailsOf(strings['ov.registration'])).getByText(strings['ov.lock']);
    expect(lock.closest('dt')?.nextElementSibling?.textContent).toBe(strings['lock.on']);
  });
  it('the registering band reads the domain again', async () => {
    let reads = 0;
    const raw = { ...DOMAIN, name: 'atlas-notes.org', tld: 'org', status: 'pending', registered_at: null, expires_at: null, transfer_lock: null, verification: { status: null, deadline_at: null, email_masked: null } };
    await renderPage(page, { path: '/domains/atlas-notes.org', rules: [reply(routes.domain, () => { reads += 1; return ok(raw); })] });
    const user = userEvent.setup();
    const again = await screen.findByRole('button', { name: strings['domain.checkStatus'] });
    const before = reads;
    await user.click(again);
    await waitFor(() => expect(reads).toBeGreaterThan(before));
  });
  it('the owner country shows by name with its flag, also while registering', async () => {
    await renderPage(page, { path: '/domains/atlas-notes.org' });
    const name = within(await detailsOf(strings['ov.owner'])).getByText('Canada');
    expect(name).toBeVisible();
    // The name identifies the country. The adjacent flag is decorative so a reader says it once.
    const flag = name.previousElementSibling;
    expect(flag).toBeVisible();
    expect(flag).toHaveTextContent(flagged('CA', ''));
    expect(flag).toHaveAttribute('aria-hidden', 'true');
  });
  it('a pause band links to support', async () => {
    await renderPage(page, { path: '/domains/ember-lab.com' });
    const link = await screen.findByRole('link', { name: strings.contactSupport });
    expect(link.getAttribute('href') ?? '').toContain('/support');
  });
});

describe('point at a computer', () => {
  const save = () => screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
  it('re-pointing with nothing changed is off ("No changes yet."); another port turns it on', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=point' });
    const user = userEvent.setup();
    await waitFor(() => expect(reasonOf(save())).toContain(strings['point.off.unchanged']), { timeout: 5000 });
    expect(isOff(save())).toBe(true);
    await user.type(screen.getByRole('textbox', { name: strings['point.port'] }), '{Control>}a{/Control}8080');
    await user.tab();
    await waitFor(() => expect(isOff(save())).toBe(false));
  });
  it('another computer gets the default program and no path; the path shows under Points to', async () => {
    const bodies: Record<string, unknown>[] = [];
    const point = { computer_id: ATLAS, host: 'www', apex: 'redirect', status: 'active', port: 3000, program: 'https', target_path: '/app' };
    const rules = [domainRule({ point }), reply(routes.point, (req: FixtureRequest) => { bodies.push(req.body as Record<string, unknown>); return ok({ point, publish_status: 'published', https_only: true }); })];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules, realm: 'all' });
    const user = userEvent.setup();
    expect(await screen.findByText('/app')).toBeTruthy();
    expect(screen.getByText(strings['point.path'])).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: new RegExp(strings['point.computer']) }));
    await user.click(await screen.findByText('borealis'));
    await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 5000 });
    await user.click(save());
    await waitFor(() => expect(bodies.length).toBe(1));
    expect(bodies[0]).toMatchObject({ program: 'http' });
    expect(bodies[0]).not.toHaveProperty('target_path');
  });
  it('after Stop pointing, records in the way are said as read, no longer as "changed since"', async () => {
    let reads = 0;
    const point = { computer_id: ATLAS, host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: null };
    const rules = [
      domainRule({ point }),
      reply(routes.records, () => { reads += 1; return ok({ items: reads === 1 ? [] : [rawRec(20, 'A', 'www', '192.0.2.44')], zone_version: 3, etag: 'zone:v3' }); }),
      reply(routes.point, () => ({ status: 409, body: { statusCode: 409, error: 'DOMAIN_POINT_CONFLICT', message: 'in the way', data: { record_ids: [hex('d5', 20)], records: [], replaceable: true } } })),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: strings['point.port'] }), '{Control>}a{/Control}8080');
    await user.tab();
    await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 5000 });
    await user.click(save());
    expect(await screen.findByText(strings['point.replaceNamedLine_one'])).toBeTruthy();
    expect(screen.getByText('192.0.2.44')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: strings['point.stop'] })[0]!);
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: strings['point.stop'] }));
    expect(await screen.findByText(strings['point.replaceLine_one'])).toBeTruthy();
    expect(screen.getByText('192.0.2.44')).toBeTruthy();
  });
  it('records that cannot be read are said, with Try again', async () => {
    const rules = [reply(routes.records, () => ({ status: 500, body: { statusCode: 500, error: 'Internal Server Error', message: 'down' } }))];
    await renderPage(page, { path: '/domains/acme-staging.com?tab=point', rules });
    expect(await screen.findByText(strings['point.recordsFailed'], undefined, { timeout: 8000 })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: strings.tryAgain }).length).toBeGreaterThan(0);
  });
  it('a point at a computer of another realm says so', async () => {
    await renderPage(page, { path: '/domains/granite-labs.net?tab=point' });
    expect(await screen.findByText(strings['point.otherRealm'], undefined, { timeout: 5000 })).toBeTruthy();
  });
  it('Replace says it deletes, and the domain itself is named in words', async () => {
    const rules = [reply(routes.records, () => ok({ items: [rawRec(20, 'A', 'www', '192.0.2.44'), rawRec(22, 'A', '@', '192.0.2.5')], zone_version: 3, etag: 'zone:v3' }))];
    await renderPage(page, { state: 'apexRedirect', path: '/domains/acme-staging.com?tab=point', rules });
    expect(await screen.findByText(strings['point.keepLine_other'])).toBeTruthy();
    expect(screen.getByText(strings['dns.apexName'])).toBeTruthy();
    expect(screen.getByText('192.0.2.5')).toBeTruthy();
  });
  it('one record to create is said in the singular, its copy buttons say what they copy, and the note before a point is gone', async () => {
    await renderPage(page, { path: '/domains/granite-labs.net?tab=point' });
    expect(await screen.findByText(strings['point.manualTitle_one'])).toBeTruthy();
    expect(screen.getByRole('button', { name: sub(strings['point.copyName'], { type: 'CNAME' }) })).toBeTruthy();
    expect(screen.queryByText(strings['point.customNote'])).toBeNull();
    cleanup();
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules: [domainRule({ nameservers: { mode: 'custom', hosts: ['ns1.example.net'] } })] });
    expect(await screen.findByText(strings['point.customNote'])).toBeTruthy();
  });
  it('a cleared port is marked on the field', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=point' });
    const user = userEvent.setup();
    const port = await screen.findByRole('textbox', { name: strings['point.port'] });
    await user.type(port, '{Control>}a{/Control}{Backspace}');
    await user.tab();
    await waitFor(() => expect(screen.getByRole('textbox', { name: strings['point.port'] }).getAttribute('aria-invalid')).toBe('true'));
  });
  it('Stop pointing is off while pointing is switched off', async () => {
    await renderPage(page, { state: 'writesOff', path: '/domains/ada.dev?tab=point' });
    await screen.findAllByText(strings['point.off.pointOff']);
    await waitFor(() => expect(isOff(screen.getAllByRole('button', { name: strings['point.stop'] })[0]!)).toBe(true));
  });
  it('the computer opens its page and the web address opens the site', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=point' });
    const computer = await screen.findByRole('link', { name: /atlas/ }, { timeout: 5000 });
    expect(computer.getAttribute('href') ?? '').toContain(`/computers?sel=atlas.${ATLAS.slice(-12)}`);
    expect(screen.getAllByRole('link').some((a) => a.getAttribute('href') === 'https://www.ada.dev')).toBe(true);
  });
  it('a paused domain\'s point fields rest', async () => {
    await renderPage(page, { state: 'apexRedirect', path: '/domains/ember-lab.com?tab=point' });
    // No computer is chosen, so the program is a choice that rests, with no port to type yet.
    expect(isOff(await screen.findByRole('button', { name: new RegExp(strings['one.point.program']) }))).toBe(true);
    expect(screen.queryByRole('textbox', { name: strings['point.port'] })).toBeNull();
    // The checkbox shows once the limits say the redirect is offered.
    expect(((await screen.findByRole('checkbox', { name: strings['point.apexLabel'].replaceAll('{{name}}', 'ember-lab.com') })) as HTMLInputElement).disabled).toBe(true);
  });
  it('own nameservers with the redirect: Stop pointing asks to delete both records there', async () => {
    const point = { computer_id: ATLAS, host: 'www', apex: 'redirect', status: 'waiting_dns', port: 8080, program: 'http', target_path: null };
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules: [domainRule({ nameservers: { mode: 'custom', hosts: ['ns1.example.net'] }, point })] });
    const user = userEvent.setup();
    await waitFor(() => expect(isOff(screen.getAllByRole('button', { name: strings['point.stop'] })[0]!)).toBe(false));
    await user.click(screen.getAllByRole('button', { name: strings['point.stop'] })[0]!);
    // The sample account's limits offer no new redirect.
    expect(await screen.findByText(sub(strings['point.stopCustomRedirect'], { name: 'ada.dev' }))).toBeTruthy();
  });
});
