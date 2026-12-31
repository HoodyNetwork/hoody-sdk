// The shell's Bot alert end to end over core's reads: LiveShellData mounts it, so it works on every page; with alerts on, a Bot that
// starts waiting while the tab is hidden alerts once, and nothing is read or said with alerts off. The rules themselves are
// notify/botAlert.test.tsx's, notify/botWatch.test.ts's and core/bots.away.test.tsx's.
import '@app/fixtures';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreShell from '@core/shell';

const world = vi.hoisted(() => ({ alerts: [] as unknown[][], state: 'on' }));
vi.mock('./notify/alert', () => ({ notifyAlert: async (...a: unknown[]) => { world.alerts.push(a); return true; } }));
vi.mock('@core/shell', async (orig) => ({ ...(await orig<typeof CoreShell>()), currentStatus: () => ({ state: world.state }) }));

const { bootFixtureCore, queryClient, answers, reply, botsListRoute } = await import('@core');
const { AWAY_POLL_MS, containersRoute } = await import('@core/shell');
const { installWebLocks } = await import('@core/test/web-locks');
const { LiveShellData } = await import('./live');

const C1 = 'ce0000000000000000000001';
const box = { id: C1, status: 'running', project_id: 'f00000000000000000000001', server_name: 'node-1' };
let waiting = false;
let reads = 0;
let seen: DocumentVisibilityState = 'visible';
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 2_000) {
    await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(2_000, left)); });
    for (let i = 0; i < 10; i++) await act(async () => { await Promise.resolve(); });
  }
}
function turn(to: DocumentVisibilityState): void { seen = to; act(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }); }
async function open(): Promise<void> {
  render(
    <QueryClientProvider client={queryClient}>
      <LiveShellData>
        <p>page</p>
      </LiveShellData>
    </QueryClientProvider>,
  );
  await wait(1_000);
}

describe('LiveShellData Bot waiting alert', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    installWebLocks();
    localStorage.clear();
    waiting = false;
    reads = 0;
    seen = 'visible';
    world.alerts = [];
    world.state = 'on';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => seen);
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => seen === 'hidden');
    vi.spyOn(document, 'hasFocus').mockImplementation(() => seen === 'visible');
    bootFixtureCore({
      rules: [
        reply(containersRoute, answers.ok({ data: { computers: [box] } })),
        reply(botsListRoute, () => {
          reads++;
          const bot = { id: 'b1', realm: 'global', pending_gate: waiting ? { gate_id: 'g1', generation: 1, type: 'confirm', summary: 'x' } : null };
          return { status: 200, body: { items: [bot], suspended_count: 0, meta: { total: 1 } } };
        }),
      ],
    });
    queryClient.clear();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('alerts on, tab hidden: a Bot that starts waiting alerts once, as a Bot alert opening Bots, and not again on return', async () => {
    await open();
    turn('hidden');
    await wait(10_000);
    waiting = true;
    await wait(AWAY_POLL_MS + 5_000);
    expect(world.alerts).toHaveLength(1);
    expect(world.alerts[0]?.[0]).toBe('bot');
    expect(world.alerts[0]?.[1]).toMatchObject({ to: '/bots' });
    await wait(AWAY_POLL_MS * 2);
    turn('visible');
    await wait(35_000);
    expect(world.alerts).toHaveLength(1);
  });

  it('alerts off, tab hidden: nothing is read and nothing is said, neither then nor on return', async () => {
    world.state = 'off';
    await open();
    turn('hidden');
    const before = reads;
    waiting = true;
    await wait(AWAY_POLL_MS * 3);
    expect(reads).toBe(before);
    turn('visible');
    await wait(2_000);
    expect(reads).toBe(before + 1);
    expect(world.alerts).toEqual([]);
  });
});
