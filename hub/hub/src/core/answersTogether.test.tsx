// drawn: how often React draws while answers come in one by one
import { notifyManager, QueryObserver } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASKED_MS, IDLE_REST, LONGEST_MS, MANY_READS, MOST_MS, SLOW_MS, answersTogether, personActs, personCalls, personGoesOn, personWaits } from './answersTogether';
import { snapshot } from './ctx';
import { bootFixtureCore, LIFECYCLE, noteSending } from './index';
import { queryClient } from './query';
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

describe('while nobody waits', () => {
  /** How long an answer is held that comes right after a drawing of `cost` ms; `asked`: whether somebody waits for it. */
  const held = async (cost: number, asked: () => boolean): Promise<number> => {
    let clock = 0, at = -1;
    const tell = answersTogether(() => clock, () => true, asked);
    tell(() => { clock += cost; });
    await vi.advanceTimersByTimeAsync(0);
    const from = clock;
    tell(() => { at = clock; });
    for (let i = 0; at < 0 && i < 400; i++) { clock += 10; await vi.advanceTimersByTimeAsync(10); }
    return at - from;
  };

  it('the pause follows what the last drawing took: twice as long, never under MOST_MS and never over LONGEST_MS', async () => {
    expect(await held(20, () => false)).toBe(MOST_MS);
    expect(await held(500, () => false)).toBe(500 * IDLE_REST);
    expect(await held(3_000, () => false)).toBe(LONGEST_MS);
    expect(await held(500, () => true)).toBe(MOST_MS);
    expect(await held(SLOW_MS - 1, () => false)).toBeLessThanOrEqual(10);
  });

  it('what somebody waits for brings the held ones along after the short pause', async () => {
    let clock = 0, waits = false;
    const said: number[] = [];
    const tell = answersTogether(() => clock, () => true, () => waits);
    tell(() => { clock += 1_000; });
    await vi.advanceTimersByTimeAsync(0);
    tell(() => said.push(1));
    clock += MOST_MS; await vi.advanceTimersByTimeAsync(MOST_MS);
    expect(said).toEqual([]);
    waits = true;
    tell(() => said.push(2));
    await vi.advanceTimersByTimeAsync(0);
    expect(said).toEqual([1, 2]);
  });

  it('somebody waits for a while after each press, and for what it asked for when that comes late; without a shell that says so, always', async () => {
    expect(personWaits()).toBe(true);
    await vi.advanceTimersByTimeAsync(10 * ASKED_MS);
    expect(personWaits()).toBe(true);
    personActs();
    await vi.advanceTimersByTimeAsync(ASKED_MS - 1);
    expect(personWaits()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(personWaits()).toBe(false);
    // From the call of a page until it stands, and while it reads.
    personCalls();
    await vi.advanceTimersByTimeAsync(3 * ASKED_MS);
    expect(personWaits()).toBe(true);
    personGoesOn();
    await vi.advanceTimersByTimeAsync(ASKED_MS - 1);
    expect(personWaits()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(personWaits()).toBe(false);
  });

  /** A Hub with many reads on a device that draws for 900 ms. `held(name)`: the answer to `name` comes right behind such a drawing; how
   *  long it is held after it. */
  let devices = 0;
  const slowDevice = async () => {
    // Each begins later than the one before it ended: until when somebody waits outlives a test, its clock does not.
    let drawn = 1_000_000 * ++devices;
    const now = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => now() + drawn);
    for (let i = 0; i < MANY_READS; i++) queryClient.setQueryData(['one of many', i], i);
    const ends = new Map<string, (says?: number) => void>(), told = new Map<string, number>(), stop: (() => void)[] = [];
    const ask = (name: string, then?: () => void, queryKey: readonly unknown[] = [name]) => {
      const o = new QueryObserver(queryClient, { queryKey, staleTime: Infinity, retry: false, queryFn: () => new Promise<number>((done) => { ends.set(name, (says = performance.now()) => done(says)); }) });
      // As useQuery listens: through the scheduler.
      stop.push(o.subscribe(notifyManager.batchCalls(() => {
        const r = o.getCurrentResult();
        if (r.fetchStatus === 'idle' && r.data !== undefined && !told.has(name)) { told.set(name, performance.now()); then?.(); }
      })));
      return o;
    };
    let n = 0;
    stop.push(new QueryObserver(queryClient, { queryKey: ['drawn slowly'], enabled: false }).subscribe(notifyManager.batchCalls(() => { drawn += 900; })));
    const held = async (name: string, says?: number) => {
      await vi.advanceTimersByTimeAsync(3_000);
      queryClient.setQueryData(['drawn slowly'], ++n);
      const before = drawn;
      for (let i = 0; drawn === before && i < 400; i++) await vi.advanceTimersByTimeAsync(1);
      const from = performance.now();
      told.delete(name);
      ends.get(name)!(says);
      for (let i = 0; !told.has(name) && i < 400; i++) await vi.advanceTimersByTimeAsync(10);
      return told.get(name)! - from;
    };
    return { ask, held, end: () => { for (const s of stop) s(); queryClient.clear(); vi.restoreAllMocks(); } };
  };

  it.each([6_000, 15_000])('what a press asked for is told as soon as ever when it comes %i ms later, right behind a slow drawing, and so is what it asks for in turn', async (ms) => {
    const hub = await slowDevice();
    personActs();
    hub.ask('opened by the press', () => hub.ask('the next link'));
    await vi.advanceTimersByTimeAsync(ms);
    expect(personWaits()).toBe(false);
    expect(await hub.held('opened by the press')).toBeLessThanOrEqual(MOST_MS + 10);
    await vi.advanceTimersByTimeAsync(ms);
    expect(personWaits()).toBe(false);
    expect(await hub.held('the next link')).toBeLessThanOrEqual(MOST_MS + 10);
    hub.end();
  });

  it('what was known and is asked again by a press or after a change is waited for too; what begins by itself is not', async () => {
    const hub = await slowDevice();
    personActs();
    const known = hub.ask('known');
    await vi.advanceTimersByTimeAsync(0);
    await hub.held('known');
    await vi.advanceTimersByTimeAsync(3 * ASKED_MS);
    void known.refetch();
    expect(await hub.held('known')).toBeGreaterThan(4 * MOST_MS);
    await vi.advanceTimersByTimeAsync(3 * ASKED_MS);
    personActs();
    void known.refetch();
    await vi.advanceTimersByTimeAsync(3 * ASKED_MS);
    expect(await hub.held('known')).toBeLessThanOrEqual(MOST_MS + 10);
    await vi.advanceTimersByTimeAsync(3 * ASKED_MS);
    void queryClient.invalidateQueries({ queryKey: ['known'] });
    await vi.advanceTimersByTimeAsync(3 * ASKED_MS);
    expect(await hub.held('known')).toBeLessThanOrEqual(MOST_MS + 10);
    hub.end();
  });

  it('a computer that takes 20 seconds: the poll that brings its new state is told as soon as ever, one that says the same or is about something else is not', async () => {
    bootFixtureCore();
    const hub = await slowDevice(), ID = 'ce0000000000000000000001';
    const { account, realm, gen } = snapshot();
    personActs();
    const list = hub.ask('list', undefined, ['hub', account, realm, gen, 'GET realm /computers']);
    const other = hub.ask('notices', undefined, ['hub', account, realm, gen, 'GET realm /notices']);
    await vi.advanceTimersByTimeAsync(0);
    await hub.held('list');
    await hub.held('notices');
    const over = noteSending(ID, LIFECYCLE, 'start');
    await vi.advanceTimersByTimeAsync(20_000);
    void list.refetch();
    void other.refetch();
    expect(personWaits()).toBe(false);
    expect(await hub.held('notices')).toBeGreaterThan(4 * MOST_MS);
    expect(await hub.held('list', 7)).toBeLessThanOrEqual(MOST_MS + 10);
    // The same again brings nothing: the calm stays.
    await vi.advanceTimersByTimeAsync(20_000);
    void list.refetch();
    expect(await hub.held('list', 7)).toBeGreaterThan(4 * MOST_MS);
    // It is over: a poll of the list is a poll like any other.
    over();
    await vi.advanceTimersByTimeAsync(20_000);
    void list.refetch();
    expect(await hub.held('list')).toBeGreaterThan(4 * MOST_MS);
    hub.end();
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
    // And one step more: it is told with the answers.
    await vi.advanceTimersByTimeAsync(TOGETHER_MS + 1);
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
