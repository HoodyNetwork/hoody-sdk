// NavGuard as a page mounts it, from the barrel: for a step inside a drawer that is not dirty itself (a list to pick from, over a
// form with typed text). Browser Back on the same page is held, which LeaveGuard lets pass; a deliberate trip goes through unasked.
import { act, cleanup, render } from '@testing-library/react';
import { createBrowserHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NavGuard } from '@kit';
import { allowNextNavigation } from './shared';

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 100)); });
const back = async () => { await act(async () => { window.history.back(); }); await settle(); };
afterEach(cleanup);

/** The Bots page with its drawer opened by a press: one entry back is the page without it. */
async function drawerOpen(onBlock: (proceed: () => void, reset: () => void) => void) {
  window.history.replaceState(null, '', '/bots');
  const router = createRouter({ routeTree: createRootRoute({ component: () => <NavGuard onBlock={onBlock} /> }), history: createBrowserHistory() });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await act(async () => { await router.navigate({ to: '/bots' as never, search: { drawer: 'new' } as never }); });
  return router;
}

describe('NavGuard on a page', () => {
  it('Back on the same page is held every time, and the address stays when the page keeps the step', async () => {
    const onBlock = vi.fn((_proceed: () => void, reset: () => void) => reset());
    await drawerOpen(onBlock);
    await back();
    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe('?drawer=new');
    await back();
    expect(onBlock).toHaveBeenCalledTimes(2);
    expect(window.location.search).toBe('?drawer=new');
  });

  it('a deliberate trip to another page goes through', async () => {
    const onBlock = vi.fn();
    const router = await drawerOpen(onBlock);
    allowNextNavigation();
    await act(async () => { await router.navigate({ to: '/ai' as never }); });
    expect(onBlock).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/ai');
  });
});
