// drawn: the pause between two reads is kept by the hooks that observe them, and ends in an effect of useBotWaits
// bots.restart.test.tsx: a computer whose Bot list fails for long is asked ever more rarely, and at once again when it is back.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteAgentAnswer } from './agent-backoff';
import { botsListRoute, useBotWaits, useBotsWaitingRead, type BotWaits } from './bots';
import { bootFixtureCore } from './fixture-boot';
import { containersRoute } from './computer';
import { computersPage } from './power';
import { queryClient } from './query';
import { answers, reply } from './transport';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await act(async () => { await Promise.resolve(); }); }
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 5_000) { await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(5_000, left)); }); await flush(); }
}
const MIN = 60_000;

let reads: Record<string, number>;
let running: string[];
/** What c1 fails with; null: it answers. */
let failsWith: number | null;
/** How long c1 takes to fail. */
let slowMs: number;
let last: readonly BotWaits[] | undefined;
function Page() { useBotsWaitingRead(); last = useBotWaits(false); return null; }

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
  reads = { c1: 0, c2: 0 };
  running = ['c1', 'c2'];
  failsWith = 502;
  slowMs = 0;
  last = undefined;
  bootFixtureCore({
    rules: [
      reply(containersRoute, () => answers.ok({ data: { computers: running.map((id) => ({ id, status: 'running', project_id: 'p-' + id, server_name: 's-' + id })) } })),
      reply(botsListRoute, (r) => {
        const id = r.target?.container.id ?? '';
        reads[id] = (reads[id] ?? 0) + 1;
        return id === 'c1' && failsWith !== null ? { status: failsWith, body: {}, delayMs: slowMs } : { status: 200, body: { items: [], suspended_count: 0, meta: { total: 0 } } };
      }),
    ],
  });
  queryClient.clear();
  render(<Page />, { wrapper: wrap });
  await flush();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const listAgain = async () => { await act(async () => { await computersPage.invalidate(); }); await flush(); await wait(1_000); };
/** Something else of c1 answers, a chat list for example. */
const answersElsewhere = async () => { act(() => { noteAgentAnswer({ project: { id: 'p-c1' }, container: { id: 'c1' } }, 200, null); }); await flush(); await wait(1_000); };

it('a silent computer is asked rarely; the others keep their pace; one that was off and runs again is asked at once', async () => {
  // The usual pace first: a computer that is starting answers within these.
  await wait(1.6 * MIN);
  expect(reads.c1).toBeGreaterThanOrEqual(4);
  await wait(18 * MIN);
  const before = { ...reads };
  await wait(10 * MIN);
  expect(reads.c1! - before.c1!).toBeLessThanOrEqual(3);
  expect(reads.c2! - before.c2!).toBeGreaterThanOrEqual(18);

  running = ['c2'];
  await listAgain();
  failsWith = null;
  running = ['c1', 'c2'];
  const off = reads.c1!;
  await listAgain();
  expect(reads.c1).toBe(off + 1);
  expect(last?.map((w) => w.computer)).toEqual(['c1', 'c2']);
});

it('restarted so quickly that no list showed it off: its Bots are asked for with its first other answer, once', async () => {
  await wait(20 * MIN);
  failsWith = null;
  const off = { ...reads };
  await answersElsewhere();
  expect(reads.c1).toBe(off.c1! + 1);
  expect(last?.map((w) => w.computer)).toEqual(['c1', 'c2']);
  await answersElsewhere();
  expect(reads.c1).toBe(off.c1! + 1);
});

it('a computer that answers everything but its Bots keeps the long pause', async () => {
  failsWith = 500;
  await wait(20 * MIN);
  const off = reads.c1!;
  await answersElsewhere();
  await answersElsewhere();
  expect(reads.c1).toBe(off);
});

it('nor does an answer that comes while its Bot list is being asked end that pause', async () => {
  failsWith = 500;
  await wait(20 * MIN);
  slowMs = 3_000;
  const off = reads.c1!;
  for (let i = 0; i < 400 && reads.c1 === off; i++) await wait(1_000);
  expect(reads.c1).toBe(off + 1);
  await answersElsewhere();
  await wait(1.5 * MIN);
  expect(reads.c1).toBe(off + 1);
});
