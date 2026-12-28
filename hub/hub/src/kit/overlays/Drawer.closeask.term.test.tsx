// A dirty drawer's leave question in the terminal: closing the drawer while it is open withdraws the question from the
// router's guard first (the guard stays blocked until told), so after Keep editing a later trip is asked about again.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import '../../term/env/router-globals';
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { createTermHistory } from '../../term/app/history';
import { parseSearch, stringifySearch } from '../../term/app/router';
import { act, getByRole, queryByRole, semanticsOf } from '../../term/prim/semantics';
import { switchLosses } from '@core';
import { Drawer } from './Overlays';
import strings from './strings.en.json';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as never);
const settled = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); return await t!.settle(); };

async function mount() {
  const root = createRootRoute({ component: () => <><Drawer resizeKey="t-closeask" isOpen onOpenChange={() => undefined} title="Add access" dirty><Outlet /></Drawer></> });
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/bots', component: () => null }),
    createRoute({ getParentRoute: () => root, path: '/ai', component: () => null }),
  ]);
  const router = createRouter({ routeTree, history: createTermHistory('/bots'), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  t = await drawTest(<FocusRoot><OverlayHost><RouterProvider router={router as never} /></OverlayHost></FocusRoot>, { width: 100, height: 20 });
  await settled();
  return router;
}

test('typed text in an open drawer is named to q and a realm switch, until the drawer is gone', async () => {
  await mount();
  expect(switchLosses()).toEqual([strings.unsavedLoss]);
  t!.renderer.destroy();
  t = null;
  for (let i = 0; i < 20 && switchLosses().length > 0; i++) await new Promise((r) => setTimeout(r, 10));
  expect(switchLosses()).toEqual([]);
});

test('× on the drawer with a leave question open, then Keep editing: a later trip is asked again', async () => {
  const router = await mount();
  void router.navigate({ to: '/ai' });
  let f = await settled();
  expect(f, f).toContain('Discard changes?');
  act(getByRole(tree(), 'button', { name: /Close/ }), 'press');
  f = await settled();
  expect(f, f).toContain('Discard changes?');
  act(getByRole(tree(), 'button', { name: /Keep editing/ }), 'press');
  f = await settled();
  expect(queryByRole(tree(), 'button', { name: /Keep editing/ })).toBeNull();
  expect(router.state.location.pathname).toBe('/bots');
  void router.navigate({ to: '/ai' });
  f = await settled();
  expect(f, f).toContain('Discard changes?');
});
