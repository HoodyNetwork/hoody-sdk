// drawn: the window's own question and the address's guard meet only in a mounted router.
// A window kept in the address (useWindow) whose typed words are guarded with `guardParams: ['win']`: Discard closes it, Back asks.
import { createBrowserHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Drawer } from './Overlays';
import strings from './strings.en.json';
import { useWindow } from './useWindow';

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 100)); });

function Page() {
  const [open, setOpen] = useWindow('add');
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open it</button>
      <Drawer resizeKey="test-usewindow" isOpen={open} onOpenChange={setOpen} title="Add storage" dirty guardParams={['win']}>
        <input aria-label="Name" defaultValue="x" />
      </Drawer>
    </>
  );
}

// The browser's own history: a memory history never asks a blocker about Back.
const mount = async () => {
  window.history.replaceState(null, '', '/files');
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createBrowserHistory(), defaultNotFoundComponent: () => null });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await userEvent.click(screen.getByRole('button', { name: 'Open it' }));
  await screen.findByRole('dialog', { name: 'Add storage' });
  expect(router.state.location.search).toEqual({ win: 'add' });
  return router;
};

it('Discard closes it at once and takes it out of the address', async () => {
  const router = await mount();
  await userEvent.keyboard('{Escape}');
  expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings.discard })); });
  await settle();
  expect(router.state.location.search).toEqual({});
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('Back still asks, and keeps the words', async () => {
  const router = await mount();
  await act(async () => { window.history.back(); });
  await settle();
  expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
  expect(router.state.location.search).toEqual({ win: 'add' });
  expect(screen.getByLabelText('Name')).toHaveValue('x');
});
