// A dirty drawer's leave question in the terminal, answered or withdrawn:
// - Withdrawn with no answer (the page closes or unmounts the drawer while the question shows): the router's guard is told (reset),
//   so the step it held settles. The terminal history runs navigations one after another, so a step left unsettled
//   holds every later navigation behind it.
// - Discard on a step that keeps the drawer mounted (held by a layout that stays over the new path): a drawer held in
//   that component's own state closes once the step has resolved, as on the web (Drawer.navdiscard.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import '../../term/env/router-globals';
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider, useRouterState } from '@tanstack/react-router';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { createTermHistory } from '../../term/app/history';
import { parseSearch, stringifySearch } from '../../term/app/router';
import { act, getByRole, queryByRole, semanticsOf } from '../../term/prim/semantics';
import { Drawer } from './Overlays';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as never);
const settled = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); return await t!.settle(); };

let setFromPage: ((open: boolean) => void) | null = null;
const changes: boolean[] = [];
// How the page holds its drawer: open in its own state; mounted only while shown (always `isOpen`); or open while the
// location says so (a URL-kept drawer).
let mode: 'state' | 'mounted' | 'url' = 'state';

function Held() {
  const [open, setOpen] = useState(true);
  const path = useRouterState({ select: (s) => s.location.pathname });
  setFromPage = setOpen;
  const isOpen = mode === 'mounted' ? true : mode === 'url' ? path === '/bots' : open;
  return (
    <>
      {(mode !== 'mounted' || open) && (
        <Drawer resizeKey="t-navwithdraw" isOpen={isOpen} onOpenChange={(o) => { changes.push(o); setOpen(o); }} title="Add access" dirty>
          <Outlet />
        </Drawer>
      )}
    </>
  );
}

async function mount(initial: string, how: typeof mode = 'state') {
  mode = how;
  changes.length = 0;
  const root = createRootRoute({ component: Held });
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/bots', component: () => null }),
    createRoute({ getParentRoute: () => root, path: '/ai', component: () => null }),
  ]);
  const router = createRouter({ routeTree, history: createTermHistory(initial), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  t = await drawTest(<FocusRoot><OverlayHost><RouterProvider router={router as never} /></OverlayHost></FocusRoot>, { width: 100, height: 20 });
  await settled();
  return router;
}

for (const how of ['state', 'mounted'] as const) test(`the page closes the drawer (${how === 'state' ? 'isOpen false' : 'unmounted'}) while its leave question shows: the held step settles, so the reopened drawer asks again`, async () => {
  const router = await mount('/bots', how);
  void router.navigate({ to: '/ai' });
  let f = await settled();
  expect(f, f).toContain('Discard changes?');
  setFromPage!(false);
  f = await settled();
  expect(queryByRole(tree(), 'button', { name: /Keep editing/ })).toBeNull();
  // The withdrawn step did not go through.
  expect(router.state.location.pathname).toBe('/bots');
  // Reopened and still dirty: the next trip is asked about (left unsettled, the withdrawn step held it unasked).
  setFromPage!(true);
  await settled();
  void router.navigate({ to: '/ai' });
  f = await settled();
  expect(f, f).toContain('Discard changes?');
  act(getByRole(tree(), 'button', { name: /^Discard/ }), 'press');
  await settled();
  expect(router.state.location.pathname).toBe('/ai');
});

test('Discard on a step that keeps the drawer mounted: the state-held drawer closes once the step has resolved', async () => {
  const router = await mount('/bots');
  void router.navigate({ to: '/ai' });
  let f = await settled();
  expect(f, f).toContain('Discard changes?');
  act(getByRole(tree(), 'button', { name: /^Discard/ }), 'press');
  f = await settled();
  expect(router.state.location.pathname).toBe('/ai');
  expect(changes).toEqual([false]);
  expect(f).not.toContain('Add access');
});

test('Discard on a URL-kept drawer: the step closes it, and no extra onOpenChange follows', async () => {
  const router = await mount('/bots', 'url');
  void router.navigate({ to: '/ai' });
  let f = await settled();
  expect(f, f).toContain('Discard changes?');
  act(getByRole(tree(), 'button', { name: /^Discard/ }), 'press');
  f = await settled();
  expect(router.state.location.pathname).toBe('/ai');
  expect(changes).toEqual([]);
  expect(f).not.toContain('Add access');
});
