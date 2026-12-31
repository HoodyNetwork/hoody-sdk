// Leave guards in the terminal, where the history asks only the guards registered when a step starts and still registered
// when their turn comes (term/app/history.ts). A guard therefore keeps its registration from draw to draw:
// - A window that empties itself and goes elsewhere in one press waits one draw. The form in the page under it is still asked.
// - A second step started while the first one's question shows is asked too.
// drawn: a guard's registration from one draw to the next is the thing that is tested, and only drawing has it
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import '../../term/env/router-globals';
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { createTermHistory } from '../../term/app/history';
import { parseSearch, stringifySearch } from '../../term/app/router';
import { act, getByRole, semanticsOf } from '../../term/prim/semantics';
import { LeaveGuard } from './LeaveGuard';
import { Drawer } from './Overlays';

const ASK = 'Discard changes?';
let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const settled = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); return await t!.settle(); };
const press = async (name: RegExp) => { act(getByRole(semanticsOf(t!.renderer as never), 'button', { name }), 'press'); return await settled(); };

/** Empties the window (and closes it), as a save or a Discard of its own does. */
let empty: () => void = () => undefined;

async function mount(shows: { panel: boolean; form: boolean }) {
  function Page() {
    const [panel, setPanel] = useState(shows.panel);
    empty = () => setPanel(false);
    return (
      <>
        <Drawer resizeKey="t-leaveguard" isOpen={panel} onOpenChange={setPanel} title="New rule" dirty={panel}>Typed in the window</Drawer>
        {shows.form && <LeaveGuard active />}
        <Outlet />
      </>
    );
  }
  const root = createRootRoute();
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/bots', component: Page }),
    createRoute({ getParentRoute: () => root, path: '/ai', component: () => null }),
    createRoute({ getParentRoute: () => root, path: '/keys', component: () => null }),
  ]);
  const router = createRouter({ routeTree, history: createTermHistory('/bots'), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  t = await drawTest(<FocusRoot><OverlayHost><RouterProvider router={router as never} /></OverlayHost></FocusRoot>, { width: 100, height: 20 });
  await settled();
  return router;
}

test('a window that empties itself and goes elsewhere in one press leaves with no question', async () => {
  const router = await mount({ panel: true, form: false });
  empty();
  void router.navigate({ to: '/ai' } as never);
  const f = await settled();
  expect(f, f).not.toContain(ASK);
  expect(router.state.location.pathname).toBe('/ai');
});

test('the same press with a form still filled in the page under it: the form is asked, Keep editing stays, Discard goes', async () => {
  const router = await mount({ panel: true, form: true });
  empty();
  void router.navigate({ to: '/ai' } as never);
  let f = await settled();
  expect(router.state.location.pathname).toBe('/bots');
  expect(f, f).toContain(ASK);
  f = await press(/Keep editing/);
  expect(f, f).not.toContain(ASK);
  expect(router.state.location.pathname).toBe('/bots');
  void router.navigate({ to: '/ai' } as never);
  f = await settled();
  expect(f, f).toContain(ASK);
  await press(/^Discard/);
  expect(router.state.location.pathname).toBe('/ai');
});

test('two steps, one after the other: Keep editing answers the first, the second is asked as well', async () => {
  const router = await mount({ panel: false, form: true });
  void router.navigate({ to: '/ai' } as never);
  void router.navigate({ to: '/keys' } as never);
  let f = await settled();
  expect(f, f).toContain(ASK);
  f = await press(/Keep editing/);
  expect(router.state.location.pathname).toBe('/bots');
  expect(f, f).toContain(ASK);
  f = await press(/Keep editing/);
  expect(f, f).not.toContain(ASK);
  expect(router.state.location.pathname).toBe('/bots');
});
