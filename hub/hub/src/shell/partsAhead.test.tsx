// The windows of the page that is open are fetched once the page has come to rest, so that the first press on them does not
// wait for the network: one at a time, never while the page still reads or right after a press, and never again after one was lost.
import '../app/fixtures'; // the top bar reads the sample data
import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { lazyPanel } from '@kit/lazyPanel';
import { comesAhead, partsWait } from '@kit/lazyPanel.ahead';
import { preloadOnIdle, resetAheadForTests, type IdleScheduler } from './preload';

let runs: ((d: { timeRemaining: () => number }) => void)[] = [];
let stop: (() => void) | undefined;
const idle: IdleScheduler = { request: (run) => runs.push(run), cancel: () => undefined };
/** One idle moment of the browser, and what it starts. */
const rest = async () => {
  await act(async () => {
    for (const run of runs.splice(0)) run({ timeRemaining: () => 50 });
    await Promise.resolve();
  });
};
const begin = (busy: () => boolean = () => false) => { stop = preloadOnIdle([], idle, undefined, () => undefined, busy); };

beforeEach(() => {
  vi.useFakeTimers();
  runs = [];
  resetAheadForTests();
});
afterEach(() => {
  stop?.();
  stop = undefined;
  resetAheadForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('each window comes in an idle moment of its own, in the order the page names them', async () => {
  const got: string[] = [];
  for (const name of ['first', 'second']) comesAhead(async () => { got.push(name); });
  begin();
  expect(got).toEqual([]);
  await rest();
  expect(got).toEqual(['first']);
  await rest();
  expect(got).toEqual(['first', 'second']);
  expect(partsWait()).toBe(false);
});

test('a page opened later names its windows then, and they come too', async () => {
  begin();
  expect(runs).toHaveLength(0);
  const load = vi.fn(async () => undefined);
  comesAhead(load);
  await rest();
  expect(load).toHaveBeenCalledTimes(1);
});

test('nothing comes while the page still reads, nor right after a press', async () => {
  let reads = true;
  const load = vi.fn(async () => undefined);
  comesAhead(load);
  begin(() => reads);
  await rest();
  expect(load).not.toHaveBeenCalled();
  reads = false;
  document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  await act(async () => { vi.advanceTimersByTime(399); });
  await rest();
  expect(load).not.toHaveBeenCalled();
  await act(async () => { vi.advanceTimersByTime(400); });
  await rest();
  expect(load).toHaveBeenCalledTimes(1);
});

test('one that does not arrive ends it: the others come with their own open', async () => {
  const later = vi.fn(async () => undefined);
  comesAhead(() => Promise.reject(new Error('Failed to fetch dynamically imported module: /x.js')));
  comesAhead(later);
  begin();
  await rest();
  await rest();
  expect(later).not.toHaveBeenCalled();
});

test('without a connection nothing is asked for until there is one again', async () => {
  const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const load = vi.fn(async () => undefined);
  comesAhead(load);
  begin();
  await rest();
  expect(load).not.toHaveBeenCalled();
  line.mockRestore();
  window.dispatchEvent(new Event('online'));
  await rest();
  expect(load).toHaveBeenCalledTimes(1);
});

test('on mobile data the windows come with their own open; on another connection the next page brings them all', async () => {
  Object.defineProperty(navigator, 'connection', { configurable: true, value: { type: 'cellular', effectiveType: '4g' } });
  try {
    const load = vi.fn(async () => undefined);
    comesAhead(load);
    begin();
    await rest();
    await rest();
    expect(load).not.toHaveBeenCalled();
    expect(partsWait()).toBe(true);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { type: 'wifi', effectiveType: '4g' } });
    const next = vi.fn(async () => undefined);
    comesAhead(next);
    await rest();
    await rest();
    expect(load).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
  } finally {
    Reflect.deleteProperty(navigator, 'connection');
  }
});

test('once the shell has gone, a window still on its way brings no other after it', async () => {
  let arrive = () => undefined as void;
  const later = vi.fn(async () => undefined);
  comesAhead(() => new Promise<void>((done) => { arrive = done; }));
  comesAhead(later);
  begin();
  await rest();
  stop?.();
  arrive();
  await rest();
  expect(runs).toHaveLength(0);
  expect(later).not.toHaveBeenCalled();
});

test('a lazy window names itself, is there at its first drawing, and is fetched once; one that says so stays behind', async () => {
  const load = vi.fn(async () => ({ Small: ({ open }: { open: boolean }): ReactNode => (open ? <p>There at once</p> : null) }));
  const large = vi.fn(async () => ({ Large: (): ReactNode => null }));
  const Small = lazyPanel(load, 'Small');
  lazyPanel(large, 'Large', { ahead: false });
  begin();
  await rest();
  await rest();
  expect(load).toHaveBeenCalledTimes(1);
  expect(large).not.toHaveBeenCalled();
  render(<Small open />);
  expect(screen.getByText('There at once')).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(1);
});
