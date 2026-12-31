// Vitest: the shared Run now (parts/runScript.ts,
// used by the list and the Overview's Schedule card) at core's real transport, with the real useTrigger. Counted here are the
// requests that reach the network, never mutateAsync calls:
// - a first press whose answer never comes (502) is pending, and a second press is refused unsent while the kit holds the first
//   one: ONE request, then the checking toast;
// - a script whose computer is not the one the shell shows is refused unsent: no request;
// - Try again after a refusal goes to the computer of the first press, even after the shell switched to another one.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bump, capture, setTarget } from '@core/ctx';
import { CoreQueryProvider, type Target } from '@core';
import { boot, calls, onFetch, R1, settle, TARGET } from '@core/test/env';
import strings from './strings.en.json';

type Shown = { tone?: string; title: string; body?: string; action?: { label: string; onAction: () => unknown }; retry?: { onAction: () => void } };
const shown = vi.hoisted(() => [] as Shown[]);
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useGo: () => () => undefined,
  showToast: (c: Shown) => { shown.push(c); return 'toast'; },
  showErrorToast: (title: string, _r: unknown, o?: { retry?: { onAction: () => void } }) => { shown.push({ tone: 'error', title, ...(o?.retry ? { retry: o.retry } : {}) }); return 'toast-e'; },
}));

import { useRunScript } from './parts/runScript';

const OTHER: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv2' } };
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
const runs = () => calls.filter((c) => c.method === 'POST' && /scriptPath/.test(JSON.stringify(c.body ?? '')));
const JOB = { compId: 'c1', compHandle: 'atlas', path: 'default/1/job.ts' };

beforeEach(() => {
  shown.length = 0;
  boot({ realm: R1 });
  setTarget(TARGET);
});

describe('Run now at the transport', () => {
  it('a first send with no answer is pending; a second press while it is held sends nothing and says it is still being checked', async () => {
    onFetch(() => ({ status: 502, body: {} }));
    const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
    await act(async () => { result.current(JOB); await flush(); });
    expect(runs()).toHaveLength(1);
    expect(shown[0]).toMatchObject({ tone: 'unknown', title: strings['run.pending'] });
    await act(async () => { result.current(JOB); await flush(); });
    expect(runs()).toHaveLength(1);
    expect(shown[1]).toMatchObject({ tone: 'unknown', title: strings['run.checking'], body: strings['run.checkingBody'] });
  });

  it('a script whose computer is not the one the shell shows is refused unsent', async () => {
    onFetch(() => ({ status: 200, body: { data: {} } }));
    const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
    act(() => setTarget(OTHER));
    await act(async () => { result.current(JOB); await flush(); });
    expect(runs()).toHaveLength(0);
    expect(shown[0]).toMatchObject({ tone: 'info', title: strings['run.failed'], body: strings['run.notShown'] });
  });

  it('Try again after a refusal goes to the computer of the first press, after the shell switched', async () => {
    onFetch(() => ({ status: 403, body: { error: { code: 'FORBIDDEN', message: 'no' } } }));
    const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
    await act(async () => { result.current(JOB); await flush(); });
    expect(runs()).toHaveLength(1);
    const again = shown[0]?.retry ?? shown[0]?.action;
    if (!again) throw new Error(`no Try again on ${JSON.stringify(shown[0])}`);
    act(() => setTarget(OTHER));
    onFetch(() => ({ status: 200, body: { data: {} } }));
    await act(async () => { again.onAction(); await flush(); });
    expect(runs()).toHaveLength(2);
    expect(runs()[1]?.url).toMatch(/c1/);
    expect(runs()[1]?.url).not.toMatch(/c2/);
    expect(shown.at(-1)).toMatchObject({ tone: 'ok', title: strings['run.started'] });
  });

  it('Try again after a switch of realm sends nothing and says so', async () => {
    onFetch(() => ({ status: 403, body: { error: { code: 'FORBIDDEN', message: 'no' } } }));
    const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
    await act(async () => { result.current(JOB); await flush(); });
    const again = shown[0]?.retry ?? shown[0]?.action;
    if (!again) throw new Error(`no Try again on ${JSON.stringify(shown[0])}`);
    // It checks the context by itself, so the toast keeps the button after a switch.
    expect(again).toMatchObject({ from: 'any' });
    act(() => { bump('switch'); setTarget(OTHER); });
    onFetch(() => ({ status: 200, body: { data: {} } }));
    await act(async () => { again.onAction(); await flush(); });
    expect(runs()).toHaveLength(1);
    expect(shown.at(-1)).toMatchObject({ tone: 'info', title: strings['run.failed'], body: strings['run.notShown'] });
  });

  it('Try again after a switch to a realm that holds the computer too, and shows it, sends the run there', async () => {
    onFetch(() => ({ status: 403, body: { error: { code: 'FORBIDDEN', message: 'no' } } }));
    const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
    await act(async () => { result.current(JOB); await flush(); });
    const again = shown[0]?.retry ?? shown[0]?.action;
    if (!again) throw new Error(`no Try again on ${JSON.stringify(shown[0])}`);
    act(() => { bump('switch'); });
    onFetch(() => ({ status: 200, body: { data: {} } }));
    await act(async () => { again.onAction(); await flush(); });
    expect(runs()).toHaveLength(2);
    expect(shown.at(-1)).toMatchObject({ tone: 'ok', title: strings['run.started'] });
  });

  it('the hold of an unconfirmed run is not freed from another realm', async () => {
    onFetch(() => ({ status: 502, body: {} }));
    const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
    await act(async () => { result.current(JOB); await flush(); });
    await act(async () => { result.current(JOB); await flush(); });
    const free = shown[1]?.action;
    expect(free).toMatchObject({ label: strings['run.check'], from: 'any' });
    act(() => { bump('switch'); setTarget(OTHER); });
    await act(async () => { free?.onAction(); await flush(); });
    expect(shown.at(-1)).toMatchObject({ tone: 'info', title: strings['run.runsElsewhere'], body: strings['run.runsElsewhereBody'] });
    act(() => { setTarget(TARGET); });
    await act(async () => { result.current(JOB); await flush(); });
    expect(runs()).toHaveLength(1);
  });

  it('the hold is freed by its button, which answers whether it did, so that its message closes', async () => {
    onFetch(() => ({ status: 502, body: {} }));
    const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
    await act(async () => { result.current(JOB); await flush(); });
    await act(async () => { result.current(JOB); await flush(); });
    const free = shown[1]?.action;
    let freed: unknown;
    await act(async () => { freed = await free?.onAction(); await flush(); });
    expect(freed).toBe(true);
    await act(async () => { result.current(JOB); await flush(); });
    expect(runs()).toHaveLength(2);
  });

  it('See its runs after a switch of realm never shows the computer of the realm left; before one it does', async () => {
    onFetch(() => ({ status: 502, body: {} }));
    const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
    await act(async () => { result.current({ ...JOB, path: 'default/3/job.ts' }); await flush(); });
    const see = shown[0]?.action;
    if (!see) throw new Error(`no action on ${JSON.stringify(shown[0])}`);
    expect(see).toMatchObject({ from: 'any' });
    act(() => setTarget(OTHER));
    act(() => see.onAction());
    expect(capture().target?.container.id).toBe('c1');
    act(() => { bump('switch'); setTarget(OTHER); });
    act(() => see.onAction());
    expect(capture().target?.container.id).toBe('c2');
    expect(shown.at(-1)).toMatchObject({ tone: 'info', title: strings['run.runsElsewhere'], body: strings['run.runsElsewhereBody'] });
  });
});
