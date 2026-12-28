// Vitest: the Computers page's "Needs attention" counts every page of the list and the computers whose server ran out, the
// number Home says for the same list (pages/home/needs.wholelist.test.tsx), and the address Home's Open leads to shows
// only those computers.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';

const personal = fixtureWorld.realms[0]!.id;
const atlas = fixtureWorld.computers.find((c) => c.realm_ids.includes(personal))!;
/** 250 computers, 100 a page: 14 failed on the first page, 20 whose server ran out and 6 failed on the later ones. */
const rows = Array.from({ length: 250 }, (_, i) => ({
  id: i.toString(16).padStart(24, '0'), name: `pc-${i}`, status: i < 14 || i >= 244 ? 'failed' : 'stopped', ...(i >= 150 && i < 170 ? { server_expired: true } : {}),
  project_id: atlas.project_id, server_name: atlas.server_name, realm_ids: [personal], created_at: '2026-10-01T00:00:00.000Z', server: { country: atlas.server.country, city: atlas.server.city },
}));
const paged: FixtureRule[] = [reply(containersRoute, (req) => {
  const at = Number(req.query.page ?? 1);
  return { body: { data: { computers: rows.slice((at - 1) * 100, at * 100), pagination: { total: rows.length, page: at, limit: 100, totalPages: 3 } } } };
}, { when: (r) => !r.query.include_expired })];

describe('the Computers page: how many need a look', () => {
  it('counts every page of the list and the expired ones', async () => {
    await renderPage(page, { rules: paged });
    const link = await screen.findByRole('link', { name: strings['strip.reviewAll'] }, { timeout: 15000 });
    // The page's own links are drawn for the address bar (#/computers…).
    expect(link.getAttribute('href')?.replace(/^#/, '')).toBe(links.problems);
    await waitFor(() => expect(document.body.textContent).toMatch(new RegExp(`${strings['filter.state.problems']}\\s*40(?!\\d)`)), { timeout: 15000 });
  });

  it('the address Home leads to lists only those', async () => {
    await renderPage(page, { rules: paged, path: links.problems });
    expect(await screen.findByText('pc-0', undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.queryByText('pc-20')).toBeNull();
  });
});
