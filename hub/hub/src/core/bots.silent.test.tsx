// drawn: what a place says while a read is on its way exists only between two drawings of it
// bots.silent.test.tsx: a computer that gave no answer stays "no answer" while it is asked again, until it really answers.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import { botsListRoute, useBotActivity, useBotsWaitingRead, useDashboardBots } from './bots';
import { containersRoute } from './computer';
import { bootFixtureCore } from './fixture-boot';
import { queryClient } from './query';
import { sourceReads } from './source';
import { reply } from './transport';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 30; i++) await act(async () => { await new Promise((r) => setTimeout(r, 1)); }); }
const box = (id: string) => ({ id, status: 'running', project_id: 'p-' + id, server_name: 's-' + id });
const waiting = (id: string) => ({ id, uid: 'u' + id, realm: 'global', name: 'Bot ' + id, pending_gate: { gate_id: id, generation: 1, type: 'confirm', summary: 'x' } });
const isList = sourceReads('bots', 'computerBots');
const askAgain = async () => { await act(async () => { void queryClient.invalidateQueries({ predicate: (q) => isList(q.queryKey) }); }); await flush(); };

afterEach(cleanup);

it('its state, the number of waiting Bots and the dashboard stay as they are while it is asked again, and change with its first answer', async () => {
  let second: () => unknown = () => ({ status: 503, body: {} });
  bootFixtureCore({
    rules: [
      reply(containersRoute, () => ({ status: 200, body: { data: { computers: [box('c1'), box('c2')] } } })),
      reply(botsListRoute, ((r: { target?: { container: { id: string } } }) => (r.target?.container.id === 'c1' ? { status: 200, body: { items: [waiting('a')] } } : second())) as never),
    ],
  });
  queryClient.clear();
  const said: string[] = [];
  function Probe() {
    const activity = useBotActivity(), count = useBotsWaitingRead(), { read } = useDashboardBots(true);
    const now = JSON.stringify([activity?.map((x) => x.state), count, read.s]);
    if (said.at(-1) !== now) said.push(now);
    return null;
  }
  /** As a page's "Try again", and a dashboard's. */
  let press: () => void = () => undefined, tile: () => void = () => undefined;
  function Pressed() {
    const two = useBotActivity()?.[1], { again } = useDashboardBots(true);
    press = () => two?.again();
    tile = again;
    return null;
  }
  render(<><Probe /><Pressed /></>, { wrapper: wrap });
  await flush();
  const silent = JSON.stringify([['ok', 'failed'], { count: 1, atLeast: true }, 'ok']);
  expect(said.at(-1)).toBe(silent);
  const before = said.length;

  let answer: (v: unknown) => void = () => undefined;
  second = () => new Promise((r) => { answer = r; });
  await askAgain();
  expect(queryClient.getQueryCache().getAll().some((q) => isList(q.queryKey) && q.state.status === 'pending' && q.state.errorUpdateCount > 0)).toBe(true);
  expect(said).toHaveLength(before);
  // A press says at once that it is asked, also while such a poll is out, and the numbers stay; no answer again: silent again.
  const asked = JSON.stringify([['ok', 'loading'], { count: 1, atLeast: true }, 'loading']);
  for (const again of [() => press(), () => tile()]) {
    act(again);
    expect(said.at(-1)).toBe(asked);
    answer({ status: 503, body: {} });
    await flush();
    expect(said.at(-1)).toBe(silent);
    await askAgain();
    expect(said.at(-1)).toBe(silent);
  }
  const then = said.length;

  answer({ status: 200, body: { items: [waiting('b')] } });
  await flush();
  expect(said.slice(then)).toEqual([JSON.stringify([['ok', 'ok'], { count: 2, atLeast: false }, 'ok'])]);
});
