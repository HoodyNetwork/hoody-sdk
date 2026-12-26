// A dirty drawer's NavGuard and a deliberate trip (allowNextNavigation, as ModelChooser's depart sets it) in the
// terminal, whose history asks the blockers after the caller's synchronous code, so the token is already set for a
// same-page write queued before the trip: the token is spent on the navigation the guard would stop, never on that write.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import '../../term/env/router-globals';
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { FocusRoot } from '../../term/prim';
import { createTermHistory } from '../../term/app/history';
import { parseSearch, stringifySearch } from '../../term/app/router';
import { NavGuard } from './Drawer.shared';
import { allowNextNavigation } from './shared';

let t: TestTerm | null = null;
let blocked = 0;
afterEach(() => { t?.renderer.destroy(); t = null; blocked = 0; });

async function mount() {
  const root = createRootRoute({ component: () => <><NavGuard onBlock={() => { blocked++; }} /><Outlet /></> });
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/bots', component: () => null }),
    createRoute({ getParentRoute: () => root, path: '/ai', component: () => null }),
  ]);
  const router = createRouter({ routeTree, history: createTermHistory('/bots?sel=a&settings=name'), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  t = await drawTest(<FocusRoot><RouterProvider router={router as never} /></FocusRoot>, { width: 40, height: 4 });
  await t.settle();
  return router;
}

const settled = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); await t!.settle(); };

test('a same-page replace, then the token, then a trip to another page: the trip goes through without the question', async () => {
  const router = await mount();
  // All three in one call, as the depart runs them.
  void router.navigate({ to: '/bots', search: { sel: 'a', settings: 'model' } as never, replace: true });
  allowNextNavigation();
  void router.navigate({ to: '/ai' });
  await settled();
  expect(blocked).toBe(0);
  expect(router.state.location.pathname).toBe('/ai');
});

test('without the token a trip to another page is still stopped by the dirty drawer', async () => {
  const router = await mount();
  void router.navigate({ to: '/bots', search: { sel: 'a', settings: 'model' } as never, replace: true });
  void router.navigate({ to: '/ai' });
  await settled();
  expect(blocked).toBe(1);
  expect(router.state.location.pathname).toBe('/bots');
});

test("a token nobody spent ends after its quarter second, also when the computer's clock is set back: the next trip is stopped", async () => {
  const router = await mount();
  const wall = Date.now;
  const start = wall();
  try {
    allowNextNavigation();
    Date.now = () => start - 3_600_000;
    await new Promise((r) => setTimeout(r, 300));
    void router.navigate({ to: '/ai' });
    await settled();
  } finally {
    Date.now = wall;
  }
  expect(blocked).toBe(1);
  expect(router.state.location.pathname).toBe('/bots');
});
