// Vitest: which view Computers draws, and what choosing a view writes. Under FULL the URL is
// today's (Computers is the bare page path, Servers and Projects sub-paths); under a theme whose default view is
// Servers, the route still wins: choosing Computers writes ?view=computers, and a computer (sel) or Get a computer
// (new, get) deep link draws Computers and pins it, so closing the computer or dropping the key never reopens Servers.
import { afterEach, describe, expect, it } from 'vitest';
import { PAGE_SPECS, arrangementTestSeam } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import { ROUTE_KEYS } from './viewRoute';

const SERVERS_DEFAULT = { computers: { view: 'servers', views: { computers: 'default', servers: 'default', projects: 'default' } } };
const loc = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location;
const search = (r: Awaited<ReturnType<typeof renderPage>>) => loc(r).search as Record<string, unknown>;
const bar = () => screen.findByRole('tablist', { name: strings['views.label'] }, { timeout: 20000 });
async function shown(name: string) {
  await waitFor(async () => expect(within(await bar()).getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true'), { timeout: 20000 });
}

afterEach(() => arrangementTestSeam.set(null));

describe('computers: route precedence (T-RP)', () => {
  it('reads exactly the keys the catalogue route names', () => {
    const r = PAGE_SPECS.computers!.route!;
    expect('subpath' in r.by).toBe(true);
    const keys = new Set([r.explicitDefault.param, ...r.implicit.map((i) => i.key)]);
    expect([...keys].sort()).toEqual([...ROUTE_KEYS].sort());
  });

  it('FULL: Servers goes to /computers/servers, Computers back to /computers with no marker', async () => {
    const r = await renderPage(page, { path: '/computers' });
    await shown(strings['views.computers']);
    await userEvent.click(within(await bar()).getByRole('tab', { name: strings['views.servers'] }));
    await waitFor(() => expect(loc(r).pathname).toBe('/computers/servers'));
    await userEvent.click(within(await bar()).getByRole('tab', { name: strings['views.computers'] }));
    await waitFor(() => expect(loc(r).pathname).toBe('/computers'));
    expect(search(r).view).toBeUndefined();
    await shown(strings['views.computers']);
  }, 60000);

  it('a Servers-default theme opens on Servers; choosing Computers writes ?view=computers and stays there', async () => {
    arrangementTestSeam.set(SERVERS_DEFAULT);
    const r = await renderPage(page, { path: '/computers' });
    await shown(strings['views.servers']);
    await userEvent.click(within(await bar()).getByRole('tab', { name: strings['views.computers'] }));
    await waitFor(() => expect(search(r).view).toBe('computers'));
    expect(loc(r).pathname).toBe('/computers');
    await shown(strings['views.computers']);
    await userEvent.click(within(await bar()).getByRole('tab', { name: strings['views.projects'] }));
    await waitFor(() => expect(loc(r).pathname).toBe('/computers/projects'));
    await shown(strings['views.projects']);
  }, 60000);

  it('a Servers-default theme: a computer link draws Computers and pins it, so closing the computer keeps Computers', async () => {
    arrangementTestSeam.set(SERVERS_DEFAULT);
    const r = await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await shown(strings['views.computers']);
    await waitFor(() => expect(search(r).view).toBe('computers'));
    await act(async () => { await r.router.navigate({ href: '/computers?view=computers' } as never); });
    await shown(strings['views.computers']);
  }, 60000);

  it('a Servers-default theme: Get a computer (?get=1) draws Computers, and dropping the key keeps it', async () => {
    arrangementTestSeam.set(SERVERS_DEFAULT);
    const r = await renderPage(page, { path: '/computers?get=1' });
    await waitFor(() => expect(search(r).get).toBeUndefined(), { timeout: 20000 });
    expect(search(r).view).toBe('computers');
    await shown(strings['views.computers']);
  }, 60000);
});
