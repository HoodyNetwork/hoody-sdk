// Vitest: what a domain's page says for states the API sends: a request whose domain Hoody already unlocked, a domain
// that left, a point whose zone is still being published, a privacy change refused, the owner rules of the held domain,
// records that point at themselves, a postal code of N/A, the nameservers under a hold, a renewal refused by its quote,
// a read that failed again over an earlier one, the editors locked while they send, and proofs that read only the row
// the change was sent for.
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { contactLimits } from './contactChecks';
import { invalidate, table } from './data';
import { resetFixtureServer } from './fixtures';
import { EMPTY_CONTACT, parseDomain, recordProblem, renewYears, type TransferRequest } from './logic';
import page from './page';
import { pointShown } from './parts/Point';
import { requestLine } from './parts/Transfer';
import { routes } from './routes';
import strings from './strings.en.json';
import { detailsOf } from './details.testing';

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
const ID = 'd00000000000000000000901';
const OTHER_ID = 'd00000000000000000000902';
const REQ = 'f30000000000000000000901';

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
/** A request as the API sends it while it is worked on and the domain is still locked. */
const requestRow = (o: Record<string, unknown> = {}) => ({
  id: REQ, status: 'requested', requested_at: iso(Date.now() - 2 * DAY), due_at: iso(Date.now() + 3 * DAY), masked_recipient: 'a***@example.com', code_works_after_unlock: true, can_cancel: true, sent_at: null, ...o,
});
const reads = (...views: Record<string, unknown>[]) => {
  let n = 0;
  return reply(routes.domain, () => ok(views[Math.min(n++, views.length - 1)]));
};
const parsedRequest = (o: Record<string, unknown>): TransferRequest => parseDomain(viewOf({ transfer_out: { method: 'by_request', request: requestRow(o) } }))!.transferOut!.request!;

describe('a request whose domain Hoody already unlocked', () => {
  // Hoody may unlock the domain before the code is delivered: the request is still worked on, and the lock is off.
  const unlockedWorkedOn = () => requestRow({ status: 'in_progress', code_works_after_unlock: false, can_cancel: false });

  it('the Transfer tab says unlocked for the transfer, never managed, and that it can no longer be cancelled here', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: unlockedWorkedOn() } }))] });
    expect(await screen.findByText(strings['lock.unlockedForTransfer'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(strings['transfer.lockNoteUnlocked'])).toBeTruthy();
    expect(screen.queryByText(strings['lock.managed'])).toBeNull();
    expect(screen.getByText(strings['request.noCancelUnlocked'])).toBeTruthy();
  });

  it('the Overview lock row says so too; a request the domain is still locked for reads managed by Hoody', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow({ status: 'requested', code_works_after_unlock: false, can_cancel: false }) } }))] });
    const facts = within(await detailsOf(strings['ov.registration']));
    expect(facts.getByText(strings['lock.unlockedForTransfer'])).toBeTruthy();
    expect(facts.queryByText(strings['lock.managed'])).toBeNull();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow() } }))] });
    expect(await screen.findByText(strings['lock.managed'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(strings['request.noCancelUnlocked'])).toBeNull();
  });

  it('a code sent while a hold keeps the domain locked never says it is unlocked shortly', () => {
    expect(requestLine(t, parsedRequest({ status: 'sent', code_works_after_unlock: true, can_cancel: false, sent_at: iso(Date.now() - DAY), unlock_blocked: true })))
      .toBe(say('request.sentUnlockBlocked', { email: 'a***@example.com' }));
    expect(requestLine(t, parsedRequest({ status: 'sent', code_works_after_unlock: true, can_cancel: false, sent_at: iso(Date.now() - DAY), unlock_blocked: false })))
      .toBe(say('request.sentAfterUnlock', { email: 'a***@example.com' }));
    expect(requestLine(t, parsedRequest({ status: 'sent', code_works_after_unlock: true, can_cancel: false, sent_at: iso(Date.now() - DAY) })))
      .toBe(say('request.sentAfterUnlock', { email: 'a***@example.com' }));
  });

  it('a cancel refused while the code is being sent says so (and reads the domain again)', async () => {
    let domainReads = 0;
    const rules = [
      reply(routes.domain, () => { domainReads += 1; return ok(viewOf({ transfer_out: { method: 'by_request', request: requestRow() } })); }),
      reply(routes.transferCodeCancel, () => refused(409, 'DOMAIN_OPERATION_IN_PROGRESS', { reason: 'request_state' })),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['request.cancel'] }, { timeout: 20000 }));
    expect(await screen.findByText(strings['request.cancelSending'])).toBeTruthy();
    expect(screen.queryByText(strings['request.cancelLate'])).toBeNull();
    expect(screen.queryByText(strings['request.cancelChanged'])).toBeNull();
    await waitFor(() => expect(domainReads).toBeGreaterThan(1));
  });
});

describe('proofs of a request and of the control changes', () => {
  it('a new request is proved also by one already further along (its code sent, or refused), never by the one shown at the press', () => {
    const ident = table.changes.transferCodeRequest.identity({ domain: 'brook-lane.dev', password: '', prior: REQ });
    const read = (request: Record<string, unknown>) => parseDomain(viewOf({ transfer_out: { method: 'by_request', request } }))!;
    const NEW = 'f30000000000000000000905';
    expect(table.changes.transferCodeRequest.proves(ident, [[read(requestRow({ id: NEW, status: 'sent', can_cancel: false, sent_at: iso(Date.now()) }))]])).toBe('applied');
    expect(table.changes.transferCodeRequest.proves(ident, [[read(requestRow({ id: NEW, status: 'refused', can_cancel: false }))]])).toBe('applied');
    expect(table.changes.transferCodeRequest.proves(ident, [[read(requestRow({ id: REQ, status: 'sent', can_cancel: false, sent_at: iso(Date.now()) }))]])).toBeUndefined();
  });

  it('a control change reads only the row it was sent for: an ended row of the same name never holds its proof back', () => {
    const failed = parseDomain(viewOf({ id: OTHER_ID, status: 'failed', registered_at: null, transfer_lock: null, whois_privacy: null, transfer_out: null }))!;
    const lockOn = parseDomain(viewOf({ transfer_lock: true }))!;
    const lock = table.changes.transferLock.identity({ domain: 'brook-lane.dev', lock: true, domainId: ID });
    expect(table.changes.transferLock.proves(lock, [[failed, lockOn]])).toBe('applied');
    const off = parseDomain(viewOf({ whois_privacy: { enabled: false, status: 'disabled' } }))!;
    const privacy = table.changes.whoisPrivacy.identity({ domain: 'brook-lane.dev', on: false, domainId: ID });
    expect(table.changes.whoisPrivacy.proves(privacy, [[failed, off]])).toBe('applied');
    const asked = table.changes.transferCodeRequest.identity({ domain: 'brook-lane.dev', password: '', prior: null, domainId: ID });
    const open = parseDomain(viewOf({ transfer_out: { method: 'by_request', request: requestRow() } }))!;
    const failedWithRequest = parseDomain(viewOf({ id: OTHER_ID, status: 'failed', registered_at: null, transfer_out: { method: 'by_request', request: null } }))!;
    expect(table.changes.transferCodeRequest.proves(asked, [[failedWithRequest, open]])).toBe('applied');
  });
});

describe('the presses name the row they are sent for', () => {
  /** The changes core keeps as held, as text. */
  const stored = async () => JSON.stringify((await import('@core/change-store')).readChanges() ?? []);
  /** A held change of this kind that names its row (another case's held change never counts). */
  const rowKept = (op: string, id = ID) => new RegExp(`"op":"${op}"[^}]*"i":"${id}"`);

  it('a lock change that may have gone through keeps its row', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_lock: false, transfer_out: null })), reply(routes.transferLock, () => lost)] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['transfer.lock'] }, { timeout: 20000 }));
    expect(await screen.findByText(say('held.lock', { name: 'brook-lane.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(await stored()).toMatch(rowKept('lock'));
  });

  it('a privacy change that may have gone through keeps its row', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reads(viewOf()), reply(routes.whoisPrivacy, () => lost)] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['privacy.change'] }, { timeout: 20000 }));
    const dialog = await screen.findByRole('dialog', { name: say('privacy.drawerTitle', { name: 'brook-lane.dev' }) });
    await user.click(within(dialog).getByRole('switch', { name: strings['privacy.switch'] }));
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(say('held.privacy', { name: 'brook-lane.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(await stored()).toMatch(rowKept('privacy'));
  });

  it('a cancel that may have gone through keeps its row', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_out: { method: 'by_request', request: requestRow() } })), reply(routes.transferCodeCancel, () => lost)] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['request.cancel'] }, { timeout: 20000 }));
    expect(await screen.findByText(say('held.codeCancel', { name: 'brook-lane.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(await stored()).toMatch(rowKept('codeCancel'));
  });

  it('a code request that may have gone through keeps its row', async () => {
    const rules = [reads(viewOf()), reply(routes.transferCodeRequest, () => lost)];
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer&code=request', rules });
    const dialog = await screen.findByRole('dialog', { name: say('request.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(strings['code.password']), 'example-password');
    await user.click(lastButton(dialog, strings['request.send']));
    expect(await screen.findByText(say('held.codeRequest', { name: 'brook-lane.dev' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(await stored()).toMatch(rowKept('codeRequest'));
  });

  it('a renewal that may have gone through keeps its row', async () => {
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [reply(routes.renew, () => lost)] });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$16.99' }) }, { timeout: 20000 }));
    expect((await screen.findAllByText(say('held.renew', { name: 'ada.dev' }), undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    expect(await stored()).toMatch(rowKept('renew', '[0-9a-f]{24}'));
  }, 60000);
});

describe('a domain that left', () => {
  it('its Transfer tab shows only what happened to its last request: no steps, no DNS warning', async () => {
    const sentAt = iso(Date.now() - 3 * DAY);
    const view = viewOf({ status: 'transferred_out', transfer_out: { method: 'by_request', request: requestRow({ status: 'completed', can_cancel: false, sent_at: sentAt }) } });
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(view)] });
    expect(await screen.findByText(strings['request.lastStatus'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(say('request.sentOn', { date: new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(sentAt)) }))).toBeTruthy();
    expect(screen.queryByText(strings['request.step1'], { exact: false })).toBeNull();
    expect(screen.queryByText(strings['transfer.dnsStops'])).toBeNull();
  });
});

describe('a domain that left, whose code the owner gets', () => {
  it('its Transfer tab keeps the lock, without the steps or the DNS warning', async () => {
    const view = viewOf({ status: 'transferred_out', transfer_lock: false, transfer_out: null });
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(view)] });
    expect((await screen.findAllByText(strings['transfer.lockTitle'], undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['transfer.step1'], { exact: false })).toBeNull();
    expect(screen.queryByText(strings['transfer.dnsStops'])).toBeNull();
    cleanup();
    resetFixtureServer();
    // While it is the account's, both show.
    await renderPage(page, { path: '/domains/brook-lane.dev?tab=transfer', rules: [reads(viewOf({ transfer_lock: false, transfer_out: null }))] });
    expect(await screen.findByText(strings['transfer.step1'], { exact: false }, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(strings['transfer.dnsStops'])).toBeTruthy();
  });
});

describe('a point on Hoody DNS', () => {
  const pointed = { computer_id: fixtureWorld.computer('atlas').id, host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: null };
  const withZone = (publish: string, ns: 'hoody' | 'custom' = 'hoody') =>
    parseDomain(viewOf({ point: pointed, nameservers: { mode: ns, hosts: ns === 'custom' ? ['ns1.example.net', 'ns2.example.net'] : [] }, dns: { zone_version: 3, etag: 'zone:v3', publish_status: publish, published_at: null } }))!;

  it('is active only once its records are served: being published, or publishing that did not go through yet', () => {
    expect(pointShown(withZone('pending'))).toBe('publishing');
    expect(pointShown(withZone('failed'))).toBe('publishFailed');
    expect(pointShown(withZone('published'))).toBe('active');
    expect(pointShown(withZone('pending', 'custom'))).toBe('publishing');
    // Only a read that says published counts: a state the page does not know, or none, reads as being published.
    expect(pointShown(withZone('other'))).toBe('publishing');
    expect(pointShown(parseDomain(viewOf({ point: pointed, dns: { zone_version: 3, etag: 'zone:v3', published_at: null } }))!)).toBe('publishing');
    expect(pointShown(parseDomain(viewOf({ point: pointed, dns: null }))!)).toBe('publishing');
  });

  it('the Point tab says it is being published, not Active, while the zone is pending', async () => {
    const rules = [reads(viewOf({ name: 'ada.dev', point: pointed, dns: { zone_version: 3, etag: 'zone:v3', publish_status: 'pending', published_at: null } }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    expect(await screen.findByText(strings['point.st.publishing'], undefined, { timeout: 20000 })).toBeTruthy();
    // The state row's pill (the domain's own pill says Active too).
    const row = screen.getByText(strings['point.st.publishing']).closest('.pill');
    expect(row?.className).not.toMatch(/\bok\b/);
  });
});

describe('WHOIS privacy refused', () => {
  it('a change refused this time says the earlier choice stays, not that privacy is unavailable', async () => {
    const rules = [
      reads(viewOf()),
      reply(routes.whoisPrivacy, () => refused(409, 'DOMAIN_ACTION_NOT_OFFERED', { reason: 'whois_privacy_refused' })),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev', rules });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['privacy.change'] }, { timeout: 20000 }));
    const dialog = await screen.findByRole('dialog', { name: say('privacy.drawerTitle', { name: 'brook-lane.dev' }) });
    await user.click(within(dialog).getByRole('switch', { name: strings['privacy.switch'] }));
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(strings['privacy.refusedStays'])).toBeTruthy();
    expect(screen.queryByText(strings['privacy.notOffered'])).toBeNull();
  });

  it('a registration that failed shows no privacy at all', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reads(viewOf({ status: 'failed', registered_at: null, expires_at: null, whois_privacy: { enabled: true, status: 'updating' } }))] });
    expect(await screen.findByText(strings['ov.nameservers'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(strings['privacy.title'])).toBeNull();
  });
});

describe('owner details', () => {
  it('the address drawer holds the owner to the rules of the registrar that holds the domain, even once its ending left the catalogue', async () => {
    const rules = [
      reply(routes.tlds, () => ok({ items: [], whois_privacy_default: true })),
      reply(routes.registrant, () => ok({
        first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', phone: '+1.4165550100', address1: '1 Main St', address2: null,
        city: 'Toronto', state: 'ON', postal_code: 'M5V 2T6', country: 'CA', contact_rules: { ascii_only: true, owner_name_max: 128, postcode_required: true },
      })),
    ];
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?owner=address', rules });
    const dialog = await screen.findByRole('dialog', { name: /^Address of the owner of ada\.dev/ }, { timeout: 20000 });
    const user = userEvent.setup();
    const city = await within(dialog).findByLabelText(strings['contact.f.city']);
    await user.clear(city);
    await user.type(city, 'Zürich');
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await within(dialog).findByText(say('contact.problem.plainLetters', { plain: 'Zurich' }))).toBeTruthy();
  });

  it('a Hong Kong postal code of N/A is no postal code: the shape check leaves it alone', () => {
    const f = { ...EMPTY_CONTACT, label: 'HK', firstName: 'Ada', lastName: 'Example', email: 'ada@example.com', phone: '+852.21234567', address1: '1 Queen\'s Road', city: 'Hong Kong', postalCode: 'N/A', country: 'HK' };
    const rules = { asciiOnly: true, ownerNameMax: 128, postcodeRequired: true };
    expect(contactLimits(f, rules).postalCode).toBeUndefined();
    expect(contactLimits({ ...f, postalCode: 'n/a' }, rules).postalCode).toBeUndefined();
    expect(contactLimits({ ...f, postalCode: 'A/B' }, rules).postalCode).toEqual({ key: 'contact.problem.postcodeShape' });
  });
});

describe('records and nameservers', () => {
  it('a CNAME that points at its own name is a problem before it is sent', () => {
    expect(recordProblem({ type: 'CNAME', name: 'www', value: 'www.ada.dev.' }, 'ada.dev')).toEqual({ field: 'value', key: 'dns.problem.cnameSelf' });
    expect(recordProblem({ type: 'CNAME', name: 'www', value: 'Www.Ada.Dev' }, 'ada.dev')).toEqual({ field: 'value', key: 'dns.problem.cnameSelf' });
    expect(recordProblem({ type: 'CNAME', name: 'www', value: 'app.ada.dev' }, 'ada.dev')).toBeNull();
  });

  it('switching back to Hoody DNS says the domain may not resolve for a few minutes', async () => {
    await renderPage(page, { path: '/domains/granite-labs.net?nameservers=1' });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'granite-labs.net' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: new RegExp(`^${strings['ns.hoody']}`) }));
    expect(await within(dialog).findByText(/may not resolve for a few minutes/)).toBeTruthy();
  });

  it('Change nameservers is off under an abuse hold, saying why', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reads(viewOf({ holds: [{ kind: 'abuse', since: iso(Date.now() - DAY) }] }))] });
    const change = await screen.findByRole('button', { name: strings['ns.change'] }, { timeout: 20000 });
    expect(isOff(change)).toBe(true);
    expect(screen.getAllByText(strings['transfer.off.paused']).length).toBeGreaterThan(0);
  });

  it('the record drawer locks its fields while the record is sent', async () => {
    // Answered (refused) after a while, so the send is over before the next case.
    const rules = [reply(routes.recordAdd, () => ({ ...refused(429, 'RATE_LIMIT_EXCEEDED'), delayMs: 2500 }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: strings['dns.addTitle'] }, { timeout: 20000 });
    const name = within(dialog).getByLabelText(strings['dns.f.name']) as HTMLInputElement;
    await user.type(name, '{Control>}a{/Control}files');
    await user.type(within(dialog).getByLabelText(strings['dns.f.value.A']), '192.0.2.21');
    expect(name.disabled).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    await waitFor(() => expect((within(dialog).getByLabelText(strings['dns.f.name']) as HTMLInputElement).disabled).toBe(true));
    await waitFor(() => expect((within(dialog).getByLabelText(strings['dns.f.name']) as HTMLInputElement).disabled).toBe(false), { timeout: 15000 });
  });

  it('the text editor locks its text while the replace is sent', async () => {
    const rules = [reply(routes.recordsReplace, () => ({ ...refused(429, 'RATE_LIMIT_EXCEEDED'), delayMs: 2500 }))];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text', rules });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: strings['text.title'] }, { timeout: 20000 });
    const box = within(dialog).getByLabelText(strings['text.label']) as HTMLTextAreaElement;
    await waitFor(() => expect(box.value).toContain('192.0.2.10'), { timeout: 20000 });
    fireEvent.change(box, { target: { value: `${box.value}\nfiles A 192.0.2.21` } });
    expect(box.disabled).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    await waitFor(() => expect((within(dialog).getByLabelText(strings['text.label']) as HTMLTextAreaElement).disabled).toBe(true));
    await waitFor(() => expect((within(dialog).getByLabelText(strings['text.label']) as HTMLTextAreaElement).disabled).toBe(false), { timeout: 15000 });
  });

  it('a replace proved while more was typed keeps the text, and the next Replace is sent against the version that proved it', async () => {
    const raw = (n: number, type: string, name: string, value: string) => ({
      id: `d5${n.toString(16).padStart(22, '0')}`, type, name, value, priority: null, weight: null, port: null, ttl: 3600, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
    });
    let applied: unknown[] | null = null;
    let served = false;
    const sent: (string | undefined)[] = [];
    const rules = [
      reply(routes.records, () => (applied && served ? ok({ items: applied, zone_version: 4, etag: 'zone:v4' }) : ok({ items: [raw(91, 'A', 'www', '192.0.2.91')], zone_version: 3, etag: 'zone:v3' }))),
      reply(routes.recordsReplace, (req: FixtureRequest) => {
        sent.push(req.ifMatch);
        if (applied) return ok({ zone_version: 5, etag: 'zone:v5' });
        applied = (req.body as { records: Record<string, unknown>[] }).records.map((r, i) => raw(100 + i, String(r.type), String(r.name), String(r.value)));
        return lost;
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text', rules });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: strings['text.title'] }, { timeout: 20000 });
    const box = () => within(dialog).getByLabelText(strings['text.label']) as HTMLTextAreaElement;
    await waitFor(() => expect(box().value).toContain('192.0.2.91'), { timeout: 20000 });
    fireEvent.change(box(), { target: { value: `${box().value}\nfiles A 192.0.2.21` } });
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    expect(await within(dialog).findByText(strings['held.recordsReplace'])).toBeTruthy();
    // More typed while the replace may have gone through; then a read shows it did.
    await waitFor(() => expect(box().disabled).toBe(false));
    fireEvent.change(box(), { target: { value: `${box().value}\nmore A 192.0.2.22` } });
    served = true;
    await user.click(within(dialog).getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(within(dialog).queryByText(strings['held.recordsReplace'])).toBeNull());
    expect(box().value).toContain('more A 192.0.2.22');
    await waitFor(() => expect(isOff(within(dialog).getByRole('button', { name: strings['text.replace'] }))).toBe(false));
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    await waitFor(() => expect(sent).toEqual(['zone:v3', 'zone:v4']));
  });
});

describe('a renewal its quote refuses', () => {
  it('once the quote says the domain can no longer be renewed, Renew now is no longer offered', async () => {
    const rules = [
      reads(viewOf()),
      reply(routes.quote, () => refused(409, 'DOMAIN_NOT_RENEWABLE')),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?renewal=now', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    expect(await within(dialog).findByText(strings['refusal.DOMAIN_NOT_RENEWABLE'])).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: say('renew.title', { name: 'brook-lane.dev' }) })).toBeNull());
    expect(screen.queryByRole('button', { name: strings['renew.now'] })).toBeNull();
    expect(screen.getByRole('button', { name: strings['renew.settings'] })).toBeTruthy();
  });
});

describe('checkout with a catalogue read before the ending was offered', () => {
  it('a priced name whose ending the kept catalogue does not list reads the catalogue again, and shows the privacy choice before Buy', async () => {
    const com = {
      tld: 'com', modes: ['own_name'], currency: 'USD', register_cents: 1899, renew_cents: 1899, post_expiry_renew_cents: 1899, restore_cents: 9999, first_year_discount: null,
      grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false, whois_privacy: true, contact_rules: { ascii_only: true, owner_name_max: 128, postcode_required: true },
    };
    let catalogueReads = 0;
    const rules = [reply(routes.tlds, () => ok({ items: catalogueReads++ === 0 ? [] : [com], whois_privacy_default: true }))];
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com', rules });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    expect(await within(dialog).findByRole('switch', { name: strings['buy.privacy.included'] }, { timeout: 20000 })).toBeTruthy();
    expect(catalogueReads).toBeGreaterThan(1);
  });

  it('while the catalogue still does not list the ending, Buy stays off', async () => {
    const rules = [reply(routes.tlds, () => ok({ items: [], whois_privacy_default: true }))];
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com', rules });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByText(/I accept the domain registration agreement/, undefined, { timeout: 20000 }));
    await waitFor(() => expect(within(dialog).getAllByText(strings['buy.off.noPrice']).length).toBeGreaterThan(0), { timeout: 20000 });
    // One answer about the price: not known, on the button and by the agreement too, with a way to read it again.
    expect(isOff(lastButton(dialog, strings['buy.ctaNoPrice']))).toBe(true);
    expect(within(dialog).getByText(strings['buy.priceFailed'])).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: strings.tryAgain })).toBeTruthy();
    expect(dialog.textContent).not.toMatch(/\$\d/);
  });
});

describe('the years a term picker offers', () => {
  const now = Date.parse('2026-12-09T00:00:00Z');
  it('a renewal offers up to the longest term the API says, and only the least term when it says none', () => {
    // No expiry to count from: only the bounds and the account's longest order apply.
    expect(renewYears(null, { minYears: 1, maxYears: 2 }, false, now, 10)).toEqual({ min: 1, max: 2 });
    expect(renewYears(null, { minYears: 1, maxYears: null }, false, now, 10)).toEqual({ min: 1, max: 1 });
    expect(renewYears(null, { minYears: 2 }, false, now, 10)).toEqual({ min: 2, max: 2 });
    expect(renewYears(null, undefined, false, now, 10)).toEqual({ min: 1, max: 1 });
    // With an expiry, a longest term of 2 still keeps today plus 2 years as the ceiling.
    expect(renewYears('2026-06-09T00:00:00Z', { minYears: 1, maxYears: 2 }, false, now, 10)).toEqual({ min: 1, max: 2 });
  });

  it('checkout offers the terms up to the catalogue row\'s longest, never 1 to 10', async () => {
    const com = {
      tld: 'com', modes: ['own_name'], currency: 'USD', register_cents: 1899, renew_cents: 1899, post_expiry_renew_cents: 1899, restore_cents: 9999, first_year_discount: null,
      grace_days: 40, redemption_days: 30, min_years: 1, max_years: 2, https_only: false, whois_privacy: true, contact_rules: { ascii_only: true, owner_name_max: 128, postcode_required: true },
    };
    const limits = { registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 3, max: 20 }, years_per_order: { max: 10 }, dns_writes_enabled: true, point_enabled: true, purchase_enabled: true };
    const rules = [reply(routes.tlds, () => ok({ items: [com], whois_privacy_default: true })), reply(routes.limits, () => ok(limits))];
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com', rules });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: new RegExp(strings['quote.term']) }, { timeout: 20000 }));
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent?.trim());
    expect(options).toEqual(['1 year', '2 years']);
    cleanup();
    resetFixtureServer();
    // A row that says no longest term: only the shortest is offered (the API has the last word on more).
    const { max_years: _gone, ...noMost } = com;
    const rules2 = [reply(routes.tlds, () => ok({ items: [noMost], whois_privacy_default: true })), reply(routes.limits, () => ok(limits))];
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com', rules: rules2 });
    const again = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    // One term only: the picker is off and shows it.
    const term = await within(again).findByRole('button', { name: new RegExp(strings['quote.term']) }, { timeout: 20000 });
    await waitFor(() => expect(isOff(term)).toBe(true));
    expect(term.textContent).toContain('1 year');
  });
});

describe('an account whose domain purchases are blocked', () => {
  const blocked = () => refused(403, 'DOMAIN_PURCHASES_BLOCKED');
  const supportLink = () => screen.getAllByRole('link', { name: strings['contactSupport'] });

  it('a buy refused says so in friendly words and leads to support', async () => {
    await renderPage(page, { state: 'byRequest', path: '/domains/new?quote=ada-studio.com', rules: [reply(routes.register, blocked)] });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    // The box is off until the price and the owner are read.
    const agree = within(dialog).getByRole('checkbox', { name: /I accept the domain registration agreement/ });
    await waitFor(() => expect(agree).toBeEnabled(), { timeout: 20000 });
    await user.click(agree);
    await waitFor(() => expect(isOff(lastButton(dialog, /^Buy ada-studio\.com for/))).toBe(false));
    await user.click(lastButton(dialog, /^Buy ada-studio\.com for/));
    expect(await screen.findByText(strings['refusal.DOMAIN_PURCHASES_BLOCKED'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(supportLink().length).toBeGreaterThan(0);
  });

  it('turning auto-renew on refused says the same and leads to support', async () => {
    const off = viewOf({ renewal: { auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: 1699, will_renew: false, wallet_coverage: 'covers_term', years: 1 } });
    await renderPage(page, { path: '/domains/brook-lane.dev?renewal=settings', rules: [reads(off), reply(routes.autoRenew, blocked)] });
    const dialog = await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('switch', { name: strings['renew.auto'] }));
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(strings['refusal.DOMAIN_PURCHASES_BLOCKED'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(supportLink().length).toBeGreaterThan(0);
  });
});

describe('a read that fails again', () => {
  it('keeps the page it read before and says the read failed, with Try again', async () => {
    let fail = false;
    const rules = [reply(routes.domain, () => (fail ? { status: 500, body: { statusCode: 500, error: 'INTERNAL', message: 'down' } } : ok(viewOf())))];
    await renderPage(page, { path: '/domains/brook-lane.dev', rules });
    expect(await screen.findByText(strings['ov.nameservers'], undefined, { timeout: 20000 })).toBeTruthy();
    fail = true;
    await act(async () => { await invalidate(['domain']); });
    expect(await screen.findByText(strings['domain.readAgainFailed'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(strings['ov.nameservers'])).toBeTruthy();
    expect(screen.getAllByRole('button', { name: strings['tryAgain'] }).length).toBeGreaterThan(0);
  });
});
