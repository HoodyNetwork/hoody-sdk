// When's live past moment (`live="past"`, When.pure.ts + When.live.ts), on the web. These hold:
//   - the words are the kit's formatRelative at every age, the switch-overs where formatRelative has them
//   - the screen shows the words (a label puts them in a phrase); a screen reader reads the dated phrase (dateLabel
//     around the full date and time) instead; the <time> carries the moment and the full date on hover
//   - the words keep themselves current: every second under 45 s, every minute under 22 h, then hourly, and only the
//     <time> re-renders (the parent's render count does not move)
//   - another moment in the same mounted place reads its own age at once (never the last moment's clock sample)
//   - clock skew: up to five minutes ahead reads "now"; further ahead shows the dated phrase (never "in 10 minutes",
//     never nothing), and turns into "now" on its own once in range; a clock set back past that shows the date again
//   - not a date, or a static `text`: no clock at all; unmounted: no timer left
import { act, render } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDateTime } from '../format';
import { When } from './When';
import { PAST_SKEW_MS, pastAge, pastCadence, pastWords } from './When.pure';

const NOW = Date.parse('2026-11-12T16:00:00Z');
const S = 1000;
const M = 60 * S;
const H = 60 * M;
const D = 24 * H;

const shown = (c: HTMLElement) => c.querySelector('time [aria-hidden="true"]')?.textContent ?? null;
const spoken = (c: HTMLElement) => c.querySelector('time .hxSrOnly')?.textContent ?? null;
const created = (when: string) => `Created ${when}`;
const createdOn = (date: string) => `Created on ${date}`;

describe('When.pure: the words of a past moment', () => {
  it('are formatRelative of its age, with its switch-overs (seconds, minutes, hours, days, months, years)', () => {
    const at = (age: number) => pastWords(NOW - age, NOW);
    expect(at(0)).toBe('now');
    expect(at(44 * S)).toBe('44 seconds ago');
    expect(at(45 * S)).toBe('1 minute ago');
    expect(at(44 * M)).toBe('44 minutes ago');
    expect(at(45 * M)).toBe('1 hour ago');
    expect(at(21 * H)).toBe('21 hours ago');
    expect(at(22 * H)).toBe('yesterday');
    expect(at(2 * D)).toBe('2 days ago');
    expect(at(29 * D)).toBe('29 days ago');
    expect(at(30 * D)).toBe('last month');
    expect(at(90 * D)).toBe('3 months ago');
    expect(at(364 * D)).toBe('12 months ago');
    expect(at(365 * D)).toBe('last year');
    expect(at(3 * 365 * D)).toBe('3 years ago');
  });

  it('clock skew up to five minutes ahead is now; further ahead, or not a date, is no words', () => {
    expect(pastAge(NOW + 3 * M, NOW)).toBe(0);
    expect(pastAge(NOW + PAST_SKEW_MS, NOW)).toBe(0);
    expect(pastWords(NOW + PAST_SKEW_MS, NOW)).toBe('now');
    expect(pastAge(NOW + PAST_SKEW_MS + 1, NOW)).toBeNull();
    expect(pastWords(NOW + 10 * M, NOW)).toBeNull();
    for (const bad of ['soon', '', Number.NaN, Number.POSITIVE_INFINITY, new Date('x')]) expect(pastWords(bad, NOW)).toBeNull();
    expect(pastWords(NOW - M, Number.NaN)).toBeNull();
    // Never "in 3 minutes": the words of a moment ahead are never future words.
    expect(pastWords(NOW + 3 * M, NOW)).not.toMatch(/^in /);
  });

  it('the cadence: every second under 45 s, every minute under 22 h, hourly after; a moment not shown yet each minute', () => {
    expect(pastCadence(0)).toBe(S);
    expect(pastCadence(44 * S)).toBe(S);
    expect(pastCadence(45 * S)).toBe(M);
    expect(pastCadence(22 * H - 1)).toBe(M);
    expect(pastCadence(22 * H)).toBe(H);
    expect(pastCadence(400 * D)).toBe(H);
    expect(pastCadence(null)).toBe(M);
  });
});

describe('When live="past" on the web', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the words, reads the dated phrase to a screen reader, and keeps the moment on the <time>', () => {
    const at = '2026-11-12T15:55:00Z';
    const { container } = render(<When at={at} live="past" label={created} dateLabel={createdOn} />);
    const el = container.querySelector('time');
    expect(el?.getAttribute('datetime')).toBe('2026-11-12T15:55:00.000Z');
    expect(el?.getAttribute('title')).toBe(formatDateTime(at));
    expect(shown(container)).toBe('Created 5 minutes ago');
    // The date has its own sentence: the relative label is never wrapped around a date.
    expect(spoken(container)).toBe(`Created on ${formatDateTime(at)}`);
    // One reading for assistive technology: the relative words are hidden from it, the dated phrase is not shown.
    expect(container.querySelector('time [aria-hidden="true"]')).not.toBeNull();
    expect(container.textContent).not.toMatch(/Invalid Date|1970/);
  });

  it('without labels: the bare words, and the bare full date for a screen reader', () => {
    const { container } = render(<When at={NOW - 3 * H} live="past" />);
    expect(shown(container)).toBe('3 hours ago');
    expect(spoken(container)).toBe(formatDateTime(NOW - 3 * H));
  });

  it('keeps itself current: seconds each second, then each minute, then each hour past 22 hours', () => {
    const every = vi.spyOn(globalThis, 'setInterval');
    const { container } = render(<When at={NOW} live="past" />);
    expect(shown(container)).toBe('now');
    act(() => void vi.advanceTimersByTime(S));
    expect(shown(container)).toBe('1 second ago');
    act(() => void vi.advanceTimersByTime(43 * S));
    expect(shown(container)).toBe('44 seconds ago');
    act(() => void vi.advanceTimersByTime(S));
    expect(shown(container)).toBe('1 minute ago');
    // Now on the minute cadence: a few seconds more change nothing, the next minute does.
    act(() => void vi.advanceTimersByTime(10 * S));
    expect(shown(container)).toBe('1 minute ago');
    act(() => void vi.advanceTimersByTime(M));
    expect(shown(container)).toBe('2 minutes ago');
    act(() => void vi.advanceTimersByTime(3 * H));
    expect(shown(container)).toBe('3 hours ago');
    expect(every.mock.calls.at(-1)?.[1]).toBe(M);
    // Past 22 hours the words count days: one timer, now hourly.
    act(() => void vi.advanceTimersByTime(20 * H));
    expect(shown(container)).toBe('yesterday');
    expect(vi.getTimerCount()).toBe(1);
    expect(every.mock.calls.at(-1)?.[1]).toBe(H);
    // The hourly tick still moves the words: past 36 hours they read two days.
    act(() => void vi.advanceTimersByTime(13 * H));
    expect(shown(container)).toBe('2 days ago');
    expect(vi.getTimerCount()).toBe(1);
    every.mockRestore();
  });

  it('a tick re-renders the When part alone, never the part around it', () => {
    let parent = 0;
    function Parent({ children }: { children: ReactNode }) {
      parent += 1;
      return <p>{children}</p>;
    }
    // The When element is made once, outside the parent, so the parent rendering again would show here.
    const { container } = render(
      <Parent>
        <When at={NOW - 10 * S} live="past" />
      </Parent>,
    );
    const before = parent;
    act(() => void vi.advanceTimersByTime(5 * S));
    expect(shown(container)).toBe('15 seconds ago');
    expect(parent).toBe(before);
  });

  it('another moment in the same place reads its own age at once, never the last moment\'s clock sample', () => {
    // An hour-cadence moment, then 50 minutes with no tick, then a different hour-cadence moment in the same mounted
    // place (another computer opened): its words are from the time now, not from the first one's last sample.
    const { container, rerender } = render(<When at={NOW - 36 * H + M} live="past" />);
    expect(shown(container)).toBe('yesterday');
    vi.setSystemTime(NOW + 50 * M);
    rerender(<When at={NOW + 50 * M - 36 * H - M} live="past" />);
    // Its age at the time now is 36 h 1 min: "2 days ago" (at the old sample it would be 35 h 11 min, "yesterday").
    expect(shown(container)).toBe('2 days ago');
    expect(vi.getTimerCount()).toBe(1);
  });

  it('under StrictMode: one timer while mounted, none after', () => {
    const { container, unmount } = render(
      <StrictMode>
        <When at={NOW - 22 * H + 30 * S} live="past" />
      </StrictMode>,
    );
    expect(shown(container)).toBe('22 hours ago');
    expect(vi.getTimerCount()).toBe(1);
    act(() => void vi.advanceTimersByTime(M));
    expect(shown(container)).toBe('yesterday');
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clock skew: a moment up to five minutes ahead reads "now", never "in 3 minutes"; the <time> keeps the real moment', () => {
    const at = NOW + 3 * M;
    const { container } = render(<When at={at} live="past" label={created} dateLabel={createdOn} />);
    expect(shown(container)).toBe('Created now');
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe(new Date(at).toISOString());
    expect(container.textContent).not.toMatch(/in \d/);
  });

  it('further ahead it shows the dated phrase, never nothing, and turns into "now" on its own once within five minutes', () => {
    const at = NOW + 6 * M;
    const { container } = render(<When at={at} live="past" label={created} dateLabel={createdOn} />);
    expect(shown(container)).toBe(`Created on ${formatDateTime(at)}`);
    expect(spoken(container)).toBe(`Created on ${formatDateTime(at)}`);
    expect(container.textContent).not.toMatch(/in \d/);
    act(() => void vi.advanceTimersByTime(M));
    expect(shown(container)).toBe('Created now');
  });

  it('a clock set back past five minutes shows the date again, never an empty part', () => {
    const at = NOW - 2 * M;
    const { container } = render(<When at={at} live="past" label={created} dateLabel={createdOn} />);
    expect(shown(container)).toBe('Created 2 minutes ago');
    vi.setSystemTime(NOW - 10 * M);
    act(() => void vi.advanceTimersByTime(M));
    expect(shown(container)).toBe(`Created on ${formatDateTime(at)}`);
    expect(container.querySelector('time')).not.toBeNull();
  });

  it('not a date: nothing, and no clock; a static text: the text, and no clock', () => {
    for (const bad of ['soon', '', Number.NaN]) {
      const { container, unmount } = render(<When at={bad} live="past" />);
      expect(container.textContent).toBe('');
      expect(container.querySelector('time')).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
      unmount();
    }
    const { container, unmount } = render(<When at={NOW - M} live="past" text="Nov 12" />);
    expect(container.querySelector('time')?.textContent).toBe('Nov 12');
    expect(vi.getTimerCount()).toBe(0);
    unmount();
  });

  it('unmounted: its timer goes with it', () => {
    const { unmount } = render(<When at={NOW - M} live="past" />);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('without live it stays as it was: words fixed at render, no timer', () => {
    const { container } = render(<When at={NOW - 3 * M} />);
    expect(container.querySelector('time')?.textContent).toBe('3 minutes ago');
    expect(vi.getTimerCount()).toBe(0);
  });
});
