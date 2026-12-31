// Vitest: the patterns that hide keys are made ready in quiet moments, one at a time, and hide the same as when a text makes them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdleScheduler } from './preload';

type Run = Parameters<IdleScheduler['request']>[0];

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

/** A browser whose quiet moments come when the test says so. */
function browser() {
  const waiting: Run[] = [];
  const idle: IdleScheduler = { request: (run) => waiting.push(run), cancel: vi.fn(() => { waiting.length = 0; }) };
  return { idle, waiting, moment: (left = 50) => waiting.shift()!({ timeRemaining: () => left }) };
}

describe('readyWords', () => {
  it('leaves the page its start, then does one step per quiet moment until nothing is left', async () => {
    const { readyWords, WORDS_AFTER_MS } = await import('./readyWords');
    const { scrubSecrets } = await import('@kit/agent/code');
    const b = browser();
    readyWords(b.idle);
    vi.advanceTimersByTime(WORDS_AFTER_MS - 1);
    expect(b.waiting).toHaveLength(0);
    vi.advanceTimersByTime(1);
    let steps = 0;
    while (b.waiting.length > 0 && steps < 200) {
      expect(b.waiting).toHaveLength(1);
      b.moment();
      steps += 1;
    }
    expect(steps).toBeGreaterThan(10);
    expect(steps).toBeLessThan(200);
    expect(scrubSecrets(`token ghp_${'a1B2'.repeat(9)} end`)).toBe('token [hidden] end');
  });

  it('a text that comes between two steps is read with every pattern', async () => {
    const { readyWords, WORDS_AFTER_MS } = await import('./readyWords');
    const { scrubSecrets } = await import('@kit/agent/code');
    const b = browser();
    readyWords(b.idle);
    vi.advanceTimersByTime(WORDS_AFTER_MS);
    b.moment();
    expect(scrubSecrets(`npm_${'a1B2'.repeat(9)} and hf_${'a1B2'.repeat(6)}`)).toBe('[hidden] and [hidden]');
    b.moment();
    expect(b.waiting, 'nothing is left to do').toHaveLength(0);
  });

  it('a browser that tells of no quiet moments (Safari) is done within a few seconds, and stops when it is told to', async () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    try {
      const { readyWords, STEP_EVERY_MS, WORDS_AFTER_MS } = await import('./readyWords');
      const { readyScrub } = await import('@kit/agent/code');
      const stop = readyWords();
      vi.advanceTimersByTime(WORDS_AFTER_MS + STEP_EVERY_MS * 3);
      expect(vi.getTimerCount(), 'one step at a time').toBe(1);
      stop();
      expect(vi.getTimerCount()).toBe(0);
      readyWords();
      vi.advanceTimersByTime(WORDS_AFTER_MS + STEP_EVERY_MS * 40);
      expect(vi.getTimerCount(), 'nothing is left to do').toBe(0);
      expect(readyScrub()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does nothing in a moment that is nearly over, and stops when it is told to', async () => {
    const { readyWords, WORDS_AFTER_MS } = await import('./readyWords');
    const b = browser();
    const stop = readyWords(b.idle);
    vi.advanceTimersByTime(WORDS_AFTER_MS);
    b.moment(2);
    expect(b.waiting).toHaveLength(1);
    stop();
    expect(b.waiting).toHaveLength(0);
  });
});
