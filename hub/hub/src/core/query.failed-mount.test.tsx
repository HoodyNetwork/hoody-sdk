// query.failed-mount.test.tsx: a failed read that a child mounts to read again is not sent again by that mount. A screen
// that shows its loading state while the read is pending and a child reading the same query once it failed would
// otherwise go loading, failed, loading without end (a mounting reader retries a failed read by default). The retry
// stays the person's: Retry (refetch), a change's read-back and a new key still send. Only a read that says `keepFailed`
// is held back; any other still reads again on mount (a reopened planner waits for its own fresh reads).
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defineQuery, queryClient } from './query';
import { defineRoute } from './routes';
import { boot, calls, onFetch, R1, settle } from './test/env';

const read = defineRoute<{ data?: { v?: number } }>({ method: 'GET', path: '/auth/tokens', scope: 'base' });
const list = defineQuery(read, { select: (r) => r?.data?.v ?? null, keepFailed: true });
const plain = defineQuery(read, { select: (r) => r?.data?.v ?? null });

function Child({ q }: { q: typeof list }) {
  q.use(undefined);
  return <p>child</p>;
}
function Screen({ def = list }: { def?: typeof list }) {
  const q = def.use(undefined);
  if (q.isPending) return <p>loading</p>;
  if (q.isError) return <><p>failed</p><Child q={def} /></>;
  return <p>ok {String(q.data)}</p>;
}

describe('a failed read and a child that reads it again', () => {
  it('settles on the failed state with one request', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    onFetch(() => ({ status: 500, body: { error: 'BOOM' } }));
    render(<QueryClientProvider client={queryClient}><Screen /></QueryClientProvider>);
    for (let i = 0; i < 6; i++) await act(async () => { await settle(); });
    expect(screen.getByText('failed')).toBeTruthy();
    expect(screen.getByText('child')).toBeTruthy();
    expect(calls.filter((c) => c.method === 'GET').length).toBe(1);
  });

  it('a read that does not say keepFailed is still sent again by a reader mounting on its failure', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    onFetch(() => ({ status: 500, body: { error: 'BOOM' } }));
    const reads = (n: number) => <QueryClientProvider client={queryClient}>{Array.from({ length: n }, (_, i) => <Child key={i} q={plain} />)}</QueryClientProvider>;
    const view = render(reads(1));
    for (let i = 0; i < 3; i++) await act(async () => { await settle(); });
    expect(calls.filter((c) => c.method === 'GET').length).toBe(1);
    view.rerender(reads(2));
    for (let i = 0; i < 3; i++) await act(async () => { await settle(); });
    expect(calls.filter((c) => c.method === 'GET').length).toBe(2);
    cleanup();
  });

  it('control: a refetch still sends (the person pressed Retry)', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    let fail = true;
    onFetch(() => (fail ? { status: 500, body: { error: 'BOOM' } } : { status: 200, body: { data: { v: 3 } } }));
    render(<QueryClientProvider client={queryClient}><Screen /></QueryClientProvider>);
    for (let i = 0; i < 6; i++) await act(async () => { await settle(); });
    expect(screen.getByText('failed')).toBeTruthy();
    fail = false;
    await act(async () => { await queryClient.refetchQueries(); await settle(); });
    for (let i = 0; i < 3; i++) await act(async () => { await settle(); });
    expect(screen.getByText('ok 3')).toBeTruthy();
    expect(calls.filter((c) => c.method === 'GET').length).toBe(2);
  });
});
