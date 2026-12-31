// Vitest: the domain page says the owner-email deadline and the day the domain was added as the same UTC day the list
// says, west of UTC too: the band over the domain, the owner facts and the registration facts. The time zone is set
// before any date is formatted in this file's worker.
process.env.TZ = 'America/Los_Angeles';

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, within } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { closeDetails, detailsOf } from './details.testing';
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
const iso = (ms: number) => new Date(ms).toISOString();
const ID = 'd00000000000000000000911';
const DEADLINE = '2027-06-15T00:00:00.000Z';
const ADDED = '2026-01-10T03:00:00.000Z';
const has = (text: string) => screen.queryAllByText((_, el) => !!el && el.children.length === 0 && (el.textContent ?? '').includes(text)).length > 0;

const viewOf = (o: Record<string, unknown> = {}) => ({
  id: ID, name: 'quiet-fern.dev', tld: 'dev', status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: null, country: 'CA' },
  created_at: ADDED, registered_at: '2025-03-01T00:00:00.000Z', expires_at: '2028-03-01T00:00:00.000Z', transfer_lock: null,
  nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'not_reported', deadline_at: null, email_masked: null },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2028-01-26T00:00:00.000Z', charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1 },
  dns: { zone_version: 2, etag: 'zone:v2', publish_status: 'published', published_at: iso(Date.now() - DAY), record_types: ['A', 'CNAME', 'MX', 'TXT'] },
  point: null, mail: null, whois_privacy: { enabled: true, status: 'active' }, transfer_out: { method: 'by_request', request: null },
  ...o,
});

describe('domain days west of UTC', () => {
  it('the worker runs west of UTC (the day before, read locally)', () => {
    expect(new Date(DEADLINE).getDate()).toBe(14);
    expect(new Date(ADDED).getDate()).toBe(9);
  });

  it('a pending owner-email check: the band says the deadline as its UTC day', async () => {
    const d = viewOf({ verification: { status: 'pending', deadline_at: DEADLINE, email_masked: 'a**@example.com' } });
    await renderPage(page, { path: '/domains/quiet-fern.dev', rules: [reply(routes.domain, () => ok(d))] });
    await screen.findAllByText(/quiet-fern\.dev/, undefined, { timeout: 20000 });
    await screen.findAllByText((_, el) => !!el && el.children.length === 0 && (el.textContent ?? '').includes('Jun 15, 2027'), undefined, { timeout: 20000 });
    expect(has('Jun 14, 2027')).toBe(false);
  });

  it('a suspended owner-email check: the owner facts say the deadline as its UTC day; the day it was added too', async () => {
    const d = viewOf({ verification: { status: 'suspended', deadline_at: DEADLINE, email_masked: 'a**@example.com' } });
    await renderPage(page, { path: '/domains/quiet-fern.dev', rules: [reply(routes.domain, () => ok(d))] });
    await screen.findAllByText(/quiet-fern\.dev/, undefined, { timeout: 20000 });
    const owner = within(await detailsOf(strings['ov.owner']));
    expect(owner.getByText('Jun 15, 2027')).toBeTruthy();
    expect(has('Jun 14, 2027')).toBe(false);
    await closeDetails(strings['ov.owner']);
    const registration = within(await detailsOf(strings['ov.registration']));
    expect(registration.getByText('Jan 10, 2026')).toBeTruthy();
    expect(has('Jan 9, 2026')).toBe(false);
  }, 60_000);
});
