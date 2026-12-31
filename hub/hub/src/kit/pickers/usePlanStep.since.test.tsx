// How long a sign-in has been waited for counts from the sign-in, however long the page stood open before it. Counted from the
// opening, "takes a little longer" stood there at once after 10 seconds, "sign in again" after 45, and after 5 minutes the computer
// was read once and never again: all of it to a person who had just signed in.
// drawn: the wrong time came from the very draw that turns the hook's clock on, which only a mounted hook goes through
import type { plan } from '@core';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAN_STEP, usePlanStep } from './usePlanStep';

const T0 = new Date('2026-10-31T12:00:00Z').getTime();
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); });
afterEach(() => vi.useRealTimers());

const OPEN: plan.PlanView = { at: 'link', doing: null, url: null, code: 'open', note: null, why: null, term: null, doneAt: null };
const doneAt = (at: number): plan.PlanView => ({ ...OPEN, at: 'done', doneAt: at });

function page() {
  const read = vi.fn();
  const hook = renderHook((p: { view: plan.PlanView }) => usePlanStep({ member: 'claude', view: p.view, known: false, models: true, read }), { initialProps: { view: OPEN } });
  return {
    read,
    says: () => hook.result.current?.at ?? null,
    look: () => act(() => hook.result.current?.look()),
    signIn: () => hook.rerender({ view: doneAt(Date.now()) }),
    signInAgain: () => hook.rerender({ view: OPEN }),
    pass: (ms: number) => act(() => void vi.advanceTimersByTime(ms)),
  };
}

/** From the sign-in on: the plain line at once, "longer" after slowMs, "late" after lateMs, and the computer read again meanwhile. */
function waitsFromNow(p: ReturnType<typeof page>) {
  p.read.mockClear();
  p.signIn();
  expect(p.says()).toBe('models');
  expect(p.read).toHaveBeenCalledTimes(1);
  p.pass(PLAN_STEP.everyMs);
  expect(p.read).toHaveBeenCalledTimes(2);
  p.pass(PLAN_STEP.slowMs - PLAN_STEP.everyMs - 1_000);
  expect(p.says()).toBe('models');
  p.pass(2_000);
  expect(p.says()).toBe('slow');
  p.pass(PLAN_STEP.lateMs - PLAN_STEP.slowMs - 2_000);
  expect(p.says()).toBe('slow');
  p.pass(2_000);
  expect(p.says()).toBe('late');
}

describe('usePlanStep: the wait counts from the sign-in', () => {
  it.each([0, 5_000, 11_000, 60_000, 360_000])('open for %i ms, then signed in', (open) => {
    const p = page();
    p.pass(open);
    expect(p.says()).toBeNull();
    waitsFromNow(p);
  });

  it('a second sign-in on the same page, long after the first wait ended', () => {
    const p = page();
    waitsFromNow(p);
    p.signInAgain();
    expect(p.says()).toBeNull();
    p.pass(60_000);
    waitsFromNow(p);
  });

  it('"Look again" and a sign-in right after a late one each wait as long again', () => {
    const p = page();
    waitsFromNow(p);
    p.look();
    expect(p.says()).toBe('models');
    p.pass(PLAN_STEP.lateMs + 1_000);
    expect(p.says()).toBe('late');
    waitsFromNow(p);
  });
});
