// The hook a host uses: the words it gives, that it moves with the clock, asks behind the brakes only, and keeps the person's choice.
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteDecisionsUsed } from '@core';
import { purgeOutgoingSession, readPage } from '@core/session';
import { boot } from '@core/test/env';
import type { AskResult, LiveInput } from './engine';
import { LiveTime } from './LiveTime';
import { localDay, useLiveStatus, useLiveStatusOn } from './useLiveStatus';

const T0 = new Date('2026-12-25T12:00:00Z').getTime();
const input = (o: Partial<LiveInput> = {}): LiveInput => ({
  bot: 'b1', task: 't1', title: 'Build the website', startedAt: T0 - 7 * 60_000, step: { kind: 'tool', tool: 'read_file', since: T0 - 1_000 }, onScreen: true, ...o,
});
const doubt = (o: Partial<LiveInput> = {}) => input({ title: 'Build an app for my website', step: { kind: 'tool', tool: 'edit_file', since: T0 - 1_000 }, ...o });
const read = (pct: number) => noteDecisionsUsed({ data: { servers: [{ status: 'ok', lanes: { decisions: { status: 'ok', percent_used: pct } } }] } });
const answer = (choice: string): AskResult => ({ ok: true, body: { answers: { activity: { type: 'choice', choice, confidence: 0.9 }, time: { type: 'score', score: 2, confidence: 0.8, probabilities: { 2: 1 } } } } });
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  boot();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useLiveStatus', () => {
  it('says what it does, on what, and how long it has run', () => {
    const { result } = renderHook(() => useLiveStatus(input()));
    expect(result.current).toEqual({ phrase: "Reading the website's files", detail: 'Build the website', eta: { running: '7 min', left: null, why: null } });
  });
  it('null for no task, and for a task that ended', () => {
    const { result, rerender } = renderHook(({ i }: { i: LiveInput | null }) => useLiveStatus(i), { initialProps: { i: null as LiveInput | null } });
    expect(result.current).toBeNull();
    rerender({ i: input() });
    expect(result.current?.phrase).toBe("Reading the website's files");
    rerender({ i: null });
    expect(result.current).toBeNull();
  });
  it('moves with the clock by itself', async () => {
    const { result } = renderHook(() => useLiveStatus(input({ startedAt: T0 })));
    expect(result.current?.eta?.running).toBe('less than a minute');
    await advance(61_000);
    expect(result.current?.eta?.running).toBe('1 min');
    await advance(3 * 3_600_000);
    expect(result.current?.eta?.running).toBe('3 hr');
  });
  it('the title is one line with keys hidden', () => {
    const key = `sk-${'aB3dE5fG7hJ9kL1m'.repeat(3)}`;
    const { result } = renderHook(() => useLiveStatus(input({ title: `Use\n${key}\nnow` })));
    expect(result.current?.detail).not.toContain(key);
    expect(result.current?.detail).not.toContain('\n');
  });
  it('the time left with where it comes from', () => {
    const past = [9, 10, 11, 12].map((minutes, i) => ({ id: `p${i}`, title: 'Change a website', minutes }));
    const { result } = renderHook(() => useLiveStatus(input({ startedAt: T0, past })));
    expect(result.current?.eta).toEqual({ running: 'less than a minute', left: 'about 10 min left', why: 'From your last 4 tasks like this.' });
  });
});

describe('asking', () => {
  it('asks once, shows the answer, and not again for the same situation', async () => {
    read(0);
    const ask = vi.fn(() => Promise.resolve(answer('writing_code')));
    const { result } = renderHook(() => useLiveStatus(doubt(), { ask }));
    expect(result.current?.phrase).toBe('Changing the files');
    await advance(10_000);
    expect(result.current?.phrase).toBe('Writing the code');
    expect(result.current?.eta?.why).toBe("A first estimate from the task's title and tools.");
    await advance(10 * 60_000);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('never asks before the allowance was read, with half of it used, in a hidden tab, or off the screen', async () => {
    const ask = vi.fn(() => Promise.resolve(answer('writing_code')));
    const hook = renderHook(({ i }: { i: LiveInput }) => useLiveStatus(i, { ask }), { initialProps: { i: doubt() } });
    await advance(60_000);
    act(() => read(50));
    await advance(60_000);
    act(() => read(0));
    hook.rerender({ i: doubt({ onScreen: false }) });
    await advance(60_000);
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    hook.rerender({ i: doubt() });
    await advance(60_000);
    expect(ask).not.toHaveBeenCalled();
    state.mockRestore();
    await advance(10_000);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('off, it asks nothing and the rules still speak; the choice is kept, on by default', async () => {
    read(0);
    const ask = vi.fn(() => Promise.resolve(answer('writing_code')));
    const choice = renderHook(() => useLiveStatusOn());
    expect(choice.result.current[0]).toBe(true);
    act(() => choice.result.current[1](false));
    expect(choice.result.current[0]).toBe(false);
    expect(localStorage.getItem('hub.v3.live.on')).toBe('off');
    const { result } = renderHook(() => useLiveStatus(doubt(), { ask }));
    await advance(120_000);
    expect(result.current?.phrase).toBe('Changing the files');
    expect(ask).not.toHaveBeenCalled();
    act(() => choice.result.current[1](true));
    expect(localStorage.getItem('hub.v3.live.on')).toBeNull();
    await advance(10_000);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});

describe('sign-out', () => {
  const stored = () => ['book', 'notes', 'used'].map((k) => localStorage.getItem(`hub.v3.live.${k}`));
  const signOut = () => act(() => { expect(purgeOutgoingSession(readPage(), { reason: 'signout' })).toBe('purged'); });
  it('takes the book, the answers and the allowance\'s reading along; only the switch stays', async () => {
    read(0);
    const choice = renderHook(() => useLiveStatusOn());
    renderHook(() => useLiveStatus(doubt(), { ask: () => Promise.resolve(answer('writing_code')) }));
    await advance(10_000);
    act(() => choice.result.current[1](false));
    expect(stored()).not.toContain(null);
    signOut();
    expect(stored()).toEqual([null, null, null]);
    expect(localStorage.getItem('hub.v3.live.on')).toBe('off');
  });
  it('an answer or an error that comes after it writes nothing back', async () => {
    for (const late of [answer('writing_code'), { ok: false, gone: false, retryAfterMs: null }] satisfies AskResult[]) {
      boot();
      read(0);
      let reply: (r: AskResult) => void = () => {};
      const ask = vi.fn(() => new Promise<AskResult>((done) => { reply = done; }));
      const { unmount } = renderHook(() => useLiveStatus(doubt(), { ask }));
      await advance(10_000);
      expect(ask).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem('hub.v3.live.book')).not.toBeNull();
      signOut();
      await act(async () => { reply(late); await vi.advanceTimersByTimeAsync(60_000); });
      expect(stored()).toEqual([null, null, null]);
      unmount();
    }
  });
});

it('the day is this browser\'s', () => {
  expect(localDay(new Date(2026, 0, 5, 0, 1).getTime())).toBe('2026-01-05');
});

describe('LiveTime', () => {
  it('draws the time as a trigger that says where it comes from, and nothing without one', () => {
    const { container, rerender } = render(<LiveTime eta={{ running: '1 min', left: null, why: null }} />);
    expect(container.textContent).toBe('');
    rerender(<LiveTime eta={{ running: '1 min', left: 'about 5 min left', why: 'From your last 6 tasks like this.' }} />);
    expect(screen.getByRole('button').textContent).toContain('about 5 min left');
  });
});
