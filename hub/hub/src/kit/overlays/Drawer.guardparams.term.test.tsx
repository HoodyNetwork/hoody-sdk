// `guardParams` in the terminal, as on the web: a same-page change of one of the drawer's named search values takes the
// form away without leaving the path, so a dirty drawer asks first. A change of another value passes, and a drawer that
// names none passes them all.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import '../../term/env/router-globals';
import { createRootRoute, createRoute, createRouter, RouterProvider, useRouterState } from '@tanstack/react-router';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { createTermHistory } from '../../term/app/history';
import { parseSearch, stringifySearch } from '../../term/app/router';
import { act, getByRole, semanticsOf } from '../../term/prim/semantics';
import { Drawer } from './Overlays';
import strings from './strings.en.json';

const NEW = ['new'] as const;
let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const settled = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); return await t!.settle(); };

async function mount(named: boolean) {
  function Page() {
    const search = useRouterState({ select: (s) => s.location.search as Record<string, unknown> });
    return search.new === undefined ? null : (
      <Drawer resizeKey="t-guardparams" isOpen onOpenChange={() => undefined} title="Half written" dirty {...(named ? { guardParams: NEW } : {})}>
        {null}
      </Drawer>
    );
  }
  const root = createRootRoute({ component: Page });
  const routeTree = root.addChildren([createRoute({ getParentRoute: () => root, path: '/support', component: () => null })]);
  const router = createRouter({ routeTree, history: createTermHistory('/support?new=1'), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  t = await drawTest(<FocusRoot><OverlayHost><RouterProvider router={router as never} /></OverlayHost></FocusRoot>, { width: 100, height: 20 });
  expect(await settled()).toContain('Half written');
  return router;
}

test('the named value goes: the drawer asks, and Discard lets the step go on', async () => {
  const router = await mount(true);
  void router.navigate({ to: '/support', search: {} as never });
  let f = await settled();
  expect(f, f).toContain(strings.discardAsk);
  expect(router.state.location.search).toMatchObject({ new: '1' });
  act(getByRole(semanticsOf(t!.renderer as never), 'button', { name: new RegExp(`^${strings.discard}`) }), 'press');
  f = await settled();
  expect(router.state.location.search).not.toHaveProperty('new');
  expect(f).not.toContain('Half written');
});

test('another value changes: nothing is asked', async () => {
  const router = await mount(true);
  void router.navigate({ to: '/support', search: { new: '1', status: 'open' } as never });
  const f = await settled();
  expect(f).not.toContain(strings.discardAsk);
  expect(router.state.location.search).toMatchObject({ new: '1', status: 'open' });
});

test('a drawer that names none: the same-page step passes', async () => {
  const router = await mount(false);
  void router.navigate({ to: '/support', search: {} as never });
  const f = await settled();
  expect(f).not.toContain('Half written');
  expect(router.state.location.search).not.toHaveProperty('new');
});
