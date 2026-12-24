// Vitest: pollAfter, a core read's next automatic poll. Its interval; its paceWhile pace (never slower than the interval)
// while its last answer says so; never sooner than a server's Retry-After after a refusal (waitAfterRefusal), whatever
// the pace.
import { describe, expect, it } from 'vitest';
import { awayPollAfter, pollAfter, SourceError } from './source';

const waiting = { ms: 10_000, when: (d: unknown) => (d as { waiting?: boolean } | null)?.waiting === true };
const refused = (ms: number) => new SourceError('server', null, 429, { retryAfterMs: ms });

describe('pollAfter', () => {
  it('the interval while the answer does not say so, or there is no answer yet', () => {
    expect(pollAfter({ paceWhile: waiting }, 30_000, { data: { waiting: false }, error: null, errorUpdatedAt: 0 }, 0)).toBe(30_000);
    expect(pollAfter({ paceWhile: waiting }, 30_000, { error: null, errorUpdatedAt: 0 }, 0)).toBe(30_000);
    expect(pollAfter({}, 30_000, { data: { waiting: true }, error: null, errorUpdatedAt: 0 }, 0)).toBe(30_000);
  });

  it('the pace while the answer says so; a pace slower than the interval never slows it', () => {
    expect(pollAfter({ paceWhile: waiting }, 30_000, { data: { waiting: true }, error: null, errorUpdatedAt: 0 }, 0)).toBe(10_000);
    expect(pollAfter({ paceWhile: { ...waiting, ms: 60_000 } }, 30_000, { data: { waiting: true }, error: null, errorUpdatedAt: 0 }, 0)).toBe(30_000);
  });

  it('after a refusal with Retry-After, not sooner than it; without waitAfterRefusal the wait is not read', () => {
    const state = { data: { waiting: true }, error: refused(45_000), errorUpdatedAt: 1_000 };
    expect(pollAfter({ paceWhile: waiting, waitAfterRefusal: true }, 30_000, state, 1_000)).toBe(45_000);
    expect(pollAfter({ paceWhile: waiting, waitAfterRefusal: true }, 30_000, state, 40_000)).toBe(30_000);
    expect(pollAfter({ paceWhile: waiting }, 30_000, state, 1_000)).toBe(30_000);
  });

  it('the pace only while the last read had no error: a failed read or a 404 that kept a waiting answer goes back to the interval', () => {
    const failed = { data: { waiting: true }, error: new SourceError('network', null, 0), errorUpdatedAt: 1_000 };
    const gone = { data: { waiting: true }, error: new SourceError('not_found', null, 404), errorUpdatedAt: 1_000 };
    expect(pollAfter({ paceWhile: waiting }, 30_000, failed, 2_000)).toBe(30_000);
    expect(pollAfter({ paceWhile: waiting, waitAfterRefusal: true }, 30_000, gone, 2_000)).toBe(30_000);
    expect(pollAfter({ paceWhile: waiting }, 30_000, { ...failed, error: null }, 2_000)).toBe(10_000);
  });
});

describe('awayPollAfter: a hidden page\'s poll', () => {
  const away = { ms: 57_000, when: (d: unknown) => (d as { bots: number }).bots > 0 };
  it('its own pace while the answer gives something to wait for, or there is none yet; else none', () => {
    expect(awayPollAfter({}, away, { data: { bots: 1 }, error: null, errorUpdatedAt: 0 }, 0)).toBe(57_000);
    expect(awayPollAfter({}, away, { error: null, errorUpdatedAt: 0 }, 0)).toBe(57_000);
    expect(awayPollAfter({}, away, { data: { bots: 0 }, error: null, errorUpdatedAt: 0 }, 0)).toBe(false);
  });
  it('a read whose last try failed goes on; never sooner than its Retry-After', () => {
    const state = { data: { bots: 1 }, error: refused(300_000), errorUpdatedAt: 1_000 };
    expect(awayPollAfter({}, away, state, 1_000)).toBe(57_000);
    expect(awayPollAfter({ waitAfterRefusal: true }, away, state, 1_000)).toBe(300_000);
  });
  it('a failed try goes on also when the answer kept from before gives nothing to wait for', () => {
    const state = { data: { bots: 0 }, error: refused(300_000), errorUpdatedAt: 1_000 };
    expect(awayPollAfter({}, away, state, 1_000)).toBe(57_000);
    expect(awayPollAfter({ waitAfterRefusal: true }, away, state, 1_000)).toBe(300_000);
  });
});
