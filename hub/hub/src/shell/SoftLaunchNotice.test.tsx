// Vitest: the soft-launch welcome. Shown once per browser on a live page as the kit's toast over the page, with the same words in every
// language and a Support button (none in a token session), gone by itself after VISIBLE_MS; the time stops while the tab is hidden; it
// waits for the end of focus mode; the off switch works; fixtures never show it unless the address asks for the preview. Nothing of it
// is drawn where it is mounted (the notice row), so it moves nothing.
// drawn: which words are the toast's title, its text and its button shows only in the drawn toast.
import { bootFixtureCore, fixtureSession } from '@core';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@kit/states/Toast';
import { toastQueue } from '@kit/states/Toast.store';
import { SOFT_LAUNCH_SEEN_KEY, SoftLaunchNotice, VISIBLE_MS, __softLaunchSeams, partedAtSupport, softLaunchWanted } from './SoftLaunchNotice';
import { SOFT_LAUNCH_NOTICE } from './softLaunch';
import strings from './strings.en.json';
import kitStrings from '@kit/strings.en.json';

const go = vi.hoisted(() => vi.fn());
vi.mock('@kit/nav', async (real) => ({ ...(await real<object>()), useGo: () => go }));

const TITLE = 'Thanks for being here early during our public soft launch!';
const BODY = 'If you run into a bug, Support is one click away, and your AI agent can contact us directly too.';
const EVERY = import.meta.glob<{ default: Record<string, string> }>('./strings.*.json', { eager: true });

const note = () => screen.queryByRole('alertdialog');
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const show = (props: Parameters<typeof SoftLaunchNotice>[0] = {}) => render(<><div data-testid="row"><SoftLaunchNotice {...props} /></div><Toaster /></>);

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

beforeEach(() => {
  vi.useFakeTimers();
  go.mockClear();
  window.localStorage.removeItem(SOFT_LAUNCH_SEEN_KEY);
  __softLaunchSeams.pretendLive(true);
});

afterEach(() => {
  act(() => { for (const x of [...toastQueue().visibleToasts]) toastQueue().close(x.key); });
  cleanup();
  __softLaunchSeams.pretendLive(false);
  setVisibility('visible');
  vi.useRealTimers();
});

describe('the soft-launch welcome', () => {
  it('the switch is on for the soft launch', () => {
    expect(SOFT_LAUNCH_NOTICE).toBe(true);
  });

  it('says the same words as before, parted into a title and a text', () => {
    expect(`${TITLE} ${BODY}`).toBe(strings['softLaunch.text'].replace('{{support}}', strings['softLaunch.support']));
    show();
    expect(within(note()!).getByText(TITLE)).toBeInTheDocument();
    expect(within(note()!).getByText(BODY)).toBeInTheDocument();
  });

  it('in every language no word is lost, and the text holds the word Support', () => {
    const tags = Object.keys(EVERY).filter((f) => EVERY[f]!.default['softLaunch.text']);
    expect(tags.length).toBeGreaterThanOrEqual(12);
    for (const tag of tags) {
      const text = EVERY[tag]!.default['softLaunch.text']!.replace('{{support}}', '\u0001');
      const [title, body] = partedAtSupport(text);
      expect((title + body).replace(/\s/g, ''), tag).toBe(text.replace(/\s/g, ''));
      expect(title.length, tag).toBeGreaterThan(0);
      expect(title, tag).not.toContain('\u0001');
      expect(body, tag).toContain('\u0001');
    }
  });

  it('draws nothing where it is mounted, and marks the browser', () => {
    show();
    expect(note()).not.toBeNull();
    expect(screen.getByTestId('row')).toBeEmptyDOMElement();
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBe('1');
  });

  it('goes by itself after VISIBLE_MS', () => {
    show();
    tick(VISIBLE_MS - 100);
    expect(note()).not.toBeNull();
    tick(200);
    expect(note()).toBeNull();
  });

  it('Support opens the Support page', () => {
    show();
    fireEvent.click(within(note()!).getByRole('button', { name: strings['softLaunch.support'] }));
    expect(go).toHaveBeenCalledWith('/support');
  });

  it('can be closed', () => {
    show();
    fireEvent.click(within(note()!).getByRole('button', { name: kitStrings['toast.dismiss'] }));
    expect(note()).toBeNull();
  });

  it('the time stops while the tab is hidden, and goes on with what was left', () => {
    show();
    tick(3000);
    setVisibility('hidden');
    tick(60_000);
    expect(note()).not.toBeNull();
    setVisibility('visible');
    tick(VISIBLE_MS - 3000 - 100);
    expect(note()).not.toBeNull();
    tick(200);
    expect(note()).toBeNull();
  });

  it('back in the tab with the focus still on it, the time stays stopped until the focus leaves', () => {
    show();
    tick(3000);
    const button = within(note()!).getByRole('button', { name: strings['softLaunch.support'] });
    act(() => button.focus());
    setVisibility('hidden');
    setVisibility('visible');
    tick(60_000);
    expect(note()).not.toBeNull();
    act(() => button.blur());
    tick(VISIBLE_MS);
    expect(note()).toBeNull();
  });

  it('asks the toasts to keep clear of every message box', () => {
    show();
    expect(note()).toHaveAttribute('data-clear-of-boxes');
  });

  it('opened behind another tab it waits, unspent, until the tab is in sight', () => {
    setVisibility('hidden');
    show();
    expect(note()).toBeNull();
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBeNull();
    setVisibility('visible');
    expect(note()).not.toBeNull();
  });

  it('waits for the end of focus mode, unspent', () => {
    const { rerender } = show({ hidden: true });
    expect(note()).toBeNull();
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBeNull();
    rerender(<><div data-testid="row"><SoftLaunchNotice /></div><Toaster /></>);
    expect(note()).not.toBeNull();
  });

  it('shows once per browser: a second load (reload, another page, another tab) shows nothing', () => {
    show().unmount();
    act(() => { for (const x of [...toastQueue().visibleToasts]) toastQueue().close(x.key); });
    show();
    expect(note()).toBeNull();
    expect(softLaunchWanted()).toBe(false);
  });

  it('a token session (the Support page refused there) names Support in the words alone', () => {
    bootFixtureCore({ rules: [fixtureSession({ kind: 'token', caps: ['computers.read'] })] });
    try {
      show();
      expect(within(note()!).getByText(BODY)).toBeInTheDocument();
      expect(within(note()!).queryByRole('button', { name: strings['softLaunch.support'] })).toBeNull();
    } finally {
      bootFixtureCore({ rules: [] });
    }
  });

  it('the off switch shows nothing and marks nothing', () => {
    show({ on: false });
    expect(note()).toBeNull();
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
