// A ninth task that starts by itself brings the search bar, but not another shape of the list: the row's open menu and the keyboard
// on a row stay where they are.
import { act, render, screen, userEvent } from '@app/testing';
import { CoreQueryProvider } from '@core';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (its links read the location), not page code
import { RouterProvider,createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Change, Delegate, FinishedList } from './data';
import { WorkTab } from './parts/WorkTab';

const task = (i: number): Delegate => ({ sessionId: `s${i}`, title: `Task ${i}`, state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: new Date(Date.UTC(2026, 10, 6, 10, i)).toISOString() }) as Delegate;
const stop = { run: vi.fn(), outcome: 'idle', running: false, readBack: vi.fn(), dismiss: vi.fn(), reset: vi.fn() } as unknown as Change<void, { sessionId: string; close: boolean }>;
const finished = { count: 0, rows: [], loading: false, error: false, canMore: false, more: () => undefined, retry: () => undefined, refresh: () => undefined, complete: false, settled: true, readAt: 0, open: false } as unknown as FinishedList & { open: boolean };
const view = { botName: 'Chief', botUid: 'u', botComputerId: 'c1', home: null, aiHref: () => '' };
let grow: (n: number) => void = () => undefined;
let width = 1100;

function Host({ from }: { from: number }) {
  const [n, setN] = useState(from);
  grow = setN;
  return <WorkTab delegates={Array.from({ length: n }, (_, i) => task(i + 1))} computers={[]} stop={stop} canStop finished={finished} view={view} onMessageTask={() => undefined} onRefresh={() => undefined} />;
}
const show = async (from: number) => {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host from={from} /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
};
const link = () => screen.getByRole('link', { name: 'Open task “Task 3”' });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: (e: { contentRect: { width: number } }[]) => void) {}
    observe() { this.cb([{ contentRect: { width } }]); }
    unobserve() {}
    disconnect() {}
  });
});
afterEach(() => vi.unstubAllGlobals());

describe.each([[7, 8, 1100], [8, 9, 1100], [8, 9, 390]])('%i to %i tasks, %i px', (from, to, px) => {
  beforeEach(() => { width = px; });

  it('the keyboard stays on the task it was on', async () => {
    await show(from);
    act(() => link().focus());
    await act(async () => grow(to));
    expect(document.activeElement?.closest('tr')?.textContent ?? 'the keyboard is on no row').toContain('Task 3');
  });

  it('the row menu the person opened stays open', async () => {
    await show(from);
    await userEvent.click(link().closest('tr')!.querySelector<HTMLElement>('button[aria-haspopup]')!);
    expect(screen.getByRole('menuitem', { name: /Stop/ })).toBeInTheDocument();
    await act(async () => grow(to));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryByRole('menuitem', { name: /Stop/ })).toBeInTheDocument();
  });
});

it('nine tasks from the first read on are a table, with the search', async () => {
  width = 1100;
  await show(9);
  expect(screen.getByRole('searchbox')).toBeInTheDocument();
  expect(screen.getAllByRole('columnheader').length).toBeGreaterThan(1);
});
