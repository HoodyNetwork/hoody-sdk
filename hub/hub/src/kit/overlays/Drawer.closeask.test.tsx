// A dirty Drawer with a leave question open (Back was held): closing it (× / Esc) must not strand the router's guard. The
// close question that replaces a leave question tells the guard first, so a later Back is asked about again instead of
// being held with nothing shown.
import { createBrowserHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { type ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import strings from './strings.en.json';
import { Drawer } from './Overlays';

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 100)); });

function mount(Page: () => ReactElement) {
  window.history.replaceState(null, '', '/access');
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createBrowserHistory() });
  const done = (async () => {
    await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
    await act(async () => { await router.navigate({ to: '/access' as never, search: { sel: 'a' } as never }); });
  })();
  return { router, done };
}
const Page = () => (
  <Drawer resizeKey="test-closeask" isOpen onOpenChange={() => undefined} title="Add access" dirty>
    <input aria-label="Who" defaultValue="x" />
  </Drawer>
);
const back = async () => { await act(async () => { window.history.back(); }); await settle(); };

describe('Drawer: a leave question and a close', () => {
  it('Esc while a leave question is open replaces it with the close question; Keep editing then leaves a later Back asked again', async () => {
    const { router, done } = mount(Page);
    await done;
    await back();
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
    await act(async () => { fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); });
    await settle();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings.keepEditing })); });
    await settle();
    expect(router.state.location.search).toEqual({ sel: 'a' });
    await back();
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
  });

  it('× while a leave question is open replaces it with the close question; Keep editing then leaves a later Back asked again', async () => {
    const { router, done } = mount(Page);
    await done;
    await back();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings.close })); });
    await settle();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings.keepEditing })); });
    await settle();
    expect(router.state.location.search).toEqual({ sel: 'a' });
    await back();
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
  });
});
