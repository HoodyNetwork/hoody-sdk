// Vitest: the message of a finished copy opens its folder on the computer it was made on. A switch of realm takes the message away,
// and a copy that ends only then is not said, so Files never shows the computer that was left.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, render, renderHook } from '@testing-library/react';
import { clearToasts, standing, switchAway, toastButton } from '@app/testing.left';
import { R1, boot } from '@core/test/env';
import { Toaster } from '@kit';
import { toastQueue } from '@kit/states/Toast.store';
import type { FilesComputer } from './data';
import { useSayMade } from './made';
import strings from './places/frame.strings.en.json';

const browse = vi.hoisted(() => vi.fn());
vi.mock('./reach/reach', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useBrowse: () => browse }));

// Only handed on to `browse`.
const atlas = { id: 'c1', name: 'atlas' } as unknown as FilesComputer;
const NOWHERE: readonly string[] = [];

beforeEach(() => { boot({ realm: R1 }); browse.mockClear(); });
afterEach(clearToasts);

it('the message goes at a switch', async () => {
  render(<Toaster />);
  const { result } = renderHook(() => useSayMade(atlas, NOWHERE));
  act(() => result.current('copy', ['plan.txt'], '/srv/app'));
  const title = toastQueue().visibleToasts[0]!.content.title;
  await standing(title);
  expect(toastButton(strings['made.open'])).not.toBeNull();
  switchAway();
  expect(toastQueue().visibleToasts).toEqual([]);
  expect(browse).not.toHaveBeenCalled();
});

it('a copy that ends after the switch is not said, one of the realm shown now is', () => {
  render(<Toaster />);
  const { result, rerender } = renderHook(({ c }) => useSayMade(c, NOWHERE), { initialProps: { c: atlas } });
  switchAway();
  act(() => result.current('copy', ['plan.txt'], '/srv/app'));
  expect(toastQueue().visibleToasts).toEqual([]);
  rerender({ c: { ...atlas, id: 'c2', name: 'cedar' } });
  act(() => result.current('copy', ['plan.txt'], '/srv/app'));
  expect(toastQueue().visibleToasts).toHaveLength(1);
});
