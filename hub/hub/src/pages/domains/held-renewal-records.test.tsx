// Vitest: a held renewal that leaves for another tab's reason
// is not said as renewed, a typed owner is saved as a contact only when the box showed, a held first contact is sent
// again as the default, a domain past renewing shows no renewal, a list walk follows pages that moved, a re-point to a
// port is not proved by a program without one, a record in the way changed elsewhere needs a new tick, a TXT value
// keeps its spaces, and a dotted quad is only the last part of an IPv6 address.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { CHANGE_STORE_KEY, readChanges, writeChanges } from '@core/change-store';
import { invalidate, table, walkBreak } from './data';
import { resetFixtureServer } from './fixtures';
import { canonicalRecord, parseDomain, recordHandle, recordProblem } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const named = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const lastButton = (scope: HTMLElement, name: string | RegExp) => within(scope).getAllByRole('button', { name }).at(-1)!;
const iso = (ms: number) => new Date(ms).toISOString();
const AGREE = named(strings['buy.agree']);
const ATLAS = 'c0a7150000000000000000a1';
const pause = (ms: number) => act(() => new Promise<void>((res) => setTimeout(res, ms)));
/** Another tab wrote the held changes (released one, or settled them all): this tab hears the storage event. */
const otherTab = (rewrite: (list: NonNullable<ReturnType<typeof readChanges>>) => Parameters<typeof writeChanges>[0]) =>
  act(() => {
    writeChanges(rewrite(readChanges() ?? []));
    window.dispatchEvent(new StorageEvent('storage', { key: CHANGE_STORE_KEY }));
  });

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
const rawRec = (n: number, type: string, name: string, value: string) => ({
  id: hex('d5', n), type, name, value, priority: null, weight: null, port: null, ttl: null, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
});
/** Fills one contact field; the country is picked from its list (a kit Select) by its code. */
async function fillField(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, key: keyof typeof strings, value: string) {
  if (key !== 'contact.f.country') {
    const box = within(dialog).getByRole('textbox', { name: named(strings[key]) });
    await user.clear(box);
    return user.type(box, value);
  }
  await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['contact.f.country']) }));
  await user.type(await screen.findByRole('combobox', { name: /^Search:/ }), value);
  await user.click(await screen.findByRole('option', { name: new RegExp(`\\(${value}\\)`) }));
}
const OWNER: [keyof typeof strings, string][] = [
  ['contact.f.firstName', 'Ada'], ['contact.f.lastName', 'Example'], ['contact.f.email', 'studio@example.com'], ['contact.f.phone', '+1.4165550123'],
  ['contact.f.address1', '1 Example Road'], ['contact.f.city', 'Toronto'], ['contact.f.postalCode', 'M5X 1A9'], ['contact.f.country', 'CA'],
];

describe('a held renewal that leaves for another reason is not said as renewed', () => {
  const RENEW = say('renew.title', { name: 'ada.dev' });
  async function heldRenewal(dom: () => Record<string, unknown>) {
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules: [reply(routes.domain, () => ok(dom())), reply(routes.renew, () => answers.pending5xx(502))] });
    const dialog = await screen.findByRole('dialog', { name: RENEW }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: 'Renew for $16.99' }, { timeout: 20000 }));
    await within(dialog).findByText(say('held.renew', { name: 'ada.dev' }));
    return dialog;
  }

  it('another tab pressed Stop tracking: the hold leaves, the expiry did not move, nothing says renewed and the drawer stays', async () => {
    const dom = ada();
    const dialog = await heldRenewal(() => dom);
    await otherTab((list) => list.map((r) => ({ ...r, pending: false, t: r.t + 1 })));
    await waitFor(() => expect(within(dialog).queryByText(say('held.renew', { name: 'ada.dev' }))).toBeNull());
    await act(() => invalidate(['domain']));
    await pause(300);
    expect(screen.queryByText(say('renew.proved', { name: 'ada.dev' }))).toBeNull();
    expect(screen.getByRole('dialog', { name: RENEW })).toBeTruthy();
  });

  it('another tab\'s resend was refused (its try settled): nothing says renewed', async () => {
    const dom = ada();
    const dialog = await heldRenewal(() => dom);
    await otherTab(() => []);
    await waitFor(() => expect(within(dialog).queryByText(say('held.renew', { name: 'ada.dev' }))).toBeNull());
    await act(() => invalidate(['domain']));
    await pause(300);
    expect(screen.queryByText(say('renew.proved', { name: 'ada.dev' }))).toBeNull();
  });

  it('the hold leaves and the domain then reads with the year added: renewed, and the drawer closes', async () => {
    let dom = ada();
    await heldRenewal(() => dom);
    dom = ada({ expires_at: iso(Date.parse(dom.expires_at as string) + 366 * DAY) });
    await otherTab(() => []);
    await act(() => invalidate(['domain']));
    expect(await screen.findByText(say('renew.proved', { name: 'ada.dev' }), undefined, { timeout: 10000 })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: RENEW })).toBeNull());
  });
});

describe('the owner is saved as a contact only when the box showed and was ticked', () => {
  it('the contacts could not be read (no box): the order says save_contact false', async () => {
    const bodies: Record<string, unknown>[] = [];
    const rules = [
      reply(routes.contacts, () => answers.pending5xx(500)),
      reply(routes.register, (req: FixtureRequest) => { bodies.push(req.body as Record<string, unknown>); return answers.pending5xx(502); }),
    ];
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules: rules as never });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await within(dialog).findByRole('textbox', { name: named(strings['contact.f.firstName']) }, { timeout: 20000 });
    expect(within(dialog).queryByRole('checkbox', { name: named(strings['buy.owner.save']) })).toBeNull();
    for (const [k, v] of OWNER) await fillField(user, dialog, k, v);
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await user.click(lastButton(dialog, 'Buy ada-studio.com for $18.99'));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]!.save_contact).toBe(false);
  });
});

describe('a held first contact is sent again as the default', () => {
  it('reopened after a reload, the default box is ticked as it was sent, and the retry sends is_default true', async () => {
    const bodies: Record<string, unknown>[] = [];
    let made: Record<string, unknown> | null = null;
    const rules = [
      reply(routes.contacts, () => ok({ items: made ? [made] : [] })),
      reply(routes.contactAdd, (req: FixtureRequest) => {
        const b = req.body as Record<string, unknown>;
        bodies.push(b);
        if (bodies.length === 1) {
          made = { ...b, id: hex('c7', 0x40), label: 'Studio', email_masked: 's**@example.com', created_at: '2026-12-08T12:00:00.000Z', updated_at: '2026-12-08T12:00:00.000Z' };
          return answers.pending5xx(502);
        }
        return JSON.stringify(b) === JSON.stringify(bodies[0]) ? { ...ok(made, 201), headers: { 'idempotent-replayed': 'true' } } : { status: 422, body: { statusCode: 422, error: 'IDEMPOTENCY_KEY_REUSED', message: 'other details' } };
      }),
    ];
    const fill: [keyof typeof strings, string][] = [['contact.f.label', 'Studio'], ...OWNER];
    await renderPage(page, { path: '/domains/contacts?contact=new', rules });
    let user = userEvent.setup();
    let dialog = await screen.findByRole('dialog', { name: strings['contact.addTitle'] }, { timeout: 20000 });
    const box = () => within(dialog).getByRole('checkbox', { name: named(strings['contact.f.default']) }) as HTMLInputElement;
    await waitFor(() => expect(box().checked).toBe(true));
    for (const [k, v] of fill) await fillField(user, dialog, k, v);
    await user.click(within(dialog).getByRole('button', { name: strings['contact.add'] }));
    await within(dialog).findByText(strings['held.contactAddRetry']);
    expect(bodies[0]!.is_default).toBe(true);
    // A reload: the contact the lost try made is in the list now, so this is no longer the first one.
    cleanup();
    await renderPage(page, { path: '/domains/contacts?contact=new', rules });
    user = userEvent.setup();
    dialog = await screen.findByRole('dialog', { name: strings['contact.addTitle'] }, { timeout: 20000 });
    await within(dialog).findByText(strings['held.contactAddRetry']);
    expect(box().checked).toBe(true);
    for (const [k, v] of fill) await fillField(user, dialog, k, v);
    await user.click(within(dialog).getByRole('button', { name: strings['contact.add'] }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]!.is_default).toBe(true);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['contact.addTitle'] })).toBeNull());
  });
});

describe('a domain past renewing shows no renewal, and the owner-email band is for active domains', () => {
  it('pending_delete: no Renewal section on the overview', async () => {
    await renderPage(page, { path: '/domains/ada.dev', rules: [reply(routes.domain, () => ok(ada({ status: 'pending_delete', expires_at: iso(Date.now() - 40 * DAY) })))] });
    await screen.findByText(strings['ov.registration'], undefined, { timeout: 20000 });
    expect(screen.queryByText(strings['ov.renewal'])).toBeNull();
  });
  it('redemption: no Renewal section either; an active domain keeps it', async () => {
    await renderPage(page, { path: '/domains/ada.dev', rules: [reply(routes.domain, () => ok(ada({ status: 'redemption', expires_at: iso(Date.now() - 35 * DAY) })))] });
    await screen.findByText(strings['ov.registration'], undefined, { timeout: 20000 });
    expect(screen.queryByText(strings['ov.renewal'])).toBeNull();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/ada.dev', rules: [reply(routes.domain, () => ok(ada()))] });
    expect(await screen.findByText(strings['ov.renewal'], undefined, { timeout: 20000 })).toBeTruthy();
  });
  it('an expired domain with a stopped owner email: no "starts again" band; an active one has it', async () => {
    const suspended = { status: 'suspended', deadline_at: null, email_masked: 'a**@example.com' };
    await renderPage(page, { path: '/domains/ada.dev', rules: [reply(routes.domain, () => ok(ada({ status: 'expired', expires_at: iso(Date.now() - 5 * DAY), verification: suspended })))] });
    await screen.findByText(strings['ov.registration'], undefined, { timeout: 20000 });
    expect(screen.queryByText(say('verify.band.suspended', { email: 'a**@example.com' }))).toBeNull();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/ada.dev', rules: [reply(routes.domain, () => ok(ada({ verification: suspended })))] });
    expect(await screen.findByText(say('verify.band.suspended', { email: 'a**@example.com' }), undefined, { timeout: 20000 })).toBeTruthy();
  });
  it('the list: a pending_delete row shows no auto-renew', async () => {
    const gone = ada({ id: hex('d0', 0x51), name: 'old-press.dev', status: 'pending_delete', expires_at: iso(Date.now() - 40 * DAY) });
    await renderPage(page, { path: '/domains?show=all', rules: [reply(routes.domains, () => ok({ items: [gone, ada()], next_cursor: null }))] });
    const row = (await screen.findByText('old-press.dev', undefined, { timeout: 20000 })).closest('tr, [role="row"]') as HTMLElement;
    expect(within(row).queryByText(/Auto-renews/)).toBeNull();
    expect(row.textContent).not.toContain(strings['portfolio.autoOff']);
    const live = screen.getByText('ada.dev').closest('tr, [role="row"]') as HTMLElement;
    expect(within(live).getByText(/Auto-renews/)).toBeTruthy();
  });
});

describe('the list walk follows pages that moved', () => {
  it('walkBreak: the first page whose next is not the one read after it', () => {
    expect(walkBreak(['a', 'b'], ['a', 'b', null])).toBeNull();
    expect(walkBreak(['a', 'b'], ['a', 'x', 'y'])).toBe(1);
    expect(walkBreak(['a', 'b'], ['z', 'b', null])).toBe(0);
    expect(walkBreak(['a', 'b'], ['a', undefined, null])).toBeNull();
  });
  it('three pages; page 2 gains a row on a fresh read: every domain shows exactly once', async () => {
    const row = (n: number) => ada({ id: hex('d0', 0x200 + n), name: `n${n}-site.dev`, expires_at: iso(Date.now() + (60 + n) * DAY) });
    let rows = [1, 2, 3, 4, 5].map(row);
    const rule = reply(routes.domains, (req: FixtureRequest) => {
      const after = req.query.cursor ? rows.findIndex((d) => d.id === req.query.cursor) + 1 : 0;
      const pageRows = rows.slice(after, after + 2);
      const last = pageRows[pageRows.length - 1];
      return ok({ items: pageRows, next_cursor: last && after + pageRows.length < rows.length ? last.id : null });
    });
    // The own domains alone: the free and the short addresses of the account stand in the same list.
    await renderPage(page, { path: '/domains?show=all&kind=own', rules: [rule] });
    await screen.findByText('n5-site.dev', undefined, { timeout: 20000 });
    rows = [row(1), row(2), row(3), row(9), row(4), row(5)];
    await act(() => invalidate(['domains']));
    await screen.findByText('n9-site.dev', undefined, { timeout: 10000 });
    await waitFor(() => {
      for (const n of [1, 2, 3, 9, 4, 5]) expect(screen.queryAllByText(`n${n}-site.dev`)).toHaveLength(1);
    }, { timeout: 10000 });
  });
});

describe('a held re-point to a port is not proved by a program without one', () => {
  const proves = table.changes.point.proves;
  const point = (o: Record<string, unknown>) => [[parseDomain(ada({ point: { computer_id: ATLAS, host: 'www', apex: 'none', status: 'active', target_path: null, ...o } }))]];
  const identity = { d: 'ada.dev', op: 'point', c: ATLAS, apex: 'none', port: 4000 };
  it('a terminal (no port) on the same computer: not applied', () => {
    expect(proves(identity, point({ program: 'terminal', port: null }))).toBeUndefined();
  });
  it('the port sent: applied; an older API that sends no program and no port: applied', () => {
    expect(proves(identity, point({ program: 'http', port: 4000 }))).toBe('applied');
    expect(proves(identity, point({ port: null }))).toBe('applied');
  });
});

describe('a record in the way changed elsewhere needs a new choice', () => {
  it('the same record id with a new value on the next read: Replace the record resets to Keep it', async () => {
    let value = '192.0.2.44';
    const rules = [reply(routes.records, () => ok({ items: [rawRec(20, 'A', 'www', value)], zone_version: 3, etag: 'zone:v3' }))];
    await renderPage(page, { state: 'apexRedirect', path: '/domains/acme-staging.com?tab=point', rules });
    const user = userEvent.setup();
    const radio = async () => (await screen.findByRole('radio', { name: named(say('point.replaceChoice_one')) }, { timeout: 20000 })) as HTMLInputElement;
    await user.click(await radio());
    await waitFor(async () => expect((await radio()).checked).toBe(true));
    value = '192.0.2.99';
    await act(() => invalidate(['records']));
    await screen.findByText(/192\.0\.2\.99/, undefined, { timeout: 10000 });
    await waitFor(async () => expect((await radio()).checked).toBe(false));
  });
});

describe('a TXT value keeps the spaces at its ends', () => {
  it('opened as read it is no change; a rename sends the value as it was', async () => {
    const txt = rawRec(41, 'TXT', 'old', ' v=x ');
    const sent: Record<string, unknown>[] = [];
    const rules = [
      reply(routes.records, () => ok({ items: [txt], zone_version: 8, etag: 'zone:v8' })),
      reply(routes.recordSet, (req: FixtureRequest) => { sent.push(req.body as Record<string, unknown>); return ok({ record: { ...txt, ...(req.body as object) }, zone_version: 9, etag: 'zone:v9' }); }),
    ];
    await renderPage(page, { path: `/domains/ada.dev?tab=dns&record=${recordHandle({ id: txt.id, name: 'old', type: 'TXT' })}`, rules });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: strings['dns.editTitle'] }, { timeout: 20000 });
    const save = () => within(dialog).getByRole('button', { name: strings['dns.save'] });
    await waitFor(() => expect((within(dialog).getByRole('textbox', { name: named(strings['dns.f.value.TXT']) }) as HTMLInputElement).value).toBe(' v=x '));
    expect(isOff(save())).toBe(true);
    await user.type(within(dialog).getByRole('textbox', { name: named(strings['dns.f.name']) }), '{Control>}a{/Control}new');
    await waitFor(() => expect(isOff(save())).toBe(false));
    await user.click(save());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.value).toBe(' v=x ');
    expect(sent[0]!.name).toBe('new');
  });
});

describe('a dotted quad is only the last part of an IPv6 address', () => {
  const aaaa = (value: string) => ({ type: 'AAAA' as const, name: '@', value });
  it('a dotted quad before a :: is refused', () => {
    expect(recordProblem(aaaa('192.0.2.1::'))?.key).toBe('dns.problem.ipv6');
    expect(recordProblem(aaaa('2001:db8:192.0.2.1::'))?.key).toBe('dns.problem.ipv6');
    expect(recordProblem(aaaa('::192.0.2.1:1'))?.key).toBe('dns.problem.ipv6');
  });
  it('a dotted quad at the end is accepted and kept the same address', () => {
    expect(recordProblem(aaaa('::ffff:192.0.2.1'))).toBeNull();
    expect(recordProblem(aaaa('64:ff9b::192.0.2.1'))).toBeNull();
    expect(canonicalRecord(aaaa('::ffff:192.0.2.1')).value).toBe('::ffff:c000:201');
    expect(canonicalRecord(aaaa('64:ff9b::192.0.2.1')).value).toBe('64:ff9b::c000:201');
  });
});
