// being-made.test.tsx: when a new computer's wait counts as long. By the API's own time where there is one, else from when this tab
// saw it first, and the page hears of it without a new answer of the list.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beingMadeSince, LONG_MAKING_MS, useLongMaking, type MakingRow } from './being-made';

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const at = (ms: number) => new Date(ms).toISOString();
let n = 0;
/** A row of its own each time: what this tab saw before is kept by id. */
const row = (o: Partial<MakingRow> = {}): MakingRow => ({ id: `c${(n += 1)}`, status: 'creating', ...o });
const long = (rows: MakingRow[]) => renderHook((p: { rows: MakingRow[] }) => useLongMaking(p.rows), { initialProps: { rows } });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe('when a computer began to be made', () => {
  it('the hand-over counts before the build, and a time ahead of this clock is now', () => {
    expect(beingMadeSince(row({ owned_since: at(NOW - 5_000), created_at: at(NOW - 900_000) }))).toBe(NOW - 5_000);
    expect(beingMadeSince(row({ created_at: at(NOW - 9_000) }))).toBe(NOW - 9_000);
    expect(beingMadeSince(row({ created_at: at(NOW + 9_000) }))).toBe(NOW);
  });

  it('one being handed over has the pool\'s build time, and a zero or missing time says nothing: from when it was first seen', () => {
    for (const r of [row({ status: 'claiming', created_at: at(NOW - 900_000) }), row({ created_at: at(0) }), row(), row({ created_at: 'soon' })]) {
      vi.setSystemTime(NOW);
      expect(beingMadeSince(r)).toBe(NOW);
      vi.setSystemTime(NOW + 30_000);
      expect(beingMadeSince(r)).toBe(NOW);
    }
  });

  it('one that has run is not being made, whatever its state', () => {
    for (const status of ['running', 'starting', 'restarting', 'stopped', 'failed', undefined, 3]) expect(beingMadeSince(row({ status }))).toBeNull();
  });
});

describe('a making that takes long', () => {
  it('is named once the minute is over, with no new answer, and no more once it runs', () => {
    const young = row({ created_at: at(NOW - 20_000) });
    const old = row({ created_at: at(NOW - 5 * LONG_MAKING_MS) });
    const h = long([young, old]);
    expect([...h.result.current]).toEqual([old.id]);
    act(() => { vi.advanceTimersByTime(LONG_MAKING_MS - 25_000); });
    expect(h.result.current.has(young.id)).toBe(false);
    act(() => { vi.advanceTimersByTime(7_000); });
    expect(h.result.current.has(young.id)).toBe(true);
    h.rerender({ rows: [{ ...young, status: 'running' }, { ...old, status: 'running' }] });
    expect(h.result.current.size).toBe(0);
  });

  it('a copy waits for its files, not for a server: never named', () => {
    expect(long([row({ status: 'copying', created_at: at(NOW - 10 * LONG_MAKING_MS) })]).result.current.size).toBe(0);
  });

  it('the same answer gives the same set, and one that is not being made sets no timer', () => {
    const rows = [row({ created_at: at(NOW - 2 * LONG_MAKING_MS) })];
    const h = long(rows);
    const before = h.result.current;
    h.rerender({ rows: [...rows] });
    expect(h.result.current).toBe(before);
    long([row({ status: 'running' })]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
