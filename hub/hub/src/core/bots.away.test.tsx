// bots.away.test.tsx: the Bot lists while the page is hidden (useBotWaits). Without `away` nothing is read; with it each
// computer that has a Bot is read about once a minute (never at the 10 s pace of a waiting Bot), a computer without Bots not at
// all; shown again, the lists are read at once, however fresh they are.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AWAY_POLL_MS, botsListRoute, useBotWaits, useBotsWaitingRead, type BotWaits } from './bots';
import { bootFixtureCore } from './fixture-boot';
import { containersRoute } from './computer';
import { queryClient } from './query';
import { answers, reply, type FixtureAnswer } from './transport';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await act(async () => { await Promise.resolve(); }); }
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 5_000) { await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(5_000, left)); }); await flush(); }
}
const box = (id: string) => ({ id, status: 'running', project_id: 'p-' + id, server_name: 's-' + id });
const gate = { gate_id: 'g', generation: 2, type: 'confirm', summary: 'x' };
const whole = (items: unknown[]): FixtureAnswer => ({ status: 200, body: { items, suspended_count: 0, meta: { total: items.length } } });
const HOUR = 3_600_000;

let seen: DocumentVisibilityState = 'visible';
let reads: Record<string, number> = {};
let bots: Record<string, unknown[]> = {};
let failing = false;
let refusing = false;
/** What the platform answers instead of the computers. */
let platform: FixtureAnswer | null = null;
let computers = 0;
let last: readonly BotWaits[] | undefined;
function turn(to: DocumentVisibilityState): void { seen = to; act(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }); }
let draws = 0;
/** The badge and the alert side by side, as the shell mounts them. */
function Page({ away }: { away: boolean | 'behind' }) { draws++; useBotsWaitingRead(); last = useBotWaits(away === true ? 'seen' : away); return null; }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
  seen = 'visible';
  reads = {};
  failing = false;
  refusing = false;
  platform = null;
  computers = 0;
  bots = { c1: [{ id: 'b1', realm: 'global', pending_gate: null }], c2: [] };
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => seen);
  bootFixtureCore({
    rules: [
      reply(containersRoute, () => { computers++; return platform ?? answers.ok({ data: { computers: Object.keys(bots).map(box) } }); }),
      reply(botsListRoute, (r) => {
        const id = r.target?.container.id ?? '';
        reads[id] = (reads[id] ?? 0) + 1;
        if (refusing) return { status: 429, body: {}, headers: { 'retry-after': '300' } };
        return failing ? { status: 500, body: {} } : whole(bots[id] ?? []);
      }),
    ],
  });
  queryClient.clear();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('the Bot lists while the page is hidden', () => {
  it('the alert beside the badge adds no read to a visible page', async () => {
    render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    expect(reads).toEqual({ c1: 1, c2: 1 });
    await wait(60_000);
    expect(reads.c1).toBeGreaterThanOrEqual(2);
    expect(reads.c1).toBeLessThanOrEqual(3);
  });

  it('not away: a hidden page reads nothing, however long', async () => {
    render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    turn('hidden');
    const before = { ...reads };
    await wait(HOUR / 2);
    expect(reads).toEqual(before);
  });

  it('away: about once a minute for a computer with a Bot, also while one waits; never for one without; the wait is known', async () => {
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    turn('hidden');
    h.rerender(<Page away />);
    await flush();
    const before = { ...reads };
    await wait(HOUR / 4);
    bots.c1 = [{ id: 'b1', realm: 'global', pending_gate: gate, channels: [{ id: 'tg', state: 'connected', requested_chats: 2 }, { id: 'off', state: 'paused', requested_chats: 1 }] }];
    await wait(HOUR / 4);
    const n = reads.c1! - before.c1!;
    expect(n).toBeGreaterThanOrEqual(25);
    expect(n).toBeLessThanOrEqual(Math.ceil(HOUR / 2 / AWAY_POLL_MS) + 1);
    expect(reads.c2! - before.c2!).toBe(0);
    expect(Object.fromEntries(last?.find((w) => w.computer === 'c1')?.states ?? [])).toEqual({ 'c1~global~b1~gate:g:2': 1, 'c1~global~b1~chat:tg': 2 });
  });

  it('starting to read while hidden asks nothing at once, however old the answers are: not the computers, not a computer without Bots', async () => {
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    turn('hidden');
    await wait(HOUR);
    const before = { ...reads };
    const listed = computers;
    for (let i = 0; i < 3; i++) {
      h.rerender(<Page away />);
      await flush();
      await wait(1_000);
      h.rerender(<Page away={false} />);
      await flush();
    }
    expect(reads).toEqual(before);
    h.rerender(<Page away />);
    await wait(AWAY_POLL_MS + 5_000);
    expect(reads).toEqual({ c1: before.c1! + 1, c2: before.c2 });
    expect(computers).toBe(listed);
  });

  it('behind: another tab made a first Bot and started a computer: both are known after one read, and then watched', async () => {
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    turn('hidden');
    await wait(5_000); // also when what this page knows is seconds old
    const before = { ...reads };
    const listed = computers;
    bots.c2 = [{ id: 'b2', realm: 'global', pending_gate: gate }];
    bots.c3 = [{ id: 'b3', realm: 'global', pending_gate: gate }];
    h.rerender(<Page away="behind" />);
    await flush();
    await wait(2_000);
    expect(computers).toBe(listed + 1);
    expect(reads).toEqual({ c1: before.c1! + 1, c2: before.c2! + 1, c3: 1 });
    expect(last?.flatMap((w) => [...w.states.keys()])).toEqual(['c2~global~b2~gate:g:2', 'c3~global~b3~gate:g:2']);
    await wait(AWAY_POLL_MS + 5_000);
    expect(reads).toEqual({ c1: before.c1! + 2, c2: before.c2! + 2, c3: 2 });
    expect(computers).toBe(listed + 1);
  });

  it('behind: a computer that had no Bots, was stopped and is started again with one: read once, though its old empty list is still kept', async () => {
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    delete bots.c2; // stopped: no longer among the running ones
    await act(async () => { await queryClient.refetchQueries({ type: 'active' }); });
    await wait(1_000);
    expect(last?.map((w) => w.computer)).toEqual(['c1']);
    turn('hidden');
    await wait(5_000);
    const before = { ...reads };
    bots.c2 = [{ id: 'b2', realm: 'global', pending_gate: gate }];
    h.rerender(<Page away="behind" />);
    await flush();
    await wait(2_000);
    expect(reads).toEqual({ c1: before.c1! + 1, c2: before.c2! + 1 });
    expect(last?.flatMap((w) => [...w.states.keys()])).toEqual(['c2~global~b2~gate:g:2']);
  });

  // No Bot anywhere: no list is polled that could draw the page again.
  it('behind: the computers are not asked for while the platform\'s Retry-After runs, and are after it, also with no Bot known', async () => {
    bots = { c2: [] };
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    platform = { status: 429, body: {}, headers: { 'retry-after': '300' } };
    await act(async () => { await queryClient.refetchQueries({ type: 'active' }); });
    await wait(1_000);
    platform = null;
    bots.c3 = [{ id: 'b3', realm: 'global', pending_gate: gate }];
    turn('hidden');
    const listed = computers;
    h.rerender(<Page away="behind" />);
    await wait(270_000);
    expect(computers).toBe(listed);
    await wait(60_000);
    expect(computers).toBe(listed + 1);
    expect(last?.flatMap((w) => [...w.states.keys()])).toEqual(['c3~global~b3~gate:g:2']);
    await wait(HOUR / 4);
    expect(computers).toBe(listed + 1);
  });

  it('a tab never shown whose first read of the computers fails asks again about once a minute until it is answered', async () => {
    seen = 'hidden';
    platform = { status: 500, body: {} };
    render(<Page away />, { wrapper: wrap });
    await flush();
    await wait(AWAY_POLL_MS * 5);
    expect(computers).toBeGreaterThanOrEqual(4);
    expect(computers).toBeLessThanOrEqual(6);
    expect(reads).toEqual({});
    platform = null;
    await wait(AWAY_POLL_MS + 5_000);
    const answered = computers;
    expect(reads.c1).toBeGreaterThanOrEqual(1);
    await wait(AWAY_POLL_MS * 3);
    expect(computers).toBe(answered);
  });

  it('the clock is set back while it waits: it looks again until the time has come, and then asks once', async () => {
    seen = 'hidden';
    platform = { status: 500, body: {} };
    render(<Page away />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    platform = null;
    const asked = computers;
    vi.setSystemTime(Date.now() - HOUR / 10);
    await wait(AWAY_POLL_MS * 3);
    expect(computers).toBe(asked);
    await wait(HOUR / 10);
    expect(computers).toBe(asked + 1);
    expect(reads.c1).toBeGreaterThanOrEqual(1);
  });

  it('a wait longer than a browser timer can hold: it looks about once a minute, not without a pause, and does not ask', async () => {
    seen = 'hidden';
    platform = { status: 429, body: {}, headers: { 'retry-after': '3000000' } }; // 34 days
    render(<Page away />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    const asked = computers;
    const drawn = draws;
    await wait(AWAY_POLL_MS * 3);
    expect(computers).toBe(asked);
    expect(draws - drawn).toBeGreaterThanOrEqual(2);
    expect(draws - drawn).toBeLessThanOrEqual(8);
  });

  it('a refusal with Retry-After is kept by a page that starts to read while hidden, behind or not', async () => {
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    refusing = true;
    await wait(35_000);
    turn('hidden');
    const before = { ...reads };
    h.rerender(<Page away />);
    await wait(120_000);
    h.rerender(<Page away={false} />);
    await flush();
    h.rerender(<Page away="behind" />);
    await wait(120_000);
    expect(reads).toEqual(before);
    refusing = false;
    await wait(HOUR / 10);
    expect(reads.c1).toBeGreaterThan(before.c1!);
  });

  it('a tab that was never shown reads the computers and their lists once, then goes on about once a minute', async () => {
    seen = 'hidden';
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(5_000);
    expect(reads).toEqual({});
    expect(computers).toBe(0);
    h.rerender(<Page away />);
    await flush();
    await wait(2_000);
    expect(reads).toEqual({ c1: 1, c2: 1 });
    await wait(AWAY_POLL_MS * 3);
    expect(reads.c1).toBeGreaterThanOrEqual(3);
    expect(reads.c2).toBe(1);
    expect(computers).toBe(1);
  });

  it('a list that fails while hidden is left out, and is asked again a minute later', async () => {
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    turn('hidden');
    h.rerender(<Page away />);
    failing = true;
    await wait(AWAY_POLL_MS + 5_000);
    expect(last?.map((w) => w.computer)).toEqual(['c2']);
    failing = false;
    await wait(AWAY_POLL_MS + 5_000);
    expect(last?.map((w) => w.computer)).toEqual(['c1', 'c2']);
  });

  it('shown again: read at once, also when the last hidden answer is seconds old', async () => {
    const h = render(<Page away={false} />, { wrapper: wrap });
    await flush();
    await wait(1_000);
    turn('hidden');
    h.rerender(<Page away />);
    // Up to just after a hidden read.
    const start = reads.c1!;
    for (let i = 0; i < 40 && reads.c1 === start; i++) await wait(2_000);
    const before = reads.c1!;
    expect(before).toBeGreaterThan(start);
    bots.c1 = [{ id: 'b1', realm: 'global', pending_gate: gate }];
    turn('visible');
    h.rerender(<Page away={false} />);
    await flush();
    await wait(500);
    expect(reads.c1).toBe(before + 1);
    expect(last?.find((w) => w.computer === 'c1')?.states.size).toBe(1);
  });
});
