// drawn: the empty list a person sees and the one read that leads to it only come together in the open dialog
import { CoreQueryProvider, bootFixtureCore } from '@core';
// eslint-disable-next-line no-restricted-imports -- the dialog's table reads search state from a memory router in this test
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import strings from './Attach.strings.en.json';
import { AttachNotesDialog } from './AttachNotesDialog';

const request = vi.hoisted(() => vi.fn());
vi.mock('@core', async (orig) => ({ ...(await orig<object>()), fixtureModeActive: () => false, api: request }));
vi.mock('../notes/links', async (orig) => ({
  ...(await orig<object>()),
  useNotesComputers: () => ({ data: [{ id: 'c1', projectId: 'p1', name: 'atlas', state: 'running' }] }),
}));
afterEach(cleanup);

it('shows the empty attach dialog after only the capabilities read', async () => {
  bootFixtureCore({ rules: [] });
  request.mockResolvedValue({ service: 'hoody-notes', features: ['recent'], hasNotebook: false });
  const routeTree = createRootRoute({ component: () => <AttachNotesDialog room={1} onAdd={vi.fn()} onClose={vi.fn()} /> });
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/'] }) });
  await router.load();
  render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
  expect(await screen.findByText(strings['conv.add.notes.empty'])).toBeInTheDocument();
  expect(request.mock.calls.map(([route]) => route.path)).toEqual(['/api/v1/notes/capabilities']);
});
