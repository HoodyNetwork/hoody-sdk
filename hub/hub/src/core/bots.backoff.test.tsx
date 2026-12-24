// bots.backoff.test.tsx: the Bots badge's background read and a computer whose agent asks for a password. After the
// password refusal that computer is not read again for 5 minutes, then 10 (a further refusal), while every other computer is
// read every 30 s as before; the held computer counts as a failed read, and a computer that answers again counts again.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { botsListRoute, useBotsWaitingRead, type BotsWaitingRead } from './bots';
import { bootFixtureCore } from './fixture-boot';
import { containersRoute } from './computer';
import { queryClient } from './query';
import { defineRoute } from './routes';
import { answers, reply, type FixtureAnswer } from './transport';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await act(async () => { await Promise.resolve(); }); }
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 5_000) { await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(5_000, left)); }); await flush(); }
}
const box = (id: string) => ({ id, status: 'running', project_id: 'p-' + id, server_name: 's-' + id });
const gate = (id: string) => ({ id: 'b' + id, pending_gate: { gate_id: id, generation: 1, type: 'confirm', summary: 'x' } });
// The password refusal as the computer's address sends it.
const refusal: FixtureAnswer = { status: 401, body: { error: 'Authentication required.', errorCode: 'AUTH_REQUIRED' }, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } };
const MIN = 60_000;

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the Bots badge and a computer that asks for a password', () => {
  it('the refused computer waits 5, then 10 minutes; the other is read every 30 s; it counts again once it answers', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    const reads = { c1: 0, c2: 0 };
    let signedIn = false;
    bootFixtureCore({
      rules: [
        reply(containersRoute, answers.ok({ data: { computers: [box('c1'), box('c2')] } })),
        reply(botsListRoute, (r) => {
          const id = r.target?.container.id as 'c1' | 'c2';
          reads[id]++;
          if (id === 'c1' && !signedIn) return refusal;
          return { status: 200, body: { items: [gate(id)] } };
        }),
      ],
    });
    queryClient.clear();
    let last: BotsWaitingRead | undefined;
    function Probe() { last = useBotsWaitingRead(); return null; }
    render(<Probe />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    expect(reads).toEqual({ c1: 1, c2: 1 });
    // c1's count is unknown: c2's Bot is a lower bound.
    expect(last).toEqual({ count: 1, atLeast: true });

    // Four and a half minutes: c2 is read every 30 s or sooner (every 10 s while its Bot waits), c1 never.
    await wait(4.5 * MIN);
    expect(reads.c1).toBe(1);
    expect(reads.c2).toBeGreaterThanOrEqual(9);
    expect(last).toEqual({ count: 1, atLeast: true });

    // The 5 minutes are up: c1 is read once, refused again, and now waits 10 minutes.
    await wait(MIN);
    expect(reads.c1).toBe(2);
    await wait(9 * MIN);
    expect(reads.c1).toBe(2);
    expect(last).toEqual({ count: 1, atLeast: true });

    // The person signed in on that computer meanwhile: once the 10 minutes are up c1 answers and counts again.
    signedIn = true;
    await wait(40_000);
    // Answered at least once (its Bot waits for a person, so it is read every 10 s from then on: WAITING_POLL_MS).
    expect(reads.c1).toBeGreaterThanOrEqual(3);
    expect(last).toEqual({ count: 2, atLeast: false });
    // From then on c1 is read every 30 s again (or sooner while its Bot waits).
    await wait(MIN + 10_000);
    expect(reads.c1).toBeGreaterThanOrEqual(4);
  });

  it('a computer another reader\'s refusal holds is not read at all and counts as failed (a lower bound), never as loading', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    const version = defineRoute({ method: 'GET', path: '/version', scope: 'agent' });
    const reads = { c1: 0, c2: 0 };
    bootFixtureCore({
      rules: [
        reply(containersRoute, answers.ok({ data: { computers: [box('c1'), box('c2')] } })),
        reply(version, refusal),
        reply(botsListRoute, (r) => {
          const id = r.target?.container.id as 'c1' | 'c2';
          reads[id]++;
          return { status: 200, body: { items: [gate(id)] } };
        }),
      ],
    });
    queryClient.clear();
    // Another reader of c1's agent (here a plain agent call) is refused first.
    const c1 = { project: { id: 'p-c1' }, container: { id: 'c1', server_name: 's-c1' } };
    expect(await api(version, { target: c1 }).then(() => 'answered', () => 'refused')).toBe('refused');
    let last: BotsWaitingRead | undefined;
    function Probe() { last = useBotsWaitingRead(); return null; }
    render(<Probe />, { wrapper: wrap });
    await flush();
    await wait(MIN);
    expect(reads.c1).toBe(0);
    expect(reads.c2).toBeGreaterThanOrEqual(2);
    expect(last).toEqual({ count: 1, atLeast: true });
  });
});
