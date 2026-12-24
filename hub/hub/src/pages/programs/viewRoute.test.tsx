// Vitest: which tab Programs draws, and what choosing a tab writes. Under FULL the URL is
// today's (Running is "no tab"); under a theme whose default tab is Apps, the route still wins: choosing Running writes
// tab=running, and a program (sel) or New program (new) deep link draws Running and pins it, so closing the program or
// dropping the key never reopens Apps. An unknown tab draws Running whatever the theme says.
import { afterEach, describe, expect, it } from 'vitest';
import { PAGE_SPECS, arrangementTestSeam } from '@kit';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import sbStrings from './sandbox/strings.en.json';
import { ROUTE_KEYS } from './viewRoute';

const APPS_DEFAULT = { programs: { view: 'apps', views: { running: 'default', apps: 'default', ports: 'default' } } };
const search = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location.search as Record<string, unknown>;
const shown = (name: string) => screen.findByRole('tab', { name, selected: true }, { timeout: 8000 });

afterEach(() => arrangementTestSeam.set(null));

describe('programs: route precedence (T-RP)', () => {
  it('reads exactly the keys the catalogue route names', () => {
    const r = PAGE_SPECS.programs!.route!;
    const keys = new Set(['by' in r && 'param' in r.by ? r.by.param : '', r.explicitDefault.param, ...r.implicit.map((i) => i.key)]);
    expect([...keys].sort()).toEqual([...ROUTE_KEYS].sort());
  });

  it('FULL: opens on Running; Apps writes tab=apps, Running removes tab (today\'s URL)', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'many' });
    await shown(strings['tab.running']);
    await user.click(await screen.findByRole('tab', { name: strings['tab.apps'] }));
    await waitFor(() => expect(search(r).tab).toBe('apps'));
    await user.click(await screen.findByRole('tab', { name: strings['tab.running'] }));
    await waitFor(() => expect(search(r).tab).toBeUndefined());
    await shown(strings['tab.running']);
  }, 30000);

  it('FULL: a program link writes nothing beyond itself', async () => {
    const r = await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    await shown(strings['tab.running']);
    expect(search(r).tab).toBeUndefined();
  }, 30000);

  it('an Apps-default theme opens on Apps; choosing Running writes tab=running and stays there', async () => {
    arrangementTestSeam.set(APPS_DEFAULT);
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'many' });
    await shown(strings['tab.apps']);
    expect(search(r).tab).toBeUndefined();
    await user.click(await screen.findByRole('tab', { name: strings['tab.running'] }));
    await waitFor(() => expect(search(r).tab).toBe('running'));
    await shown(strings['tab.running']);
    // The same address again (a reload's URL) keeps Running.
    await act(async () => { await r.router.navigate({ href: '/programs?tab=running' } as never); });
    await shown(strings['tab.running']);
  }, 30000);

  it('an Apps-default theme: a program link draws Running and pins it, so closing the program keeps Running', async () => {
    arrangementTestSeam.set(APPS_DEFAULT);
    const r = await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    await shown(strings['tab.running']);
    await waitFor(() => expect(search(r).tab).toBe('running'));
    await act(async () => { await r.router.navigate({ href: '/programs?tab=running' } as never); });
    await shown(strings['tab.running']);
  }, 30000);

  it('an Apps-default theme: the New program link opens it on Running, and dropping the key keeps Running', async () => {
    arrangementTestSeam.set(APPS_DEFAULT);
    const r = await renderPage(page, { state: 'many', path: '/programs?new=1' });
    expect(await screen.findByRole('dialog', { name: sbStrings['np.title'] }, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(search(r).new).toBeUndefined());
    expect(search(r).tab).toBe('running');
    await userEvent.keyboard('{Escape}');
    await shown(strings['tab.running']);
  }, 30000);

  it('an Apps-default theme: an unknown tab draws Running, and tab=ports draws Ports', async () => {
    arrangementTestSeam.set(APPS_DEFAULT);
    const r = await renderPage(page, { state: 'many', path: '/programs?tab=nope' });
    await shown(strings['tab.running']);
    await act(async () => { await r.router.navigate({ href: '/programs?tab=ports' } as never); });
    await shown(strings['tab.ports']);
  }, 30000);
});
