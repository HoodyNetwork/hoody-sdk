// Vitest: a page the person left stays drawn, whole and live, until the next page has loaded. What it still writes then (its
// only computer opened as the list answers, a one-time key taken out of the address) must not land in the next page's address
// ("Computers, then Notes at once" once opened Notes on a computer's name), nor take the person back.
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider, type ParsedLocation } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { type GoOptions, PageNavHoldContext, type PageNavHold, type SearchValue, type SetSearchOptions, useGo, useSearchParam } from './nav';

afterEach(cleanup);

let page: { sel: SearchValue; select: (v: SearchValue, o?: SetSearchOptions) => void; go: (to: string, o?: GoOptions) => void } | null = null;
function Computers() {
  const [sel, select] = useSearchParam('sel');
  const go = useGo();
  page = { sel, select, go };
  return null;
}

/** The Computers page under the shell's hold at `at`, and the router it stands in. `held: false`: no shell around it. */
async function open(at: string, held = true) {
  let own: ParsedLocation | null = null;
  const hold: PageNavHold = { get location() { return own; }, owns: (p) => p === '/computers' || p.startsWith('/computers/'), hidden: () => false };
  const root = createRootRoute({ component: () => <PageNavHoldContext.Provider value={held ? hold : null}><Computers /></PageNavHoldContext.Provider> });
  // Every path is a route of its own, as the Hub's pages are: '.' is then the address one is at.
  const any = createRoute({ getParentRoute: () => root, path: '$', component: () => null });
  const router = createRouter({
    routeTree: root.addChildren([any]),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  own = router.state.location;
  return { router, at: () => router.history.location.href, steps: () => router.history.length };
}
const leave = (r: Awaited<ReturnType<typeof open>>, to: string) => act(async () => { await r.router.navigate({ href: to } as never); });

describe('a page the person left, still drawn', () => {
  it('its own choice never lands in the next page\'s address', async () => {
    const r = await open('/computers');
    await leave(r, '/notes');
    await act(async () => { page!.select('atlas.000000000001', { replace: true }); });
    expect(r.at()).toBe('/notes');
    await act(async () => { page!.select('atlas.000000000001'); });
    expect(r.at()).toBe('/notes');
    expect(r.steps()).toBe(2);
  });

  it('takes nothing out of the next page\'s address either', async () => {
    const r = await open('/computers?sel=atlas.000000000001');
    await leave(r, '/notes?sel=n1');
    await act(async () => { page!.select(undefined, { replace: true }); });
    expect(r.at()).toBe('/notes?sel=n1');
  });

  it('is refused from the press on, before the next page has its place', async () => {
    const r = await open('/computers');
    await act(async () => {
      const left = r.router.navigate({ href: '/notes' } as never);
      page!.select('atlas.000000000001', { replace: true });
      await left;
    });
    expect(r.at()).toBe('/notes');
  });

  it('does not take the person back by putting its own address right', async () => {
    const r = await open('/computers/atlas.000000000001');
    await leave(r, '/notes');
    await act(async () => { page!.go('/computers?sel=atlas.000000000001', { replace: true }); });
    expect(r.at()).toBe('/notes');
  });

  it('a link it follows still opens', async () => {
    const r = await open('/computers');
    await leave(r, '/notes');
    await act(async () => { page!.go('/files'); });
    expect(r.at()).toBe('/files');
  });
});

describe('the page shown', () => {
  it('writes its own address, on its path and below it', async () => {
    const r = await open('/computers');
    await act(async () => { page!.select('atlas.000000000001', { replace: true }); });
    expect(r.at()).toBe('/computers?sel=atlas.000000000001');
    expect(page!.sel).toBe('atlas.000000000001');
    await leave(r, '/computers/servers');
    await act(async () => { page!.go('/computers?sel=b', { replace: true }); });
    expect(r.at()).toBe('/computers?sel=b');
  });

  it('outside the shell nothing is refused', async () => {
    const r = await open('/computers', false);
    await leave(r, '/notes');
    await act(async () => { page!.select('n1', { replace: true }); });
    expect(r.at()).toBe('/notes?sel=n1');
  });
});
