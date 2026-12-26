// Vitest: the Servers list when a read failed. Rows from before stay under a notice that says what failed and why; with no
// row at all, a failed subscriptions read is never shown as "no servers yet".
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { describe, expect, it, vi } from 'vitest';
import { errorInfo } from '@core';
import { act, render, screen, userEvent } from '@app/testing';
import { errorSentence } from '@kit';
import type { Server } from './types';
import { ServersView } from './parts/ServersView';
import copy from './parts/servers/Servers.strings.en.json';
import strings from './strings.en.json';

const SERVER: Server = { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'node-7', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, kind: 'subserver', days: 38, status: 'active', cap: { used: 1, max: 3 } };

async function show(over: Partial<Parameters<typeof ServersView>[0]>) {
  const onRetry = vi.fn();
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <ServersView servers={[SERVER]} subs={{ items: [], more: false }} computers={[]} known={{ computers: true, subs: true }} loading={false} error={null} onRetry={onRetry} {...over} />,
    }),
    history: createMemoryHistory({ initialEntries: ['/computers/servers'] }),
  });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  return onRetry;
}

describe('computers: the Servers list after a failed read', () => {
  it('keeps its rows and says what failed and why, with Try again', async () => {
    const error = { status: 503, code: 'SERVICE_UNAVAILABLE' };
    const onRetry = await show({ error });
    const notice = await screen.findByRole('alert');
    // One sentence in the notice above the rows, not the title and text of a block that takes a table's place.
    expect(notice).toHaveTextContent(`${copy.serversFailed}: ${errorSentence(errorInfo(error))}`);
    expect(screen.getByRole('table', { name: strings['srv.title'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['desktop.tryAgain'] }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the subscriptions read failed', { subs: undefined, known: { computers: true, subs: false } }],
    ['one of its pages failed', { subs: { items: [], more: true, failed: true } }],
  ])('with no row and %s: says so with what it answered and a way to read again, never that there are none', async (_name, over) => {
    const onRetry = await show({ servers: [], subsError: { status: 403, code: 'FORBIDDEN' }, ...over });
    expect(await screen.findByText(copy.partial)).toBeInTheDocument();
    expect(screen.queryByText(strings['srv.empty'])).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect((await screen.findByText('Status', { selector: 'dt' })).nextElementSibling).toHaveTextContent('403');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the subscriptions read failed', { subs: undefined, known: { computers: true, subs: false } }],
    ['one of its pages failed', { subs: { items: [], more: true, failed: true } }],
  ])('over its rows, when %s: says so with what it answered and a way to read again', async (_name, over) => {
    const onRetry = await show({ subsError: { status: 403, code: 'FORBIDDEN' }, ...over });
    expect(await screen.findByRole('alert')).toHaveTextContent(copy.partial);
    expect(screen.getByRole('table', { name: strings['srv.title'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect((await screen.findByText('Status', { selector: 'dt' })).nextElementSibling).toHaveTextContent('403');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: strings['desktop.tryAgain'] }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('over its rows, when both reads failed: both are said, with one Try again', async () => {
    await show({ error: { status: 503, code: 'SERVICE_UNAVAILABLE' }, subs: undefined, known: { computers: true, subs: false }, subsError: { status: 403, code: 'FORBIDDEN' } });
    expect(await screen.findByText(copy.partial)).toBeInTheDocument();
    expect(screen.getByText(copy.serversFailed, { exact: false })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: strings['desktop.tryAgain'] })).toHaveLength(1);
  });

  it('with no row and every read answered: no servers yet', async () => {
    await show({ servers: [] });
    expect(await screen.findByText(strings['srv.empty'])).toBeInTheDocument();
    expect(screen.queryByText(copy.partial)).toBeNull();
  });
});
