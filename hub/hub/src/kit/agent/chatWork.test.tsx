// A chat's text names files of the computer its work runs on. Where the host does not know that computer, the chat's own row says it:
// the other computer for a task that works there, the chat's own for every other chat, and none while it is not known.
import { bootFixtureCore, queryClient, answers, reply, agent, containersRoute, fixtureWorld } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the host, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatLinkHost, useLinkHost, type ChatHost, type LinkHostValue, type LinkTarget } from './linkHost';

const [home, other] = fixtureWorld.computers as unknown as { id: string; project_id: string; name: string; server_name: string }[];
const chat = { id: home!.id, project: home!.project_id, name: home!.name, server: home!.server_name };
const there = { id: other!.id, project: other!.project_id, name: other!.name, server: other!.server_name };
const target = {} as LinkTarget;
let seen: (LinkHostValue | null)[] = [];
let reads = 0;
const Probe = () => { seen.push(useLinkHost()); return null; };
const now = () => seen.at(-1)!;

/** The computer list fails this many times first. */
let listFails = 0;
let listStatus = 500;
/** The list answers with something that is no list, after 20 s. */
let listBad = false;
let listAsked = 0;
/** An answer of the agent as it is. */
class Raw { constructor(readonly status: number, readonly body: object, readonly headers: Record<string, string> = {}) {} }
function draw(given: unknown, more: Partial<ChatHost> = {}) {
  bootFixtureCore({ rules: [reply(containersRoute, () => (listAsked++, listBad ? answers.ok({ data: { computers: 'none' } }, 20_000) as never : listFails-- > 0 ? answers.refused(listStatus, 'BROKEN') : answers.ok({ data: { computers: [home, other] } }))), reply(agent.agentRoutes.session, () => { reads++; const session = typeof given === 'function' ? (given as () => unknown)() : given; return session instanceof Raw ? { status: session.status, body: session.body, headers: session.headers } as never : session === null ? answers.refused(404, 'not_found') : session === 'proxy' ? answers.refused(404, 'ROUTE_NOT_FOUND') : session === 'broken' ? answers.refused(500, 'BROKEN') : answers.ok({ session }); })] });
  const value: ChatHost = { chat, sid: 's1', realm: 'global', openHub: () => undefined, beside: vi.fn(), boardAdd: (_t, at) => `/board?on=${at?.name ?? 'own'}`, ...more };
  return render(<QueryClientProvider client={queryClient}><ChatLinkHost value={value}><Probe /></ChatLinkHost></QueryClientProvider>);
}
beforeEach(() => { seen = []; reads = 0; listFails = 0; listStatus = 500; listBad = false; listAsked = 0; });
afterEach(() => { cleanup(); queryClient.clear(); });

it('a task on another computer: its paths, its Board entry; nothing beside the chat, and never the chat\'s computer before', async () => {
  draw({ id: 's1', realm: 'global', computer_id: there.id });
  await waitFor(() => expect(now().runs).toEqual(there), { timeout: 5000 });
  expect(now().lives).toBe(chat);
  expect(now().beside).toBeUndefined();
  expect(now().boardAdd!(target)).toBe(`/board?on=${there.name}`);
  expect(seen.some((h) => h!.runs?.id === chat.id)).toBe(false);
});

it.each([['a row that names no computer', { id: 's1', realm: 'global' }], ['a row that names its own', { id: 's1', realm: 'global', computer_id: chat.id }], ['no row at all', null]])('%s: the chat\'s own computer', async (_name, session) => {
  draw(session);
  await waitFor(() => expect(now().runs).toBe(chat), { timeout: 8000 });
  expect(now().beside).toBeDefined();
  expect(now().boardAdd!(target)).toBe('/board?on=own');
}, 15_000);

it('no row yet, then one that names another computer: that one, and never the chat\'s computer before', async () => {
  let answer: unknown = null;
  draw(() => answer);
  await waitFor(() => expect(reads).toBe(1));
  answer = { id: 's1', realm: 'global', computer_id: there.id };
  await waitFor(() => expect(now().runs).toEqual(there), { timeout: 8000 });
  expect(seen.some((h) => h!.runs?.id === chat.id)).toBe(false);
}, 15_000);

it('opened in a second place at the same moment: two answers at once are not taken for a sure one', async () => {
  let answer: unknown = null;
  draw(() => answer);
  await waitFor(() => expect(reads).toBe(1));
  const value: ChatHost = { chat, sid: 's1', realm: 'global', openHub: () => undefined };
  render(<QueryClientProvider client={queryClient}><ChatLinkHost value={value}><Probe /></ChatLinkHost></QueryClientProvider>);
  await waitFor(() => expect(reads).toBe(2));
  answer = { id: 's1', realm: 'global', computer_id: there.id };
  await waitFor(() => expect(now().runs).toEqual(there), { timeout: 8000 });
  expect(seen.some((h) => h!.runs?.id === chat.id)).toBe(false);
}, 15_000);

it('a row that comes after the chat\'s own computer was taken still counts', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    let answer: unknown = null;
    draw(() => answer);
    await waitFor(() => expect(now().runs).toBe(chat), { timeout: 8000 });
    await vi.advanceTimersByTimeAsync(16_000);
    await waitFor(() => expect(reads).toBe(3));
    // Asked again without a change of what is shown.
    expect(now().runs).toBe(chat);
    answer = { id: 's1', realm: 'global', computer_id: there.id };
    await vi.advanceTimersByTimeAsync(31_000);
    await waitFor(() => expect(now().runs).toEqual(there), { timeout: 5000 });
  } finally { vi.useRealTimers(); }
}, 20_000);

describe('how often the row is asked for while the chat stays open', () => {
  const MIN = 60_000;
  const show = (v: 'visible' | 'hidden') => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
  /** Time goes by in steps, so that each answer is drawn before the next pause starts. */
  const pass = async (ms: number) => { for (let left = ms; left > 0; left -= 1000) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(1000, left)); }); };
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { show('visible'); vi.useRealTimers(); });

  it('a failure: after 15 s, 30 s, 1 min and 5 min, then only when somebody asks', async () => {
    let answer: unknown = 'broken';
    draw(() => answer);
    await pass(10_000);
    expect(reads).toBe(1);
    await pass(10_000);
    expect(reads).toBe(2);
    await pass(100_000);
    expect(reads).toBe(4);
    expect(now().again).toBeUndefined();
    await pass(28 * MIN);
    expect(reads).toBe(5);
    // Asked by a press: once, and then after the same pauses.
    act(() => now().again!());
    await pass(2_000);
    expect(reads).toBe(6);
    expect(now().again).toBeUndefined();
    answer = { id: 's1', realm: 'global', computer_id: there.id };
    await pass(16_000);
    expect(reads).toBe(7);
    expect(now().runs).toEqual(there);
  }, 60_000);

  it('no row once, then no answer: a press starts the same four pauses again, no more', async () => {
    let answer: unknown = null;
    draw(() => answer);
    await pass(1_000);
    answer = 'broken';
    await pass(20 * MIN);
    const before = reads;
    act(() => now().again!());
    await pass(20 * MIN);
    expect(reads).toBe(before + 5);
    expect(now().again).toBeDefined();
  }, 60_000);

  it.each([
    ['no right', new Raw(403, { error: 'forbidden' }), 1],
    ['a login that does not reach this program', new Raw(403, { errorCode: 'AUTH_REQUIRED', error: 'Access denied' }, { 'x-hoody-error-code': 'AUTH_REQUIRED' }), 1],
    ['a sign-in that is over', new Raw(401, { error: 'unauthorized' }), 1],
    ['no such chat', null, 6],
    ['an agent without this route', 'proxy', 5],
  ] as const)('%s: not without end', async (_name, answer, times) => {
    draw(answer);
    await pass(20 * MIN);
    expect(reads).toBe(times);
    await pass(20 * MIN);
    expect(reads).toBe(times);
  }, 60_000);

  it('never before the time the answer names', async () => {
    draw(new Raw(503, { error: 'busy' }, { 'retry-after': '120' }));
    await pass(115_000);
    expect(reads).toBe(1);
    await pass(10_000);
    expect(reads).toBe(2);
  }, 60_000);

  it('not while the page is hidden; once as it is shown again', async () => {
    draw('broken');
    await pass(5_000);
    expect(reads).toBe(1);
    act(() => show('hidden'));
    await pass(20 * MIN);
    expect(reads).toBe(1);
    act(() => show('visible'));
    await pass(2_000);
    expect(reads).toBe(2);
    // Looking away and back asks nothing before its time.
    act(() => show('hidden'));
    act(() => show('visible'));
    await pass(5_000);
    expect(reads).toBe(2);
  }, 60_000);

  it('a computer that wants a password: only as its rest is over', async () => {
    draw(new Raw(401, { errorCode: 'AUTH_REQUIRED', error: 'Authentication required' }, { 'x-hoody-error-code': 'AUTH_REQUIRED' }));
    await pass(4 * MIN);
    expect(reads).toBe(1);
    await pass(2 * MIN);
    expect(reads).toBe(2);
    await pass(8 * MIN);
    expect(reads).toBe(2);
  }, 60_000);

  it('no answer for long, then no row yet: it is asked again soon, and the row that comes is taken', async () => {
    let answer: unknown = 'broken';
    draw(() => answer);
    await pass(3 * MIN);
    answer = null;
    await pass(6 * MIN);
    expect(now().runs).toBe(chat);
    const before = reads;
    answer = { id: 's1', realm: 'global', computer_id: there.id };
    await pass(5 * MIN + 5_000);
    expect(reads).toBe(before + 1);
    expect(now().runs).toEqual(there);
  }, 60_000);

  it('a clock set back: known stays known, and nothing is asked more often', async () => {
    draw(null);
    await pass(5_000);
    expect(now().runs).toBe(chat);
    vi.setSystemTime(Date.now() - 60 * MIN);
    await pass(20 * MIN);
    expect(now().runs).toBe(chat);
    expect(reads).toBe(6);
  }, 60_000);

  it('a computer list that is refused is not asked again', async () => {
    listFails = 1000;
    listStatus = 403;
    draw({ id: 's1', realm: 'global', computer_id: there.id });
    await pass(20 * MIN);
    expect(listFails).toBe(999);
    expect(now().runs).toBeNull();
  }, 60_000);

  it('a computer list that had a bad answer and is slow: each pause counts from the answer, and Check again waits for the last one', async () => {
    listBad = true;
    draw({ id: 's1', realm: 'global', computer_id: there.id });
    await pass(75_000);
    expect(listAsked).toBe(2);
    for (let i = 0; i < 600 && listAsked < 5; i++) await pass(1_000);
    expect(listAsked).toBe(5);
    await pass(5_000);
    expect(now().again).toBeUndefined();
    await pass(20_000);
    expect(now().again).toBeDefined();
    // The press is a question of its own: the way to ask is gone until it is answered.
    act(() => now().again!());
    await pass(5_000);
    expect(listAsked).toBe(6);
    expect(now().again).toBeUndefined();
  }, 60_000);

  it('a computer list that never comes: four more questions, then only by a press', async () => {
    listFails = 1000;
    draw({ id: 's1', realm: 'global', computer_id: there.id });
    await pass(20 * MIN);
    expect(listFails).toBe(995);
    listFails = 0;
    act(() => now().again!());
    await pass(2_000);
    expect(now().runs).toEqual(there);
    expect(now().again).toBeUndefined();
    expect(reads).toBe(1);
  }, 60_000);

  it('a computer list that could not be read is asked again, and the task\'s computer is known then', async () => {
    listFails = 2;
    draw({ id: 's1', realm: 'global', computer_id: there.id });
    await pass(10_000);
    expect(now().runs).toBeNull();
    await pass(60_000);
    expect(now().runs).toEqual(there);
    expect(reads).toBe(1);
    expect(listFails).toBeLessThan(0);
  }, 60_000);
});

it('a 404 of something else than the agent is no answer', async () => {
  draw('proxy');
  await waitFor(() => expect(reads).toBeGreaterThan(0));
  await new Promise((r) => { setTimeout(r, 5000); });
  expect(now().runs).toBeNull();
}, 15_000);

it.each([['a computer this person\'s list does not hold', { id: 's1', realm: 'global', computer_id: 'f'.repeat(24) }], ['a row that cannot be read', 'broken']])('%s: none', async (_name, session) => {
  draw(session);
  await waitFor(() => expect(reads).toBeGreaterThan(0));
  await new Promise((r) => { setTimeout(r, 1500); });
  expect(now().runs).toBeNull();
});

it('a read that failed is asked again by itself', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    let answer: unknown = 'broken';
    draw(() => answer);
    await waitFor(() => expect(reads).toBe(1));
    answer = { id: 's1', realm: 'global' };
    await vi.advanceTimersByTimeAsync(16_000);
    await waitFor(() => expect(now().runs).toBe(chat), { timeout: 5000 });
  } finally { vi.useRealTimers(); }
});

it('a chat whose server is not known: none, and nothing is asked', async () => {
  draw({ id: 's1', realm: 'global' }, { chat: { id: chat.id, project: chat.project, name: chat.name } });
  await new Promise((r) => { setTimeout(r, 300); });
  expect(now().runs).toBeNull();
  expect(reads).toBe(0);
});

it('a host that knows the computer is not asked again', async () => {
  draw({ id: 's1', realm: 'global', computer_id: there.id }, { runs: null });
  await new Promise((r) => { setTimeout(r, 300); });
  expect(now().runs).toBeNull();
  expect(reads).toBe(0);
});
