// A held send's mark (the Board's held tile: data-outcome="pending" inside a data-outcome-key scope) stands in for the
// shell's "may have gone through" toast of that one change only. The same change's lost answer gets no second notice;
// another change's (a Mail change while a Computers stop is held on the Board) still gets its toast.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyPending } from '@core/api';
import { capture } from '@core/ctx';
import { Toaster } from '@kit/states/Toast';
import { TileCard } from '../pages/board/parts/TileCard';
import { CoreNotices, PENDING_SETTLE_MS } from './notices';

const TOAST = /^A change in .+ may have gone through$/;

function board() {
  render(
    <>
      <TileCard held heldKey="k-stop-atlas" icon="clock" title="Stopping atlas may have gone through" body="Another page sent it." />
      <CoreNotices />
      <Toaster />
    </>,
  );
  const mark = screen.getByText('Another page sent it.').closest('[data-outcome="pending"]');
  expect(mark?.getAttribute('data-outcome-key'), 'the held tile names its send').toBe('k-stop-atlas');
}

describe('CoreNotices beside a held tile of one send', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  // Toasts live in one module queue across tests, so the no-toast case runs first.
  it('that send lost its answer: the tile is its outcome, no toast', async () => {
    board();
    await act(async () => {
      notifyPending(capture(), false, 'k-stop-atlas');
      vi.advanceTimersByTime(PENDING_SETTLE_MS + 10);
    });
    expect(screen.queryAllByText(TOAST)).toHaveLength(0);
  });

  it('another change lost its answer: its toast still shows beside the tile', async () => {
    board();
    await act(async () => {
      notifyPending(capture(), false, 'k-mail-alias');
      vi.advanceTimersByTime(PENDING_SETTLE_MS + 10);
    });
    expect(screen.getAllByText(TOAST).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Another page sent it.')).toBeInTheDocument();
  });
});
