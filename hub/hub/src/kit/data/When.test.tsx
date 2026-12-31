import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDateTime } from '../format';
import { When } from './When';

const NOW = Date.parse('2026-11-12T16:00:00Z');

describe('When', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the relative time in a <time> that carries the exact moment', () => {
    for (const at of ['2026-11-12T15:57:00Z', Date.parse('2026-11-12T15:57:00Z'), new Date('2026-11-12T15:57:00Z')]) {
      const { container, unmount } = render(<When at={at} />);
      const el = container.querySelector('time');
      expect(el?.textContent).toBe('3 minutes ago');
      expect(el?.getAttribute('datetime')).toBe('2026-11-12T15:57:00.000Z');
      expect(el?.getAttribute('aria-description')).toBe(formatDateTime('2026-11-12T15:57:00Z'));
      expect(el?.hasAttribute('title'), 'the browser draws no tip of its own').toBe(false);
      unmount();
    }
  });

  it('a mouse that rests on it sees the full date in the tip of the kit; a finger and a passing mouse see none', () => {
    const { container } = render(<When at="2026-11-12T15:57:00Z" />);
    const el = container.querySelector('time')!;
    const full = formatDateTime('2026-11-12T15:57:00Z');
    const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
    fireEvent.pointerEnter(el, { pointerType: 'touch' });
    wait(1_000);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    wait(200);
    fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    wait(1_000);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    wait(500);
    expect(screen.getByRole('tooltip').textContent).toBe(full);
    fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    wait(1_000);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('a tap shows the full date until the next tap; inside a button it only presses the button', () => {
    const tap = (el: Element) => {
      for (const send of [fireEvent.pointerDown, fireEvent.pointerUp, fireEvent.pointerLeave]) send(el, { pointerType: 'touch' });
      fireEvent.click(el);
    };
    const full = formatDateTime('2026-11-12T15:57:00Z');
    const plain = render(<When at="2026-11-12T15:57:00Z" />);
    tap(plain.container.querySelector('time')!);
    expect(screen.getByRole('tooltip').textContent).toBe(full);
    fireEvent.pointerDown(document.body, { pointerType: 'touch' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    plain.unmount();
    const pressed = vi.fn();
    const inside = render(<button type="button" onClick={pressed}><When at="2026-11-12T15:57:00Z" /></button>);
    tap(inside.container.querySelector('time')!);
    expect(pressed).toHaveBeenCalledOnce();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it("shows the page's own words when it gives them, on the same exact moment", () => {
    const { container } = render(<When at="2026-11-12T19:00:00Z" text="ends in 3 hours" />);
    const el = container.querySelector('time');
    expect(el?.textContent).toBe('ends in 3 hours');
    expect(el?.getAttribute('datetime')).toBe('2026-11-12T19:00:00.000Z');
  });

  it('a value that is not a date shows the words alone, never "Invalid Date"', () => {
    const bad = render(<When at="soon" text="unknown" />);
    expect(bad.container.querySelector('time')).toBeNull();
    expect(bad.container.textContent).toBe('unknown');
    const empty = render(<When at={Number.NaN} />);
    expect(empty.container.textContent).toBe('');
  });
});
