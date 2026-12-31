// TODO actions on a live page: the real core over a fake fetch, every request counted. Run confirms
// that a worker starts unattended; Approve says so above its button and sends at one press; Deny starts nothing; a TODO a worker holds reads "Claimed by a worker" and offers only
// Cancel run (no claim or release from the Hub); cancel run's outcome is the run_end of the run it was sent for, read
// back after the answer; a lost answer stays unknown until a read shows the effect, and is never sent again. A confirm
// is bound to the attempt it was opened for (confirm.ts): the send reads the
// TODO again and sends nothing if the run, proposal or revision moved; a capability change or a proposal's expiry
// discards the confirm in an update, and it never comes back.
// eslint-disable-next-line no-restricted-imports -- a router harness for the list's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { queryClient } from '@core';
import { boot, calls, onFetch, R2, settle, type Call, type Reply } from '@core/test/env';
import { setRealm as coreSetRealm } from '@core/ctx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetKeptForTests } from '../kept';
import { TodosList } from './List';
import strings from './Actions.strings.en.json';
import cardStrings from '../cards.strings.en.json';
import listStrings from './List.strings.en.json';
import stepStrings from './Step.strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const NOW = () => new Date().toISOString();
const todo = (o: Record<string, unknown>) => ({ num: 1, state: 'ready', priority: 2, rank: 1, cwd: '/w', source: { kind: 'manual' }, created_at: '2026-10-27T08:00:00Z', updated_at: '2026-10-27T09:00:00Z', realm: R1, revision: 1, ...o });
let items: Array<Record<string, unknown>> = [];
let full: Record<string, Record<string, unknown>> = {};
let writes: Record<string, (c: Call) => Reply> = {};

const path = (u: string) => new URL(u).pathname;
const writeCalls = () => calls.filter((c) => c.method !== 'GET');
const reads = (id: string) => calls.filter((c) => c.method === 'GET' && path(c.url).endsWith(`/todos/${id}`)).length;
const flush = async () => {
  for (let i = 0; i < 20; i++) await act(async () => { await settle(); });
};
/** `id` null: the list, nothing opened. */
async function show(id: string | null, tab = 'open') {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <TodosList computer="atlas" /> }),
    history: createMemoryHistory({ initialEntries: [`/ai/auto/todos?tab=${tab}${id === null ? '' : `&sel=${encodeURIComponent(`${R1}/${id}`)}`}`] }),
  });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await flush();
  return router;
}
/** The two answers of a proposal: their names go on with the run they are for ("Approve: Proposed: run as implementer"). */
const APPROVE = new RegExp(`^${strings['a.approve']}: `);
const DENY = new RegExp(`^${strings['a.deny']}: `);
const press = async (name: string | RegExp, root?: HTMLElement) => {
  await userEvent.click((root ? within(root) : screen).getByRole('button', { name }));
  await flush();
};
const dialog = () => screen.getByRole('alertdialog');
/** Include the answers outside the kit's inner list. */
const ask = (id: string) => document.querySelector(`[data-hub-item="${id}"]`)!.parentElement!.closest('li') as HTMLElement;

/** The kit StatusLine (one stays mounted; its words change): a role=status p with its own aria-live. */
const statusLines = (root: ParentNode = document) => [...root.querySelectorAll('p[role="status"][aria-live]')] as HTMLElement[];

beforeEach(() => {
  boot({ realm: R1 });
  resetKeptForTests();
  queryClient.clear();
  writes = {};
  items = [
    todo({ id: 'todo_a', num: 1, title: 'Rotate the staging credentials' }),
    todo({ id: 'todo_b', num: 2, title: 'Prune the old snapshots' }),
    todo({ id: 'todo_c', num: 3, title: 'Upgrade the database', state: 'in_progress', lease: { daemon_id: 'd', session_id: 'w1', acquired_at: '2026-10-29T11:00:00Z', expires_at: '2026-10-29T11:02:00Z' } }),
    todo({ id: 'todo_e', num: 5, title: 'Write the release notes', state: 'done', closed_at: '2026-10-26T00:00:00Z' }),
  ];
  full = {
    todo_a: { ...items[0], proposals: [{ id: 'prop_1', action: 'run_worker', agent: 'implementer', prompt: 'Rotate them', status: 'pending', todo_revision: 1, created_at: 'x', expires_at: 'y' }] },
    todo_b: { ...items[1] },
    todo_c: { ...items[2], timeline: [{ id: 'e1', ts: '2026-10-29T11:00:00Z', kind: 'run_start', actor: { kind: 'worker' }, meta: { session: 'w1' } }] },
    todo_e: { ...items[3], proposals: [{ id: 'prop_9', status: 'pending', agent: 'x' }] },
  };
  onFetch((c) => {
    const p = path(c.url);
    if (c.method === 'GET' && p.endsWith('/agent/todos')) return { status: 200, body: { items, meta: { total: items.length }, revision: 3 } };
    if (c.method === 'GET' && p.endsWith('/agent/todos/revision')) return { status: 200, body: { revision: 3 } };
    const m = /\/agent\/todos\/([^/]+)$/.exec(p);
    if (c.method === 'GET' && m) {
      const t = full[m[1]!];
      return t ? { status: 200, body: { status: 'ok', todo: t } } : { status: 404, body: { error: 'not found', code: 'not_found' } };
    }
    const w = writes[`${c.method} ${p.replace(/^.*\/agent/, '')}`];
    if (w) return w(c);
    return { status: 404, body: { code: 'not_found', error: 'nope' } };
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** A proposal deadline the test's own run time cannot reach, however loaded the machine: the clock (Date and timers) is
 *  faked and still runs (1 ms steps, so a settle turn costs no more than on the real clock), the deadline is 60 s out (the
 *  per-test timeout is 15 s), and passTo moves the clock past it. */
const expiresSoon = () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true, advanceTimeDelta: 1 });
  return Date.now() + 60_000;
};
const passTo = async (exp: number) => {
  await act(async () => {
    vi.advanceTimersByTime(Math.max(0, exp - Date.now()) + 200);
  });
};

describe('run', () => {
  it('confirms that the worker runs unattended, then sends one run in the TODO realm', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 202, body: { job_id: 'j1', session_id: 'w9' } });
    await show('todo_a');
    await press(strings['a.run']);
    expect(within(dialog()).getByText(strings['run.effect'])).toBeTruthy();
    expect(writeCalls()).toHaveLength(0);
    await press(strings['run.confirm'], dialog());
    const w = writeCalls();
    expect(w.map((c) => `${c.method} ${path(c.url).replace(/^.*\/agent/, '')}`)).toEqual(['POST /todos/todo_a/run']);
    expect(new URL(w[0]!.url).searchParams.get('realm')).toBe(R1);
    expect(screen.getByText(strings['o.done.run'])).toBeTruthy();
  });

  // A realm's view lists the global TODOs too; acting on one goes to the realm shown (the agent may be pinned to it),
  // with the read before the send, never to the row's 'global'.
  it('a global TODO in a realm view is read and run in the realm shown', async () => {
    items.push(todo({ id: 'todo_g', num: 7, title: 'Renew the certificates', realm: 'global' }));
    full.todo_g = { ...items[items.length - 1] };
    writes['POST /todos/todo_g/run'] = () => ({ status: 202, body: { job_id: 'j1', session_id: 'w9' } });
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <TodosList computer="atlas" /> }),
      history: createMemoryHistory({ initialEntries: [`/ai/auto/todos?tab=open&sel=${encodeURIComponent('global/todo_g')}`] }),
    });
    await act(async () => {
      render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
      await router.load();
    });
    await flush();
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    const w = writeCalls();
    expect(w).toHaveLength(1);
    expect(new URL(w[0]!.url).searchParams.get('realm')).toBe(R1);
    const pre = calls.filter((c) => c.method === 'GET' && path(c.url).endsWith('/todos/todo_g'));
    expect(pre.length).toBeGreaterThan(0);
    for (const c of pre) expect(new URL(c.url).searchParams.get('realm')).toBe(R1);
  });

  it('a Run confirm on a global TODO opened in one realm closes when another realm is shown, and sends nothing in either', async () => {
    items.push(todo({ id: 'todo_g', num: 7, title: 'Renew the certificates', realm: 'global' }));
    full.todo_g = { ...items[items.length - 1] };
    writes['POST /todos/todo_g/run'] = () => ({ status: 202, body: { job_id: 'j1', session_id: 'w9' } });
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <TodosList computer="atlas" /> }),
      history: createMemoryHistory({ initialEntries: [`/ai/auto/todos?tab=open&sel=${encodeURIComponent('global/todo_g')}`] }),
    });
    await act(async () => {
      render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
      await router.load();
    });
    await flush();
    // Both realms' lists are loaded: the other realm's view draws at once, with the same row selected.
    await act(async () => { coreSetRealm(R2); });
    await flush();
    await act(async () => { coreSetRealm(R1); });
    await flush();
    await press(strings['a.run']);
    const confirmButton = within(dialog()).getByRole('button', { name: strings['run.confirm'] });
    expect(confirmButton.getAttribute('aria-disabled') === 'true' || confirmButton.hasAttribute('disabled')).toBe(false);
    await act(async () => { coreSetRealm(R2); });
    await flush();
    // The view now reads the other realm (the same global TODO, the same row key).
    expect(calls.some((c) => c.method === 'GET' && path(c.url).endsWith('/todos/todo_g') && new URL(c.url).searchParams.get('realm') === R2)).toBe(true);
    const still = screen.queryByRole('alertdialog');
    if (still) await press(strings['run.confirm'], still);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writeCalls()).toHaveLength(0);
  });

  it('a lost run is never sent again, nor settled: Check shows a run_start it reads, and the run stays unknown', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 0, network: true });
    await show('todo_a');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    expect(screen.getByText(strings['o.unsure.start'])).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['a.run'] }).hasAttribute('disabled') || screen.getByRole('button', { name: strings['a.run'] }).getAttribute('aria-disabled') === 'true').toBe(true);
    await press(/Check again/);
    expect(screen.getByText(strings['o.run.never'])).toBeTruthy();
    full.todo_a = { ...full.todo_a, lease: { daemon_id: 'd', acquired_at: NOW(), expires_at: NOW() } };
    await press(/Check again/);
    expect(screen.getByText(strings['o.run.never'])).toBeTruthy();
    full.todo_a = { ...full.todo_a, timeline: [{ id: 'r1', ts: NOW(), kind: 'run_start', actor: { kind: 'daemon' }, body: 'worker implementer started (todos.run RPC)' }] };
    await press(/Check again/);
    expect(screen.getByText(/A run started at .*: this one or another/)).toBeTruthy();
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    expect(screen.queryByText(strings['o.done.run'])).toBeNull();
    expect(screen.getByRole('button', { name: strings['o.forget'] })).toBeTruthy();
    expect(writeCalls()).toHaveLength(1);
  });

  it('a confirm opened on one TODO closes when another is selected, and sends nothing', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 202, body: { job_id: 'j1', session_id: 'w9' } });
    writes['POST /todos/todo_b/run'] = () => ({ status: 202, body: { job_id: 'j2', session_id: 'w8' } });
    const router = await show('todo_a');
    await press(strings['a.run']);
    expect(dialog()).toBeTruthy();
    await act(async () => {
      router.history.push(`/ai/auto/todos?tab=open&sel=${encodeURIComponent(`${R1}/todo_b`)}`);
    });
    await flush();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writeCalls()).toHaveLength(0);
  });

  it('a Run confirm closes when the TODO is claimed meanwhile, and sends nothing', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 202, body: { job_id: 'j1', session_id: 'w9' } });
    await show('todo_a');
    await press(strings['a.run']);
    expect(dialog()).toBeTruthy();
    const lease = { daemon_id: 'd', session_id: 'w5', acquired_at: NOW(), expires_at: NOW() };
    items = items.map((x) => (x.id === 'todo_a' ? { ...x, state: 'in_progress', lease } : x));
    full.todo_a = { ...full.todo_a, state: 'in_progress', lease };
    await act(async () => {
      await queryClient.invalidateQueries();
    });
    await flush();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writeCalls()).toHaveLength(0);
  });

  it('a refused run starts nothing and says so', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 400, body: { code: 'bad_request', error: 'TODO #1 is already claimed' } });
    await show('todo_a');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.refused.run'])).toBeTruthy();
    expect(screen.queryByText(strings['o.unsure'])).toBeNull();
    // No reason a person can act on: the page's own sentence stands alone.
    expect(document.body.textContent).not.toContain('already claimed');
  });

  it('a run the agent refuses with its reason shows that reason under the sentence, a full id in it cut short', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 409, body: { code: 'run_refused', error: `TODO #1 waits for an answer in ${'a1b2c3d4'.repeat(3)}` } });
    await show('todo_a');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.refused.run'])).toBeTruthy();
    expect(screen.getByText(strings['o.refused.why'].replace('{{reason}}', 'TODO #1 waits for an answer in a1b2…c3d4'))).toBeTruthy();
    expect(document.body.textContent).not.toContain('a1b2c3d4'.repeat(3));
    expect(writeCalls()).toHaveLength(1);
  });

  it('a value after a credential\'s name in that reason is hidden, whatever its shape', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 409, body: { code: 'run_refused', error: 'blocked: api_key=plum7 was refused' } });
    await show('todo_a');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.refused.why'].replace('{{reason}}', 'blocked: api_key=[hidden] was refused'))).toBeTruthy();
    expect(document.body.textContent).not.toContain('plum7');
  });
});

describe('proposals', () => {
  it('one kind: what a yes does is said once, before the first button', async () => {
    const worker = { action: 'run_worker', status: 'pending' };
    full.todo_a = { ...full.todo_a, proposals: [{ ...worker, id: 'first', agent: 'implementer' }, { ...worker, id: 'second', agent: 'reviewer' }] };
    await show('todo_a');
    const note = screen.getByText(strings['approve.note']);
    expect(note.compareDocumentPosition(ask('first')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(ask('second')).getByRole('button', { name: APPROVE })).toBeTruthy();
  });

  it('two kinds: each row says what its own yes does, before the button; only the first one that can be approved is the main button', async () => {
    const worker = { action: 'run_worker', status: 'pending', agent: 'reviewer' };
    const step = { action: 'run_step', status: 'pending', step: { kinds: ['mail'] } };
    full.todo_a = { ...full.todo_a, proposals: [
      { ...worker, id: 'past', expires_at: '2020-01-01T00:00:00Z' },
      { ...worker, id: 'first', prompt: 'Review changes' },
      { ...step, id: 'mail' },
      { ...worker, id: 'second', agent: 'implementer' },
      { ...step, id: 'other' },
    ] };
    await show('todo_a');
    const first = ask('first');
    for (const [id, key] of [['first', 'approve.note'], ['mail', 'approve.noteStep'], ['second', 'approve.note'], ['other', 'approve.noteStep']] as const) {
      const note = within(ask(id)).getByText(strings[key]);
      expect(note.compareDocumentPosition(ask(id).querySelector(`[data-action-id="approve-${id}"]`)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(within(ask('past')).queryByText(strings['approve.note'])).toBeNull();
    expect(within(first).getByText('Review changes')).toBeTruthy();
    expect(within(first).getByRole('button', { name: APPROVE }).getAttribute('data-variant')).toBe('primary');
    for (const id of ['mail', 'second', 'other']) {
      expect(ask(id).querySelector(`[data-action-id="approve-${id}"]`)?.getAttribute('data-variant')).toBe('secondary');
      expect(within(ask(id)).getByRole('button', { name: DENY })).toBeTruthy();
    }
    expect(writeCalls()).toHaveLength(0);
  });

  it('what an approve starts stands above the button, and one press sends it, with no question after it', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_a');
    expect(screen.getByText('Proposed: run as implementer')).toBeTruthy();
    expect(screen.getByText(strings['approve.note'])).toBeTruthy();
    await press(APPROVE);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writeCalls().map((c) => path(c.url).replace(/^.*\/agent/, ''))).toEqual(['/todos/todo_a/proposals/prop_1/approve']);
    expect(screen.getByText(strings['o.done.approve'])).toBeTruthy();
  });

  // One stored step that waits for a yes: a bare command does not say what a person allows.
  it.each([
    ['not_decided', stepStrings['ended.not_decided']],
    ['todo_closed', stepStrings['ended.todo_closed']],
    ['todo_changed', stepStrings['ended.todo_changed']],
    ['other', ''],
    [undefined, ''],
  ] as const)('an expired step explains only a known reason (%s)', async (ended, words) => {
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', action: 'run_step', status: 'expired', step: { ended } }] };
    await show('todo_a');
    expect(screen.getByText(listStrings['p.expired'])).toBeTruthy();
    for (const reason of ['not_decided', 'todo_closed', 'todo_changed'] as const) {
      const sentence = stepStrings[`ended.${reason}`];
      expect(!!screen.queryByText(sentence)).toBe(sentence === words);
    }
    expect(writeCalls()).toEqual([]);
  });

  const stepped = (step: Record<string, unknown>) => {
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', action: 'run_step', prompt: 'hoody mail hooks create --url https://example.com/in', status: 'pending', todo_revision: 1, created_at: 'x', expires_at: 'y', step }] };
  };
  it('a waiting step says what it does and why it asks, above its command, and its yes is for this step alone', async () => {
    stepped({ kinds: ['opens'], facts: [{ name: 'Later', value: 'it renews' }, { name: 'Why', value: 'this sends what a mailbox gets on to an address' }] });
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_a');
    const text = ask('prop_1').textContent ?? '';
    const order = [stepStrings['kind.opens'], stepStrings['f.why'], '⚠ this sends what a mailbox gets on to an address', 'it renews', 'hoody mail hooks create --url https://example.com/in'].map((x) => text.indexOf(x));
    expect(order.every((at) => at >= 0), text).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(screen.getByText(strings['approve.noteStep'])).toBeTruthy();
    expect(screen.queryByText(strings['approve.note'])).toBeNull();
    await press(new RegExp(`^${stepStrings.approve}: `));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writeCalls().map((c) => path(c.url).replace(/^.*\/agent/, ''))).toEqual(['/todos/todo_a/proposals/prop_1/approve']);
    expect(screen.getByText(stepStrings.done)).toBeTruthy();
    expect(screen.queryByText(strings['o.done.approve'])).toBeNull();
  });

  it('a step of two kinds: the first is its title, the other stands under it; a kind without words here gets the general sentence', async () => {
    stepped({ kinds: ['mail', 'a_new_kind'] });
    await show('todo_a');
    expect(screen.getByText(stepStrings['kind.mail'])).toBeTruthy();
    expect(screen.getByText(stepStrings['f.also'])).toBeTruthy();
    expect(screen.getByText(stepStrings['kind.other'])).toBeTruthy();
    expect(document.body.textContent).not.toContain('a_new_kind');
    expect(writeCalls()).toHaveLength(0);
  });

  it.each([[{ max_charge_cents: 1240 }, 'It costs at most $12.40.'], [{}, stepStrings['price.unknown']], [{ max_charge_cents: -1 }, stepStrings['price.unknown']]])('a purchase says the most it may cost, beside the button that allows it (%j)', async (cents, words) => {
    stepped({ kinds: ['buy'], ...cents });
    await show('todo_a');
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(`^${stepStrings.approve}: `) })).toBeTruthy();
  });

  it('an approve answered 404 while the TODO still reads: the TODO or its proposal was not found, never gone', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 404, body: { code: 'not_found', error: 'proposal "prop_1" not found' } });
    await show('todo_a');
    await press(APPROVE);
    expect(screen.getByText(strings['o.refused.notFoundProposal'])).toBeTruthy();
    expect(screen.queryByText(strings['o.refused.notFound'])).toBeNull();
    expect(document.body.textContent).not.toMatch(/no longer there|is gone/i);
  });

  it('a deny answered 404 says the same', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/deny'] = () => ({ status: 404, body: { code: 'not_found', error: 'proposal "prop_1" not found' } });
    await show('todo_a');
    await press(DENY);
    expect(screen.getByText(strings['o.refused.notFoundProposal'])).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/no longer there|is gone/i);
  });

  it('a run answered 404 says the agent could not find the TODO', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 404, body: { code: 'not_found', error: 'TODO "todo_a" not found' } });
    await show('todo_a');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.refused.notFound'])).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/no longer there|is gone/i);
  });

  it('deny sends at once, starts nothing', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/deny'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_a');
    await press(DENY);
    expect(writeCalls().map((c) => path(c.url).replace(/^.*\/agent/, ''))).toEqual(['/todos/todo_a/proposals/prop_1/deny']);
    expect(screen.getByText(strings['o.done.deny'])).toBeTruthy();
  });

  it('a lost approve that a read shows denied is ruled out, never done', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 502, body: { error: 'BAD_GATEWAY' } });
    await show('todo_a');
    await press(APPROVE);
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', status: 'denied' }] };
    await press(/Check again/);
    expect(screen.getByText(strings['o.ruledOut'])).toBeTruthy();
    expect(screen.queryByText(strings['o.done.approve'])).toBeNull();
    expect(writeCalls()).toHaveLength(1);
  });

  it('only a proposal still waiting is offered', async () => {
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_0', status: 'approved', agent: 'reviewer' }, { id: 'prop_1', status: 'pending', agent: 'implementer' }] };
    await show('todo_a');
    expect(screen.getByText('Proposed: run as implementer')).toBeTruthy();
    expect(screen.queryByText('Proposed: run as reviewer')).toBeNull();
    expect(screen.getAllByRole('button', { name: APPROVE })).toHaveLength(1);
  });

  it('an unknown approve outlives its row: the TODO gone, the notice stays with Check again and Stop tracking', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 502, body: { error: 'BAD_GATEWAY' } });
    await show('todo_a');
    await press(APPROVE);
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    items = items.filter((x) => x.id !== 'todo_a');
    delete full.todo_a;
    await act(async () => {
      await queryClient.invalidateQueries();
    });
    await flush();
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['o.forget'] })).toBeTruthy();
    await press(/Check again/);
    expect(screen.getByText(strings['o.readFailed'])).toBeTruthy();
    expect(writeCalls()).toHaveLength(1);
  });

  it('a proposal past its own expires_at is shown expired, with no Approve or Deny', async () => {
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', status: 'pending', agent: 'implementer', expires_at: '2026-01-01T00:00:00Z' }] };
    await show('todo_a');
    expect(screen.getByText('Proposed: run as implementer')).toBeTruthy();
    expect(screen.getByText(strings.proposalExpired)).toBeTruthy();
    expect(screen.queryByRole('button', { name: APPROVE })).toBeNull();
    expect(screen.queryByRole('button', { name: DENY })).toBeNull();
  });

  it('a closed TODO offers neither run nor proposals', async () => {
    await show('todo_e', 'done');
    expect(screen.getByText(strings.closed)).toBeTruthy();
    for (const n of [strings['a.run'], APPROVE, DENY, strings['a.cancelRun']]) expect(screen.queryByRole('button', { name: n })).toBeNull();
  });
});

describe('a TODO a worker holds', () => {
  it('reads Claimed by a worker, offers Cancel run, and no Run, claim or release', async () => {
    await show('todo_c', 'running');
    expect(screen.getByText(`${strings.claimed} ${strings['claimed.note']}`)).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['a.run'] })).toBeNull();
    expect(screen.queryByRole('button', { name: /claim|release/i })).toBeNull();
    expect(screen.getByRole('button', { name: strings['a.cancelRun'] })).toBeTruthy();
  });

  it('its proposals wait: neither Approve nor Deny is offered while it is held', async () => {
    full.todo_c = { ...full.todo_c, proposals: [{ id: 'prop_3', status: 'pending', agent: 'implementer', expires_at: '2099-01-01T00:00:00Z' }] };
    await show('todo_c', 'running');
    expect(screen.getByText('Proposed: run as implementer')).toBeTruthy();
    expect(screen.getByText(strings['held.proposals'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: APPROVE })).toBeNull();
    expect(screen.queryByRole('button', { name: DENY })).toBeNull();
  });

  it('cancel answered, its run_end not read yet: unknown, never Run cancelled', async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_c', 'running');
    await press(strings['a.cancelRun']);
    await press(strings['cancel.confirm'], dialog());
    expect(screen.getByText(strings['o.cancel.answered'])).toBeTruthy();
    expect(screen.queryByText(strings['o.done.cancelRun'])).toBeNull();
    expect(writeCalls()).toHaveLength(1);
  });

  it("an earlier run's cancelled end is not this cancel's outcome", async () => {
    full.todo_c = { ...full.todo_c, timeline: [{ id: 'e0', ts: '2026-10-29T10:00:00Z', kind: 'run_start', meta: { session: 'w0' } }, { id: 'e0b', ts: '2026-10-29T10:30:00Z', kind: 'run_end', meta: { outcome: 'cancelled' } }, ...(full.todo_c!.timeline as unknown[])] };
    writes['POST /todos/todo_c/cancel-run'] = () => {
      full.todo_c = { ...full.todo_c, timeline: [...(full.todo_c!.timeline as unknown[]), { id: 'e9', ts: NOW(), kind: 'run_end', meta: { outcome: 'cancelled', session: 'w0' } }] };
      return { status: 200, body: { status: 'ok' } };
    };
    await show('todo_c', 'running');
    await press(strings['a.cancelRun']);
    await press(strings['cancel.confirm'], dialog());
    expect(screen.queryByText(strings['o.done.cancelRun'])).toBeNull();
    expect(screen.getByText(strings['o.cancel.answered'])).toBeTruthy();
  });

  it('cancel run confirms, sends once, and takes its outcome from its run_end entry (naming its session) read back', async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => {
      full.todo_c = { ...full.todo_c, lease: undefined, state: 'ready', timeline: [...(full.todo_c!.timeline as unknown[]), { id: 'e2', ts: NOW(), kind: 'run_end', actor: { kind: 'human' }, body: 'run cancelled by user', meta: { outcome: 'cancelled', session: 'w1' } }] };
      return { status: 200, body: { status: 'ok' } };
    };
    await show('todo_c', 'running');
    const before = reads('todo_c');
    await press(strings['a.cancelRun']);
    await press(strings['cancel.confirm'], dialog());
    expect(writeCalls().map((c) => path(c.url).replace(/^.*\/agent/, ''))).toEqual(['/todos/todo_c/cancel-run']);
    expect(reads('todo_c')).toBeGreaterThan(before);
    expect(screen.getByText(strings['o.done.cancelRun'])).toBeTruthy();
  });

  it('cancel answered, but the run_end read back says it finished on its own: that end is shown, not Run cancelled', async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => {
      full.todo_c = { ...full.todo_c, lease: undefined, state: 'review', timeline: [...(full.todo_c!.timeline as unknown[]), { id: 'e2', ts: NOW(), kind: 'run_end', actor: { kind: 'worker' }, meta: { outcome: 'done', session: 'w1' } }] };
      return { status: 200, body: { status: 'ok' } };
    };
    await show('todo_c', 'running');
    await press(strings['a.cancelRun']);
    await press(strings['cancel.confirm'], dialog());
    expect(screen.getByText(new RegExp(strings['end.done'].replace(/[.:]/g, '\\$&')))).toBeTruthy();
    expect(screen.queryByText(strings['o.done.cancelRun'])).toBeNull();
    expect(screen.getByText(strings['o.cancel.answered'])).toBeTruthy();
  });

  it('cancel answered, the run_end read back names no session: unsure, never Run cancelled', async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => {
      full.todo_c = { ...full.todo_c, lease: undefined, state: 'ready', timeline: [...(full.todo_c!.timeline as unknown[]), { id: 'e2', ts: NOW(), kind: 'run_end', actor: { kind: 'human' }, body: 'run cancelled by user', meta: { outcome: 'cancelled' } }] };
      return { status: 200, body: { status: 'ok' } };
    };
    await show('todo_c', 'running');
    await press(strings['a.cancelRun']);
    await press(strings['cancel.confirm'], dialog());
    expect(screen.queryByText(strings['o.done.cancelRun'])).toBeNull();
    expect(screen.getByText(new RegExp(strings['o.cancel.unnamed'].replace(/[.,]/g, '\\$&')))).toBeTruthy();
    expect(writeCalls()).toHaveLength(1);
  });

  it('cancel refused because the run had already ended shows how it ended', async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => {
      full.todo_c = { ...full.todo_c, lease: undefined, state: 'review', timeline: [...(full.todo_c!.timeline as unknown[]), { id: 'e2', ts: NOW(), kind: 'run_end', actor: { kind: 'worker' }, meta: { outcome: 'done', session: 'w1' } }] };
      return { status: 400, body: { code: 'bad_request', error: 'TODO #3 has no active run' } };
    };
    await show('todo_c', 'running');
    await press(strings['a.cancelRun']);
    await press(strings['cancel.confirm'], dialog());
    expect(screen.getByText(strings['o.refused.cancelRun'])).toBeTruthy();
    expect(screen.getByText(strings['end.done'])).toBeTruthy();
  });

  it('cancel refused, the TODO read back shows an end naming no run: it is never told as this run\'s', async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => {
      full.todo_c = { ...full.todo_c, lease: undefined, state: 'ready', timeline: [...(full.todo_c!.timeline as unknown[]), { id: 'e2', ts: NOW(), kind: 'run_end', meta: { outcome: 'cancelled' } }] };
      return { status: 400, body: { code: 'bad_request', error: 'TODO #3 has no active run' } };
    };
    await show('todo_c', 'running');
    await press(strings['a.cancelRun']);
    await press(strings['cancel.confirm'], dialog());
    expect(screen.getByText(strings['o.refused.cancelRun'])).toBeTruthy();
    expect(screen.getByText(strings['o.cancel.unnamed'])).toBeTruthy();
    expect(screen.queryByText(strings['end.cancelled'])).toBeNull();
  });
});

describe('a confirm bound to its attempt', () => {
  const held = (session: string) => ({ daemon_id: 'd', session_id: session, acquired_at: NOW(), expires_at: NOW() });
  const refetch = async () => {
    await act(async () => {
      await queryClient.invalidateQueries();
    });
    await flush();
  };

  it('Cancel run confirmed for one run sends nothing when another run holds the TODO at the send', async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_c');
    await press(strings['a.cancelRun']);
    expect(dialog()).toBeTruthy();
    // the run the dialog was opened for ended and another worker took the TODO; the list still shows it held
    full.todo_c = { ...full.todo_c, lease: held('w2') };
    await press(strings['cancel.confirm'], dialog());
    expect(writeCalls()).toHaveLength(0);
    expect(screen.getByText(strings['o.notSent.changed'])).toBeTruthy();
  });

  it('Run confirmed at one content revision sends nothing when the TODO was edited before the send', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 202, body: { job_id: 'j1' } });
    full.todo_a = { ...full.todo_a, content_rev: 4 };
    await show('todo_a');
    await press(strings['a.run']);
    full.todo_a = { ...full.todo_a, content_rev: 5 };
    await press(strings['run.confirm'], dialog());
    expect(writeCalls()).toHaveLength(0);
    expect(screen.getByText(strings['o.notSent.changed'])).toBeTruthy();
  });

  it('Approve on a proposal that reads in a status outside the closed set is never sent', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_a');
    // The page still shows it waiting; the read before the send says otherwise.
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', status: 'approving', agent: 'implementer' }] };
    await press(APPROVE);
    expect(writeCalls()).toHaveLength(0);
  });

  it('Approve on a proposal that was asked anew since the page showed it is never sent', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 200, body: { status: 'ok' } });
    const asked = (todo_revision: number) => ({ ...full.todo_a, proposals: [{ id: 'prop_1', status: 'pending', agent: 'implementer', prompt: 'x', todo_revision }] });
    full.todo_a = asked(4);
    await show('todo_a');
    full.todo_a = asked(5);
    await press(APPROVE);
    expect(writeCalls()).toHaveLength(0);
  });

  it('a Cancel run confirm hidden by the run ending is discarded, and does not come back when a run holds it again', async () => {
    await show('todo_c');
    await press(strings['a.cancelRun']);
    expect(dialog()).toBeTruthy();
    items = items.map((x) => (x.id === 'todo_c' ? { ...x, state: 'ready', lease: undefined } : x));
    full.todo_c = { ...full.todo_c, state: 'ready', lease: undefined };
    await refetch();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    items = items.map((x) => (x.id === 'todo_c' ? { ...x, state: 'in_progress', lease: held('w3') } : x));
    full.todo_c = { ...full.todo_c, state: 'in_progress', lease: held('w3') };
    await refetch();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText(strings.changed)).toBeTruthy();
    expect(writeCalls()).toHaveLength(0);
  });

  it('a proposal that passes expires_at loses Approve and Deny, with no other update', async () => {
    const exp = expiresSoon();
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', status: 'pending', agent: 'implementer', expires_at: new Date(exp).toISOString() }] };
    await show('todo_a');
    expect(screen.getByRole('button', { name: APPROVE })).toBeTruthy();
    expect(screen.getByRole('button', { name: DENY })).toBeTruthy();
    await passTo(exp);
    expect(screen.getByText(strings.proposalExpired)).toBeTruthy();
    expect(screen.queryByRole('button', { name: APPROVE })).toBeNull();
    expect(screen.queryByRole('button', { name: DENY })).toBeNull();
    expect(writeCalls()).toHaveLength(0);
  });

  it('the confirm button waits for the read that binds it, and stays off when that read fails', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 202, body: { job_id: 'j1' } });
    await show('todo_a');
    const saved = full.todo_a!;
    delete full.todo_a;
    await press(strings['a.run']);
    expect(within(dialog()).getByText(new RegExp(strings['confirm.unreadable'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeTruthy();
    const b = within(dialog()).getByRole('button', { name: strings['run.confirm'] });
    expect(b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true').toBe(true);
    full.todo_a = saved;
    expect(writeCalls()).toHaveLength(0);
  });

  it("a cancel answered: an unlabelled cancelled end after ANOTHER run's start is not its run's end", async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_c');
    await press(strings['a.cancelRun']);
    // the read after the answer: w1's lease expired and w2 took over (no end for w1), then w2 was cancelled
    const run = (id: string, kind: string, meta: Record<string, string>) => ({ id, ts: NOW(), kind, actor: { kind: 'worker' }, meta });
    writes['POST /todos/todo_c/cancel-run'] = () => {
      full.todo_c = { ...full.todo_c, lease: undefined, timeline: [run('e1', 'run_start', { session: 'w1' }), run('e2', 'run_start', { session: 'w2' }), run('e3', 'run_end', { outcome: 'cancelled' })] };
      return { status: 200, body: { status: 'ok' } };
    };
    await press(strings['cancel.confirm'], dialog());
    expect(writeCalls()).toHaveLength(1);
    expect(screen.queryByText(strings['o.done.cancelRun'])).toBeNull();
    expect(screen.getByText(strings['o.cancel.answered'])).toBeTruthy();
  });

  it('a lost deny whose proposal reads a status outside the closed set stays unknown, never ruled out', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/deny'] = () => ({ status: 502, body: { error: 'BAD_GATEWAY' } });
    await show('todo_a');
    await press(DENY);
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', status: 'denying' }] };
    await press(/Check again/);
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    expect(screen.queryByText(strings['o.ruledOut'])).toBeNull();
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1' }] };
    await press(/Check again/);
    expect(screen.queryByText(strings['o.ruledOut'])).toBeNull();
    expect(writeCalls()).toHaveLength(1);
  });

  it('a lost approve that reads approved stays unknown, shown as what the TODO reads now', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 502, body: { error: 'BAD_GATEWAY' } });
    await show('todo_a');
    await press(APPROVE);
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', status: 'approved' }] };
    await press(/Check again/);
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    expect(screen.getByText(new RegExp(strings['o.now.approved'].slice(0, 30)))).toBeTruthy();
    expect(screen.queryByText(strings['o.done.approve'])).toBeNull();
    expect(screen.queryByText(strings['o.seen.approve'])).toBeNull();
  });
});

describe('every TODO confirm carries its own name (layout.overlayId)', () => {
  const named = (el: HTMLElement) => el.closest('[data-hub-overlay]')?.getAttribute('data-hub-overlay') ?? el.getAttribute('data-hub-overlay');
  it.each([
    ['todo_a', 'open', 'a.run', 'ai-todos-run'],
    ['todo_c', 'running', 'a.cancelRun', 'ai-todos-cancel-run'],
  ] as const)('%s (%s): the %s confirm is %s', async (id, tab, button, name) => {
    await show(id, tab);
    await press(strings[button]);
    expect(named(dialog())).toBe(name);
    expect(writeCalls()).toHaveLength(0);
  });
});

// Each short line links to its answer in the tab's questions (pages/ai/faq.ts).
describe('links to the answers', () => {
  const href = (name: string, root?: HTMLElement) => (root ? within(root) : screen).getByRole('link', { name }).getAttribute('href') ?? '';

  it('the Run confirm links to the unattended run answer, the Cancel run confirm to the cancel answer', async () => {
    await show('todo_a');
    await press(strings['a.run']);
    expect(href(strings['more.run'], dialog())).toMatch(/#faq-autoRun$/);
    cleanup();
    await show('todo_c', 'running');
    await press(strings['a.cancelRun']);
    expect(href(strings['more.cancel'], dialog())).toMatch(/#faq-autoCancel$/);
  });

  it('a held TODO links its claimed line and its waiting proposals to the run answer', async () => {
    full.todo_c = { ...full.todo_c, proposals: [{ id: 'prop_3', status: 'pending', agent: 'implementer', expires_at: '2099-01-01T00:00:00Z' }] };
    await show('todo_c', 'running');
    const links = screen.getAllByRole('link', { name: strings['more.run'] });
    expect(links).toHaveLength(2);
    for (const l of links) expect(l.getAttribute('href')).toMatch(/#faq-autoRun$/);
  });

  it('a lost run links to the unknown answer, next to Stop tracking', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 0, network: true });
    await show('todo_a');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(href(strings['more.unsure'])).toMatch(/#faq-autoUnsure$/);
    expect(screen.queryByRole('link', { name: strings['more.run'] })).toBeNull();
  });

  it('a confirm that sent nothing links to the not-sent answer; a refused run to the run answer', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 202, body: { job_id: 'j1' } });
    full.todo_a = { ...full.todo_a, content_rev: 4 };
    await show('todo_a');
    await press(strings['a.run']);
    full.todo_a = { ...full.todo_a, content_rev: 5 };
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.notSent.changed'])).toBeTruthy();
    expect(href(strings['more.notSent'])).toMatch(/#faq-autoNotSent$/);
    cleanup();
    resetKeptForTests();
    writes['POST /todos/todo_a/run'] = () => ({ status: 400, body: { code: 'bad_request', error: 'TODO #1 is already claimed' } });
    full.todo_a = { ...full.todo_a, content_rev: 5 };
    await show('todo_a');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.refused.run'])).toBeTruthy();
    expect(href(strings['more.run'])).toMatch(/#faq-autoRun$/);
  });

  it('a cancel that is answered links to the cancel answer', async () => {
    writes['POST /todos/todo_c/cancel-run'] = () => ({ status: 400, body: { code: 'bad_request', error: 'no run' } });
    await show('todo_c', 'running');
    await press(strings['a.cancelRun']);
    await press(strings['cancel.confirm'], dialog());
    expect(href(strings['more.cancel'])).toMatch(/#faq-autoCancel$/);
  });

  it('a confirm closed because the TODO moved: its band links to the not-sent answer', async () => {
    await show('todo_a');
    await press(strings['a.run']);
    const lease = { daemon_id: 'd', session_id: 'w5', acquired_at: NOW(), expires_at: NOW() };
    items = items.map((x) => (x.id === 'todo_a' ? { ...x, state: 'in_progress', lease } : x));
    full.todo_a = { ...full.todo_a, state: 'in_progress', lease };
    await act(async () => {
      await queryClient.invalidateQueries();
    });
    await flush();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    const band = screen.getByText(strings.changed, { exact: false }).closest('[class]') as HTMLElement;
    expect(href(strings['more.notSent'], band)).toMatch(/#faq-autoNotSent$/);
    expect(writeCalls()).toHaveLength(0);
  });

  it('an unknown approve whose row went away keeps its link to the unknown answer', async () => {
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 502, body: { error: 'BAD_GATEWAY' } });
    await show('todo_a');
    await press(APPROVE);
    items = items.filter((x) => x.id !== 'todo_a');
    delete full.todo_a;
    await act(async () => {
      await queryClient.invalidateQueries();
    });
    await flush();
    expect(screen.queryByRole('button', { name: strings['a.run'] })).toBeNull();
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    expect(href(strings['more.unsure'])).toMatch(/#faq-autoUnsure$/);
    expect(screen.queryByRole('link', { name: strings['more.run'] })).toBeNull();
  });
});

// The actions' words sit in the kit's text places. Each waiting
// run is one row with Approve and Deny at its end; while another action of the TODO is
// unsettled they stay focusable and say why they wait, and do nothing.
describe('the waiting runs are kit rows', () => {
  it('keeps Approve and Deny in the waiting run’s row under the heading', async () => {
    await show('todo_a');
    const part = screen.getByRole('heading', { name: new RegExp(`^${strings.proposals}`) }).closest('section')!;
    const row = ask('prop_1');
    expect(part.contains(row)).toBe(true);
    expect(within(row).getByText('Proposed: run as implementer')).toBeTruthy();
    expect(within(row).getByRole('button', { name: APPROVE })).toBeTruthy();
    expect(within(row).getByRole('button', { name: DENY })).toBeTruthy();
  });

  // The words of a send in flight go into the one status line that is
  // already on the page, never into a live region mounted with them.
  it('the running words fill the status line that was mounted, empty, before the send', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 202, body: { job_id: 'j1', session_id: 'w9' }, delayMs: 60_000 });
    await show('todo_a');
    const before = statusLines();
    expect(before).toHaveLength(1);
    expect(before[0]!.textContent).toBe('');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.running.run']).closest('p[role="status"]')).toBe(before[0]);
    expect(statusLines()).toEqual(before);
  });

  it('while a lost Run is unsettled, Approve and Deny say why they wait and send nothing', async () => {
    writes['POST /todos/todo_a/run'] = () => ({ status: 0, network: true });
    writes['POST /todos/todo_a/proposals/prop_1/approve'] = () => ({ status: 200, body: { status: 'ok' } });
    writes['POST /todos/todo_a/proposals/prop_1/deny'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_a');
    await press(strings['a.run']);
    await press(strings['run.confirm'], dialog());
    expect(screen.getByText(strings['o.unsure'])).toBeTruthy();
    // One owner per announcement: the kit Outcome's own role, under no page live region.
    expect(screen.getByText(strings['o.unsure']).closest('[aria-live]')).toBeNull();
    for (const n of [APPROVE, DENY]) {
      const b = screen.getByRole('button', { name: n, description: strings.busy });
      expect(b.getAttribute('aria-disabled')).toBe('true');
      await userEvent.click(b);
      await flush();
    }
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writeCalls().map((c) => path(c.url).replace(/^.*\/agent/, ''))).toEqual(['/todos/todo_a/run']);
  });
});

// The TODO's state and its one action (Run, or Cancel run while a worker holds it) sit in the detail
// header; a waiting run is shown once, in "Runs waiting for you" with its prompt, and "Proposed runs" lists only the others.
describe('the TODO detail header and its waiting runs shown once', () => {
  // The detail's own header: the one holding the TODO's title.
  const header = () => document.querySelector('h1[data-hub-title]')!.closest('header') as HTMLElement;
  it('puts the state and Run in the header, none of it under the header', async () => {
    await show('todo_b');
    expect(within(header()).getByText(listStrings['st.ready'])).toBeTruthy();
    expect(within(header()).getByRole('button', { name: strings['a.run'] })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: strings['a.run'] })).toHaveLength(1);
  });

  it('a TODO a worker holds shows Cancel run in the header, beside its running state, and no Run', async () => {
    await show('todo_c', 'running');
    expect(within(header()).getByRole('button', { name: strings['a.cancelRun'] })).toBeTruthy();
    expect(within(header()).getByText(listStrings['st.in_progress'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['a.run'] })).toBeNull();
    expect(screen.getByText(strings.claimed, { exact: false })).toBeTruthy();
  });

  it('a closed TODO has no header action, and its proposals stay listed under Proposed runs', async () => {
    await show('todo_e', 'done');
    expect(within(header()).queryByRole('button', { name: strings['a.run'] })).toBeNull();
    expect(within(header()).queryByRole('button', { name: strings['a.cancelRun'] })).toBeNull();
    expect(screen.getByRole('heading', { name: listStrings['t.proposals'] })).toBeTruthy();
    expect(screen.getByText(listStrings['t.proposal'].replace('{{agent}}', 'x'))).toBeTruthy();
  });

  it('a waiting run is shown once, with its prompt and its Approve and Deny, and not again under Proposed runs', async () => {
    await show('todo_a');
    const row = ask('prop_1');
    expect(within(row).getByText(strings.prompt)).toBeTruthy();
    expect(within(row).getByText('Rotate them')).toBeTruthy();
    expect(screen.getAllByText('Rotate them')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: listStrings['t.proposals'] })).toBeNull();
    expect(screen.queryByText(listStrings['t.proposal'].replace('{{agent}}', 'implementer'))).toBeNull();
  });

  // The one row keeps what "Proposed runs" shows, its status and the prompt's own line breaks.
  it('that a run waits is said once, by the heading above it; one whose time is over says so in its row', async () => {
    await show('todo_a');
    expect(screen.getByRole('heading', { name: new RegExp(`^${strings.proposals}`) })).toBeTruthy();
    expect(within(ask('prop_1')).queryByText(listStrings['p.pending'])).toBeNull();
    cleanup();
    queryClient.clear();
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', action: 'run_worker', agent: 'implementer', prompt: 'Rotate them', status: 'pending', todo_revision: 1, created_at: 'x', expires_at: '2020-01-01T00:00:00Z' }] };
    await show('todo_a');
    expect(within(ask('prop_1')).getByText(listStrings['p.expired'])).toBeTruthy();
    expect(within(ask('prop_1')).queryByRole('button', { name: APPROVE })).toBeNull();
  });

  it('a held TODO still shows its waiting run and why it waits, and no Approve or Deny', async () => {
    full.todo_c = { ...full.todo_c, proposals: [{ id: 'prop_h', action: 'run_worker', agent: 'reviewer', prompt: 'Check it', status: 'pending', todo_revision: 1, created_at: 'x', expires_at: '2099-01-01T00:00:00Z' }] };
    await show('todo_c', 'running');
    const row = ask('prop_h');
    expect(within(row).getByText('Check it')).toBeTruthy();
    expect(screen.getByText(strings['held.proposals'], { exact: false })).toBeTruthy();
    expect(within(row).queryByRole('button', { name: APPROVE })).toBeNull();
  });

  it("a multi-line prompt keeps its line breaks and indentation", async () => {
    const prompt = 'Rotate them:\n  1. staging\n  2. production';
    full.todo_a = { ...full.todo_a, proposals: [{ id: 'prop_1', action: 'run_worker', agent: 'implementer', prompt, status: 'pending', todo_revision: 1, created_at: 'x', expires_at: 'y' }] };
    await show('todo_a');
    const row = ask('prop_1');
    const el = within(row).getByText((_, e) => e?.tagName === 'BDI' && e.textContent === prompt);
    expect(el.className).toMatch(/prompt/);
  });
});

// ── What a person can decide on the opened to-do: answer, accept, send back, close, open again, delete ──
describe('the opened to-do', () => {
  const words = strings as Record<string, string>;
  const sentTo = () => writeCalls().map((c) => `${c.method} ${path(c.url).replace(/^.*\/agent/, '')}`);
  const menu = async (label: string) => {
    await press(words['more.label']!);
    await userEvent.click(screen.getByRole('menuitem', { name: label }));
    await flush();
  };
  const put = (id: string, o: Record<string, unknown>) => {
    items.push(todo({ id, num: 9, title: 'Check the backup', content_rev: 4, revision: 12, ...o }));
    full[id] = { status_note: '', ...items[items.length - 1], timeline: [{ id: 'r1', ts: '2026-10-29T11:00:00Z', kind: 'run_end', actor: { kind: 'worker' }, body: 'Two backups checked, one was empty.', meta: { outcome: 'done', session: 'w1' } }] };
  };
  const body = (n: number) => writeCalls()[n]!.body as Record<string, unknown>;

  it('one that needs an answer has the answer box of its card, and sends it once', async () => {
    put('todo_q', { needs_human: true, question_for_human: 'Friday or Monday?', state: 'blocked' });
    writes['POST /todos/todo_q/messages'] = () => ({ status: 200, body: { status: 'ok' } });
    // Begun on its card in the list, the text stands in the opened to-do.
    await show(null, 'waiting');
    expect(screen.queryByRole('heading', { level: 1, name: 'Check the backup' })).toBeNull();
    await userEvent.type(screen.getByRole('textbox', { name: cardStrings['todo.your'] }), 'Mon');
    cleanup();
    await show('todo_q', 'waiting');
    expect(screen.getByRole('heading', { level: 1, name: /Check the backup/ })).toBeTruthy();
    // A run of a stuck one is refused: the answer is what helps.
    expect(screen.queryByRole('button', { name: strings['a.run'] })).toBeNull();
    expect(screen.getByRole('textbox', { name: cardStrings['todo.your'] })).toHaveValue('Mon');
    await userEvent.type(screen.getByRole('textbox', { name: cardStrings['todo.your'] }), 'day');
    await press(cardStrings['todo.send']);
    expect(sentTo()).toEqual(['POST /todos/todo_q/messages']);
    expect(body(0)).toEqual({ text: 'Monday' });
  });

  it('one that waits only for steps to approve asks for no words: Approve is its yellow button', async () => {
    put('todo_w', { needs_human: true, state: 'blocked', pending_proposals: 1 });
    full.todo_w!.proposals = [{ id: 'prop_w', action: 'run_worker', agent: 'reviewer', prompt: 'Check it', status: 'pending', todo_revision: 1, created_at: 'x', expires_at: '2099-01-01T00:00:00Z' }];
    await show('todo_w', 'waiting');
    expect(screen.queryByRole('textbox', { name: cardStrings['todo.your'] })).toBeNull();
    expect(within(ask('prop_w')).getByRole('button', { name: APPROVE }).getAttribute('data-variant')).toBe('primary');
  });

  it('words that are saved on one that moved on since: said so, never "press again"', async () => {
    put('todo_r', { state: 'review' });
    writes['POST /todos/todo_r/messages'] = () => {
      Object.assign(full.todo_r!, { state: 'done', content_rev: 5, revision: 14 });
      Object.assign(items.find((x) => x.id === 'todo_r')!, { state: 'done', content_rev: 5, revision: 14 });
      return { status: 200, body: { status: 'ok' } };
    };
    await show('todo_r');
    await userEvent.type(screen.getByRole('textbox', { name: words['back.label']! }), 'One more thing.');
    await press(words['a.sendBack']!);
    expect(sentTo()).toEqual(['POST /todos/todo_r/messages']);
    await waitFor(() => expect(screen.getByText(words['o.notSent.wordsMoved']!)).toBeTruthy());
    expect(screen.queryByText(words['o.notSent.words']!)).toBeNull();
  });

  it('finished work stands under Needs you: its card says what was done, takes the yes, and opens for the rest', async () => {
    put('todo_r', { state: 'review' });
    writes['PATCH /todos/todo_r'] = () => {
      full.todo_r!.state = 'done';
      items.find((x) => x.id === 'todo_r')!.state = 'done';
      return { status: 200, body: { status: 'ok' } };
    };
    await show(null, 'open');
    expect(screen.queryByText('Check the backup')).toBeNull();
    cleanup();
    const router = await show(null, 'waiting');
    expect(screen.getByText(listStrings['st.review'])).toBeTruthy();
    expect(screen.getByText('Two backups checked, one was empty.')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: words['back.label']! })).toBeNull();
    await press(`${cardStrings['todo.open']}: Check the backup`);
    expect(router.state.location.search).toMatchObject({ sel: `${R1}/todo_r` });
    expect(screen.getByRole('textbox', { name: words['back.label']! })).toBeTruthy();
    expect(writeCalls()).toEqual([]);
    cleanup();
    await show(null, 'waiting');
    await press(`${words['a.accept']!}: Check the backup`);
    expect(sentTo()).toEqual(['PATCH /todos/todo_r']);
    expect(body(0)).toEqual({ revision: 12, state: 'done' });
    await waitFor(() => expect(screen.queryByText('Check the backup')).toBeNull());
    // It comes back for something new: its card says nothing of the Accept before.
    full.todo_r!.state = 'review';
    items.find((x) => x.id === 'todo_r')!.state = 'review';
    await act(async () => { await queryClient.invalidateQueries(); });
    await flush();
    expect(screen.getByRole('button', { name: `${words['a.accept']!}: Check the backup` })).toBeTruthy();
    expect(screen.queryByText(words['o.done.done']!)).toBeNull();
  });

  it('a card that leaves before its Accept is settled: what came of it stands above the cards, with its title', async () => {
    const accept = `${words['a.accept']!}: Check the backup`;
    // It moved on meanwhile: nothing is sent, and the list read again has no card for it.
    put('todo_r', { state: 'review' });
    await show(null, 'waiting');
    Object.assign(full.todo_r!, { state: 'ready', content_rev: 5, revision: 14 });
    Object.assign(items.find((x) => x.id === 'todo_r')!, { state: 'ready', content_rev: 5, revision: 14 });
    await press(accept);
    expect(writeCalls()).toEqual([]);
    await waitFor(() => expect(screen.queryByRole('button', { name: accept })).toBeNull());
    // It stays through later drawings of the list, also when the to-do comes back with a question only, until it is dismissed.
    for (const now of [{}, { needs_human: true, question_for_human: 'Which one?', state: 'blocked' }]) {
      Object.assign(items.find((x) => x.id === 'todo_r')!, now);
      for (let n = 0; n < 2; n++) {
        await act(async () => { await queryClient.invalidateQueries(); });
        await flush();
      }
      expect(screen.getAllByText('Check the backup').length).toBeGreaterThan(0);
      expect(screen.getAllByText(words['o.notSent.changed']!)).toHaveLength(1);
    }
    Object.assign(items.find((x) => x.id === 'todo_r')!, { needs_human: false, question_for_human: '' });
    cleanup();
    resetKeptForTests();
    queryClient.clear();
    // The answer is lost although it went through: not known, until Check again reads it.
    Object.assign(full.todo_r!, { state: 'review' });
    Object.assign(items.find((x) => x.id === 'todo_r')!, { state: 'review' });
    writes['PATCH /todos/todo_r'] = () => {
      full.todo_r!.state = 'done';
      items.find((x) => x.id === 'todo_r')!.state = 'done';
      throw new TypeError('Failed to fetch');
    };
    await show(null, 'waiting');
    await press(accept);
    await act(async () => { await queryClient.invalidateQueries(); });
    await flush();
    expect(screen.queryByRole('button', { name: accept })).toBeNull();
    expect(screen.getByText('Check the backup')).toBeTruthy();
    expect(screen.getByText(words['o.unsure']!)).toBeTruthy();
    expect(screen.getByRole('button', { name: words['o.forget']! })).toBeTruthy();
    expect(sentTo()).toEqual(['PATCH /todos/todo_r']);
  });

  it('Accept from the keyboard: when its card is gone the keyboard is on the next card, and on the tab after the last, never on a button that starts something', async () => {
    put('todo_r', { state: 'review', priority: 0 });
    items.push(todo({ id: 'todo_s', num: 10, title: 'Check the logs', state: 'review', content_rev: 1, revision: 2 }));
    full.todo_s = { status_note: '', ...items[items.length - 1] };
    for (const id of ['todo_r', 'todo_s']) writes[`PATCH /todos/${id}`] = () => {
      full[id]!.state = 'done';
      items.find((x) => x.id === id)!.state = 'done';
      return { status: 200, body: { status: 'ok' } };
    };
    await show(null, 'waiting');
    const accept = async (title: string) => {
      act(() => screen.getByRole('button', { name: `${words['a.accept']!}: ${title}` }).focus());
      await userEvent.keyboard('{Enter}');
      await flush();
      await waitFor(() => expect(screen.queryByText(title)).toBeNull());
    };
    await accept('Check the backup');
    await waitFor(() => expect(document.activeElement?.tagName).toBe('TR'));
    expect(document.activeElement?.textContent).toContain('Check the logs');
    await accept('Check the logs');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: new RegExp(`^${listStrings['tab.waiting']}`) })));
  });

  it('finished work that also asks and has runs waiting: all is named on its card, one button is yellow, and later cards name their Open', async () => {
    put('todo_r', { state: 'review', priority: 0, needs_human: true, question_for_human: 'Friday or Monday?', pending_proposals: 1 });
    full.todo_r!.proposals = [{ id: 'prop_w', action: 'run_worker', agent: 'reviewer', prompt: 'Check it', status: 'pending', todo_revision: 1, created_at: 'x', expires_at: '2099-01-01T00:00:00Z' }];
    for (let n = 1; n <= 6; n++) {
      items.push(todo({ id: `todo_m${n}`, num: 20 + n, title: `Finished ${n}`, state: 'review', priority: 3 }));
      full[`todo_m${n}`] = { ...items[items.length - 1] };
    }
    await show(null, 'waiting');
    const card = screen.getByText('Check the backup').closest('tr') as HTMLElement;
    for (const said of [cardStrings['todo.ask'], 'Friday or Monday?', listStrings['st.review']]) expect(within(card).getByText(said)).toBeTruthy();
    expect(within(card).getByRole('button', { name: `${words['a.accept']!}: Check the backup` })).toBeTruthy();
    expect(within(card).getByRole('button', { name: APPROVE })).toBeTruthy();
    expect(document.querySelectorAll('button[data-variant="primary"]')).toHaveLength(1);
    // Seven cards: the last is not read, and offers only its Open.
    expect(screen.getAllByRole('button', { name: new RegExp(`^${words['a.accept']!}: `) })).toHaveLength(6);
    expect(screen.getAllByRole('button', { name: new RegExp(`^${cardStrings['todo.open']}: `) })).toHaveLength(7);
    expect(['todo_m1', 'todo_m2', 'todo_m3', 'todo_m4', 'todo_m5', 'todo_m6'].filter((id) => reads(id) > 0)).toHaveLength(5);
  });

  it('finished work is accepted at one press, with the revision that was read', async () => {
    put('todo_r', { state: 'review' });
    writes['PATCH /todos/todo_r'] = () => { full.todo_r!.state = 'done'; return { status: 200, body: { status: 'ok' } }; };
    await show('todo_r');
    // The computer refuses a run of finished work, so none is offered.
    expect(screen.queryByRole('button', { name: strings['a.run'] })).toBeNull();
    expect(screen.getAllByText('Two backups checked, one was empty.').length).toBeGreaterThan(0);
    await press(words['a.accept']!);
    expect(sentTo()).toEqual(['PATCH /todos/todo_r']);
    expect(body(0)).toEqual({ revision: 12, state: 'done' });
    expect(screen.getByText(words['o.done.done']!)).toBeTruthy();
  });

  it('sent back with words: the words are stored first, then it moves with the revision after them', async () => {
    put('todo_r', { state: 'review' });
    writes['POST /todos/todo_r/messages'] = () => {
      full.todo_r!.revision = 13;
      (full.todo_r!.timeline as unknown[]).push({ id: 'c1', ts: NOW(), kind: 'comment', actor: { kind: 'human' }, body: 'Check the empty one too.' });
      return { status: 200, body: { status: 'ok' } };
    };
    writes['PATCH /todos/todo_r'] = () => ({ status: 200, body: { status: 'ok' } });
    await show('todo_r');
    // Without words it says what is missing, and a press sends nothing.
    expect(screen.getByRole('button', { name: words['a.sendBack']! })).toHaveAccessibleDescription(words['back.empty']!);
    await press(words['a.sendBack']!);
    expect(writeCalls()).toHaveLength(0);
    await userEvent.type(screen.getByRole('textbox', { name: words['back.label']! }), 'Check the empty one too.');
    await press(words['a.sendBack']!);
    expect(sentTo()).toEqual(['POST /todos/todo_r/messages', 'PATCH /todos/todo_r']);
    expect(body(0)).toEqual({ text: 'Check the empty one too.' });
    expect(body(1)).toEqual({ revision: 13, state: 'ready' });
  });

  it('a move refused after the words were stored says so, and the next press sends only the move', async () => {
    put('todo_r', { state: 'review' });
    writes['POST /todos/todo_r/messages'] = () => {
      (full.todo_r!.timeline as unknown[]).push({ id: 'c1', ts: NOW(), kind: 'comment', actor: { kind: 'human' }, body: 'Again, please.' });
      return { status: 200, body: { status: 'ok' } };
    };
    let first = true;
    writes['PATCH /todos/todo_r'] = () => { if (first) { first = false; return { status: 400, body: { code: 'bad_request', error: 'no' } }; } return { status: 200, body: { status: 'ok' } }; };
    await show('todo_r');
    await userEvent.type(screen.getByRole('textbox', { name: words['back.label']! }), 'Again, please.');
    await press(words['a.sendBack']!);
    expect(screen.getByText(words['o.notSent.words']!)).toBeTruthy();
    expect(screen.getByRole('textbox', { name: words['back.label']! })).toHaveValue('Again, please.');
    await press(words['a.sendBack']!);
    expect(sentTo()).toEqual(['POST /todos/todo_r/messages', 'PATCH /todos/todo_r', 'PATCH /todos/todo_r']);
  });

  it('sends nothing when the work moved on since it was shown', async () => {
    put('todo_r', { state: 'review' });
    await show('todo_r');
    full.todo_r = { ...full.todo_r, content_rev: 5, revision: 20 };
    await press(words['a.accept']!);
    expect(writeCalls()).toHaveLength(0);
    expect(screen.getByText(strings['o.notSent.changed'])).toBeTruthy();
  });

  it('delete asks first, then archives with the revision that was read, and the list stands again', async () => {
    put('todo_r', { state: 'review' });
    writes['POST /todos/todo_r/archive'] = () => { items = items.filter((x) => x.id !== 'todo_r'); return { status: 200, body: { status: 'ok' } }; };
    const router = await show('todo_r');
    await menu(words['a.remove']!);
    expect(writeCalls()).toHaveLength(0);
    expect(within(dialog()).getByText(words['remove.effect']!)).toBeTruthy();
    await press(words['remove.confirm']!, dialog());
    expect(sentTo()).toEqual(['POST /todos/todo_r/archive']);
    expect(body(0)).toEqual({ revision: 12 });
    expect((router.state.location.search as { sel?: string }).sel).toBeUndefined();
  });

  it.each([
    ['ready', ['a.done', 'a.drop', 'a.remove'], 'a.run'],
    ['inbox', ['a.done', 'a.drop', 'a.remove'], 'a.run'],
    ['blocked', ['a.done', 'a.drop', 'a.remove'], 'a.unblock'],
    ['review', ['a.drop', 'a.remove'], 'a.accept'],
    ['done', ['a.remove'], 'a.reopen'],
    ['dropped', ['a.remove'], 'a.reopen'],
  ])('one that is %s offers what the computer takes from there', async (state, inMenu, button) => {
    put('todo_s', { state });
    await show('todo_s');
    expect(screen.getByRole('button', { name: words[button]! })).toBeTruthy();
    await press(words['more.label']!);
    expect(screen.getAllByRole('menuitem').map((x) => x.textContent)).toEqual(inMenu.map((k) => words[k]));
  });

  it('one an agent works on offers Cancel run and nothing the computer would refuse', async () => {
    await show('todo_c', 'running');
    expect(screen.getByRole('button', { name: strings['a.cancelRun'] })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words['more.label']! })).toBeNull();
  });
});
