// A code asked for on one page does not outlive it: leaving the page (Back, a link) answers "no code", which ends the change
// that asked, instead of a dialog left over the next page whose code would run the first page's write. A code being checked
// is not interrupted.
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { otpPrompt, resetOtp } from '@core/otp';
import { OtpDialog } from './OtpDialog';

afterEach(() => {
  act(() => resetOtp());
});

async function mount() {
  const root = createRootRoute({ component: () => <><OtpDialog /><Outlet /></> });
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/a', component: () => <p>page a</p> }),
    createRoute({ getParentRoute: () => root, path: '/b', component: () => <p>page b</p> }),
  ]);
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/a'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

describe('OtpDialog and leaving the page', () => {
  it('a route change while a code is asked answers "no code" and closes the dialog', async () => {
    const router = await mount();
    let answer!: Promise<string | null>;
    await act(async () => { answer = otpPrompt.ask(); });
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await act(async () => { await router.navigate({ to: '/b' as never }); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await answer).toBeNull();
  });
});
