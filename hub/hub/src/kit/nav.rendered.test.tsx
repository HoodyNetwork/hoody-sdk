// Vitest: useRouteRendered calls back once an address has rendered AND the router has put its kept scroll places back, so a
// page that opens its scroll at a place of its own has the last word; and just ahead of the router's move, so the page can
// tell a place the reader took. It stops when told, says nothing while the shell keeps the page hidden (by the hold of that
// moment), and its subscribe keeps its identity through a new hold (an effect depends on it).
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { useLayoutEffect, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { PageNavHoldContext, type PageNavHold, useRouteRendered } from './nav';

afterEach(cleanup);

/** Each call with the box's place at that moment. */
let calls: Array<[when: 'before' | 'on', top: number]> = [];
let stop: (() => void) | null = null;
let subscribes = new Set<unknown>();
const box = () => document.querySelector<HTMLElement>('[data-scroll-restoration-id="box"]')!;

function Probe() {
  const rendered = useRouteRendered();
  subscribes.add(rendered);
  useLayoutEffect(() => {
    const off = rendered(() => calls.push(['on', box().scrollTop]), () => calls.push(['before', box().scrollTop]));
    stop = off;
    return off;
  }, [rendered]);
  return null;
}

async function mount(first: PageNavHold | null = null) {
  calls = [];
  subscribes = new Set();
  let setHold: (hold: PageNavHold | null) => void = () => undefined;
  function Root() {
    const [hold, set] = useState(first);
    setHold = set;
    return (
      <PageNavHoldContext.Provider value={hold}>
        <div data-scroll-restoration-id="box"><Outlet /></div>
        <Probe />
      </PageNavHoldContext.Provider>
    );
  }
  const root = createRootRoute({ component: Root });
  const router = createRouter({
    routeTree: root.addChildren(['/a', '/b'].map((path) => createRoute({ getParentRoute: () => root, path, component: () => <p>{path}</p> }))),
    history: createMemoryHistory({ initialEntries: ['/a'] }),
    scrollRestoration: true,
  });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  const go = (href: string) => act(async () => { await router.navigate({ href } as never); });
  const scrollTo = (top: number) => {
    box().scrollTop = top;
    box().dispatchEvent(new Event('scroll'));
  };
  return { router, go, scrollTo, renew: (hold: PageNavHold) => act(() => setHold(hold)) };
}

describe('useRouteRendered', () => {
  it('calls just ahead of the router\'s move, and again once its kept place is back', async () => {
    const { router, go, scrollTo } = await mount();
    scrollTo(70);
    await go('/b');
    scrollTo(300);
    calls = [];
    await act(async () => { router.history.back(); await router.load(); });
    expect(router.state.location.pathname).toBe('/a');
    expect(calls.slice(0, 2)).toEqual([['before', 300], ['on', 70]]);
  });

  it('says nothing once stopped', async () => {
    const { go } = await mount();
    stop!();
    calls = [];
    await go('/b');
    expect(calls).toEqual([]);
  });

  it('keeps one subscribe through a new hold, and asks the new one whether the page is hidden', async () => {
    const hold = (hidden: () => boolean): PageNavHold => ({ location: null, owns: () => true, hidden });
    const { go, renew } = await mount(hold(() => false));
    calls = [];
    await go('/b');
    expect(calls.length).toBeGreaterThan(0);
    let hidden = false;
    renew(hold(() => hidden));
    calls = [];
    await go('/a');
    expect(calls.length, 'the new hold: shown').toBeGreaterThan(0);
    hidden = true;
    calls = [];
    await go('/b');
    expect(calls, 'the new hold: hidden').toEqual([]);
    expect(subscribes.size).toBe(1);
  });
});
