// A domain that points at a computer deleted since: its Overview says the computer is gone, never "Active". Said only where the
// Hub knows: in All realms, with the whole list read. In one realm the computer may be in another.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { containersRoute, fixtureWorld, reply, type FixtureAnswer } from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => { cleanup(); resetFixtureServer(); });

const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const others = fixtureWorld.computers.filter((c) => c.id !== atlas.id);
const DOMAIN = {
  id: 'd00000000000000000000001', name: 'ada.dev', tld: 'dev', status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: null, last_name: null, organization: null, email: null, country: 'CA' }, created_at: '2026-01-01T00:00:00.000Z', registered_at: '2026-01-01T00:00:00.000Z',
  expires_at: '2027-06-01T00:00:00.000Z', transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2027-04-27T00:00:00.000Z', charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term' },
  dns: { zone_version: 8, etag: 'zone:v8', publish_status: 'published', published_at: null }, mail: null,
  point: { computer_id: atlas.id, host: 'www', apex: 'none', status: 'active', port: 3000, program: 'http', target_path: null },
};
/** `ended`: the computers only the list with the ended rentals names (include_expired). */
const asked = { expired: 0 };
const open = (realm: string, computers: readonly unknown[], ended: readonly unknown[] = []) => renderPage(page, {
  path: '/domains/ada.dev', realm,
  rules: [reply(routes.domain, () => ok(DOMAIN)), reply(containersRoute, (req) => {
    const every = String(req.query.include_expired) === 'true';
    if (every) asked.expired += 1;
    const rows = every ? [...computers, ...ended] : computers;
    return ok({ computers: rows, pagination: { page: 1, limit: 100, total: rows.length, totalPages: 1 } });
  })],
});
const T = { timeout: 8000 };

describe('the Overview of a domain whose computer was deleted', () => {
  it('All realms: says the computer is gone, and what to do', async () => {
    await open('all', others);
    expect(await screen.findByText(strings['point.gone'], undefined, T)).toBeInTheDocument();
  });

  it('All realms, the rental of its server ended: the computer is still there, so it is not said to be gone', async () => {
    asked.expired = 0;
    await open('all', others, [{ ...atlas, status: 'stopped', server_expired: true }]);
    await waitFor(() => expect(asked.expired).toBe(1), T);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(screen.getByText(strings['home.change'])).toBeInTheDocument();
    expect(screen.queryByText(strings['point.gone'])).toBeNull();
  });

  it('one realm: the computer may be in another, so nothing is said to be gone', async () => {
    await open(fixtureWorld.realms[0]!.id, others);
    await screen.findByText(strings['home.change'], undefined, T);
    expect(screen.getByRole('list', { name: strings['way.label'] })).toBeInTheDocument();
    expect(screen.queryByText(strings['point.gone'])).toBeNull();
  });

  it('the computer is there: the Overview names it', async () => {
    await open('all', fixtureWorld.computers);
    const way = await screen.findByRole('list', { name: strings['way.label'] }, T);
    expect(await within(way).findByRole('link', { name: 'atlas' }, T)).toBeInTheDocument();
    expect(screen.queryByText(strings['point.gone'])).toBeNull();
  });
});
