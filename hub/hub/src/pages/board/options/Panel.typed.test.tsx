// Vitest: an id the computer's list does not have (an extension not installed yet, a list that could not be read) can be
// typed instead, and is what Save keeps.
// eslint-disable-next-line no-restricted-imports -- a router harness for the window's leave guard, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CoreQueryProvider } from '@core';
import { boot } from '@core/test/env';
import type { BoardComputer } from '../computers';
import type { Catalog } from '../embed/catalog';
import catalog from '../embed/catalog.ui.json';
import { OptionsPanel } from './index';

vi.mock('../codeExtensions', async (orig) => ({ ...(await orig<object>()), useCodeExtensions: () => ({ rows: [{ id: 'ms-python.python', name: 'Python', publisher: 'ms-python' }], incomplete: false, retry: vi.fn() }) }));

const atlas = { id: 'c1', name: 'atlas', project_id: 'p1', status: 'running' } as unknown as BoardComputer;
beforeEach(() => { boot(); });
afterEach(cleanup);

it('an extension that is not in the list is typed and saved', async () => {
  const onSave = vi.fn();
  const Panel = () => (
    <OptionsPanel isOpen onOpenChange={() => undefined} cat={catalog as unknown as Catalog} onRetry={() => undefined} program="code" tileName="code-1" computerName="atlas" computer={atlas}
      view="extension" params={{ extension: 'ms-python.python' }} running onSave={onSave} />
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Panel }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router as never} /></CoreQueryProvider>);
    await router.load();
  });
  const d = within(await screen.findByRole('dialog'));
  expect(d.queryByRole('textbox', { name: 'Extension' })).toBeNull();
  await act(async () => { fireEvent.click(d.getByRole('button', { name: 'Type it instead: Extension' })); });
  expect(d.getByRole('textbox', { name: 'Extension' })).toHaveValue('ms-python.python');
  expect(d.queryByText(/to choose from a list/)).toBeNull(); // atlas runs: nothing asks to start it
  await act(async () => { fireEvent.click(d.getByRole('button', { name: 'Choose from the list: Extension' })); });
  expect(d.queryByRole('textbox', { name: 'Extension' })).toBeNull();
  await act(async () => { fireEvent.click(d.getByRole('button', { name: 'Type it instead: Extension' })); });
  await act(async () => { const field = d.getByRole('textbox', { name: 'Extension' }); fireEvent.change(field, { target: { value: 'golang.go' } }); fireEvent.blur(field); });
  await act(async () => { fireEvent.click(d.getByRole('button', { name: 'Save' })); });
  expect(onSave).toHaveBeenCalledWith({ view: 'extension', params: { extension: 'golang.go' } });
});
