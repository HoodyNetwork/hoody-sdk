// Vitest: a schedule's history follows the list. When a read of the list shows a new last run (Run now, a poll) or the
// person presses Refresh, the open history is read again; its runs stay on screen while that read is out. A run with a
// finish time but no readable start time has no duration (never NaN).
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { readHistory, useHistory } from './data';
import type { SchedRow } from './logic';

const calls = vi.hoisted(() => [] as { entry: string; answer: (v: unknown) => void }[]);
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  fixtureModeActive: () => false,
  useCore: () => ({ gen: 1 }),
  useCurrentComputer: () => null,
  capture: () => ({}),
  api: (_route: unknown, input: { query: { entry_id: string } }) =>
    new Promise((answer) => {
      calls.push({ entry: input.query.entry_id, answer });
    }),
}));

afterEach(() => {
  calls.length = 0;
});

const row = (last: SchedRow['last']): SchedRow => ({ key: 'cron:a', src: 'cron', ref: { user: 'user', entry: 'a' }, can: { history: true }, last }) as unknown as SchedRow;
const runs = (id: string) => ({ runs: [{ run_id: id, started_at: '2026-10-25T08:00:00Z', finished_at: '2026-10-25T08:00:05Z', status: 'finished', exit_code: 0 }] });

describe('useHistory (live): reads again when the list shows a new run', () => {
  it('a new last run in the list reads the history again, keeping the old runs shown meanwhile', async () => {
    const { result, rerender } = renderHook(({ r, tick }) => useHistory(r, tick), { initialProps: { r: row({ k: 'worked', at: 1 }), tick: 0 } });
    await act(async () => calls[0]!.answer(runs('first')));
    expect(result.current.data?.runs[0]?.id).toBe('first');
    rerender({ r: row({ k: 'worked', at: 2 }), tick: 0 });
    expect(calls).toHaveLength(2);
    expect(result.current.isPending).toBe(false);
    expect(result.current.data?.runs[0]?.id).toBe('first');
    await act(async () => calls[1]!.answer(runs('second')));
    expect(result.current.data?.runs[0]?.id).toBe('second');
  });
  it('the same list read (nothing new) does not read again; the page\'s Refresh does', async () => {
    const { rerender } = renderHook(({ r, tick }) => useHistory(r, tick), { initialProps: { r: row({ k: 'worked', at: 1 }), tick: 0 } });
    await act(async () => calls[0]!.answer(runs('first')));
    rerender({ r: row({ k: 'worked', at: 1 }), tick: 0 });
    expect(calls).toHaveLength(1);
    rerender({ r: row({ k: 'worked', at: 1 }), tick: 1 });
    expect(calls).toHaveLength(2);
  });
});

describe('readHistory: durations', () => {
  it('a missing or invalid start time gives no duration; a valid interval gives one', async () => {
    const p = readHistory(row({ k: 'worked' }), null);
    calls[0]!.answer({
      runs: [
        { run_id: 'bad', started_at: 'not a time', finished_at: '2026-10-25T08:00:05Z', status: 'finished', exit_code: 0 },
        { run_id: 'none', finished_at: '2026-10-25T08:00:05Z', status: 'finished', exit_code: 0 },
        { run_id: 'back', started_at: '2026-10-25T08:00:09Z', finished_at: '2026-10-25T08:00:05Z', status: 'finished', exit_code: 0 },
        { run_id: 'good', started_at: '2026-10-25T08:00:00Z', finished_at: '2026-10-25T08:00:05Z', status: 'finished', exit_code: 0 },
      ],
    });
    const h = await p;
    expect(h.runs.map((r) => r.tookMs)).toEqual([null, null, null, 5000]);
  });
});
