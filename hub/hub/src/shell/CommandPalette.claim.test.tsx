// Search, opened by a person whose free server can be claimed at once: the claim is the one start, to Plans, and nothing that needs a
// server is offered. In both answers of the API. Without a server and without a claim the starts say that they need one.
// drawn: the account's answer decides which starts stand in the open window, after its first draw.
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage } from '@app/testing';
import { setupFixtures } from '@core';
import { definePage, type PageManifest } from '@kit/page';
import offers from '@kit/states/strings.en.json';
import bar from './bar/strings.en.json';
import { foundRows } from './bar/find/rows.testkit';
import { CommandPalette } from './CommandPalette';

const served = (id: string, title: string) => ({ id, path: `/${id}`, title: 'title', strings: { title, nav: title }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } });
const PAGES = [served('bots', 'Bots'), served('computers', 'Computers'), served('plans', 'Plans'), served('domains', 'Web addresses'), served('mail', 'Email')] as unknown as PageManifest[];
const Search = () => <CommandPalette pages={PAGES} isOpen onOpenChange={() => {}} />;
const page = definePage({ id: 'guide', path: '/guide', title: 'title', layout: 'custom', load: async () => ({ default: Search }), status: 'ready', sensitive: false, strings: { title: 'Guide' } });
const open = (rules: ReturnType<typeof setupFixtures>) => renderPage(page, { rules, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
const WAIT = { timeout: 20_000 };
const has = (name: string) => foundRows().some((x) => x.startsWith(name));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('Search without a server', () => {
  it.each([['today', { full: true }], ['the older API', {}]] as const)('a free one to claim, as %s says it: the claim is the one start, to Plans', async (_name, how) => {
    const { router } = await open(setupFixtures('empty', how));
    const claim = await screen.findByRole('menuitem', { name: new RegExp(`^${offers['availability.claim']}`) }, WAIT);
    expect(screen.queryByText(bar['find.start.needsServer'])).toBeNull();
    expect(has(bar['find.start.bot'])).toBe(false);
    expect(has(bar['find.free.ready']), 'what works without a server stays').toBe(true);
    await userEvent.click(claim);
    await waitFor(() => expect(router.state.location.pathname).toBe('/plans'), WAIT);
    expect(router.state.location.searchStr).toContain('setup=1');
  }, 60_000);

  it('none to claim: the starts stand under "Needs a server", and no claim is offered', async () => {
    await open(setupFixtures('invite', { full: true }));
    expect(await screen.findByText(bar['find.start.needsServer'], undefined, WAIT)).toBeInTheDocument();
    expect(has(bar['find.start.bot'])).toBe(true);
    expect(has(offers['availability.claim'])).toBe(false);
  }, 60_000);
});
