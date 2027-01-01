// drawn: how often React draws for a clock, and whether several readers move in one drawing, exist only in drawn places
// chatClock.test.tsx: the chat lists of many computers go by one clock.
import { act, cleanup, render } from '@testing-library/react';
import { Profiler } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useChatClock } from './chatClock';
import { STATE_MS } from './data.pure';

let times: Record<string, number> = {};
function List({ name }: { name: string }) {
  times[name] = useChatClock();
  return null;
}
beforeEach(() => { vi.useFakeTimers(); times = {}; });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

it('eight lists that were opened one after the other move together, in one drawing', async () => {
  let drawn = 0;
  const show = (n: number) => <Profiler id="lists" onRender={() => { drawn++; }}>{Array.from({ length: n }, (_, i) => <List key={i} name={'c' + i} />)}</Profiler>;
  const { rerender } = render(show(1));
  for (let n = 2; n <= 8; n++) { await pass(700); rerender(show(n)); }
  const before = drawn;
  await pass(STATE_MS);
  expect(drawn).toBe(before + 1);
  expect(new Set(Object.values(times)).size).toBe(1);
});

it('a list that is opened between two turns has the time at once, and the clock ends with the last list', async () => {
  const { rerender, unmount } = render(<List name="a" />);
  await pass(STATE_MS - 1_000);
  rerender(<><List name="a" /><List name="b" /></>);
  expect(times.b).toBe(Date.now());
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
