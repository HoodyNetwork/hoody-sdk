// Stop with something waiting (queuedSend.ts stopHolding): what waits for the end of the reply stays with the person, and Stop itself is
// never lost, never sent twice and never held longer than a moment.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queuedOf, resetQueuedForTests, setQueued, stopHolding } from './queuedSend';

const CHAT = 'account|atlas|personal|c1';
const settled = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); resetQueuedForTests(); });

it('nothing waits: Stop goes out in the press itself and the box says nothing', () => {
  const stop = vi.fn(), put = vi.fn();
  stopHolding(CHAT, [], put, stop);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(put).not.toHaveBeenCalled();
  expect(queuedOf(CHAT)).toBeNull();
});

it('a message this box holds waits for the person from the press on, before the Stop goes out', () => {
  setQueued(CHAT, 'on');
  let atStop: unknown;
  stopHolding(CHAT, [], vi.fn(), () => { atStop = queuedOf(CHAT); });
  expect(atStop).toBe('stopped');
});

it('messages the agent has are asked back first, in their order; only then Stop goes out, once', async () => {
  const stop = vi.fn(), put = vi.fn();
  stopHolding(CHAT, [async () => 'Run the tests', async () => '', async () => 'Then push'], put, stop);
  expect(stop).not.toHaveBeenCalled();
  await settled();
  expect(put.mock.calls).toEqual([['Run the tests\n\nThen push']]);
  expect(queuedOf(CHAT)).toBe('stopped');
  expect(stop).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(stop).toHaveBeenCalledTimes(1);
});

it('the agent keeps the message, or the request fails: nothing comes back, the box says nothing, Stop still goes out', async () => {
  const stop = vi.fn(), put = vi.fn();
  stopHolding(CHAT, [async () => '', () => Promise.reject(new Error('lost'))], put, stop);
  await settled();
  expect(put).not.toHaveBeenCalled();
  expect(queuedOf(CHAT)).toBeNull();
  expect(stop).toHaveBeenCalledTimes(1);
});

it('no answer: Stop goes out after a moment all the same, and a late answer still brings the text back', async () => {
  const stop = vi.fn(), put = vi.fn();
  let answer!: (text: string) => void;
  stopHolding(CHAT, [() => new Promise<string>((r) => { answer = r; })], put, stop);
  await vi.advanceTimersByTimeAsync(1499);
  expect(stop).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(stop).toHaveBeenCalledTimes(1);
  answer('Run the tests');
  await settled();
  expect(put.mock.calls).toEqual([['Run the tests']]);
  expect(stop).toHaveBeenCalledTimes(1);
});
