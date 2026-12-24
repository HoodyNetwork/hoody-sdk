// Vitest: useGateArm counts its moment from when the new request is drawn, not from when it is put into the page. A page that
// hangs in between (a slow phone, a loaded machine) would else have let the moment pass before anyone could see the request,
// and a press aimed at the old one would answer the new one.
import { Activity } from 'react';
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { GATE_ARM, withGateArm } from './gateArm';
import { useGateArm } from './useGateArm';

let now = 0;
let back = () => {};
let asked = 0;
let frames = new Map<number, FrameRequestCallback>();
/** The browser draws. */
const draw = () => act(() => { const due = frames; frames = new Map(); for (const f of due.values()) f(now); });

beforeEach(() => {
  now = 10_000;
  frames = new Map();
  back = withGateArm(600, () => now);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => { frames.set(++asked, f); return asked; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => { frames.delete(id); });
});
afterEach(() => { back(); vi.restoreAllMocks(); });

test('a request in the place of another takes no answer until it has been drawn for the whole moment', () => {
  const { result, rerender } = renderHook(({ keys }) => useGateArm(keys), { initialProps: { keys: 'one' } });
  expect(result.current(), 'the first request, in an empty place').toBe(true);
  rerender({ keys: 'two' });
  expect(result.current()).toBe(false);
  // The page hangs: the moment passes, and nothing has been drawn yet.
  now += 5_000;
  expect(result.current(), 'not drawn yet').toBe(false);
  draw();
  expect(result.current(), 'just drawn').toBe(false);
  now += GATE_ARM.ms - 1;
  expect(result.current()).toBe(false);
  now += 1;
  expect(result.current(), 'the moment is over').toBe(true);
});

test('another change before the drawing starts the moment once, at the drawing', () => {
  const { result, rerender } = renderHook(({ keys }) => useGateArm(keys), { initialProps: { keys: 'one' } });
  rerender({ keys: '' });
  now += 5_000;
  rerender({ keys: 'two' });
  now += 5_000;
  expect(result.current()).toBe(false);
  draw();
  expect(result.current(), 'just drawn').toBe(false);
  now += GATE_ARM.ms - 1;
  expect(result.current()).toBe(false);
  now += 1;
  expect(result.current()).toBe(true);
});

test('a request that comes to the empty place within the moment starts it again, at its own drawing', () => {
  const { result, rerender } = renderHook(({ keys }) => useGateArm(keys), { initialProps: { keys: 'one' } });
  rerender({ keys: '' });
  draw();
  now += GATE_ARM.ms - 1;
  rerender({ keys: 'two' });
  now += 5_000;
  expect(result.current(), 'not drawn yet').toBe(false);
  draw();
  now += GATE_ARM.ms - 1;
  expect(result.current()).toBe(false);
  now += 1;
  expect(result.current()).toBe(true);
});

test('a page kept loaded that is hidden before the new request is drawn: shown again, its answers count after the moment', () => {
  let armed = () => true;
  const Card = ({ keys }: { keys: string }) => { armed = useGateArm(keys); return null; };
  const page = (keys: string, mode: 'visible' | 'hidden') => <Activity mode={mode}><Card keys={keys} /></Activity>;
  const { rerender } = render(page('one', 'visible'));
  rerender(page('two', 'visible'));
  rerender(page('two', 'hidden'));
  draw();
  now += 5_000;
  rerender(page('two', 'visible'));
  expect(armed(), 'not drawn yet').toBe(false);
  draw();
  now += GATE_ARM.ms - 1;
  expect(armed()).toBe(false);
  now += 1;
  expect(armed()).toBe(true);
});

test('a page kept loaded that is hidden within the moment: shown again, the moment starts again at the drawing', () => {
  let armed = () => true;
  const Card = ({ keys }: { keys: string }) => { armed = useGateArm(keys); return null; };
  const page = (keys: string, mode: 'visible' | 'hidden') => <Activity mode={mode}><Card keys={keys} /></Activity>;
  const { rerender } = render(page('one', 'visible'));
  rerender(page('two', 'visible'));
  draw();
  now += 50;
  rerender(page('two', 'hidden'));
  now += 5_000;
  rerender(page('two', 'visible'));
  expect(armed(), 'seen for 50 ms only').toBe(false);
  draw();
  now += GATE_ARM.ms - 1;
  expect(armed()).toBe(false);
  now += 1;
  expect(armed()).toBe(true);
  // Once over, hiding and showing the page holds up nothing.
  rerender(page('two', 'hidden'));
  rerender(page('two', 'visible'));
  expect(armed()).toBe(true);
});
