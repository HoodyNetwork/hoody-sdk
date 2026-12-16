// The turn reducer and event.auto_review: a turn keeps the newest step of its own review (never another turn's, never a requested
// one, never an older step over a newer one), and dates the review's start only from a live frame: a step read from the backlog
// or replayed before the turn was known has no start this page saw, so no running time is shown for it.
import { describe, expect, test } from 'vitest';
import * as L from './logic';

let SEQ = 0;
const env = (type: string, data: unknown, o: { turn?: string } = {}) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: o.turn ?? 'T1', event: { type, data } });
const frame = (e: ReturnType<typeof env>, o: { now?: number; backlog?: true } = {}) => ({ type: 'frame', name: e.event.type.slice(6), data: e, ...o }) as unknown as L.Action;
const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action);

const step = (o: Record<string, unknown> = {}) => ({ turn_id: 'T1', task_id: 'task_A', state: 'reviewing', round: 1, answer: 'provisional', ...o });
const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
const done = { turn_id: 'T1', task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean', counts: zero, spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z' };

describe('reducer: event.auto_review', () => {
  test("keeps its own review's newest step, dated from the first live one", () => {
    const s = run(started(),
      frame(env('event.auto_review', step()), { now: 5_000 }),
      frame(env('event.auto_review', step({ state: 'correcting' })), { now: 9_000 }));
    expect(s.review?.state).toBe('correcting');
    expect(s.reviewSince).toBe(5_000);
    const end = run(s, frame(env('event.auto_review', done), { now: 12_000 }));
    expect(end.review?.state).toBe('done');
    expect(end.reviewSince).toBe(5_000);
  });

  test('a step read from the backlog has no start this page saw', () => {
    const s = run(started(), frame(env('event.auto_review', step()), { now: 5_000, backlog: true }));
    expect(s.review?.state).toBe('reviewing');
    expect(s.reviewSince).toBeNull();
    // A later live step does not date it either: the review started before this page saw it.
    const later = run(s, frame(env('event.auto_review', step({ state: 'correcting' })), { now: 9_000 }));
    expect(later.reviewSince).toBeNull();
  });

  test("another turn's review, a requested review and a refused shape leave the turn as it was", () => {
    const s = run(started(),
      frame(env('event.auto_review', step({ turn_id: 'T9' }), { turn: 'T9' }), { now: 1 }),
      frame(env('event.auto_review', { turn_id: 'review:r1', task_id: 'task_R', state: 'reviewing', round: 1, requested: true }), { now: 1 }),
      frame(env('event.auto_review', { ...step(), round: 0 }), { now: 1 }),
      frame(env('event.auto_review', { ...step(), headline: 'AGENT' }), { now: 1 }));
    expect(s.review).toBeNull();
    expect(s.reviewSince).toBeNull();
  });

  test('an older step never replaces the report', () => {
    const s = run(started(),
      frame(env('event.auto_review', done), { now: 1 }),
      frame(env('event.auto_review', step({ round: 1 })), { now: 2 }));
    expect(s.review?.state).toBe('done');
  });
});

describe("a review's running time is dated only from its first step seen live", () => {
  test('a correcting step or a later round seen first dates nothing', () => {
    expect(run(started(), frame(env('event.auto_review', step({ state: 'correcting' })), { now: 5000 })).reviewSince).toBeNull();
    expect(run(started(), frame(env('event.auto_review', step({ round: 2 })), { now: 5000 })).reviewSince).toBeNull();
    expect(run(started(), frame(env('event.auto_review', step()), { now: 5000, backlog: true })).reviewSince).toBeNull();
    expect(run(started(), frame(env('event.auto_review', step()), { now: 5000 })).reviewSince).toBe(5000);
  });
});

