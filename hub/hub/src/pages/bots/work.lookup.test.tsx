// Vitest: how the Tasks tab looks for the task asked for (`wsel`), with the tab alone (lists given). Older finished pages are read
// by themselves only up to a budget; then the view says the task is not among those read and offers to search older ones (a
// new budget), never "unavailable" while pages remain. "Unavailable" needs every finished task read (the count and the rows
// add up), by reads made since the task was asked for (older ones are read again first); reads that do not add up are read
// again once, then said as a failure. A list kept from before a failed refresh never proves a task absent: that failure is said
// first (its Try again reads the open tasks), its warning shows even with no rows, and a task shown from it says it is out of
// date and offers nothing that acts (no Message; a Stop confirm already open is withdrawn). A task that leaves the open list
// while shown is kept, said so, once, for its own Bot and address, for 30 seconds: another Bot, closing and reopening, or a
// failed read ends it for good (a retry that succeeds never brings it back). A finished task found stays shown (finished, also
// after a failed refresh) while the pages move under it.
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import kitStrings from '@kit/strings.en.json';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Change, Delegate, FinishedList } from './data';
import { WorkTab, type TaskViewHost } from './parts/WorkTab';
import strings from './strings.en.json';

type Stop = Change<void, { sessionId: string; close: boolean }>;
const stop = { outcome: 'idle', running: false, code: undefined, run: async () => ({ outcome: 'done' }), data: undefined, details: undefined, idem: undefined, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Stop;
const host: TaskViewHost = { botName: 'Chief', botUid: 'u-1', botComputerId: 'c1', home: null, aiHref: () => '' };
const task: Delegate = { sessionId: 's-1', title: 'Read deploy log', state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: '2026-11-14T10:00:00Z' };
const done = (sid: string, title: string): Delegate => ({ ...task, sessionId: sid, title, state: 'closed' });
type Finished = FinishedList & { open: boolean };
/** Reads made "now" by default (after any ask): a test that wants an older read gives its own `readAt`. `complete` as the hook
 *  computes it for a list given whole (rows = count, nothing left to read), unless a test says otherwise. */
const NOW_READ = Date.now() + 365 * 86_400_000;
const finishedOf = (o: Partial<Finished> = {}): Finished => ({
  count: 0, rows: [], loading: false, error: false, canMore: false, more: () => {}, retry: () => {}, refresh: () => {}, settled: true, readAt: NOW_READ, open: true,
  complete: o.count !== undefined ? !o.canMore && (o.rows?.length ?? 0) === o.count : (o.rows?.length ?? 0) === 0,
  ...o,
});

interface Lists { delegates: Delegate[]; finished: Finished; staleError?: unknown; readAt?: number; readFrom?: number; fetching?: boolean; onRefresh?: () => void }
let setLists: (f: (l: Lists) => Lists) => void = () => undefined;
const onMessage = vi.fn();
function Host(initial: Lists) {
  const [l, set] = useState(initial);
  setLists = set;
  return <WorkTab delegates={l.delegates} computers={[]} stop={stop} canStop finished={l.finished} staleError={l.staleError} readAt={l.readAt ?? NOW_READ} readFrom={l.readFrom} fetching={l.fetching} onRefresh={l.onRefresh} view={host} onMessageTask={onMessage} />;
}

async function show(path: string, props: Lists) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host {...props} /> }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  return router;
}
const change = (f: (l: Lists) => Lists) => act(() => setLists(f));
const viewOf = (name: string) => screen.findByRole('dialog', { name });
/** The Stop outcome banner of a task's view; null for none. */
const bannerIn = (view: HTMLElement) => view.querySelector<HTMLElement>('[data-outcome]');

afterEach(cleanup);

describe('the open task when a Stop\'s answer was lost', () => {
  it('says so with Check again, also over the Messages tab, where the Tasks tab\'s banner is not shown', async () => {
    const readBack = vi.fn(async () => true);
    const lost = { ...stop, outcome: 'pending', readBack } as unknown as Stop;
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <WorkTab drawerOnly delegates={[task]} computers={[]} stop={lost} canStop finished={finishedOf()} readAt={NOW_READ} view={host} /> }),
      history: createMemoryHistory({ initialEntries: ['/bots?sel=bot-a&wsel=s-1'] }),
    });
    await act(async () => {
      render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
      await router.load();
    });
    // A stop asked for before this page (a reload): which task it was for is not known here, so no task is said to be stopped.
    const view = await viewOf('Read deploy log');
    expect(bannerIn(view)).toHaveTextContent(strings['work.checkFirst']);
    expect(within(view).queryByText(strings['work.unknown'])).toBeNull();
    await userEvent.click(within(view).getByRole('button', { name: 'Check again' }));
    expect(readBack).toHaveBeenCalledOnce();
  });

  it.each([
    ['its answer lost', 'pending', strings['work.unknown']],
    ['refused after its dialog went', 'failed', kitStrings['outcome.failed.title']],
  ] as const)('only the task that was stopped says what became of its stop (%s); another task opened after it does not', async (_name, outcome, words) => {
    const other: Delegate = { ...task, sessionId: 's-2', title: 'Check dependencies' };
    let settle: () => void = () => undefined;
    let setTasks: (d: Delegate[]) => void = () => undefined;
    function Pane() {
      const [st, setSt] = useState<Partial<Stop>>({ outcome: 'idle', running: false });
      const [tasks, set] = useState([task, other]);
      setTasks = set;
      settle = () => setSt({ outcome, running: false });
      const held = { ...stop, ...st, run: () => { setSt({ outcome: 'running', running: true }); return new Promise(() => {}); } } as unknown as Stop;
      return <WorkTab drawerOnly delegates={tasks} computers={[]} stop={held} canStop finished={finishedOf()} readAt={NOW_READ} view={host} />;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Pane }), history: createMemoryHistory({ initialEntries: ['/bots?sel=bot-a&wsel=s-1'] }) });
    await act(async () => {
      render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
      await router.load();
    });
    await userEvent.click(within(await viewOf('Read deploy log')).getByRole('button', { name: strings['work.stopMenu'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['work.stopGo'] }));
    // The task leaves the open list while its stop is out, so the dialog goes; then the stop's outcome comes.
    act(() => setTasks([other]));
    act(() => settle());
    expect(bannerIn(await viewOf('Read deploy log'))).toHaveTextContent(words);
    await act(async () => { await router.navigate({ to: '.', search: { sel: 'bot-a', wsel: 's-2' } as never }); });
    const view = await viewOf('Check dependencies');
    expect(within(view).queryByText(words)).toBeNull();
    if (outcome === 'pending') expect(bannerIn(view)).toHaveTextContent(strings['work.checkFirst']);
    else expect(bannerIn(view)).toBeNull();
  }, 30000);

  it('a task the finished list already has is shown finished, though the open list still names it', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf({ count: 1, rows: [done('s-1', 'Read deploy log')] }) });
    const view = await viewOf('Read deploy log');
    expect(within(view).queryByRole('button', { name: strings['work.stopMenu'] })).toBeNull();
    expect(within(view).queryByRole('button', { name: strings['task.message'] })).toBeNull();
  });
});

describe('reads on their way, and reads that fail', () => {
  it('is never "unavailable" while the open tasks are being read; once proved it stays said through later polls', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [], finished: finishedOf({ count: 0 }), fetching: true });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
    change((l) => ({ ...l, fetching: false }));
    expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
    change((l) => ({ ...l, fetching: true }));
    expect(screen.getByText(strings['task.view.missing'])).toBeInTheDocument();
    change((l) => ({ ...l, fetching: false, delegates: [task] }));
    expect(await viewOf('Read deploy log')).toBeInTheDocument();
  });

  it('a list read before the ask is read again once, however often it falls behind', async () => {
    const refresh = vi.fn();
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [], finished: finishedOf({ count: 0, readAt: 1, refresh }) });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    for (let i = 0; i < 3; i++) {
      change((l) => ({ ...l, finished: { ...l.finished, settled: false } }));
      change((l) => ({ ...l, finished: { ...l.finished, settled: true } }));
    }
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe('an address of a task not among the open ones', () => {
  it('reads older finished pages up to a budget, then offers to search older ones (another budget), never "unavailable"', async () => {
    const more = vi.fn();
    await show('/bots?sel=bot-a&tab=work&wsel=s-old', { delegates: [], finished: finishedOf({ count: 500, canMore: true, more }) });
    expect(await screen.findByText(strings['task.view.older'])).toBeInTheDocument();
    expect(more).toHaveBeenCalledTimes(8);
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['task.view.searchOlder'] }));
    expect(await screen.findByText(strings['task.view.older'])).toBeInTheDocument();
    expect(more).toHaveBeenCalledTimes(16);
  });

  it('every finished task read (the rows as many as the count) and not there: unavailable', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-old', { delegates: [], finished: finishedOf({ count: 2, rows: [done('f1', 'One'), done('f2', 'Two')] }) });
    expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
  });

  it('reads that do not add up are read again once; still not adding up, that is a failure (Try again reads again), never "unavailable"', async () => {
    const refresh = vi.fn();
    await show('/bots?sel=bot-a&tab=work&wsel=s-old', { delegates: [], finished: finishedOf({ count: 3, rows: [], complete: false, settled: true, readAt: 1, refresh }) });
    const view = await viewOf(strings['task.view.title']);
    expect(refresh).toHaveBeenCalledOnce();
    expect(within(view).queryByText(strings['task.view.missing'])).toBeNull();
    expect(within(view).queryByRole('button', { name: 'Try again' })).toBeNull();
    // The count is answered again, the rows still short of it.
    change((l) => ({ ...l, finished: { ...l.finished, readAt: 2 } }));
    await userEvent.click(await within(view).findByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
  });

  it('after a failed refresh of the open tasks the lookup says the failure (Try again), never "unavailable"; the tab warns with no rows', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-old', { delegates: [], finished: finishedOf({ count: 0 }), staleError: new Error('server') });
    const view = await viewOf(strings['task.view.title']);
    expect(await within(view).findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
    expect(screen.getAllByText(strings['bg.stale']).length).toBeGreaterThan(0);
  });

  it('a failed refresh of the open tasks comes before a search of the finished ones: no paging, the failure said', async () => {
    const more = vi.fn();
    await show('/bots?sel=bot-a&tab=work&wsel=s-old', { delegates: [], finished: finishedOf({ count: 500, canMore: true, more }), staleError: new Error('server') });
    const view = await viewOf(strings['task.view.title']);
    expect(await within(view).findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(within(view).queryByText(strings['task.view.older'])).toBeNull();
    expect(more).not.toHaveBeenCalled();
  });

  it('a task shown from a list whose refresh failed says it may be out of date and offers no Message or Stop', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf(), staleError: new Error('server') });
    const view = await viewOf('Read deploy log');
    expect(within(view).getByText(strings['bg.stale'])).toBeInTheDocument();
    expect(within(view).queryByRole('button', { name: strings['task.message'] })).toBeNull();
    expect(within(view).queryByRole('button', { name: strings['work.stopMenu'] })).toBeNull();
  });

  it('after a failed refresh, the task found among the finished ones wins over the out-of-date open row', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf({ count: 1, rows: [{ ...task, state: 'closed' }] }), staleError: new Error('server') });
    const view = await viewOf('Read deploy log');
    expect(within(view).queryByText(strings['bg.stale'])).toBeNull();
    expect(within(view).queryByRole('button', { name: strings['work.stopMenu'] })).toBeNull();
  });

  it('absence is read only from reads made since the task was asked for: older ones are read again first, then "unavailable"', async () => {
    const onRefresh = vi.fn();
    const refresh = vi.fn();
    // The open list and the count were read before the view opened (cached): they may miss a task that started or finished since.
    await show('/bots?sel=bot-a&tab=work&wsel=s-new', { delegates: [], readAt: 1, onRefresh, finished: finishedOf({ count: 0, readAt: 1, refresh }) });
    const view = await viewOf(strings['task.view.title']);
    // The open list first; the finished tasks are read once it answered without the task.
    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
    expect(refresh).not.toHaveBeenCalled();
    change((l) => ({ ...l, readAt: NOW_READ }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(within(view).queryByText(strings['task.view.missing'])).toBeNull();
    // Both answered again: only then is the task said to be unavailable.
    change((l) => ({ ...l, finished: { ...l.finished, readAt: NOW_READ + 50 } }));
    expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('finished tasks answered just before the open list are read once more, and later polls of the open list never undo that', async () => {
    const onRefresh = vi.fn();
    const refresh = vi.fn();
    await show('/bots?sel=bot-a&tab=work&wsel=s-new', { delegates: [], readAt: 1, onRefresh, finished: finishedOf({ count: 0, readAt: 1, refresh }) });
    const view = await viewOf(strings['task.view.title']);
    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
    // A poll of the finished tasks answers 100 ms before the open list does.
    change((l) => ({ ...l, finished: { ...l.finished, readAt: NOW_READ - 100 } }));
    change((l) => ({ ...l, readAt: NOW_READ }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(within(view).queryByText(strings['task.view.missing'])).toBeNull();
    // The open list is polled again before the finished tasks answer: they are still newer than the first list without the task.
    change((l) => ({ ...l, readAt: NOW_READ + 10_000 }));
    change((l) => ({ ...l, finished: { ...l.finished, readAt: NOW_READ + 200 } }));
    expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('a read counts from when it was sent: an open list out at the ask, then a finished read out while the open list answered, prove nothing', async () => {
    const onRefresh = vi.fn();
    const refresh = vi.fn();
    // The poll of the open list is out when the task is asked for: nothing is asked for on top of it.
    await show('/bots?sel=bot-a&tab=work&wsel=s-new', { delegates: [], readAt: 1, readFrom: 1, fetching: true, onRefresh, finished: finishedOf({ count: 0, readAt: 1, refresh }) });
    await viewOf(strings['task.view.title']);
    expect(onRefresh).not.toHaveBeenCalled();
    // It answers after the ask, but was sent before it: read once more, the finished tasks not yet.
    change((l) => ({ ...l, readAt: NOW_READ, readFrom: 2, fetching: false }));
    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
    // The one sent since answers at +200; a poll of the finished tasks was sent at +100, before that answer.
    change((l) => ({ ...l, readAt: NOW_READ + 200, readFrom: NOW_READ + 50, finished: { ...l.finished, readAt: NOW_READ + 100 } }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
    change((l) => ({ ...l, finished: { ...l.finished, readAt: NOW_READ + 201 } }));
    expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('an open list whose read was sent in the very millisecond of the ask is no proof: read once more, then "unavailable"', async () => {
    const onRefresh = vi.fn();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    try {
      await show('/bots?sel=bot-a&tab=work&wsel=s-new', { delegates: [], readAt: 1_800_000_000_000, onRefresh, finished: finishedOf({ count: 0 }) });
      await viewOf(strings['task.view.title']);
      await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
      expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
      change((l) => ({ ...l, readAt: 1_800_000_000_001 }));
      expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
      expect(onRefresh).toHaveBeenCalledOnce();
    } finally {
      clock.mockRestore();
    }
  });

  it('a re-read sent in the ask\'s own millisecond earns one more; answers that stay older than the ask (a clock set back) are never asked for one after another', async () => {
    const onRefresh = vi.fn();
    const T = 1_800_000_000_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(T);
    try {
      await show('/bots?sel=bot-a&tab=work&wsel=s-new', { delegates: [], readAt: 1, onRefresh, finished: finishedOf({ count: 0 }) });
      await viewOf(strings['task.view.title']);
      await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
      change((l) => ({ ...l, readAt: T }));
      await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(2));
      change((l) => ({ ...l, readAt: T + 1 }));
      expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
      // Proved: polls whose times fall before the ask ask for nothing and undo nothing.
      for (let i = 1; i <= 4; i++) change((l) => ({ ...l, readAt: T - 5000 + i }));
      expect(onRefresh).toHaveBeenCalledTimes(2);
      expect(screen.getByText(strings['task.view.missing'])).toBeInTheDocument();
    } finally {
      clock.mockRestore();
    }
  });

  it('not proved yet, a clock set back does not start one read after another either', async () => {
    const onRefresh = vi.fn();
    await show('/bots?sel=bot-a&tab=work&wsel=s-new', { delegates: [], readAt: 1, onRefresh, finished: finishedOf({ count: 0 }) });
    await viewOf(strings['task.view.title']);
    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
    for (let i = 2; i <= 6; i++) change((l) => ({ ...l, readAt: i }));
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
    change((l) => ({ ...l, readAt: NOW_READ }));
    expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
  });

  it('the refreshed open list with the task in it opens the task (never "unavailable" in between)', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [], readAt: 1, finished: finishedOf({ count: 0 }) });
    await viewOf(strings['task.view.title']);
    change((l) => ({ ...l, delegates: [task], readAt: NOW_READ }));
    expect(await viewOf('Read deploy log')).toBeInTheDocument();
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
  });

  it('after a failed refresh, a task found finished stays finished when a new finish moves the pages (never the old open row)', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf({ count: 1, rows: [{ ...task, state: 'closed' }] }), staleError: new Error('server') });
    const view = await viewOf('Read deploy log');
    expect(within(view).getByText(strings['work.state.closed'])).toBeInTheDocument();
    change((l) => ({ ...l, finished: { ...l.finished, count: 11, rows: [done('f11', 'Newest')], canMore: true, complete: false } }));
    expect(await viewOf('Read deploy log')).toBeInTheDocument();
    expect(within(view).getByText(strings['work.state.closed'])).toBeInTheDocument();
    expect(within(view).queryByText(strings['bg.stale'])).toBeNull();
    expect(within(view).queryByText(strings['work.state.working'])).toBeNull();
  });

  it('moving straight from one finished task to another keeps the second through a page shift', async () => {
    const router = await show('/bots?sel=bot-a&tab=work&wsel=f9', { delegates: [], finished: finishedOf({ count: 20, rows: [done('f9', 'Ninth'), done('f8', 'Eighth')], complete: false, canMore: false }) });
    expect(await viewOf('Ninth')).toBeInTheDocument();
    await act(async () => router.history.push('/bots?sel=bot-a&tab=work&wsel=f8'));
    expect(await viewOf('Eighth')).toBeInTheDocument();
    change((l) => ({ ...l, finished: { ...l.finished, count: 21, rows: [done('f21', 'Newest')], canMore: true } }));
    expect(await viewOf('Eighth')).toBeInTheDocument();
    expect(screen.queryByText(strings['task.view.older'])).toBeNull();
  });

  it('a finished task found stays shown while a new finish moves the pages under it', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=f9', { delegates: [], finished: finishedOf({ count: 100, rows: [done('f9', 'Old report')], canMore: false }) });
    expect(await viewOf('Old report')).toBeInTheDocument();
    // Count 101: the window of pages read moved; the row is not among them any more, older pages are left.
    change((l) => ({ ...l, finished: { ...l.finished, count: 101, rows: [done('f10', 'Newest')], canMore: true, complete: false } }));
    expect(await viewOf('Old report')).toBeInTheDocument();
    expect(screen.queryByText(strings['task.view.older'])).toBeNull();
  });
});

describe('a list whose last refresh failed acts on nothing', () => {
  const messageName = strings['task.messageOne'].replace('{{title}}', 'Read deploy log');
  it('its rows offer no Message (a fresh list does)', async () => {
    await show('/bots?sel=bot-a&tab=work', { delegates: [task], finished: finishedOf() });
    expect(await screen.findByRole('button', { name: messageName })).toBeInTheDocument();
    change((l) => ({ ...l, staleError: new Error('server') }));
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: messageName })).toBeNull());
  });

  it('a Stop confirm asked before the refresh failed is withdrawn, unsent', async () => {
    const run = vi.fn(async () => ({ outcome: 'done' }));
    const stopSpy = { ...stop, run } as unknown as Stop;
    function StopHost(initial: Lists) {
      const [l, set] = useState(initial);
      setLists = set;
      return <WorkTab delegates={l.delegates} computers={[]} stop={stopSpy} canStop finished={l.finished} staleError={l.staleError} readAt={NOW_READ} view={host} />;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: () => <StopHost delegates={[task]} finished={finishedOf()} /> }), history: createMemoryHistory({ initialEntries: ['/bots?sel=bot-a&tab=work&wsel=s-1'] }) });
    await act(async () => {
      render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
      await router.load();
    });
    const view = await viewOf('Read deploy log');
    await userEvent.click(within(view).getByRole('button', { name: strings['work.stopMenu'] }));
    expect(await screen.findByRole('alertdialog', { name: strings['work.stopTitle'] })).toBeInTheDocument();
    change((l) => ({ ...l, staleError: new Error('server') }));
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog', { name: strings['work.stopTitle'] })).toBeNull());
    expect(run).not.toHaveBeenCalled();
  });
});

describe('a task that leaves the open list while shown', () => {
  it('stays shown, said so, while the finished tasks are read again; another Bot drops it', async () => {
    const refresh = vi.fn();
    const router = await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf({ count: 3, refresh }) });
    const view = await viewOf('Read deploy log');
    expect(screen.queryByText(strings['task.view.leaving'])).toBeNull();
    // The view's body as drawn while the task was open: the same node once it is kept (nothing in between drops and redraws it).
    const facts = within(view).getByText(strings['task.view.factState']);
    change((l) => ({ ...l, delegates: [] }));
    expect(await screen.findByText(strings['task.view.leaving'])).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Read deploy log' })).toBeInTheDocument();
    expect(within(view).getByText(strings['task.view.factState'])).toBe(facts);
    expect(refresh).toHaveBeenCalledOnce();
    // Nothing that acts on it while kept.
    expect(screen.queryByRole('button', { name: strings['task.message'] })).toBeNull();
    // The same address on another Bot is that Bot's: the kept task is not carried over.
    await act(async () => router.history.push('/bots?sel=bot-b&tab=work&wsel=s-1'));
    expect(screen.queryByRole('dialog', { name: 'Read deploy log' })).toBeNull();
  });

  it('closing the view drops it: reopened, it is looked for again', async () => {
    const router = await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf({ count: 0 }) });
    expect(await viewOf('Read deploy log')).toBeInTheDocument();
    change((l) => ({ ...l, delegates: [] }));
    expect(await screen.findByText(strings['task.view.leaving'])).toBeInTheDocument();
    await act(async () => router.history.push('/bots?sel=bot-a&tab=work'));
    await act(async () => router.history.push('/bots?sel=bot-a&tab=work&wsel=s-1'));
    expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
    expect(screen.queryByText(strings['task.view.leaving'])).toBeNull();
  });

  it('a failed read ends it for good: the failure is said, and a retry that succeeds without the task never brings it back', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf({ count: 0 }) });
    expect(await viewOf('Read deploy log')).toBeInTheDocument();
    change((l) => ({ ...l, delegates: [] }));
    expect(await screen.findByText(strings['task.view.leaving'])).toBeInTheDocument();
    change((l) => ({ ...l, finished: { ...l.finished, error: true } }));
    const view = await viewOf(strings['task.view.title']);
    expect(await within(view).findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(strings['task.view.leaving'])).toBeNull();
    // The retry succeeds; every finished task read, the task not among them.
    change((l) => ({ ...l, finished: { ...l.finished, error: false } }));
    expect(await screen.findByText(strings['task.view.missing'])).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Read deploy log' })).toBeNull();
    expect(screen.queryByText(strings['task.view.leaving'])).toBeNull();
  });

  it('is kept for 30 seconds from when it left, however often the tab draws meanwhile', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf({ count: 3 }) });
    expect(await viewOf('Read deploy log')).toBeInTheDocument();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      change((l) => ({ ...l, delegates: [] }));
      expect(screen.getByText(strings['task.view.leaving'])).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(20_000));
      // A read that changes nothing for the task draws the tab again: the deadline stays where it was.
      change((l) => ({ ...l, finished: { ...l.finished, readAt: (l.finished.readAt ?? 0) + 1 } }));
      act(() => vi.advanceTimersByTime(9_999));
      expect(screen.getByText(strings['task.view.leaving'])).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(1));
      expect(screen.queryByText(strings['task.view.leaving'])).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('found among the finished ones, it is that row from then on (the kept one is gone)', async () => {
    await show('/bots?sel=bot-a&tab=work&wsel=s-1', { delegates: [task], finished: finishedOf({ count: 0 }) });
    expect(await viewOf('Read deploy log')).toBeInTheDocument();
    change((l) => ({ ...l, delegates: [] }));
    expect(await screen.findByText(strings['task.view.leaving'])).toBeInTheDocument();
    change((l) => ({ ...l, finished: { ...l.finished, count: 1, rows: [{ ...task, state: 'closed' }] } }));
    expect(await viewOf('Read deploy log')).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByText(strings['task.view.leaving'])).toBeNull());
  });
});
