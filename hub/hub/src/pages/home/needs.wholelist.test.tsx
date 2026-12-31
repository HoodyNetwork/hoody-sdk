// Vitest: "N computers need a look" on Home is the number the Computers page shows, over every page of the list and with
// the computers whose server ran out, and Open leads to exactly those. The number was counted over the first page of 100
// and without the expired ones (14 on Home, 40 on Computers), and Open led to the whole list.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, within } from '@app/testing';
import { answers, containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, usePageLink: (id: string) => ({ kind: 'hub', href: `/${id}` }) };
});
afterEach(() => cleanup());

const personal = fixtureWorld.realms[0]!.id;
const atlas = fixtureWorld.computers.find((c) => c.realm_ids.includes(personal))!;
type Wire = Record<string, unknown>;
const row = (i: number, over: Wire = {}): Wire => ({
  id: i.toString(16).padStart(24, '0'), name: `pc-${i}`, status: 'stopped', project_id: atlas.project_id, server_name: atlas.server_name,
  realm_ids: [personal], created_at: '2026-10-01T00:00:00.000Z', server: { country: atlas.server.country, city: atlas.server.city }, ...over,
});
/** The list 100 a page, as the API pages it; `late`: how long each later page takes. */
const paged = (rows: Wire[], late = 0): FixtureRule[] => [reply(containersRoute, (req) => {
  const at = Number(req.query.page ?? 1);
  const body = { data: { computers: rows.slice((at - 1) * 100, at * 100), pagination: { total: rows.length, page: at, limit: 100, totalPages: Math.ceil(rows.length / 100) } } };
  return { body, ...(at > 1 && late ? { delayMs: late } : {}) };
}, { when: (r) => !r.query.include_expired })];
/** 250 computers: 14 failed on the first page, 20 whose server ran out and 6 failed on the later ones. The Computers page's
 *  own test (pages/computers/strip.wholelist.test.tsx) counts the same list. */
const many = Array.from({ length: 250 }, (_, i) => row(i, i < 14 || i >= 244 ? { status: 'failed' } : i >= 150 && i < 170 ? { server_expired: true } : {}));
const said = (n: number) => strings['needs.computers_other'].replace('{{count}}', String(n));
const strip = async () => within((await screen.findByRole('heading', { name: strings['needs.title'] }, { timeout: 10000 })).closest('section')!);

describe('Home: how many computers need a look', () => {
  it('counts every page of the list and the expired ones, and Open leads to exactly those', async () => {
    await renderPage(page, { rules: paged(many) });
    const s = await strip();
    expect(await s.findByText(said(40))).toBeInTheDocument();
    // Drawn for the address bar: #/computers…
    expect(s.getByRole('link', { name: strings['needs.computers.action'] }).getAttribute('href')?.replace(/^#/, '')).toBe('/computers?state=problems');
  });

  it('says no number while later pages are still being read, never the first page\'s', async () => {
    await renderPage(page, { rules: paged(many, 1500) });
    await screen.findByRole('heading', { level: 1 }, { timeout: 10000 });
    await new Promise((r) => setTimeout(r, 400));
    expect(screen.queryByText(said(14))).toBeNull();
    expect(await screen.findByText(said(40), undefined, { timeout: 10000 })).toBeInTheDocument();
  });

  it('one expired computer is named, and Open leads to it', async () => {
    await renderPage(page, { rules: [reply(containersRoute, answers.ok({ data: { computers: [row(1), row(2, { server_expired: true })] } }), { when: (r) => !r.query.include_expired })] });
    const s = await strip();
    // The name in the sentence is the computer's own link.
    const name = await s.findByRole('link', { name: 'pc-2' });
    expect(name.closest('[data-need]')!.textContent).toContain(strings['needs.computer'].replace('{{name}}', 'pc-2'));
    expect(s.getByRole('link', { name: strings['needs.computers.action'] }).getAttribute('href')).toMatch(/sel=pc-2/);
  });
});
