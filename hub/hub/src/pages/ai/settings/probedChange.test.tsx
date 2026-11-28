// useProbedChange's Stop tracking frees the hold its warning showed (captured when the warning opened), never a hold that
// replaced it while the warning was open: the MCP, Rules and Memory notices pass that hold in.
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { api, capture, defineRoute, queryClient, type HeldChange } from '@core';
import { boot, microFlush, onFetch, settle } from '@core/test/env';
import { useProbedChange, type ProbedChange } from './probedChange';

const rename = defineRoute<unknown, { name: string }>({ method: 'PATCH', path: '/computers/:id', scope: 'realm', body: ['name'] });
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await settle(); }

interface V { op: string }
const pick = () => true;
const reads = () => [];

function start(): () => ProbedChange<V, unknown> {
  boot();
  queryClient.clear();
  // Every PATCH answers 502: the change may have gone through, so it is held.
  onFetch((c) => (c.method === 'PATCH' ? { status: 502, body: {} } : { status: 200, body: {} }));
  let change!: ProbedChange<V, unknown>;
  function Probe() {
    change = useProbedChange<V, unknown>({
      id: 'test.probed', send: (v) => api(rename, { params: { id: 'c1' }, body: { name: v.op }, ctx: capture() }),
      lock: 'test.probed.lock', route: rename, lockKey: () => ({ computer: 'c1' }), identity: (v) => ({ computer: 'c1', op: v.op }),
      page: 'test', realm: capture().realm ?? 'global', pick, reads, proves: () => undefined,
    });
    return null;
  }
  render(<Probe />, { wrapper: wrap });
  return () => change;
}

describe('useProbedChange Stop tracking', () => {
  it('frees the hold the warning showed; a hold that replaced it while the warning was open stays held', async () => {
    const c = start();
    await act(flush);
    await act(async () => { await c().run({ op: 'o1' }); await flush(); });
    const shown = c().held as HeldChange;
    expect(shown).not.toBeNull();
    // While the warning is open the shown hold goes (another view's Stop tracking) and the same change is held again.
    let ok = false;
    await act(async () => { ok = await c().stopWaiting(shown); await microFlush(); await flush(); });
    expect(ok).toBe(true);
    await act(async () => { await c().run({ op: 'o1' }); await flush(); });
    const now = c().held as HeldChange;
    expect(now.hold).not.toBe(shown.hold);
    // The old warning's confirm frees nothing.
    await act(async () => { ok = await c().stopWaiting(shown); await microFlush(); await flush(); });
    expect(ok).toBe(false);
    expect(c().held?.hold).toBe(now.hold);
    expect(c().state).toBe('pending');
  });
});
