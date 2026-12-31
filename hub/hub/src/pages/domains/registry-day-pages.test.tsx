// Vitest: the domains pages show a registry day (an expiry at 00:00 UTC) as that day west of UTC too: the renew drawer's
// "Expires now" (sent and held), the renewal receipt, and the registration day. The time zone is set before any date is
// formatted in this file's worker.
process.env.TZ = 'America/Los_Angeles';

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { detailsOf } from './details.testing';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const lost: FixtureAnswer = { status: 502, body: { statusCode: 502, error: 'Bad Gateway', message: 'lost' } };
const iso = (ms: number) => new Date(ms).toISOString();
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const ID = 'd00000000000000000000901';
const EXPIRES = '2028-03-01T00:00:00.000Z';
const UTC_DAY = 'Mar 1, 2028';
const DAY_BEFORE = 'Feb 29, 2028';

const viewOf = (o: Record<string, unknown> = {}) => ({
  id: ID, name: 'brook-lane.dev', tld: 'dev', status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: null, country: 'CA' },
  created_at: iso(Date.now() - 100 * DAY), registered_at: '2025-03-01T00:00:00.000Z', expires_at: EXPIRES, transfer_lock: null,
  nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'not_reported', deadline_at: null, email_masked: null },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2028-01-26T00:00:00.000Z', charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1 },
  dns: { zone_version: 2, etag: 'zone:v2', publish_status: 'published', published_at: iso(Date.now() - DAY), record_types: ['A', 'CNAME', 'MX', 'TXT'] },
  point: null, mail: null, whois_privacy: { enabled: true, status: 'active' }, transfer_out: { method: 'by_request', request: null },
  ...o,
});

describe('registry days west of UTC', () => {
  it('the worker runs west of UTC (the day before, read locally)', () => {
    expect(new Date(EXPIRES).getDate()).toBe(29);
  });

  it('the renew drawer says the expiry as its UTC day, before the send and while the send may have gone through', async () => {
    const quote = {
      name: 'brook-lane.dev', action: 'renew', years: 1, total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD', new_expires_at: '2029-03-01T00:00:00.000Z',
      grace: false, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term',
    };
    const rules = [reply(routes.domain, () => ok(viewOf())), reply(routes.quote, () => ok(quote)), reply(routes.renew, () => lost)];
    await renderPage(page, { path: '/domains/brook-lane.dev?renewal=now', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'brook-lane.dev' }) }, { timeout: 20000 });
    expect(await within(dialog).findByText(UTC_DAY, undefined, { timeout: 20000 })).toBeTruthy();
    expect(within(dialog).queryByText(DAY_BEFORE)).toBeNull();
    const user = userEvent.setup();
    expect(within(dialog).getByText('Mar 1, 2029')).toBeTruthy();
    await user.click(await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$16.99' }) }, { timeout: 20000 }));
    expect((await screen.findAllByText(say('held.renew', { name: 'brook-lane.dev' }), undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    const held = await screen.findByRole('dialog', { name: say('renew.title', { name: 'brook-lane.dev' }) });
    expect(await within(held).findByText(UTC_DAY, undefined, { timeout: 20000 })).toBeTruthy();
    expect(within(held).queryByText(DAY_BEFORE)).toBeNull();
  }, 60000);

  it('a renewal receipt says the expiry it settled at as its UTC day', async () => {
    const order = {
      id: 'e10000000000000000000901', kind: 'renew', name: 'brook-lane.dev', domain_id: ID, years: 1, status: 'completed', outcome_pending: false,
      total_cents: 1699, created_at: iso(Date.now() - DAY), completed_at: iso(Date.now() - DAY), result_expires_at: EXPIRES,
    };
    const rules = [reply(routes.order, () => ok(order)), reply(routes.domain, () => ok(viewOf()))];
    await renderPage(page, { path: `/domains/orders/${order.id}`, rules });
    expect(await screen.findByText(say('order.band.renewed', { name: 'brook-lane.dev', date: UTC_DAY }), undefined, { timeout: 20000 })).toBeTruthy();
  });

  it('the Overview says the registration day as its UTC day', async () => {
    await renderPage(page, { path: '/domains/brook-lane.dev', rules: [reply(routes.domain, () => ok(viewOf()))] });
    const facts = within(await detailsOf(strings['ov.registration']));
    expect(facts.getByText(strings['ov.registeredAt'])).toBeTruthy();
    expect(screen.queryByText('Feb 28, 2025')).toBeNull();
    expect(facts.getByText('Mar 1, 2025')).toBeTruthy();
  });
});
