// Vitest: Work's Stop items while a stop's answer was lost. Every Stop is held until it is checked; only the task that stop
// was asked for says its stop may have gone through. Another task's Stop says to check that stop first (it was never
// stopped itself).
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import type { Change, Delegate, FinishedList } from './data';
import { WorkTab } from './parts/WorkTab';
import strings from './strings.en.json';

const tasks: Delegate[] = [
  { sessionId: 's-1', title: 'Read deploy log', state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: '2026-11-14T10:00:00Z' },
  { sessionId: 's-2', title: 'Check dependencies', state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: '2026-11-14T11:00:00Z' },
];
const finished: FinishedList & { open: boolean } = { count: 0, rows: [], loading: false, error: false, canMore: false, more: () => {}, retry: () => {}, refresh: () => {}, complete: false, settled: true, readAt: 0, open: false };

type Stop = Change<void, { sessionId: string; close: boolean }>;

function Host() {
  const [st, setSt] = useState<Partial<Stop>>({ outcome: 'idle', running: false, code: undefined });
  const stop = {
    ...st,
    // The answer is lost: the stop is held as pending.
    run: async () => {
      setSt({ outcome: 'pending', running: false });
      return { outcome: 'pending' };
    },
    data: undefined, details: undefined, idem: undefined,
    readBack: async () => true, dismiss: () => setSt({ outcome: 'idle', running: false }), reset: () => undefined,
  } as unknown as Stop;
  return <WorkTab delegates={tasks} computers={[]} stop={stop} canStop finished={finished} />;
}

async function show() {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host /> }), history: createMemoryHistory({ initialEntries: ['/bots?sel=bot-a'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}

const stopItem = async (title: string) => {
  const row = (await screen.findByText(title)).closest('tr') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: /^(Row actions|More actions for )/ }));
  return screen.findByRole('menuitem', { name: new RegExp(`^${strings['work.stopMenu']}`) });
};

afterEach(cleanup);

it('after a stop whose answer was lost, only its own task says the stop may have gone through', async () => {
  await show();
  await userEvent.click(await stopItem('Read deploy log'));
  await userEvent.click(await screen.findByRole('button', { name: strings['work.stopGo'] }));
  expect((await screen.findAllByText(strings['work.unknown'])).length).toBeGreaterThan(0);

  const other = await stopItem('Check dependencies');
  expect(other.getAttribute('aria-disabled')).toBe('true');
  expect(other).toHaveAccessibleDescription(expect.stringContaining(strings['work.checkFirst']));
  expect(other).not.toHaveAccessibleDescription(expect.stringContaining(strings['work.unknown']));
  await userEvent.keyboard('{Escape}');

  const own = await stopItem('Read deploy log');
  expect(own.getAttribute('aria-disabled')).toBe('true');
  expect(own).toHaveAccessibleDescription(expect.stringContaining(strings['work.unknown']));
}, 30000);
