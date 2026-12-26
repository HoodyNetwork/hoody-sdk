// Vitest: a held band (kit HeldBand: a change that may have gone through) draws the pending hourglass on the web, as the
// terminal band and every other pending surface do, never its tone's warning mark. And the Stop tracking question's
// confirm hands a rejected Stop to no one: it is not left as an unhandled rejection.
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Icon } from '../icons';
import { Band } from './Band';
import { useStopQuestion } from './stopQuestion';

const inner = (html: string) => new DOMParser().parseFromString(html, 'text/html').querySelector('svg')?.innerHTML;

afterEach(() => { vi.restoreAllMocks(); });

describe('held band', () => {
  it('a held warn band shows the pending hourglass; the same band not held keeps its warning mark', () => {
    const waiting = inner(render(<Icon name="hourglass" />).container.innerHTML);
    const { rerender } = render(<Band tone="warn" held>Your change may have gone through.</Band>);
    const band = () => screen.getByText('Your change may have gone through.').closest('[data-outcome], [role]')!;
    expect(band().querySelector('svg')?.innerHTML).toBe(waiting);
    rerender(<Band tone="warn">Your change may have gone through.</Band>);
    expect(band().querySelector('svg')?.innerHTML).not.toBe(waiting);
  });
});

describe('Stop tracking confirm', () => {
  it('a Stop that rejects is caught, not left unhandled', async () => {
    const seen: unknown[] = [];
    const onUnhandled = (e: PromiseRejectionEvent | unknown) => { seen.push(e); };
    process.on('unhandledRejection', onUnhandled);
    try {
      const { result } = renderHook(() => useStopQuestion('a1', true));
      act(() => result.current.ask(() => Promise.reject(new Error('stop failed'))));
      expect(result.current.open).toBe(true);
      act(() => result.current.confirm());
      await new Promise((r) => setTimeout(r, 20));
      expect(seen).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});
