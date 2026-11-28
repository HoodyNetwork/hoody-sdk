// usePendingToast's toast life: the context watch the toast registers leaves with the
// toast however it closes (the person's ×, a proving Check again), and the unmount reads the latest `enabled`.
import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bump } from '@core/ctx';
import { boot } from '@core/test/env';
import type { OutcomeLike } from '../outcome';
import { toastQueue } from '../states/Toast.store';
import { usePendingToast } from './Outcome';

beforeEach(async () => {
  await new Promise((r) => setTimeout(r, 5));
  boot();
  for (const t of toastQueue().visibleToasts) toastQueue().close(t.key);
  vi.restoreAllMocks();
});

const keys = () => toastQueue().visibleToasts.map((t) => t.key);

function Watch({ enabled }: { enabled: boolean }) {
  usePendingToast({ kind: 'pending' } satisfies OutcomeLike, () => true, enabled);
  return null;
}

function Host({ start }: { start: boolean }) {
  const [on, setOn] = useState(true);
  const [enabled, setEnabled] = useState(start);
  return (
    <>
      {on && <Watch enabled={enabled} />}
      <button type="button" onClick={() => setEnabled((e) => !e)}>
        flip
      </button>
      <button type="button" onClick={() => setOn(false)}>
        leave
      </button>
    </>
  );
}

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });

describe('usePendingToast: the toast and its context watch close together', () => {
  it('drops the context watch when the toast is dismissed', async () => {
    const { getByText } = render(<Host start />);
    await act(async () => getByText('leave').click());
    await tick();
    expect(keys()).toHaveLength(1);
    // The person closes it (what the toast's × does).
    act(() => toastQueue().close(keys()[0] as string));
    const close = vi.spyOn(toastQueue(), 'close');
    // A later context change no longer reaches a toast that is gone.
    act(() => { bump('switch'); });
    expect(close).not.toHaveBeenCalled();
  });

  it('still closes an open toast on a context change', async () => {
    const { getByText } = render(<Host start />);
    await act(async () => getByText('leave').click());
    await tick();
    const [key] = keys();
    const close = vi.spyOn(toastQueue(), 'close');
    act(() => { bump('switch'); });
    expect(close).toHaveBeenCalledWith(key);
    expect(keys()).toEqual([]);
  });
});

describe('usePendingToast: the latest enabled flag decides at unmount', () => {
  it.each([
    [false, 1],
    [true, 0],
  ])('starts enabled=%s, flips it, and opens %i toast(s) on leaving', async (start, n) => {
    const { getByText } = render(<Host start={start} />);
    await act(async () => getByText('flip').click());
    await act(async () => getByText('leave').click());
    await tick();
    expect(keys()).toHaveLength(n);
  });
});

function Keeps({ grab }: { grab: (settle: () => void) => void }) {
  grab(usePendingToast({ kind: 'pending' } satisfies OutcomeLike, () => true, true));
  return null;
}

describe('usePendingToast: closing its own toast', () => {
  it('a settle after the place left closes the open toast without throwing, and drops its context watch', async () => {
    let settle: () => void = () => {};
    const { unmount } = render(<Keeps grab={(s) => { settle = s; }} />);
    unmount();
    await tick();
    expect(keys()).toHaveLength(1);
    expect(() => act(() => settle())).not.toThrow();
    expect(keys()).toEqual([]);
    const close = vi.spyOn(toastQueue(), 'close');
    act(() => { bump('switch'); });
    expect(close).not.toHaveBeenCalled();
  });
});
