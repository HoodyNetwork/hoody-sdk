// Vitest: which view Computers draws, and what an address writes. The URL is today's (Computers is the bare page path,
// Servers and Projects sub-paths); under a theme whose default view is Servers, the route still wins: a computer (sel) or
// Get a computer (new, get) deep link draws Computers and pins it with ?view=computers, so closing the computer or dropping
// the key never reopens Servers. In the browser the page itself has no tabs: its orders are head.views.test.tsx.
import { afterEach, describe, expect, it } from 'vitest';
import { PAGE_SPECS, arrangementTestSeam } from '@kit';
import { act, renderPage, screen, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import { ROUTE_KEYS } from './viewRoute';

const SERVERS_DEFAULT = { computers: { view: 'servers', views: { computers: 'default', servers: 'default', projects: 'default' } } };
const LONG = { timeout: 20000 };
const loc = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location;
const search = (r: Awaited<ReturnType<typeof renderPage>>) => loc(r).search as Record<string, unknown>;
const head = () => screen.findByRole('heading', { level: 1, name: strings.title }, LONG);

afterEach(() => arrangementTestSeam.set(null));

describe('computers: route precedence (T-RP)', () => {
  it('reads exactly the keys the catalogue route names', () => {
    const r = PAGE_SPECS.computers!.route!;
    expect('subpath' in r.by).toBe(true);
    const keys = new Set([r.explicitDefault.param, ...r.implicit.map((i) => i.key)]);
    expect([...keys].sort()).toEqual([...ROUTE_KEYS].sort());
  });

  it.each(['/computers', '/computers/servers', '/computers/projects'])('%s opens and stays as it is, with no marker', async (path) => {
    const r = await renderPage(page, { path });
    await head();
    expect(loc(r).pathname).toBe(path);
    expect(search(r).view).toBeUndefined();
  }, 60000);

  it('a Servers-default theme: a computer link pins Computers, so closing the computer keeps Computers', async () => {
    arrangementTestSeam.set(SERVERS_DEFAULT);
    const r = await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('heading', { name: 'atlas' }, LONG);
    await waitFor(() => expect(search(r).view).toBe('computers'));
    await act(async () => { await r.router.navigate({ href: '/computers?view=computers' } as never); });
    await head();
    expect(loc(r).pathname).toBe('/computers');
    expect(search(r).view).toBe('computers');
  }, 60000);

  it('a Servers-default theme: Get a computer (?get=1) opens its window, and dropping the key keeps Computers', async () => {
    arrangementTestSeam.set(SERVERS_DEFAULT);
    const r = await renderPage(page, { path: '/computers?get=1' });
    expect(await screen.findByRole('dialog', { name: strings['create.title'] }, LONG)).toBeInTheDocument();
    await waitFor(() => expect(search(r).get).toBeUndefined(), LONG);
    expect(search(r).view).toBe('computers');
  }, 60000);
});
