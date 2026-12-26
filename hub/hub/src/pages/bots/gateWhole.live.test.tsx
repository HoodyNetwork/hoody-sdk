// Vitest on a live page: the read of the whole call behind a Bot's approval (useGateWhole). It says "on its way" until its first
// answer and after a person's own Try again. A read that repeats itself (every few seconds while the session waits on something
// else, or when the window comes to the front) leaves the card as it is, so Allow once never locks and unlocks by itself. Try
// again on a Bot whose read names no session asks the Bot, never a session without an id.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, deferred, onFetch, settle, type Reply } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, useGateWhole, type Gate } from './data';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const gate: Gate = { id: 'gate-1', generation: 1, type: 'confirm', summary: 'bash: a b', cut: true, tool: null, advanced: null, session: 'sess-1' };
const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const reads = () => calls.filter((c) => c.method === 'GET' && /\/sessions(\/|$)/.test(new URL(c.url).pathname));

/** What the session's read answers now, or an answer that is held back. */
let answer: () => Reply | Promise<Reply>;
const says = (pending: unknown): Reply => ({ status: 200, body: { session: { id: 'sess-1' }, attached: true, pending_gate: pending } });
const other = says({ id: 'gate-2', generation: 1, type: 'confirm', tool_name: 'bash', params: { command: 'ls' } });
const unsaid = says({ id: 'gate-1', generation: 1, type: 'confirm' });

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch((c) => (/\/sessions(\/|$)/.test(new URL(c.url).pathname) ? answer() : { status: 200, body: { data: {} } }));
});

async function mount(g: Gate, onNone = () => {}) {
  const h = renderHook(() => useGateWhole(KEY, g, onNone), { wrapper: CoreQueryProvider });
  await act(flush);
  return h;
}

describe('the read of the whole call', () => {
  it('is on its way until the first answer', async () => {
    const held = deferred<Reply>();
    answer = () => held.p;
    const h = await mount(gate);
    expect(h.result.current?.read).toEqual({ k: 'loading' });
    await act(async () => { held.res(unsaid); await flush(); });
    expect(h.result.current?.read).toEqual({ k: 'beginning' });
  });

  it.each([
    ['the whole text of the Bot\'s own read, while the session waits on something else', { ...gate, text: 'a\nb' }, other, { k: 'text', text: 'a\nb' }],
    ['only the beginning', gate, unsaid, { k: 'beginning' }],
  ] as const)('a read that repeats itself changes nothing on the card: %s', async (_what, g, first, want) => {
    answer = () => first;
    const h = await mount(g);
    expect(h.result.current?.read).toEqual(want);
    const held = deferred<Reply>();
    answer = () => held.p;
    const before = reads().length;
    await act(async () => { void queryClient.refetchQueries(); await flush(); });
    expect(reads().length, 'it was asked again').toBeGreaterThan(before);
    expect(h.result.current?.read).toEqual(want);
    await act(async () => { held.res(first); await flush(); });
    expect(h.result.current?.read).toEqual(want);
  });

  it('Try again says that it reads, and then what came of it', async () => {
    answer = () => unsaid;
    const h = await mount(gate);
    const held = deferred<Reply>();
    answer = () => held.p;
    await act(async () => { h.result.current?.again(); await flush(); });
    expect(h.result.current?.read).toEqual({ k: 'loading' });
    await act(async () => { held.res(unsaid); await flush(); });
    expect(h.result.current?.read).toEqual({ k: 'beginning' });
  });

  it('without a session to ask, Try again asks the Bot', async () => {
    answer = () => unsaid;
    const { session: _session, ...rest } = gate;
    const onNone = vi.fn();
    const h = await mount(rest, onNone);
    expect(h.result.current?.read).toEqual({ k: 'beginning' });
    await act(async () => { h.result.current?.again(); await flush(); });
    expect(onNone).toHaveBeenCalledTimes(1);
    expect(reads()).toEqual([]);
  });
});
