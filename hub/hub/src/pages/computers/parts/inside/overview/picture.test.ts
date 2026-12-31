// Vitest: the last picture of a desktop belongs to the run it was taken in.
// drawn: the picture comes out of a React hook that follows the computer's state from one drawing to the next.
import { act, renderHook } from '@testing-library/react';
import { fixtureWorld } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Computer } from '../../../types';
import { computerKey, forgetComputer } from '../../desktopSlots';
import { takePicture, useLastPicture } from './picture';

vi.mock('../../../../../kit/agent/displayShot', async (real) => ({
  ...(await real<object>()),
  captureDisplay: vi.fn(async () => new File(['x'], 'display-1.png', { type: 'image/png' })),
}));

const known = vi.hoisted(() => ({ started: null as string | null }));
vi.mock('@core', async (real) => ({ ...(await real<object>()), useKnownVersion: () => ({ started: known.started }) }));

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas') as unknown as Computer;
const proto = HTMLImageElement.prototype as unknown as { decode?: () => Promise<void> };
const had = proto.decode;

beforeEach(() => {
  proto.decode = () => Promise.resolve();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:one', revokeObjectURL: () => undefined }));
});
afterEach(() => {
  known.started = null;
  if (had) proto.decode = had; else delete proto.decode;
  vi.unstubAllGlobals();
});

it('stands while the computer runs, and after it was off only as long as it is off', async () => {
  const seen = renderHook(({ runs }) => useLastPicture(atlas, 1, runs), { initialProps: { runs: true } });
  expect(seen.result.current).toBeNull();
  await act(async () => { await takePicture(atlas, 1); });
  expect(seen.result.current?.url).toBe('blob:one');
  // Another desktop of it has none.
  expect(renderHook(() => useLastPicture(atlas, 2, true)).result.current).toBeNull();

  forgetComputer(computerKey(atlas));
  seen.rerender({ runs: false });
  expect(seen.result.current?.url).toBe('blob:one');
  seen.rerender({ runs: true });
  expect(seen.result.current).toBeNull();
});

it('a restart nobody saw here: the computer started after the picture, so it is not shown', async () => {
  const seen = renderHook(() => useLastPicture(atlas, 1, true));
  await act(async () => { await takePicture(atlas, 1); });
  known.started = new Date(Date.now() - 3_600_000).toISOString();
  seen.rerender();
  expect(seen.result.current?.url).toBe('blob:one');
  known.started = new Date(Date.now() + 1_000).toISOString();
  seen.rerender();
  expect(seen.result.current).toBeNull();
});
