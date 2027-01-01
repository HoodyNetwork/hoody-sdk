// TODOs list + thread on a live page: the real core over a fake fetch. Tabs come from each todo's state, lease,
// question and snooze; the thread shows the timeline and the proposed runs; when the store cursor moves past the
// list's, the list and the open todo are read again. It sends nothing (every request is a GET).
// eslint-disable-next-line no-restricted-imports -- a router harness for the list's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { queryClient } from '@core';
import { boot, calls, onFetch, settle } from '@core/test/env';
import { interpolate } from '@kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TodosList } from './List';
import { TodoStatePill } from './Thread';
import strings from './List.strings.en.json';
import actionStrings from './Actions.strings.en.json';
import newStrings from './New.strings.en.json';
import cardStrings from '../cards.strings.en.json';
import kitStrings from '@kit/strings.en.json';
import aiStrings from '../../strings.en.json';
import { answerParts } from '../../faq.testing';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
/** The To do tab, named: something waits in these lists, so the page itself would open on Waiting for you. */
const OPEN = '/ai/auto/todos?tab=open';
const todo = (o: Record<string, unknown>) => ({ num: 1, state: 'ready', priority: 2, rank: 1, cwd: '/w', source: { kind: 'manual' }, created_at: '2026-10-27T08:00:00Z', updated_at: '2026-10-27T09:00:00Z', realm: R1, revision: 1, ...o });
let items: Array<Record<string, unknown>> = [];
let listRev = 3;
let storeRev = 3;
/** The last page the agent answers; the ones after it fail. */
let lastPage = Infinity;
/** One page that fails by itself. */
let badPage: number | null = null;
/** One page whose answer does not come during the test. */
let slowPage: number | null = null;
/** What happens on the computer as a page is asked for. */
let onPage: ((page: number) => void) | null = null;
let full: Record<string, object> = {};
let listReply: { status: number; body: unknown } | null = null;
let revReply: { status: number; body: unknown } | null = null;

const path = (u: string) => new URL(u).pathname;
const listCalls = () => calls.filter((c) => path(c.url).endsWith('/agent/todos'));
const todoCalls = () => calls.filter((c) => /\/agent\/todos\/todo_/.test(path(c.url)));
const flush = async () => {
  for (let i = 0; i < 20; i++) await act(async () => { await settle(); });
};
async function show(at = '/ai/auto/todos') {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <TodosList computer="atlas" /> }),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await flush();
  return router;
}

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  listRev = 3;
  storeRev = 3;
  lastPage = Infinity;
  badPage = null;
  slowPage = null;
  onPage = null;
  listReply = null;
  revReply = null;
  items = [
    todo({ id: 'todo_a', num: 1, title: 'Rotate the staging credentials' }),
    todo({ id: 'todo_b', num: 2, title: 'Pick the backup region', needs_human: true, question_for_human: 'Singapore or Frankfurt?' }),
    todo({ id: 'todo_c', num: 3, title: 'Upgrade the database', state: 'in_progress', lease: { daemon_id: 'd', acquired_at: 'x', expires_at: 'y' } }),
    todo({ id: 'todo_d', num: 4, title: 'Renew the domain', wake_at: '2099-01-01T00:00:00Z' }),
    todo({ id: 'todo_e', num: 5, title: 'Write the release notes', state: 'done', closed_at: '2026-10-26T00:00:00Z' }),
  ];
  full = {
    todo_a: { ...items[0], body: 'Use the vault for the new ones.', timeline: [
      { id: 'e1', ts: '2026-10-27T08:00:00Z', kind: 'filed', actor: { kind: 'human' } },
      { id: 'e2', ts: '2026-10-27T08:30:00Z', kind: 'proposal', actor: { kind: 'orchestrator' }, body: 'I can run this with implementer.' },
    ], proposals: [{ id: 'prop_1', action: 'run_worker', agent: 'implementer', prompt: 'Rotate them', status: 'pending', todo_revision: 1, created_at: 'x', expires_at: 'y' }] },
  };
  onFetch((c) => {
    const p = path(c.url);
    if (p.endsWith('/agent/todos') && listReply) return listReply;
    if (p.endsWith('/agent/todos')) {
      const q = new URL(c.url).searchParams, page = Number(q.get('page') ?? 1), limit = Number(q.get('limit') ?? 0) || items.length;
      onPage?.(page);
      if (page > lastPage || page === badPage) return { status: 500, body: { error: 'no', code: 'internal' } };
      return { status: 200, ...(page === slowPage ? { delayMs: 60_000 } : {}), body: { items: items.slice((page - 1) * limit, page * limit), meta: { total: items.length }, revision: listRev } };
    }
    if (p.endsWith('/agent/todos/revision') && revReply) return revReply;
    if (p.endsWith('/agent/todos/revision')) return { status: 200, body: { revision: storeRev } };
    const m = /\/agent\/todos\/([^/]+)$/.exec(p);
    if (m) {
      const t = full[m[1]!];
      return t ? { status: 200, body: { status: 'ok', todo: t } } : { status: 404, body: { error: 'not found', code: 'not_found' } };
    }
    return { status: 404, body: {} };
  });
});
afterEach(() => cleanup());

const rowsShown = () => screen.queryAllByRole('row').map((r) => r.textContent ?? '');

describe('TODOs list', () => {
  const many = () => [...items, ...Array.from({ length: 1200 }, (_, i) => todo({ id: `todo_many${i}`, num: 10 + i, title: `Closed ${i}`, state: 'done', closed_at: '2026-10-26T00:00:00Z', body: 'x'.repeat(1000) }))];
  const countOn = (tab: 'waiting' | 'done') => screen.getByRole('button', { name: new RegExp(`^${strings[`tab.${tab}`]} `) }).textContent?.replace(strings[`tab.${tab}`], '').trim();

  it('a list of more than a megabyte is read in pages, to its end: then the numbers stand and nothing says that some are missing', async () => {
    items = many();
    await show();
    expect(rowsShown().some((r) => r.includes('Pick the backup region'))).toBe(true);
    expect(listCalls().map((c) => new URL(c.url).searchParams.get('page'))).toEqual(['1', '2', '3']);
    expect(countOn('done')).toBe('1201');
    expect(screen.queryByText(/of 1205/)).toBeNull();
  });

  it('a later page that cannot be read: what is there stays, the page says how much it is and claims no number; Try again reads the rest', async () => {
    items = many();
    lastPage = 1;
    await show();
    expect(rowsShown().some((r) => r.includes('Pick the backup region'))).toBe(true);
    expect(screen.getByText(interpolate(strings['rest.failed'], { n: 500, total: 1205 }))).toBeInTheDocument();
    expect(countOn('done')).toBe('…');
    lastPage = Infinity;
    const before = listCalls().length;
    await userEvent.click(screen.getByRole('button', { name: strings.retry }));
    await flush();
    expect(countOn('done')).toBe('1201');
    expect(screen.queryByText(/of 1205/)).toBeNull();
    // Only what was missing is read; the page that is here is not read again.
    expect(listCalls().slice(before).map((c) => new URL(c.url).searchParams.get('page'))).toEqual(['2', '3']);
  });

  it('a TODO that is not among the pages read is never said to be gone', async () => {
    items = many();
    lastPage = 1;
    await show(`/ai/auto/todos?tab=done&sel=${R1}%2Ftodo_many1100`);
    expect(screen.queryByText(strings['t.notFound'])).toBeNull();
    expect(screen.getByText(strings['t.error'])).toBeInTheDocument();
  });

  const poll = async () => {
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
    await flush();
  };
  const pagesAsked = () => listCalls().map((c) => new URL(c.url).searchParams.get('page'));

  it('a TODO removed between two pages: none is lost, and the numbers stand only once all pages are of one moment', async () => {
    items = many();
    let gone = false;
    onPage = (page) => {
      if (page !== 2 || gone) return;
      gone = true;
      // One of the first page goes: the first of page two moves to page one, which has been read already.
      items = items.filter((x) => x.id !== 'todo_many0');
      listRev = 4; // the poll has not seen it: the pages alone say it
    };
    await show('/ai/auto/todos?tab=done');
    expect(gone).toBe(true);
    // The first page once more, and nothing twice: the poll's older cursor has none of it read again.
    expect(pagesAsked()).toEqual(['1', '2', '3', '1']);
    expect(countOn('done')).toBe('1200');
    await userEvent.type(screen.getByRole('searchbox'), 'Closed 495');
    await flush();
    expect(rowsShown().some((r) => r.includes('Closed 495'))).toBe(true);
  });

  it('a search while part of the list is missing never says that nothing matches', async () => {
    items = many();
    lastPage = 1;
    await show('/ai/auto/todos?tab=done');
    await userEvent.type(screen.getByRole('searchbox'), 'Closed 1100');
    await flush();
    expect(screen.queryByText(strings.noMatch)).toBeNull();
    expect(screen.getAllByText(interpolate(strings['rest.failed'], { n: 500, total: 1205 })).length).toBeGreaterThan(0);
    lastPage = Infinity;
    await userEvent.click(screen.getByRole('button', { name: strings.retry }));
    await flush();
    expect(rowsShown().some((r) => r.includes('Closed 1100'))).toBe(true);
    await userEvent.type(screen.getByRole('searchbox'), ' nowhere');
    await flush();
    expect(screen.getByText(strings.noMatch)).toBeInTheDocument();
  });

  it('a page that is here and cannot be read again: the list and its numbers stay, and it is said to be perhaps out of date', async () => {
    items = many();
    await show();
    lastPage = 2;
    listRev = storeRev = 4;
    await poll();
    expect(countOn('done')).toBe('1201');
    expect(screen.queryByText(/of 1205/)).toBeNull();
    expect(screen.getByText(strings.pollFailed)).toBeInTheDocument();
    lastPage = Infinity;
    items = items.filter((x) => x.id !== 'todo_many1100');
    await userEvent.click(screen.getByRole('button', { name: strings.retry }));
    await flush();
    expect(screen.queryByText(strings.pollFailed)).toBeNull();
    expect(countOn('done')).toBe('1200');
  });

  it('a list of one page that grows into two keeps its numbers until the second is read', async () => {
    const all = many();
    items = all.slice(0, 500);
    await show();
    expect(countOn('done')).toBe('496');
    items = all.slice(0, 501);
    listRev = storeRev = 4;
    lastPage = 1;
    await poll();
    expect(countOn('done')).toBe('496');
    expect(screen.getByText(strings.pollFailed)).toBeInTheDocument();
    lastPage = Infinity;
    await userEvent.click(screen.getByRole('button', { name: strings.retry }));
    await flush();
    expect(countOn('done')).toBe('497');
  });

  it.each([1, 2])('a first reading that fails as page %i is read again: a search says neither that it is still being read nor that nothing matches', async (failing) => {
    items = many();
    let third = false;
    onPage = (page) => {
      if (page === 3) { third = true; listRev = 4; }
      else if (page === failing && third) badPage = failing;
    };
    await show('/ai/auto/todos?tab=done');
    expect(countOn('done')).toBe('…');
    expect(screen.queryByText(/of 1205/)).toBeNull();
    await userEvent.type(screen.getByRole('searchbox'), 'nowhere');
    await flush();
    // Page 1 is the list's own read: the table says that it failed. A later one: what is shown may be out of date.
    if (failing === 2) expect(screen.getAllByText(strings.pollFailed).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: strings.retry }).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings.noMatch)).toBeNull();
    expect(screen.queryByText(/of 1205/)).toBeNull();
  });

  it('a list that is read again before the poll has seen the change has the open TODO read again too, once', async () => {
    await show(`${OPEN}&sel=${R1}%2Ftodo_a`);
    expect(screen.getByText('Use the vault for the new ones.')).toBeInTheDocument();
    const before = todoCalls().length;
    full.todo_a = { ...full.todo_a, body: 'Use the new vault.' };
    listRev = storeRev = 4;
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => /auto\.todos"/.test(JSON.stringify(q.queryKey)) }); });
    await flush();
    expect(screen.getByText('Use the new vault.')).toBeInTheDocument();
    await poll();
    expect(todoCalls().length).toBe(before + 1);
  });

  it('a list that cannot be read for one poll and answers later at a newer cursor has the open TODO read after it', async () => {
    await show(`${OPEN}&sel=${R1}%2Ftodo_a`);
    storeRev = 4;
    badPage = 1;
    await poll();
    full.todo_a = { ...full.todo_a, body: 'Use the vault in Frankfurt.' };
    listRev = storeRev = 5;
    badPage = null;
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => /auto\.todos"/.test(JSON.stringify(q.queryKey)) }); });
    await flush();
    await poll();
    expect(screen.getByText('Use the vault in Frankfurt.')).toBeInTheDocument();
  });

  it('a poll that fails while the first reading still goes on: the page goes on saying that the rest is being read', async () => {
    items = many();
    revReply = { status: 500, body: { error: 'no', code: 'internal' } };
    slowPage = 3;
    await show('/ai/auto/todos?tab=done');
    expect(pagesAsked()).toEqual(['1', '2', '3']);
    expect(screen.getByText(strings.pollFailed)).toBeInTheDocument();
    expect(screen.getByText(interpolate(strings['rest.reading'], { n: 1000, total: 1205 }))).toBeInTheDocument();
  });

  it('an older agent that knows no pages is asked once', async () => {
    items = many();
    listReply = { status: 200, body: { items, meta: { total: items.length }, revision: 3 } };
    await show();
    expect(pagesAsked()).toEqual(['1']);
    expect(countOn('done')).toBe('1201');
  });

  it('the store moved: every page is read again', async () => {
    items = many();
    await show();
    items = items.map((x) => (x.id === 'todo_many1100' ? { ...x, state: 'ready', closed_at: undefined } : x));
    listRev = 4;
    storeRev = 4;
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
    await flush();
    expect(countOn('done')).toBe('1200');
  });

  it('what waits for the person is the first tab when something waits: it holds only that, with what is asked under the title', async () => {
    await show();
    const row = rowsShown().find((r) => r.includes('Pick the backup region')) ?? '';
    expect(row).toContain('Singapore or Frankfurt?');
    expect(row).toContain(cardStrings['todo.ask']);
    // The answer is given right there.
    expect(screen.getByRole('textbox', { name: cardStrings['todo.your'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: cardStrings['todo.send'] })).toBeInTheDocument();
    for (const other of ['Rotate the staging credentials', 'Upgrade the database', 'Renew the domain', 'Write the release notes']) expect(screen.queryByText(other)).toBeNull();
  });

  it('To do is the first tab when nothing waits, and holds only open todos: the priority in words, the first line of the details', async () => {
    items = items.filter((x) => x.id !== 'todo_b');
    items[0] = { ...items[0], priority: 0, body: 'Use the vault for the new ones.\nThen tell the team.' };
    await show();
    const row = rowsShown().find((r) => r.includes('Rotate the staging credentials')) ?? '';
    expect(row).toContain('Urgent');
    expect(row).toContain(strings['st.ready']);
    expect(row).toContain('Use the vault for the new ones.');
    expect(row).not.toContain('Then tell the team.');
    for (const other of ['Upgrade the database', 'Renew the domain', 'Write the release notes']) expect(screen.queryByText(other)).toBeNull();
  });

  it('no TODO at all: the page says what one is good for and offers the one New TODO, which opens its form', async () => {
    items = [];
    await show();
    expect(await screen.findByText(strings['empty.title'])).toBeInTheDocument();
    expect(screen.getByText(strings['empty.body'])).toBeInTheDocument();
    const make = screen.getAllByRole('button', { name: newStrings.new });
    expect(make).toHaveLength(1);
    await userEvent.click(make[0]!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  });

  it.each([
    ['waiting', 'Pick the backup region', cardStrings['todo.ask']],
    ['running', 'Upgrade the database', strings['st.in_progress']],
    ['snoozed', 'Renew the domain', strings['tab.snoozed']],
    ['done', 'Write the release notes', strings['st.done']],
  ])('the %s tab (in the URL) holds its todo only, with what it is waiting on', async (tab, title, state) => {
    await show(`/ai/auto/todos?tab=${tab}`);
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.queryByText('Rotate the staging credentials')).toBeNull();
    const rows = rowsShown().filter((r) => r.includes('#'));
    expect(rows.length).toBe(1);
    expect(rows[0]).toContain(state);
  });

  it.each([
    ['snoozed', 'blocked', strings['st.blocked'], 0, false],
    ['snoozed', 'ready', strings['tab.snoozed'], 0, false],
    ['waiting', 'review', strings['st.review'], 0, false],
    // As its card says it: the question first, then finished work, then the runs.
    ['waiting', 'review', strings['st.review'], 1, false],
    ['waiting', 'review', strings['waiting.answer'], 1, true],
  ] as const)('a TODO on the tab %s that is %s says %s (%i runs wait, a question: %s)', (tab, state, words, pending, asks) => {
    render(<TodoStatePill tab={tab} needsHuman={asks} pending={pending} state={state} />);
    expect(screen.getByText(words)).toBeInTheDocument();
  });

  it('the thread shows the details, the proposed run with its status, and the activity in order', async () => {
    const router = await show(OPEN);
    await userEvent.click(screen.getByText('Rotate the staging credentials'));
    await flush();
    expect(router.state.location.search).toMatchObject({ sel: `${R1}/todo_a` });
    expect(screen.getByText('Use the vault for the new ones.')).toBeInTheDocument();
    // A waiting run is shown once, under "Runs that need your OK", with its yes and its no.
    expect(screen.getByRole('heading', { name: new RegExp(`^${actionStrings.proposals}`) })).toBeInTheDocument();
    expect(screen.getByText(interpolate(actionStrings.proposal, { agent: 'implementer' }))).toBeInTheDocument();
    for (const answer of [actionStrings['a.approve'], actionStrings['a.deny']]) expect(screen.getByRole('button', { name: new RegExp(`^${answer}: `) })).toBeInTheDocument();
    expect(screen.queryByText(interpolate(strings['t.proposal'], { agent: 'implementer' }))).toBeNull();
    const lines = screen.getAllByText(/ by (a person|an agent)$/).map((x) => x.textContent);
    expect(lines).toEqual([
      interpolate(strings.by, { what: strings['k.filed'], who: strings['a.human'] }),
      interpolate(strings.by, { what: strings['k.proposal'], who: strings['a.agent'] }),
    ]);
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  });

  it('a todo waiting only on a proposed run is on Waiting for you, not To do, and says so; one an agent also asks about says it needs your answer', async () => {
    items = [
      ...items,
      todo({ id: 'todo_p', num: 6, title: 'Clear the old build cache', pending_proposals: 1 }),
      todo({ id: 'todo_q', num: 7, title: 'Rebuild the search index', pending_proposals: 2 }),
      todo({ id: 'todo_r', num: 8, title: 'Move the logs bucket', pending_proposals: 1, needs_human: true, question_for_human: 'Which region?' }),
    ];
    await show(OPEN);
    for (const title of ['Clear the old build cache', 'Rebuild the search index', 'Move the logs bucket']) expect(screen.queryByText(title)).toBeNull();
    cleanup();
    await show('/ai/auto/todos?tab=waiting');
    const row = (title: string) => rowsShown().find((r) => r.includes(title)) ?? '';
    expect(row('Clear the old build cache')).toContain(cardStrings['todo.asks_one']);
    expect(row('Rebuild the search index')).toContain(interpolate(cardStrings['todo.asks_other'], { count: 2 }));
    expect(row('Move the logs bucket')).toContain(cardStrings['todo.ask']);
    expect(row('Move the logs bucket')).not.toContain(cardStrings['todo.asks_one']);
  });

  it('a list row whose pending_proposals is malformed fails the read: never shown as nothing waiting', async () => {
    items = [...items, todo({ id: 'todo_p', num: 6, title: 'Clear the old build cache', pending_proposals: -1 })];
    await show('/ai/auto/todos?tab=waiting');
    expect(await screen.findByText(strings['error.title'])).toBeInTheDocument();
    expect(screen.queryByText('Pick the backup region')).toBeNull();
  });

  it('what triage asks shows on a waiting todo', async () => {
    await show(`/ai/auto/todos?tab=waiting&sel=${encodeURIComponent(`${R1}/todo_b`)}`);
    expect(await screen.findByRole('heading', { name: 'Pick the backup region' })).toBeInTheDocument();
    expect(screen.getByText(strings['t.question'])).toBeInTheDocument();
    // The open TODO has the page alone: the question stands there once.
    expect(screen.getAllByText('Singapore or Frankfurt?')).toHaveLength(1);
  });

  it('a moved store cursor reads the list and the open todo again, once per new cursor', async () => {
    await show(`/ai/auto/todos?sel=${encodeURIComponent(`${R1}/todo_a`)}`);
    const lists = listCalls().length;
    const reads = todoCalls().length;
    expect(lists).toBe(1);
    // The store moved: the list answers at the new cursor.
    storeRev = 4;
    listRev = 4;
    items[0] = { ...items[0], title: 'Rotate the staging and prod credentials' };
    full.todo_a = { ...(full.todo_a as object), title: 'Rotate the staging and prod credentials' };
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
    await flush();
    expect(listCalls().length).toBe(lists + 1);
    expect(todoCalls().length).toBe(reads + 1);
    expect(screen.getAllByText('Rotate the staging and prod credentials').length).toBeGreaterThan(0);
    // The same cursor again: nothing more is read.
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
    await flush();
    expect(listCalls().length).toBe(lists + 1);
  });

  it('an answer that is not a listing fails the read: never "nothing open"', async () => {
    listReply = { status: 200, body: { meta: {}, revision: 3 } };
    await show();
    expect(await screen.findByText(strings['error.title'])).toBeInTheDocument();
    for (const none of ['empty.open', 'empty.title'] as const) expect(screen.queryByText(strings[none])).toBeNull();
  });

  it('a TODO that cannot be read says so; it never shows as a TODO with no activity', async () => {
    await show(`/ai/auto/todos?sel=${encodeURIComponent(`${R1}/todo_d`)}&tab=snoozed`);
    expect(await screen.findByText(strings['t.error'])).toBeInTheDocument();
    expect(screen.queryByText(strings['t.empty'])).toBeNull();
  });

  it('a list member that is not a todo fails the read: never "nothing open"', async () => {
    listReply = { status: 200, body: { items: [{ title: 'no id' }], meta: { total: 1 }, revision: 3 } };
    await show();
    expect(await screen.findByText(strings['error.title'])).toBeInTheDocument();
    for (const none of ['empty.open', 'empty.title'] as const) expect(screen.queryByText(strings[none])).toBeNull();
  });

  it('a thread whose timeline is malformed says it could not be read, never "no activity"', async () => {
    full.todo_a = { ...(full.todo_a as object), timeline: 'x' };
    await show(`/ai/auto/todos?sel=${encodeURIComponent(`${R1}/todo_a`)}`);
    expect(await screen.findByText(strings['t.error'])).toBeInTheDocument();
    expect(screen.queryByText(strings['t.empty'])).toBeNull();
  });

  it('a thread whose timeline and proposals are null says it could not be read, never "no activity"', async () => {
    full.todo_a = { ...(full.todo_a as object), timeline: null, proposals: null };
    await show(`/ai/auto/todos?sel=${encodeURIComponent(`${R1}/todo_a`)}`);
    expect(await screen.findByText(strings['t.error'])).toBeInTheDocument();
    expect(screen.queryByText(strings['t.empty'])).toBeNull();
    expect(screen.queryByText(strings['t.proposals'])).toBeNull();
  });

  it('a poll cursor that is not a number says it could not check for changes, with Try again; the rows stay', async () => {
    await show(OPEN);
    revReply = { status: 200, body: { revision: '4' } };
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
    await flush();
    expect(screen.getByText('Rotate the staging credentials')).toBeInTheDocument();
    expect(screen.getByText(strings.pollFailed)).toBeInTheDocument();
    expect(screen.queryByText(strings['error.title'])).toBeNull();
    revReply = null;
    await act(async () => { screen.getByRole('button', { name: strings.retry }).click(); });
    await flush();
    expect(screen.queryByText(strings.pollFailed)).toBeNull();
  });

  it('an empty list under a failed poll stays the empty state with the poll band, never "could not be read"', async () => {
    items = [];
    await show();
    revReply = { status: 500, body: { error: { code: 'internal_error', message: 'x' } } };
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
    await flush();
    expect(screen.queryByText(strings['error.title'])).toBeNull();
    expect(screen.getByText(strings.pollFailed)).toBeInTheDocument();
  });

  it('a state without any to-do says so, and offers no filter to clear', async () => {
    items = items.filter((x) => x.title !== 'Renew the domain');
    await show('/ai/auto/todos?tab=snoozed');
    expect(screen.getByText(strings['empty.snoozed'])).toBeInTheDocument();
    expect(screen.queryByText(strings.noMatch)).toBeNull();
  });

  it('one polled cursor re-reads once, even when the re-read list answers at a newer cursor', async () => {
    await show(`/ai/auto/todos?sel=${encodeURIComponent(`${R1}/todo_a`)}`);
    const lists = listCalls().length;
    const reads = todoCalls().length;
    storeRev = 4;
    listRev = 5; // another change landed while the list was read again
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
    await flush();
    expect(listCalls().length).toBe(lists + 1);
    expect(todoCalls().length).toBe(reads + 1);
  });

  it('a failed refresh keeps the rows already read', async () => {
    await show(OPEN);
    listReply = { status: 500, body: { error: 'boom', code: 'internal' } };
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('"auto.todos"') }); });
    await flush();
    expect(screen.getByText('Rotate the staging credentials')).toBeInTheDocument();
  });

  it('a list that still answers at the older cursor is read once for each new cursor, not on every poll', async () => {
    await show();
    storeRev = 4; // listRev stays 3: the list lags behind the store
    const poll = async () => {
      await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
      await flush();
    };
    await poll();
    expect(listCalls().length).toBe(2);
    await poll();
    await poll();
    expect(listCalls().length).toBe(2);
    storeRev = 5;
    await poll();
    expect(listCalls().length).toBe(3);
  });

  it('the questions of the page tell a to-do from a loop and a workflow too', async () => {
    await show();
    await userEvent.click(await screen.findByRole('button', { name: kitStrings['faq.title'] }));
    // The first question stands open.
    expect(await screen.findByRole('button', { name: aiStrings['faq.autoKinds.q'] })).toHaveAttribute('aria-expanded', 'true');
    for (const part of answerParts(interpolate(aiStrings['named.autoKinds'], { computer: 'atlas' }))) expect(part).toBeVisible();
  });

  describe('on a phone', () => {
    const real = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = ((query: string) => ({ matches: /max-width|width <|width <=/.test(query), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 390 });
    });
    afterEach(() => { window.matchMedia = real; delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth; });
    const mark = () => document.querySelector('[data-count-badge="accent"]');

    it('one filter beside the title holds every state with its count, and what waits keeps its mark while another state is shown', async () => {
      const waiting = items.filter((i) => i.needs_human === true).length;
      const router = await show();
      const filter = screen.getByRole('button', { name: `${strings['tab.waiting']} ${waiting}` });
      // The state that waits is the one shown: its count is in the words, once.
      expect(mark()).toBeNull();
      await userEvent.click(filter);
      await screen.findByText(cardStrings.refresh);
      // The filter's own words name the state shown too; the list names each once.
      const inList = (tab: 'open' | 'waiting' | 'running' | 'snoozed' | 'done') => screen.getAllByText(new RegExp(`^${strings[`tab.${tab}`]}\\s+\\d+$`)).filter((el) => !filter.contains(el));
      for (const tab of ['open', 'waiting', 'running', 'snoozed', 'done'] as const) expect(inList(tab)).toHaveLength(1);
      await userEvent.click(inList('done')[0]!);
      await flush();
      expect(router.state.location.searchStr).toContain('tab=done');
      expect(screen.getByText('Write the release notes')).toBeInTheDocument();
      expect(mark()?.textContent).toContain(`${strings['tab.waiting']} ${waiting}`);
    });
  });

  it('an unmoved cursor reads nothing more', async () => {
    await show();
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.todosRev') }); });
    await flush();
    expect(listCalls().length).toBe(1);
  });
});
