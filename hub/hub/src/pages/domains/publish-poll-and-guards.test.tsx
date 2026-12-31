// Vitest: a domain whose records are still being published is read again until they are served; a point paused by a
// hold; an ended row's own records; the record editors when a read says the records can't change any more; the renewal
// years under the registry's ceiling; a held buy proved only by a row made with its choices; a renewal quote priced from
// another expiry; the words for a domain past its renewal window; the price list while a first-year offer runs; an
// address change the registry did not take; and an auto-renew change made elsewhere.
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld, reply, type FixtureAnswer, type FixtureRequest } from '@core';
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
const YEAR = 365 * DAY;
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const refused = (status: number, code: string, data?: unknown): FixtureAnswer => ({ status, body: { statusCode: status, error: code, message: code, ...(data !== undefined ? { data } : {}) } });
const iso = (ms: number) => new Date(ms).toISOString();
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const lastButton = (scope: HTMLElement, name: string | RegExp) => within(scope).getAllByRole('button', { name }).at(-1)!;
const ID = 'd00000000000000000000901';
const OTHER = 'd00000000000000000000902';

const viewOf = (o: Record<string, unknown> = {}) => ({
  id: ID, name: 'brook-lane.dev', tld: 'dev', status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: null, country: 'CA' },
  created_at: iso(Date.now() - 100 * DAY), registered_at: iso(Date.now() - 100 * DAY), expires_at: iso(Date.now() + 265 * DAY), transfer_lock: null,
  nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'not_reported', deadline_at: null, email_masked: null },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: iso(Date.now() + 230 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1 },
  dns: { zone_version: 2, etag: 'zone:v2', publish_status: 'published', published_at: iso(Date.now() - DAY), record_types: ['A', 'CNAME', 'MX', 'TXT'] },
  point: null, mail: null, whois_privacy: { enabled: true, status: 'active' }, transfer_out: { method: 'by_request', request: null },
  ...o,
});
const rec = (n: number, type: string, name: string, value: string) => ({
  id: `d5${n.toString(16).padStart(22, '0')}`, type, name, value, priority: null, weight: null, port: null, ttl: null, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
});
/** What the point's State row says (the value next to its label; the domain's own pill says Active too). */
const pointState = (): string => screen.queryAllByText(strings['point.status']).map((n) => n.closest('dt')?.nextElementSibling?.textContent ?? '').join('|');
const pointed = () => ({ computer_id: fixtureWorld.computer('atlas').id, host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: null });

describe('a domain whose records are still being published', () => {
  it('is read again until they are served: Point turns Active by itself', async () => {
    let reads = 0;
    const rules = [reply(routes.domain, () => {
      reads += 1;
      return ok(viewOf({ name: 'ada.dev', point: pointed(), dns: { zone_version: 3, etag: 'zone:v3', publish_status: reads < 2 ? 'pending' : 'published', published_at: null } }));
    })];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    await waitFor(() => expect(pointState()).toBe(strings['point.st.publishing']), { timeout: 20000 });
    await waitFor(() => expect(pointState()).toBe(strings['point.st.active']), { timeout: 25000 });
    expect(reads).toBeGreaterThan(1);
  }, 60000);

  it('a domain served by its own nameservers, or already published, is not read again', async () => {
    let reads = 0;
    const rules = [reply(routes.domain, () => {
      reads += 1;
      return ok(viewOf({ name: 'ada.dev', point: pointed() }));
    })];
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules });
    await waitFor(() => expect(pointState()).toBe(strings['point.st.active']), { timeout: 20000 });
    const first = reads;
    await new Promise((res) => setTimeout(res, 12_000));
    expect(reads).toBe(first);
  }, 60000);
});

describe('a point under an abuse hold', () => {
  it('says Paused and links to nothing, keeping the computer and port', async () => {
    const view = viewOf({ name: 'ada.dev', point: pointed(), holds: [{ kind: 'abuse', since: iso(Date.now() - DAY) }] });
    await renderPage(page, { path: '/domains/ada.dev?tab=point', rules: [reply(routes.domain, () => ok(view))] });
    await waitFor(() => expect(pointState()).toBe(strings['point.st.paused']), { timeout: 12000 });
    expect(document.querySelector('a[href^="https://www."]')).toBeNull();
    expect(screen.getByText('3000')).toBeTruthy();
  });
});

describe('an ended row opened by its id', () => {
  it('lists its own records, never those of the current row of the same name', async () => {
    const asked: string[] = [];
    const ended = viewOf({ status: 'transferred_out', transfer_out: null });
    const rules = [
      reply(routes.domain, () => ok(ended)),
      reply(routes.records, (req: FixtureRequest) => {
        const ref = req.path;
        asked.push(ref);
        return ref.includes(ID)
          ? ok({ items: [rec(1, 'A', 'old', '192.0.2.71')], zone_version: 1, etag: 'zone:v1' })
          : ok({ items: [rec(2, 'A', 'new', '192.0.2.72')], zone_version: 5, etag: 'zone:v5' });
      }),
    ];
    await renderPage(page, { path: `/domains/${ID}?tab=dns`, rules });
    expect(await screen.findByText('192.0.2.71', undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText('192.0.2.72')).toBeNull();
    expect(asked.every((a) => a.includes(ID))).toBe(true);
  });
});

describe('a record editor whose records can no longer change', () => {
  it('a read that says the domain moved to its own nameservers turns Save off with why, and sends nothing', async () => {
    let custom = false;
    const sent: unknown[] = [];
    const rules = [
      reply(routes.domain, () => ok(viewOf({ name: 'ada.dev', nameservers: custom ? { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] } : { mode: 'hoody', hosts: [] } }))),
      reply(routes.recordAdd, (req: FixtureRequest) => {
        sent.push(req.body);
        return ok({});
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: strings['dns.addTitle'] }, { timeout: 20000 });
    await user.type(within(dialog).getByLabelText(strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(within(dialog).getByLabelText(strings['dns.f.value.A']), '192.0.2.21');
    custom = true;
    await act(async () => { await invalidate(['domain']); });
    const save = within(dialog).getByRole('button', { name: strings['dns.add'] });
    await waitFor(() => expect(isOff(save)).toBe(true));
    expect(screen.getAllByText(strings['dns.off.custom']).length).toBeGreaterThan(0);
    await user.click(save);
    await new Promise((res) => setTimeout(res, 300));
    expect(sent).toEqual([]);
    expect((within(dialog).getByLabelText(strings['dns.f.value.A']) as HTMLInputElement).value).toBe('192.0.2.21');
  });
});

describe('the text editor whose records can no longer change', () => {
  it('Replace turns off with why, and deletes confirmed after that read are not sent', async () => {
    let custom = false;
    const sent: unknown[] = [];
    const rules = [
      reply(routes.domain, () => ok(viewOf({ name: 'ada.dev', nameservers: custom ? { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] } : { mode: 'hoody', hosts: [] } }))),
      reply(routes.records, () => ok({ items: [rec(91, 'A', 'www', '192.0.2.91'), rec(92, 'A', 'api', '192.0.2.92')], zone_version: 3, etag: 'zone:v3' })),
      reply(routes.recordsReplace, (req: FixtureRequest) => {
        sent.push(req.body);
        return ok({ zone_version: 4, etag: 'zone:v4' });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text', rules });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: strings['text.title'] }, { timeout: 20000 });
    const box = () => within(dialog).getByLabelText(strings['text.label']) as HTMLTextAreaElement;
    await waitFor(() => expect(box().value).toContain('192.0.2.92'), { timeout: 20000 });
    // One line removed: Replace asks first (a record is deleted).
    fireEvent.change(box(), { target: { value: box().value.split('\n').filter((l) => !l.includes('192.0.2.92')).join('\n') } });
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    const ask = await screen.findByRole('alertdialog').catch(() => screen.findAllByRole('dialog').then((ds) => ds.at(-1)!));
    // Meanwhile a read says the domain moved to its own nameservers.
    custom = true;
    await act(async () => { await invalidate(['domain']); });
    await waitFor(() => expect(isOff(within(dialog).getByRole('button', { name: strings['text.replace'] }))).toBe(true));
    const confirm = within(ask).getAllByRole('button').find((b) => b.textContent?.trim() !== 'Cancel' && !/close/i.test(b.getAttribute('aria-label') ?? ''));
    if (confirm) await user.click(confirm);
    await new Promise((res) => setTimeout(res, 300));
    expect(sent).toEqual([]);
    expect(screen.getAllByText(strings['dns.off.custom']).length).toBeGreaterThan(0);
  });
});

describe('renewal years under the registry ceiling', () => {
  const now = Date.parse('2026-12-09T00:00:00Z');
  it('a short longest term never lowers the ceiling: held for close to 2 years, 1 or 2 more still fit', () => {
    const expires = iso(now + 1.9 * YEAR);
    expect(renewYears(expires, { minYears: 1, maxYears: 2 }, false, now, 10)).toEqual({ min: 1, max: 2 });
    expect(renewYears(expires, { minYears: 1, maxYears: 1 }, false, now, 10)).toEqual({ min: 1, max: 1 });
    // The registry's own ceiling still applies when the API says it.
    expect(renewYears(expires, { minYears: 1, maxYears: 2, ceilingYears: 2 }, false, now, 10)).toEqual({ min: 1, max: 0 });
    expect(renewYears(iso(now + 9.5 * YEAR), { minYears: 1, maxYears: 2 }, false, now, 10)).toEqual({ min: 1, max: 0 });
  });

  it('the view and the catalogue carry the ceiling', () => {
    const d = parseDomain(viewOf({ renewal: { auto_renew: true, renew_lead_days: 35, renews_at: null, charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1, max_years: 2, term_ceiling_years: 10 } }))!;
    expect(d.renewal?.ceilingYears).toBe(10);
    expect(d.renewal?.maxYears).toBe(2);
  });
});

describe('a held buy is proved only by a row made with its choices', () => {
  const ident = (o: Record<string, unknown> = {}) => ({ n: 'ada-studio.com', op: 'buy', key: 'hub-key-00000001', y: 2, max: 3798, ar: true, c: 'new', before: [] as string[], ...o });
  const row = (o: Record<string, unknown>) => parseDomain(viewOf({ id: OTHER, name: 'ada-studio.com', tld: 'com', ...o }))!;
  const reg = '2026-12-09T00:00:00.000Z';
  it('another session\'s purchase of the name (another term, or auto-renew) proves nothing; its own does', () => {
    const proves = table.changes.register.proves;
    const renewal = (ar: boolean) => ({ auto_renew: ar, renew_lead_days: 35, renews_at: null, charge_cents: 1899, will_renew: ar, wallet_coverage: 'covers_term', years: 1 });
    expect(proves(ident(), [[row({ registered_at: reg, expires_at: '2027-12-09T00:00:00.000Z', renewal: renewal(true) })]])).toBeUndefined();
    expect(proves(ident(), [[row({ registered_at: reg, expires_at: '2028-12-09T00:00:00.000Z', renewal: renewal(false) })]])).toBeUndefined();
    expect(proves(ident(), [[row({ registered_at: reg, expires_at: '2028-12-09T00:00:00.000Z', renewal: renewal(true) })]])).toBe('applied');
    // Still being registered (no dates yet): made with its auto-renew, it is this purchase's row.
    expect(proves(ident(), [[row({ status: 'pending', registered_at: null, expires_at: null, renewal: renewal(true) })]])).toBe('applied');
  });
});

describe('a renewal quote priced from another expiry', () => {
  /** The notices drawn in the drawer (kit Band). */
  const notices = (dialog: HTMLElement) => [...dialog.querySelectorAll<HTMLElement>('[data-acts][role]')];

  it('the drawer takes that expiry and says that it moved, and Renew sends it', async () => {
    const bodies: Record<string, unknown>[] = [];
    const quote = {
      name: 'brook-lane.dev', action: 'renew', years: 1, total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD',
      base_expires_at: '2028-03-01T00:00:00.000Z', new_expires_at: '2029-03-01T00:00:00.000Z', grace: false, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term',
    };
    const rules = [
      reply(routes.domain, () => ok(viewOf({ expires_at: '2027-03-01T00:00:00.000Z' }))),
      reply(routes.quote, () => ok(quote)),
      reply(routes.renew, (req: FixtureRequest) => {
        bodies.push(req.body as Record<string, unknown>);
        // Renewed elsewhere once more, just as this one is refused: the price read after it is of the year after.
        quote.base_expires_at = '2029-03-01T00:00:00.000Z';
        quote.new_expires_at = '2030-03-01T00:00:00.000Z';
        return refused(400, 'INSUFFICIENT_BALANCE');
      }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?renewal=now', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const go = await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$16.99' }) }, { timeout: 20000 });
    await waitFor(() => expect(isOff(go)).toBe(false));
    // Renewed somewhere else meanwhile: the same button now buys the year after, so the panel says the date moved first.
    expect(within(dialog).getByText(strings['refusal.DOMAIN_EXPIRY_CHANGED'])).toBeVisible();
    const user = userEvent.setup();
    await user.click(go);
    await waitFor(() => expect(bodies.length).toBe(1));
    expect(bodies[0]).toMatchObject({ expected_expires_at: '2028-03-01T00:00:00.000Z' });
    // The wallet's refusal was about the year before: it gives way, and the moved date is said before Renew is on again.
    await waitFor(() => expect(within(dialog).queryByText(strings['refusal.INSUFFICIENT_BALANCE'])).toBeNull(), { timeout: 20000 });
    expect(await within(dialog).findByText(strings['refusal.DOMAIN_EXPIRY_CHANGED'], undefined, { timeout: 20000 })).toBeVisible();
  });

  it('says it in one notice that stays while the price is read again and after, so it is read out once, and can be closed', async () => {
    // The first price says the date moved; the price of another term takes its time.
    let reads = 0;
    const rules = [
      reply(routes.domain, () => ok(viewOf({ expires_at: reads === 0 ? '2027-03-01T00:00:00.000Z' : '2028-03-01T00:00:00.000Z' }))),
      reply(routes.quote, ({ query }) => {
        reads += 1;
        const years = Number(query?.years ?? 1);
        return {
          ...ok({
            name: 'brook-lane.dev', action: 'renew', years, total_cents: 1699 * years, renewal_charge_cents: 1699, currency: 'USD',
            base_expires_at: '2028-03-01T00:00:00.000Z', new_expires_at: `${2028 + years}-03-01T00:00:00.000Z`, grace: false, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term',
          }),
          ...(years > 1 ? { delayMs: 1500 } : {}),
        };
      }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?renewal=now', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const notice = () => within(dialog).queryByText(strings['refusal.DOMAIN_EXPIRY_CHANGED'])?.closest<HTMLElement>('[role="alert"]') ?? null;
    await waitFor(() => expect(notice()).not.toBeNull(), { timeout: 20000 });
    const first = notice()!;
    // Another term, its price is out: the notice says only what changed, and the price's own line says it is being read.
    await userEvent.click(within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }));
    await userEvent.click(await screen.findByRole('option', { name: say('quote.years_other', { count: 2 }) }));
    // (The foot says it too: why Renew is off.)
    expect((await within(dialog).findAllByText(strings['quote.reading'], undefined, { timeout: 5000 }))[0]).toBeVisible();
    expect(notice()).toBe(first);
    expect(notices(dialog)).toEqual([first]);
    expect(first).not.toHaveTextContent(strings['quote.reading']);
    expect(within(first).getByRole('button', { name: 'Close' })).toBeVisible();
    await waitFor(() => expect(within(dialog).queryAllByText(strings['quote.reading'])).toEqual([]), { timeout: 20000 });
    expect(within(dialog).getByText(strings['renew.expiresAfter'])).toBeVisible();
    expect(notice()).toBe(first);
    await userEvent.click(within(first).getByRole('button', { name: 'Close' }));
    expect(notice()).toBeNull();
  });

  it('says it with the price that could not be read, in that one notice, which has the way to read it again', async () => {
    const rules = [
      reply(routes.domain, () => ok(viewOf({ expires_at: '2027-03-01T00:00:00.000Z' }))),
      reply(routes.quote, ({ query }) => (Number(query?.years ?? 1) > 1 ? refused(503, 'SERVICE_UNAVAILABLE') : ok({
        name: 'brook-lane.dev', action: 'renew', years: 1, total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD',
        base_expires_at: '2028-03-01T00:00:00.000Z', new_expires_at: '2029-03-01T00:00:00.000Z', grace: false, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term',
      }))),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?renewal=now', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    await within(dialog).findByText(strings['refusal.DOMAIN_EXPIRY_CHANGED'], undefined, { timeout: 20000 });
    await userEvent.click(within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }));
    await userEvent.click(await screen.findByRole('option', { name: say('quote.years_other', { count: 2 }) }));
    const again = await within(dialog).findByRole('button', { name: strings['tryAgain'] }, { timeout: 20000 });
    expect(notices(dialog)).toHaveLength(1);
    expect(notices(dialog)[0]).toContainElement(again);
    expect(notices(dialog)[0]).toHaveTextContent(strings['refusal.DOMAIN_EXPIRY_CHANGED']);
    expect(within(notices(dialog)[0]!).getByRole('button', { name: 'Details' })).toBeVisible();
    // Closing it takes away what was read: the moved date. The price that is still missing keeps its words and its button.
    await userEvent.click(within(notices(dialog)[0]!).getByRole('button', { name: 'Close' }));
    expect(notices(dialog)).toHaveLength(1);
    expect(notices(dialog)[0]).not.toHaveTextContent(strings['refusal.DOMAIN_EXPIRY_CHANGED']);
    expect(within(notices(dialog)[0]!).getByRole('button', { name: strings['tryAgain'] })).toBeVisible();
    expect(within(notices(dialog)[0]!).queryByRole('button', { name: 'Close' })).toBeNull();
  });
});

describe('a domain past its renewal window', () => {
  it('promises no restore that can\'t be made: the band says plainly it can no longer be renewed or restored', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reply(routes.domain, () => ok(viewOf({ status: 'redemption', expires_at: iso(Date.now() - 50 * DAY) })))] });
    expect(await screen.findByText(strings['domain.closedBand'].replace('{{name}}', 'brook-lane.dev'), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(strings['domain.redemptionBand'])).toBeNull();
    expect(document.body.textContent ?? '').not.toMatch(/can be restored|can still be restored|for a fee/);
  });
});

describe('the price list while a first-year offer runs', () => {
  it('says the one term that can be bought then, not the whole range', async () => {
    const row = (tld: string, discount: unknown) => ({
      tld, modes: ['own_name'], currency: 'USD', register_cents: 1899, renew_cents: 1899, post_expiry_renew_cents: 1899, restore_cents: 9999, first_year_discount: discount,
      grace_days: 40, redemption_days: 30, min_years: 1, max_years: 2, https_only: false,
    });
    const offer = { register_cents: 299, list_register_cents: 1899, ends_at: iso(Date.now() + 30 * DAY) };
    await renderPage(page, { path: '/domains/tlds', rules: [reply(routes.tlds, () => ok({ items: [row('shop', offer), row('com', null)] }))] });
    expect((await screen.findAllByText('.shop', undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    // The calm web table keeps the term behind its view options.
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'View options' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: strings['col.years'] }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    const shop = screen.getAllByText('.shop').map((n) => n.closest<HTMLElement>('tr, li, [role="row"]')).find(Boolean)!;
    const com = screen.getAllByText('.com').map((n) => n.closest<HTMLElement>('tr, li, [role="row"]')).find(Boolean)!;
    expect(within(shop).getByText(say('quote.years_one', { count: 1 }))).toBeTruthy();
    expect(within(shop).queryByText(say('price.years', { min: 1, max: 2 }))).toBeNull();
    expect(within(com).getByText(say('price.years', { min: 1, max: 2 }))).toBeTruthy();
  });
});

describe('an address change the registry did not take', () => {
  const regBase = { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', phone: '+1.4165550123', address1: '100 King Street West', address2: null, city: 'Toronto', state: 'ON', postal_code: 'M5X 1A9', country: 'CA' };
  it('ends "confirming" and says it did not go through', async () => {
    let state: 'none' | 'confirming' | 'not_applied' = 'none';
    const rules = [
      reply(routes.registrant, () => ok({ ...regBase, latest_change: state === 'none' ? { id: 'c90000000000000000000001', state: 'not_applied' } : { id: 'c90000000000000000000002', state } })),
      reply(routes.registrantSet, () => {
        state = 'confirming';
        return ok({ registrant: { country: 'CA' }, change_status: 'confirming' });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?owner=address', rules });
    const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const city = await within(dialog).findByLabelText(strings['contact.f.city'], undefined, { timeout: 20000 });
    await user.clear(city);
    await user.type(city, 'Ottawa');
    await user.click(lastButton(dialog, strings['renew.save']));
    // An earlier attempt that was already over when this one began never ends it.
    expect(await screen.findByText(strings['owner.addressConfirming'], undefined, { timeout: 20000 })).toBeTruthy();
    await act(async () => { await invalidate(['registrant']); });
    await new Promise((res) => setTimeout(res, 300));
    expect(screen.getByText(strings['owner.addressConfirming'])).toBeTruthy();
    state = 'not_applied';
    await act(async () => { await invalidate(['registrant']); });
    expect(await screen.findByText(strings['owner.addressNotApplied'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(strings['owner.addressConfirming'])).toBeNull();
  });
});

describe('an address change the answer names', () => {
  const regBase = { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', phone: '+1.4165550123', address1: '100 King Street West', address2: null, city: 'Toronto', state: 'ON', postal_code: 'M5X 1A9', country: 'CA' };
  it('only that change, not taken, ends "confirming"', async () => {
    const MINE = 'c90000000000000000000005';
    let latest: { id: string; state: string } = { id: 'c90000000000000000000004', state: 'confirming' };
    const rules = [
      reply(routes.registrant, () => ok({ ...regBase, latest_change: latest })),
      reply(routes.registrantSet, () => ok({ registrant: { country: 'CA' }, change_status: 'confirming', change_id: MINE })),
    ];
    await renderPage(page, { path: '/domains/ada.dev?owner=address', rules });
    const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const city = await within(dialog).findByLabelText(strings['contact.f.city'], undefined, { timeout: 20000 });
    await user.clear(city);
    await user.type(city, 'Ottawa');
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await screen.findByText(strings['owner.addressConfirming'], undefined, { timeout: 20000 })).toBeTruthy();
    // Another change (another session's, still open when this one began) is not taken: this one goes on.
    latest = { id: 'c90000000000000000000004', state: 'not_applied' };
    await act(async () => { await invalidate(['registrant']); });
    await new Promise((res) => setTimeout(res, 300));
    expect(screen.getByText(strings['owner.addressConfirming'])).toBeTruthy();
    latest = { id: MINE, state: 'not_applied' };
    await act(async () => { await invalidate(['registrant']); });
    expect(await screen.findByText(strings['owner.addressNotApplied'], undefined, { timeout: 20000 })).toBeTruthy();
  }, 60000);
});

describe('auto-renew changed elsewhere', () => {
  it('the save names the setting it opened with; a change made elsewhere is said, and nothing is sent again', async () => {
    const bodies: Record<string, unknown>[] = [];
    const rules = [
      reply(routes.domain, () => ok(viewOf())),
      reply(routes.autoRenew, (req: FixtureRequest) => {
        bodies.push(req.body as Record<string, unknown>);
        return refused(409, 'DOMAIN_AUTO_RENEW_CHANGED');
      }),
    ];
    await renderPage(page, { path: '/domains/brook-lane.dev?renewal=settings', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const field = within(dialog).getByRole('textbox', { name: strings['renew.leadField'] });
    await user.clear(field);
    await user.type(field, '90');
    await user.tab();
    await user.click(lastButton(dialog, strings['renew.save']));
    expect(await within(dialog).findByText(strings['renew.movedElsewhere'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(bodies).toEqual([{ auto_renew: true, renew_lead_days: 90, expected_auto_renew: true }]);
    expect(isOff(lastButton(dialog, strings['renew.save']))).toBe(true);
  }, 60000);
});
