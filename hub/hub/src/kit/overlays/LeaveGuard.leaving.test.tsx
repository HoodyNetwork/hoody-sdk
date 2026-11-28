// LeaveGuard's reload question when the core leaves the page: while active it asks before a reload,
// but once the core sends its lifecycle 'leaving' (another tab's sign-out: superseded()) it no longer holds the tab.
// The core's navigation is stubbed: nothing leaves the test page.
import { createHashHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setIdentity } from '@core/ctx';
import { configureLifecycle, resetLifecycle, superseded } from '@core/lifecycle';
import { LeaveGuard } from './LeaveGuard';

const navigated: string[] = [];

async function mount() {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <LeaveGuard active onBlock={vi.fn()} /> }), history: createHashHistory() });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

function asks(): boolean {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}

beforeEach(() => {
  navigated.length = 0;
  configureLifecycle({ navigate: (u) => { navigated.push(u); }, herePath: () => '/here' });
});

afterEach(() => {
  cleanup();
  resetLifecycle();
  setIdentity(null);
});

describe('LeaveGuard: the reload question when the core leaves', () => {
  it('asks before a reload while active', async () => {
    await mount();
    expect(asks()).toBe(true);
  });

  it("does not ask once the core leaves the page (another tab's sign-out)", async () => {
    await mount();
    act(() => { superseded(); });
    expect(navigated).toHaveLength(1);
    expect(asks()).toBe(false);
  });
});
