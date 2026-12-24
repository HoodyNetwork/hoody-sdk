// Vitest: a task's Stop while the browser is offline. It waits and says why in the row menu, in the open task and in a confirm
// that was already open; nothing is sent, and it works again once the connection is back. Offline is said before "out of
// date", which it causes.
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Change, Delegate, FinishedList } from './data';
import { WorkTab, type TaskViewHost } from './parts/WorkTab';
import strings from './strings.en.json';

const TITLE = 'Read deploy log';
const task: Delegate = { sessionId: 's-1', title: TITLE, state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: '2026-11-14T10:00:00Z' };
const finished: FinishedList & { open: boolean } = { count: 0, rows: [], loading: false, error: false, canMore: false, more: () => {}, retry: () => {}, refresh: () => {}, complete: false, settled: true, readAt: 0, open: false };
const host: TaskViewHost = { botName: 'Chief', botComputerId: 'c1', home: null, aiHref: () => '' };

const run = vi.fn(async () => ({ outcome: 'done' }));
const stop = {
  outcome: 'idle', running: false, code: undefined, data: undefined, details: undefined, idem: undefined,
  run, readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
} as unknown as Change<void, { sessionId: string; close: boolean }>;

const setOnline = (on: boolean) => {
  Object.defineProperty(navigator, 'onLine', { value: on, configurable: true });
  window.dispatchEvent(new Event(on ? 'online' : 'offline'));
};

async function show(path: string, staleError?: unknown) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <WorkTab delegates={[task]} computers={[]} stop={stop} canStop finished={finished} view={host} staleError={staleError} /> }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}

const stopItem = async () => {
  const table = within(await screen.findByRole('table', { name: strings['work.title'] }));
  const row = (await table.findByText(TITLE)).closest('tr') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: /^(Row actions|More actions for )/ }));
  return screen.findByRole('menuitem', { name: new RegExp(`^${strings['work.stopMenu']}`) });
};

beforeEach(() => run.mockClear());
afterEach(() => {
  cleanup();
  setOnline(true);
});

it('the row menu: Stop waits and says the browser is offline, and works again once it is back', async () => {
  await show('/bots?sel=bot-a');
  act(() => setOnline(false));
  const off = await stopItem();
  expect(off).toHaveAttribute('aria-disabled', 'true');
  expect(off).toHaveAccessibleDescription(expect.stringContaining(strings['line.offline']));
  await userEvent.keyboard('{Escape}');
  act(() => setOnline(true));
  expect(await stopItem()).not.toHaveAttribute('aria-disabled', 'true');
}, 30000);

it('a page opened offline whose list is out of date names the cause, offline', async () => {
  setOnline(false);
  await show('/bots?sel=bot-a', new Error('unread'));
  const off = await stopItem();
  expect(off).toHaveAttribute('aria-disabled', 'true');
  expect(off).toHaveAccessibleDescription(expect.stringContaining(strings['line.offline']));
  expect(off).not.toHaveAccessibleDescription(expect.stringContaining(strings['bg.stale']));
}, 30000);

it('the open task: its Stop waits and says why', async () => {
  await show('/bots?sel=bot-a&wsel=s-1');
  const button = within(await screen.findByRole('dialog', { name: TITLE })).getByRole('button', { name: strings['work.stopMenu'] });
  expect(button).not.toHaveAttribute('aria-disabled', 'true');
  act(() => setOnline(false));
  expect(button).toHaveAttribute('aria-disabled', 'true');
  expect(button).toHaveAccessibleDescription(expect.stringContaining(strings['line.offline']));
}, 30000);

it('the connection goes while the confirm is open: nothing is sent until it is back', async () => {
  await show('/bots?sel=bot-a');
  await userEvent.click(await stopItem());
  const go = await screen.findByRole('button', { name: strings['work.stopGo'] });
  act(() => setOnline(false));
  expect(go).toHaveAttribute('aria-disabled', 'true');
  expect(go).toHaveAccessibleDescription(expect.stringContaining(strings['line.offline']));
  await userEvent.click(go);
  expect(run).not.toHaveBeenCalled();
  act(() => setOnline(true));
  await userEvent.click(screen.getByRole('button', { name: strings['work.stopGo'] }));
  expect(run).toHaveBeenCalledExactlyOnceWith({ sessionId: 's-1', close: false });
}, 30000);
