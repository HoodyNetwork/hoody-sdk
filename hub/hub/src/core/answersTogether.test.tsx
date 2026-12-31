// drawn: how often React draws while answers come in one by one
import { act, cleanup, render } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MANY_READS, MOST_MS, SLOW_MS, answersTogether } from './answersTogether';
import { TOGETHER_MS, tellTogether } from './tellTogether';

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance', 'queueMicrotask'] }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

/** A page of one store whose drawing takes `cost` ms, told of `answers` answers 10 ms apart. Answers how often it was drawn. */
async function drawings(cost: number, answers: number): Promise<{ draws: number; shown: string | null }> {
  let value = 0, draws = 0;
  const readers = new Set<() => void>();
  const subscribe = (l: () => void) => { readers.add(l); return () => { readers.delete(l); }; };
  const Page = () => {
    const seen = useSyncExternalStore(subscribe, () => value);
    draws++;
    vi.setSystemTime(Date.now() + cost);
    clock += cost;
    return <p>{seen}</p>;
  };
  let clock = 0;
  const page = render(<Page />);
  draws = 0;
  const tell = answersTogether(() => clock);
  for (let i = 1; i <= answers; i++) {
    value = i;
    tell(() => { for (const l of readers) l(); });
    clock += 10;
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
  }
  await act(async () => { clock += MOST_MS; await vi.advanceTimersByTimeAsync(MOST_MS); });
  return { draws, shown: page.container.textContent };
}

describe('answers that come one by one', () => {
  it('are each drawn where a drawing is quick', async () => {
    const r = await drawings(1, 40);
    expect(r.shown).toBe('40');
    expect(r.draws).toBe(40);
  });

  it('are drawn together where a drawing is slow: the drawings do not grow with the answers, and the last answer stands', async () => {
    const r = await drawings(80, 400);
    expect(r.shown).toBe('400');
    expect(r.draws).toBeLessThan(40);
  });

  it('are drawn together where many drawings of a middling length would fill the browser', async () => {
    const r = await drawings(22, 400);
    expect(r.shown).toBe('400');
    expect(r.draws).toBeLessThan(80);
  });

  it('are not held after a slow drawing while there are few reads', async () => {
    let clock = 0, told = 0, reads = MANY_READS - 1;
    const tell = answersTogether(() => clock, () => reads >= MANY_READS);
    const slow = async () => { tell(() => { clock += 100 * SLOW_MS; }); await vi.advanceTimersByTimeAsync(0); };
    await slow();
    tell(() => { told++; });
    await vi.advanceTimersByTimeAsync(0);
    expect(told).toBe(1);
    reads = MANY_READS;
    await slow();
    tell(() => { told++; });
    await vi.advanceTimersByTimeAsync(0);
    expect(told).toBe(1);
  });

  it('are told in their order, none left out, and one that throws keeps none of the others back', async () => {
    const said: number[] = [];
    const tell = answersTogether(() => 0);
    tell(() => said.push(1));
    tell(() => { throw new Error('its own'); });
    tell(() => said.push(3));
    await expect(vi.runAllTimersAsync()).rejects.toThrow('its own');
    await vi.runAllTimersAsync();
    expect(said).toEqual([1, 3]);
  });

  it('wait MOST_MS at most, however long a drawing took', async () => {
    let clock = 0, told = 0;
    const tell = answersTogether(() => clock);
    tell(() => { clock += 100 * SLOW_MS; });
    await vi.advanceTimersByTimeAsync(0);
    tell(() => { told++; });
    clock += MOST_MS - 1;
    await vi.advanceTimersByTimeAsync(MOST_MS - 1);
    expect(told).toBe(0);
    clock += 1;
    await vi.advanceTimersByTimeAsync(1);
    expect(told).toBe(1);
  });

  it('wait too when the slow drawing itself brought them', async () => {
    let clock = 0, told = 0;
    const tell = answersTogether(() => clock);
    tell(() => { queueMicrotask(() => { clock += 100 * SLOW_MS; tell(() => { told++; }); }); });
    await vi.advanceTimersByTimeAsync(0);
    clock += MOST_MS - 1;
    await vi.advanceTimersByTimeAsync(MOST_MS - 1);
    expect(told).toBe(0);
    clock += 1;
    await vi.advanceTimersByTimeAsync(1);
    expect(told).toBe(1);
  });

  it('do not wait when the clock was set back', async () => {
    let clock = 50_000, told = 0;
    const tell = answersTogether(() => clock);
    tell(() => { clock += 100 * SLOW_MS; });
    await vi.advanceTimersByTimeAsync(0);
    clock = 0;
    tell(() => { told++; });
    await vi.advanceTimersByTimeAsync(0);
    expect(told).toBe(1);
  });
});

describe('a timer that is gone', () => {
  // As when a test puts the clock back while an answer waits: its timers go with it.
  it('does not stop the answers: the next one brings those that waited along', async () => {
    const said: number[] = [];
    const tell = answersTogether(() => 0);
    tell(() => said.push(1));
    vi.clearAllTimers();
    tell(() => said.push(2));
    await vi.runAllTimersAsync();
    expect(said).toEqual([1, 2]);
  });

  it('does not stop tellTogether either', async () => {
    let told = 0;
    const tell = tellTogether(() => { told++; });
    tell();
    tell();
    vi.clearAllTimers();
    tell();
    await vi.advanceTimersByTimeAsync(TOGETHER_MS);
    expect(told).toBe(2);
  });
});

describe('tellTogether', () => {
  it('tells the first at once and hundreds that follow a few times a second, the last one too', async () => {
    let told = 0;
    const tell = tellTogether(() => { told++; });
    tell();
    expect(told).toBe(1);
    for (let i = 0; i < 300; i++) { tell(); await vi.advanceTimersByTimeAsync(10); }
    expect(told).toBeLessThanOrEqual(3000 / TOGETHER_MS + 1);
    const before = told;
    tell();
    await vi.advanceTimersByTimeAsync(TOGETHER_MS);
    expect(told).toBe(before + 1);
  });
});
