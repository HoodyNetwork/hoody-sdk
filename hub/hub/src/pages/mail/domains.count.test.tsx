// How many addresses are on a custom domain: said on the domain's own page, and never too small. A list of addresses that
// failed to load, or that is longer than the page reads, gives no number at all, on the page and in the table.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { ALL_PAGES_MAX } from './data';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './parts/domains/Domains.strings.en.json';

const shell = vi.hoisted(() => ({ realmId: '' }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});
const WAIT = { timeout: 5000 };
const NOW = Math.floor(Date.now() / 1000);
const ID = 'd00000000000000000000001'; // ada.example.test, working
beforeEach(() => { shell.realmId = fixtureWorld.realms[0]!.id; });

const row = (n: number, address: string) => ({
  id: `ad${String(n).padStart(22, '0')}`, mailbox_id: MB_MAIN, address, domain: 'custom', platform_domain_id: null, domain_id: ID, kind: 'alias', generated: false, note: null, state: 'active', expires_at: null, created_at: NOW - 86400,
});
const two = [row(1, 'hello@ada.example.test'), row(2, 'Shop@ADA.example.test'), row(3, 'other@mail.ada.example.test'), row(4, 'x@shop.example.test')];
const COUNT = /\d+ address(es)?\b/;
/** The plate's line: the steps done, then what else is known. */
const plate = async () => (await screen.findByText(/^\d of \d done$/, undefined, WAIT)).parentElement!;

describe('the addresses on a domain, on its own page', () => {
  it('counts those on exactly this name, between the steps and the last check', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.addresses, () => answers.ok({ items: two, next_cursor: null }))] });
    await waitFor(async () => expect((await plate()).textContent).toMatch(/^\d of \d done · 2 addresses · /), WAIT);
    cleanup();
  });

  it('a failed list of addresses gives no number', async () => {
    let asked = 0;
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.addresses, () => { asked += 1; return answers.refused(500, 'SERVER_ERROR'); })] });
    await waitFor(() => expect(asked).toBeGreaterThan(0), WAIT);
    expect((await plate()).textContent).not.toMatch(COUNT);
    cleanup();
  });

  it('a list longer than the page reads gives no number, here and in the table', async () => {
    let asked = 0;
    const endless = reply(routes.addresses, () => { asked += 1; return answers.ok({ items: asked === 1 ? two : [], next_cursor: `more${asked}` }); });
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [endless] });
    await waitFor(() => expect(asked).toBeGreaterThanOrEqual(ALL_PAGES_MAX), WAIT);
    expect((await plate()).textContent).not.toMatch(COUNT);
    cleanup();

    asked = 0;
    await renderPage(page, { path: '/mail/domains', rules: [endless] });
    await screen.findByRole('link', { name: 'ada.example.test' }, WAIT);
    await waitFor(() => expect(asked).toBeGreaterThanOrEqual(ALL_PAGES_MAX), WAIT);
    // A handful of domains stands as rows of a list.
    const said = screen.getByRole('link', { name: 'ada.example.test' }).closest('li')!.textContent ?? '';
    expect(said).toContain('ada.example.test');
    expect(said).not.toMatch(COUNT);
    expect(said).not.toContain(strings['addr.none']);
    expect(said).not.toContain(strings['row.noAddress']);
    cleanup();
  });
});
