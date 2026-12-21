// Vitest: the Bots list must not blink while a computer whose Bots read failed is read again (the 15 s poll, or Try again).
// TanStack puts a query that holds no data back to pending at each fetch, so the list went to its loading shape and the
// computer's "Couldn't read" note went away until the answer. Through core and a live transport: the second read is held
// open and every render in between is checked.
import { act, renderHook, waitFor } from '@app/testing';
import { CoreQueryProvider, containersRoute, queryClient } from '@core';
import { bump } from '@core/ctx';
import { installTransport, startFixtureMode, type Transport } from '@core/transport';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useBots, useComputers } from './data';

const w = { sent: 0, gate: null as null | Promise<void>, open: () => {} };
const live: Transport = {
  hoody(_method, _url, _body, _opts, meta) {
    if (meta?.route?.id === containersRoute.id) return Promise.resolve({ data: { computers: [{ id: 'c1', name: 'atlas', status: 'running', project_id: 'p1', server_name: 's1', server: { name: 'n12' } }] } });
    return Promise.reject({ status: 503, code: 'unavailable' });
  },
  async fetch() {
    w.sent++;
    if (w.gate) await w.gate;
    return new Response(JSON.stringify({ code: 'unavailable', message: 'refused' }), { status: 503, headers: { 'content-type': 'application/json' } });
  },
};
const wrap = ({ children }: { children: ReactNode }) => <CoreQueryProvider>{children}</CoreQueryProvider>;

beforeEach(() => {
  bump('test-boot');
  startFixtureMode([], { realm: 'global', target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } } });
  installTransport(live);
  queryClient.clear();
  w.sent = 0;
  w.gate = null;
});
afterEach(() => installTransport(null));

describe('a failed Bots read sent again', () => {
  it('stays failed, never loading, until its answer', async () => {
    const seen: string[] = [];
    const reasons: unknown[] = [];
    const h = renderHook(
      () => {
        const c = useComputers();
        const b = useBots();
        const c1 = c.data?.find((x) => x.id === 'c1');
        reasons.push(c1?.readError);
        seen.push(`${c1?.listState ?? '-'}|${b.isPending ? 'loading' : 'shown'}`);
        return c;
      },
      { wrapper: wrap },
    );
    await waitFor(() => expect(seen.at(-1)).toBe('failed|shown'), { timeout: 10_000 });
    const before = w.sent;
    w.gate = new Promise<void>((r) => { w.open = r; });
    seen.length = 0;
    let done: Promise<boolean> = Promise.resolve(false);
    act(() => { done = h.result.current.rereadBots('c1'); });
    await waitFor(() => expect(w.sent).toBe(before + 1), { timeout: 10_000 });
    // The read is out and unanswered: still failed, still drawn.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((s) => s === 'failed|shown')).toBe(true);
    expect(reasons.at(-1)).toMatchObject({ status: 503, code: 'unavailable' });
    await act(async () => { w.open(); expect(await done).toBe(false); });
    expect(seen.every((s) => s === 'failed|shown')).toBe(true);
  }, 60_000);
});
