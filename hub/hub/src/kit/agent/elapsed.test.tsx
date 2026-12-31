// One clock for every running time: a place that appears between two ticks says the same as the one already there, and both move together.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRunNow } from './elapsed';

const START = 1_800_000_000_000;
const Time = ({ id, on = true }: { id: string; on?: boolean }) => <p data-testid={id}>{Math.floor((useRunNow(on) - START) / 1000)}</p>;
const says = (id: string) => screen.getByTestId(id).textContent;

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(START + 300); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('a second place that appears between two ticks never says another second', () => {
  const view = render(<Time id="line" />);
  act(() => { vi.advanceTimersByTime(800); }); // 1.1 s after the start, before the line's first tick
  view.rerender(<><Time id="line" /><Time id="window" /></>);
  expect([says('line'), says('window')]).toEqual(['0', '0']);
  act(() => { vi.advanceTimersByTime(300); });
  expect([says('line'), says('window')]).toEqual(['1', '1']);
  act(() => { vi.advanceTimersByTime(5000); });
  expect([says('line'), says('window')]).toEqual(['6', '6']);
});

it('stops with the last place, and the next one starts at the time it is', () => {
  const view = render(<Time id="line" />);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
  act(() => { vi.advanceTimersByTime(60_000); });
  render(<Time id="line" />);
  expect(says('line')).toBe('60');
});
