// Vitest: the soft-launch welcome band. Shown once per browser on a live page (a polite status with a Support link and
// a Close button; Support plain in a token session), gone by itself after VISIBLE_MS; the time stops while the pointer is over it, while focus is in it,
// while the tab is hidden and while focus mode hides it, and starts again with what was left. Close and the off switch
// work; a second load in the same browser shows nothing; reduced motion removes it at once; fixtures never show it unless
// the address asks for the preview.
import { bootFixtureCore, fixtureSession } from '@core';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOFT_LAUNCH_SEEN_KEY, SoftLaunchNotice, VISIBLE_MS, __softLaunchSeams, softLaunchWanted } from './SoftLaunchNotice';
import { SOFT_LAUNCH_NOTICE } from './softLaunch';
import strings from './strings.en.json';
import kitStrings from '@kit/strings.en.json';

// The notice text, word for word.
const SENTENCE =
  'Thanks for being here early during our public soft launch! If you run into a bug, Support is one click away, and your AI agent can contact us directly too.';

const band = () => document.querySelector<HTMLElement>('[data-hub-softlaunch]');
const phase = () => band()?.getAttribute('data-hub-softlaunch') ?? 'gone';
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

function reducedMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: on && q.includes('prefers-reduced-motion'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
}

beforeEach(() => {
  vi.useFakeTimers();
  reducedMotion(false);
  window.localStorage.removeItem(SOFT_LAUNCH_SEEN_KEY);
  __softLaunchSeams.pretendLive(true);
});

afterEach(() => {
  cleanup();
  __softLaunchSeams.pretendLive(false);
  setVisibility('visible');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the soft-launch band', () => {
  it('thanks the person for being here early during the public soft launch, Support one click away', () => {
    expect(strings['softLaunch.text'].replace('{{support}}', strings['softLaunch.support'])).toBe(SENTENCE);
    expect(strings['softLaunch.text'].split('{{support}}')).toHaveLength(2);
    expect(SENTENCE).not.toMatch(/—|–/);
  });

  it('the switch is on for the soft launch', () => {
    expect(SOFT_LAUNCH_NOTICE).toBe(true);
  });

  it('first load: a polite status with the sentence, a link to Support and a Close button; the browser is marked', () => {
    render(<SoftLaunchNotice />);
    const status = within(band() as HTMLElement).getByRole('status');
    expect(status).toHaveTextContent(SENTENCE);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(status).getByRole('link', { name: 'Support' })).toHaveAttribute('href', '/support');
    expect(within(status).getByRole('button', { name: kitStrings['action.close'] })).toBeInTheDocument();
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBe('1');
  });

  // Its height on :root is the notice row's (notices.announcements.test.tsx, NoticeRow owns --shell-notice-h).
  it('goes by itself after VISIBLE_MS: the row closes, then the band is gone', () => {
    render(<SoftLaunchNotice />);
    tick(VISIBLE_MS - 1);
    expect(phase()).toBe('shown');
    tick(1);
    expect(phase()).toBe('leaving');
    expect(band()).toHaveAttribute('inert');
    fireEvent.transitionEnd(band() as HTMLElement);
    expect(band()).toBeNull();
  });

  it('leaving ends even when the browser reports no transition end', () => {
    render(<SoftLaunchNotice />);
    tick(VISIBLE_MS);
    expect(phase()).toBe('leaving');
    tick(1000);
    expect(band()).toBeNull();
  });

  it('under reduced motion it goes at once, with no leaving step', () => {
    reducedMotion(true);
    render(<SoftLaunchNotice />);
    tick(VISIBLE_MS);
    expect(band()).toBeNull();
  });

  it('the time stops while the pointer is over it, and starts again with what was left', () => {
    render(<SoftLaunchNotice />);
    tick(3000);
    fireEvent.pointerMove(band() as HTMLElement, { movementX: 4, movementY: 1 });
    tick(60_000);
    expect(phase()).toBe('shown');
    fireEvent.pointerLeave(band() as HTMLElement);
    tick(VISIBLE_MS - 3000 - 1);
    expect(phase()).toBe('shown');
    tick(1);
    expect(phase()).toBe('leaving');
  });

  it('a cursor resting where the band appeared (an enter with no move) holds nothing', () => {
    render(<SoftLaunchNotice />);
    fireEvent.pointerEnter(band() as HTMLElement);
    fireEvent.pointerMove(band() as HTMLElement, { movementX: 0, movementY: 0 });
    tick(VISIBLE_MS);
    expect(phase()).toBe('leaving');
  });

  it('the time stops while focus is in it (keyboard reading), and starts again when focus leaves it', () => {
    render(
      <>
        <button type="button">Outside</button>
        <SoftLaunchNotice />
      </>,
    );
    const link = screen.getByRole('link', { name: 'Support' });
    act(() => link.focus());
    tick(60_000);
    expect(phase()).toBe('shown');
    // Moving inside the band keeps it.
    act(() => screen.getByRole('button', { name: kitStrings['action.close'] }).focus());
    tick(60_000);
    expect(phase()).toBe('shown');
    act(() => screen.getByRole('button', { name: 'Outside' }).focus());
    tick(VISIBLE_MS - 1);
    expect(phase()).toBe('shown');
    tick(1);
    expect(phase()).toBe('leaving');
  });

  it('the time stops while the tab is hidden', () => {
    render(<SoftLaunchNotice />);
    setVisibility('hidden');
    tick(60_000);
    expect(phase()).toBe('shown');
    setVisibility('visible');
    tick(VISIBLE_MS);
    expect(phase()).toBe('leaving');
  });

  it('focus mode (hidden) draws nothing and stops the time; the band comes back after it', () => {
    const { rerender } = render(<SoftLaunchNotice hidden />);
    expect(band()).toBeNull();
    tick(60_000);
    rerender(<SoftLaunchNotice />);
    expect(phase()).toBe('shown');
    tick(VISIBLE_MS);
    expect(phase()).toBe('leaving');
  });

  it('Close takes it away and hands focus to the page, never to <body>', () => {
    render(
      <>
        <main id="hub-main" tabIndex={-1} />
        <SoftLaunchNotice />
      </>,
    );
    const close = screen.getByRole('button', { name: kitStrings['action.close'] });
    act(() => close.focus());
    fireEvent.click(close);
    expect(document.activeElement).toBe(document.getElementById('hub-main'));
    expect(phase()).toBe('leaving');
    tick(1000);
    expect(band()).toBeNull();
  });

  it('shows once per browser: a second load (reload, another page, another tab) draws nothing', () => {
    const first = render(<SoftLaunchNotice />);
    first.unmount();
    render(<SoftLaunchNotice />);
    expect(band()).toBeNull();
    expect(softLaunchWanted()).toBe(false);
  });

  it('a token session (the Support page refused there) names Support as plain text, no link', () => {
    bootFixtureCore({ rules: [fixtureSession({ kind: 'token', caps: ['computers.read'] })] });
    try {
      render(<SoftLaunchNotice />);
      const status = within(band() as HTMLElement).getByRole('status');
      expect(status).toHaveTextContent(SENTENCE);
      expect(within(status).queryByRole('link')).toBeNull();
      expect(within(status).getByRole('button', { name: kitStrings['action.close'] })).toBeInTheDocument();
    } finally {
      bootFixtureCore({ rules: [] });
    }
  });

  it('the off switch draws nothing and marks nothing', () => {
    render(<SoftLaunchNotice on={false} />);
    expect(band()).toBeNull();
    expect(softLaunchWanted(false)).toBe(false);
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBeNull();
  });

  it('fixtures (dev server, shots, tests) never show it unless the address asks for the preview', () => {
    __softLaunchSeams.pretendLive(false);
    expect(softLaunchWanted()).toBe(false);
    window.history.replaceState(null, '', '/home?softlaunch=1');
    try {
      expect(softLaunchWanted()).toBe(true);
    } finally {
      window.history.replaceState(null, '', '/');
    }
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBeNull();
  });
});
