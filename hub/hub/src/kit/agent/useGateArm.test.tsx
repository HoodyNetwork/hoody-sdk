// Vitest: useGateArm counts its moment from when the new request is drawn, not from when it is put into the page. A page that
// hangs in between (a slow phone, a loaded machine) would else have let the moment pass before anyone could see the request,
// and a press aimed at the old one would answer the new one.
import { Activity } from 'react';
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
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

test('a request that comes to a place long empty takes no answer in its first moment, when another was there before it', () => {
  const { result, rerender } = renderHook(({ keys }) => useGateArm(keys), { initialProps: { keys: 'one' } });
  rerender({ keys: '' });
  draw();
  now += 60_000;
  rerender({ keys: 'two' });
  expect(result.current(), 'not drawn yet').toBe(false);
  draw();
  now += GATE_ARM.ms - 1;
  expect(result.current()).toBe(false);
  now += 1;
  expect(result.current()).toBe(true);
  // One more beside it holds up no answer to the one that stands.
  rerender({ keys: 'two three' });
  expect(result.current()).toBe(true);
});

test('a host drawn after another request stood in its place: its first one takes no answer in its first moment, however late it comes', () => {
  const { result, rerender } = renderHook(({ keys, after }) => useGateArm(keys, { after }), { initialProps: { keys: '', after: true } });
  now += 60_000;
  rerender({ keys: 'one', after: true });
  expect(result.current(), 'not drawn yet').toBe(false);
  draw();
  now += GATE_ARM.ms - 1;
  expect(result.current()).toBe(false);
  now += 1;
  expect(result.current()).toBe(true);
});

test('hearing later that another stood there holds up no answer to the one on screen', () => {
  const { result, rerender } = renderHook(({ keys, after }) => useGateArm(keys, { after }), { initialProps: { keys: 'one', after: false } });
  rerender({ keys: 'one', after: true });
  expect(result.current()).toBe(true);
});

test('the whole call of a request that followed another appears: its moment starts again; the first request here never waits for it', () => {
  const { result, rerender } = renderHook(({ keys, ready }) => useGateArm(keys, { ready }), { initialProps: { keys: 'one', ready: false } });
  rerender({ keys: 'one', ready: true });
  expect(result.current(), 'the first request').toBe(true);
  rerender({ keys: 'two', ready: false });
  draw();
  now += 5_000;
  expect(result.current(), 'Deny counts while the call is loading').toBe(true);
  rerender({ keys: 'two', ready: true });
  expect(result.current(), 'the card has just changed').toBe(false);
  draw();
  now += GATE_ARM.ms - 1;
  expect(result.current()).toBe(false);
  now += 1;
  expect(result.current()).toBe(true);
});

describe('a real press that a busy page hears late', () => {
  let clock = 0;
  let event: { isTrusted: boolean; timeStamp: number } | undefined;
  /** Asks as the page does while it hears a press made `ago` ms before. */
  const pressed = (armed: () => boolean, ago: number) => {
    event = { isTrusted: true, timeStamp: clock - ago };
    const said = armed();
    event = undefined;
    return said;
  };
  const pass = (ms: number) => { now += ms; clock += ms; };
  beforeEach(() => {
    clock = 10_000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    Object.defineProperty(window, 'event', { configurable: true, get: () => event });
  });
  afterEach(() => { Reflect.deleteProperty(window, 'event'); });

  test('is judged by when it was made', () => {
    const { result, rerender } = renderHook(({ keys }) => useGateArm(keys), { initialProps: { keys: 'one' } });
    rerender({ keys: 'two' });
    draw();
    pass(16);
    draw();
    pass(2_000);
    expect(pressed(result.current, 1_900), 'made 116 ms after the request was drawn').toBe(false);
    expect(pressed(result.current, 100), 'made well after it').toBe(true);
  });

  test('a page slow to draw: the moment starts when the drawing has ended', () => {
    const { result, rerender } = renderHook(({ keys }) => useGateArm(keys), { initialProps: { keys: 'one' } });
    rerender({ keys: 'two' });
    draw();
    // The drawing hangs; a press made meanwhile was aimed at the old picture.
    pass(900);
    expect(pressed(result.current, 0)).toBe(false);
    draw();
    pass(GATE_ARM.ms - 1);
    expect(pressed(result.current, 0)).toBe(false);
    pass(1);
    expect(pressed(result.current, 0)).toBe(true);
  });

  test('a page hidden while it draws: shown again, a real press counts after the moment', () => {
    let armed = () => true;
    const Card = ({ keys }: { keys: string }) => { armed = useGateArm(keys); return null; };
    const page = (keys: string, mode: 'visible' | 'hidden') => <Activity mode={mode}><Card keys={keys} /></Activity>;
    const { rerender } = render(page('one', 'visible'));
    rerender(page('two', 'visible'));
    draw();
    // Its moment passes and it is hidden before the next frame, which never comes.
    pass(GATE_ARM.ms);
    rerender(page('two', 'hidden'));
    pass(5_000);
    rerender(page('two', 'visible'));
    expect(pressed(armed, 0), 'nobody has seen it yet').toBe(false);
    draw();
    pass(16);
    draw();
    pass(GATE_ARM.ms);
    expect(pressed(armed, 0)).toBe(true);
  });

  test('the first request takes a press made after it came, and none made before', () => {
    const { result, rerender } = renderHook(({ keys }) => useGateArm(keys), { initialProps: { keys: '' } });
    pass(1_000);
    rerender({ keys: 'one' });
    pass(50);
    expect(pressed(result.current, 200)).toBe(false);
    expect(pressed(result.current, 0)).toBe(true);
  });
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
  // Once over, hiding and showing the page holds up nothing. (The next frame: the drawing has ended.)
  draw();
  rerender(page('two', 'hidden'));
  rerender(page('two', 'visible'));
  expect(armed()).toBe(true);
});
