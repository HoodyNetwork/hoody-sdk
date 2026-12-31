// Vitest: what the Apps page's reads do in a shipped build, where a read without a computer is never sent. The fixtures
// send every read, so they never show it: no computer chosen has to settle as "none", and "Try again" has to ask the
// answer that is on screen, not the read that Open keeps for itself.
import { act, renderHook, waitFor } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a test harness for the page's hooks, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { Target } from '@core';

const S = vi.hoisted(() => ({ target: null as unknown }));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), useCurrentComputer: () => S.target }));

// Only the page's own reads load as shipped; core and the kit keep the fixture mode the test setup started them in.
await import('@core');
await import('@kit');
vi.stubGlobal('__HUB_FIXTURES__', false);
const { searchRows, useAgentSearch, useLaunchComputer, LIVE } = await import('./data');
vi.unstubAllGlobals();

const TARGET = { project: { id: 'a'.repeat(24) }, container: { id: 'b'.repeat(24), server_name: 'n1' } } as unknown as Target;
function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => { S.target = null; });

describe('the Apps reads as shipped', () => {
  it('are the shipped ones here', () => expect(LIVE).toBe(true));

  it('an app the run kit opens in a window opens on the computer\'s screen, not in the browser', () => {
    const one = (opens_in: string) => searchRows({ set_id: 's', candidates: [{ candidate_id: 'c', title: 'Firefox', starter: { catalog_id: 'firefox', opens_in } }] }, 'firefox').rows[0]?.starterOpens;
    expect([one('window'), one('terminal'), one('web')]).toEqual(['screen', 'terminal', 'web']);
  });

  it('no computer chosen settles as none at once', () => {
    const { result } = renderHook(() => useLaunchComputer(), { wrapper: wrapper() });
    expect(result.current.isPending).toBe(false);
    expect(result.current.data).toBeNull();
  });

  it('Try again asks the shown answer anew; Open\'s own read leaves it as it was', async () => {
    S.target = TARGET;
    const { result } = renderHook(() => useAgentSearch(['claude'], undefined, { enabled: true })[0]!, { wrapper: wrapper() });
    const came = () => Math.max(result.current.dataUpdatedAt ?? 0, result.current.errorUpdatedAt ?? 0);
    await waitFor(() => expect(came()).toBeGreaterThan(0));
    const first = came();
    await new Promise((r) => setTimeout(r, 20));
    await act(async () => { await result.current.refetch(); });
    expect(came()).toBe(first);
    await act(async () => { await result.current.again(); });
    await waitFor(() => expect(came()).toBeGreaterThan(first));
  });
});
