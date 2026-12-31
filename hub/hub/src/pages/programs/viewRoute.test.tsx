// Vitest: what Programs draws for an address, and what a theme can change about it. The page's places are pages of their own
// (Apps, and in the browser the computer's Programs & addresses), so a theme that opens this page on the old Apps tab
// opens the programs, and no address of the old tab stays here.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PAGE_SPECS, arrangementTestSeam } from '@kit';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import sbStrings from './sandbox/strings.en.json';
import { ROUTE_KEYS } from './viewRoute';

// The tab as a terminal shows it: in the browser ?tab=ports leads to the computer's own place (portsMoved.test.tsx).
vi.mock('./portsMoved', () => ({ portsMoved: () => false }));

const APPS_DEFAULT = { programs: { view: 'apps', views: { running: 'default', apps: 'default', ports: 'default' } } };
const search = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location.search as Record<string, unknown>;
const path = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location.pathname;
const WAIT = { timeout: 8000 };
/** The programs' own search stands there: the list is drawn. */
const programs = () => screen.findByRole('searchbox', { name: 'Search' }, WAIT);

afterEach(() => arrangementTestSeam.set(null));

describe('programs: route precedence (T-RP)', () => {
  it('reads exactly the keys the catalogue route names', () => {
    const r = PAGE_SPECS.programs!.route!;
    const keys = new Set(['by' in r && 'param' in r.by ? r.by.param : '', r.explicitDefault.param, ...r.implicit.map((i) => i.key)]);
    expect([...keys].sort()).toEqual([...ROUTE_KEYS].sort());
  });

  it.each([['no theme', null], ['a theme that opens the old Apps tab', APPS_DEFAULT]])('%s: the page opens on the programs and stays', async (_, theme) => {
    arrangementTestSeam.set(theme as never);
    const r = await renderPage(page, { state: 'many' });
    await programs();
    expect(path(r)).toBe('/programs');
    expect(search(r).tab).toBeUndefined();
  }, 30000);

  it('a program link writes nothing beyond itself', async () => {
    const r = await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    expect(await screen.findByRole('heading', { name: 'web' }, WAIT)).toBeInTheDocument();
    expect(search(r)).toEqual({ sel: 'prog:1' });
  }, 30000);

  it('a theme that opens the old Apps tab: the old address of Keep a program running still opens it here', async () => {
    arrangementTestSeam.set(APPS_DEFAULT);
    const r = await renderPage(page, { state: 'many', path: '/programs?new=1' });
    expect(await screen.findByRole('dialog', { name: sbStrings['np.title'] }, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(search(r).new).toBeUndefined());
    await userEvent.keyboard('{Escape}');
    await programs();
    expect(path(r)).toBe('/programs');
  }, 30000);

  it('an unknown tab draws the programs, and tab=ports draws the ports', async () => {
    const r = await renderPage(page, { state: 'many', path: '/programs?tab=nope' });
    await programs();
    await act(async () => { await r.router.navigate({ href: '/programs?tab=ports' } as never); });
    expect(await screen.findByRole('table', { name: strings['pa.aliases.title'] }, WAIT)).toBeInTheDocument();
  }, 30000);
});
