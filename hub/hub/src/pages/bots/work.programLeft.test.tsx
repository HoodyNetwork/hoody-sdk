// Vitest: after "Stop task" the page says that a background program of the task may still run, only when the agent's answer says
// so, with the way to look at it, and until it is closed: not another Stop, its Cancel or its failure, nor another tab takes it.
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Change, Computer, Delegate, FinishedList, StopLeft } from './data';
import page from './page';
import { WorkTab, type StoppedTask, type TaskViewHost } from './parts/WorkTab';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);
afterEach(cleanup);

const saidOf = (title: string) => strings['work.programLeft'].replace('{{name}}', title);
const SAID = saidOf('Read deploy log');
const bandOf = async (title: string) => (await screen.findByText(saidOf(title))).closest('[role]') as HTMLElement;

async function askStop(title: string) {
  const t = within(await screen.findByRole('table', { name: strings['work.title'] }));
  const row = (await t.findByText(title)).closest('tr') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: /^(Row actions|More actions for )/ }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['work.stopMenu'] }));
  return screen.findByRole('button', { name: strings['work.stopGo'] });
}
async function stopTask(title: string) {
  await userEvent.click(await askStop(title));
  await waitFor(() => expect(screen.queryByRole('button', { name: strings['work.stopGo'] })).toBeNull(), { timeout: 10000 });
}

describe('on the page', () => {
  const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
  const open = (state: string) => renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=work&wview=list`, state });

  it('names the task and leads to its chat on the AI page, stays while another tab is looked at, and goes when it is closed', async () => {
    await open('stopLeft');
    await stopTask('Read deploy log');
    expect(within(await bandOf('Read deploy log')).getByRole('link', { name: strings['work.programLeftSee'] })).toHaveAttribute('href', expect.stringContaining('/ai'));
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(`^${strings['tab.activity']}`) }));
    await waitFor(() => expect(screen.queryByText(SAID)).toBeNull());
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(`^${strings['tab.work']}`) }));
    await userEvent.click(within(await bandOf('Read deploy log')).getByRole('button', { name: /dismiss|close/i }));
    await waitFor(() => expect(screen.queryByText(SAID)).toBeNull());
  }, 60000);

  it('says nothing after any other stop', async () => {
    await open('working');
    await stopTask('Read deploy log');
    expect(screen.queryByText(SAID)).toBeNull();
  }, 40000);
});

describe('the next Stop', () => {
  type Stop = Change<StopLeft, { sessionId: string; close: boolean }>;
  const task = (sessionId: string, title: string): Delegate => ({ sessionId, title, state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: '2026-11-14T10:00:00Z' });
  const TASKS = [task('s-1', 'Read deploy log'), task('s-2', 'Sort the photos')];
  const NOW = Date.now();
  const finished: FinishedList & { open: boolean } = { count: 0, rows: [], loading: false, error: false, canMore: false, more: () => {}, retry: () => {}, refresh: () => {}, settled: true, readAt: NOW, open: false, complete: true };
  const host: TaskViewHost = { botName: 'Chief', botUid: 'u-1', botComputerId: 'c1', home: null, aiHref: () => '' };

  /** The tab alone, with the stops' answers in order: `true` a program may be left, `false` none, 'failed' the stop did not go
   *  through, 'pending' its answer was lost. */
  async function show(answers: Array<boolean | 'failed' | 'pending'>, tasks: Delegate[] = TASKS) {
    function Host() {
      const [left, setLeft] = useState<StoppedTask | null>(null);
      const [outcome, setOutcome] = useState<string>('idle');
      const stop = {
        outcome, running: false, code: undefined, data: undefined, details: undefined, idem: undefined,
        run: async () => {
          const a = answers.shift();
          const o = typeof a === 'string' ? a : 'done';
          setOutcome(o);
          return typeof a === 'string' ? { outcome: o } : { outcome: o, data: { programMayRun: a === true } };
        },
        readBack: async () => true, dismiss: () => undefined, reset: () => setOutcome('idle'),
      } as unknown as Stop;
      return <WorkTab delegates={tasks} computers={[{ id: 'c1', name: 'atlas' }, { id: 'c2', name: 'cinder' }] as Computer[]} stop={stop} canStop finished={finished} readAt={NOW} view={host} left={left} onLeft={setLeft} />;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/bots?sel=bot-a&tab=work'] }) });
    await act(async () => {
      render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
      await router.load();
    });
  }

  it('keeps the notice when it is cancelled, when it fails, and when it leaves nothing', async () => {
    await show([true, 'failed', false]);
    await stopTask('Read deploy log');
    await bandOf('Read deploy log');
    // Without an address of the chat the notice has no link that leads nowhere.
    expect(within(await bandOf('Read deploy log')).queryByRole('link')).toBeNull();

    await askStop('Sort the photos');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await bandOf('Read deploy log');

    await userEvent.click(await askStop('Sort the photos'));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await bandOf('Read deploy log');

    await stopTask('Sort the photos');
    await bandOf('Read deploy log');
    expect(screen.queryByText(saidOf('Sort the photos'))).toBeNull();
  }, 60000);

  it('names its own task when that one may have left a program too', async () => {
    await show([true, true]);
    await stopTask('Read deploy log');
    await stopTask('Sort the photos');
    await bandOf('Sort the photos');
  }, 60000);

  it('names the computer when the task ran on another one than its Bot', async () => {
    await show([true], [{ ...TASKS[0]!, computerId: 'c2' }]);
    await stopTask('Read deploy log');
    await screen.findByText(strings['work.programLeftOn'].replace('{{name}}', 'Read deploy log').replace('{{computer}}', 'cinder'));
  }, 40000);

  it('stays beside a later Stop whose answer was lost, which says nothing of a program itself', async () => {
    await show([true, 'pending']);
    await stopTask('Read deploy log');
    await stopTask('Sort the photos');
    await screen.findAllByText(strings['work.unknown']);
    await bandOf('Read deploy log');
    expect(screen.queryByText(saidOf('Sort the photos'))).toBeNull();
  }, 60000);
});
