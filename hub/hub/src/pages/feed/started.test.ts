// "Go on today" whose answer was lost: "Check again" may call it done only when a fresh read shows it.
import { expect, test } from 'vitest';
import { hasStarted, startOf } from './data';
import type { Feed } from './types';

const stop = (at: number): Feed['problem'] => ({ code: 'daily_limit', message: '', until: null, at });

test('a Feed that stood still has started once its problem is gone or is a newer one, not because it counts as running', () => {
  const sent = startOf({ id: 'f1', problem: stop(100) });
  expect(hasStarted(sent, { state: 'running', problem: stop(100) })).toBe(false);
  expect(hasStarted(sent, { state: 'running', problem: null })).toBe(true);
  expect(hasStarted(sent, { state: 'running', problem: stop(200) })).toBe(true);
  expect(hasStarted(sent, { state: 'paused', problem: null })).toBe(false);
});

test('a new or paused one has started when it runs, also when it stands still at once', () => {
  const sent = startOf({ id: 'f1', problem: null });
  expect(hasStarted(sent, { state: 'paused', problem: null })).toBe(false);
  expect(hasStarted(sent, { state: 'running', problem: null })).toBe(true);
  expect(hasStarted(sent, { state: 'running', problem: stop(100) })).toBe(true);
});
