// The one-time pass of a deliberate close (allowNextNavigation), under a played clock that starts at 0: a pass nobody gave
// is never taken, and a given one is taken once. Counted wrong, a test of "Discard changes?" would be green for nothing.
import { afterEach, expect, it, vi } from 'vitest';
import { allowNextNavigation, takeAllowedNavigation } from './shared';

afterEach(() => { vi.useRealTimers(); });

it('nobody gave a pass: none is taken, also at the very start of a played clock', () => {
  vi.useFakeTimers();
  expect(performance.now()).toBe(0);
  expect(takeAllowedNavigation()).toBe(false);
});

it('one pass is taken once', () => {
  vi.useFakeTimers();
  allowNextNavigation();
  expect([takeAllowedNavigation(), takeAllowedNavigation()]).toEqual([true, false]);
});
