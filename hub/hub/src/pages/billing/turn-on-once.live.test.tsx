// Vitest: the same change asked for twice at once, through the real core with every request counted: one is sent, also
// while its answer is slow, and none after an answer that was lost.
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import { useAutoRenew, useSubs } from './data';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};
const A = '6500000000000000000000a1';
const sub = { id: A, state: 'active', plan_id: 'v1', plan: { title: 'Plus' }, server_name: 'srv', paid_through: '2026-12-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z', auto_renew: false };

// The second press is told that it was not sent, whatever becomes of the first (core/source.ts: a second one while it runs is not_sent).
it.each([
  ['slow', { status: 200, body: { data: {} }, delayMs: 300 }, ['done', 'not_sent']],
  ['lost', { status: 502, body: {} }, ['pending', 'not_sent']],
])('two at once, the answer is %s: one request', async (what, reply, ends) => {
  boot();
  queryClient.clear();
  let sent = 0;
  onFetch((c) => {
    if (c.method !== 'GET') { sent++; return reply; }
    return c.url.includes('/subserver-subscriptions') ? { status: 200, body: { data: [sub], total: 1 } } : { status: 404, body: {} };
  });
  let renew!: ReturnType<typeof useAutoRenew>;
  function Probe() {
    renew = useAutoRenew();
    useSubs();
    return null;
  }
  render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>);
  await act(flush);
  const v = { id: A, auto_renew: true };
  await act(async () => {
    const both = [renew.run(v), renew.run(v)];
    await flush();
    expect(sent).toBe(1);
    expect((await Promise.all(both)).map((r) => r.outcome)).toEqual(ends);
    await flush();
  });
  expect(sent).toBe(1);
  if (what !== 'lost') return;
  expect(renew.rowHeld(A)).toBe(true);
  // Nothing shows yet whether it went through: asked once more, nothing is sent.
  await act(async () => { await renew.run(v); await flush(); });
  expect(sent).toBe(1);
});
