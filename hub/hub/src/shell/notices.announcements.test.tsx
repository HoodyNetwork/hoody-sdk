// Vitest: the announcement bars (notices.tsx NoticeRow) over a stand-in store: the stack's order and "+N more", bars
// nobody may close, closing (the fold, reduced motion, focus moving on), closing by itself after N seconds and what
// holds the time, text drawn as text, links kept or dropped, no bars under maintenance, focus mode keeping only the
// incidents nobody may close, the arrival said once, and the row's height on :root.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreShell from '@core/shell';
import { barWire, parseBar, type Announcement } from '@core/announcements.pure';
import { resetMaintenanceForTests, setMaintenanceForTests } from '@core/maintenance';

const store = vi.hoisted(() => ({
  bars: [] as readonly unknown[],
  listeners: new Set<() => void>(),
  closed: [] as [string, string][],
  shown: [] as string[],
  settled: true,
  set(b: readonly unknown[]) {
    this.bars = b;
    for (const l of [...this.listeners]) l();
  },
}));
vi.mock('@core/shell', async (orig) => {
  const real = await orig<typeof CoreShell>();
  const { useSyncExternalStore } = await import('react');
  return {
    ...real,
    useAnnouncements: () =>
      useSyncExternalStore(
        (l) => {
          store.listeners.add(l);
          return () => store.listeners.delete(l);
        },
        () => store.bars,
      ),
    onAnnouncements: (l: () => void) => {
      store.listeners.add(l);
      return () => store.listeners.delete(l);
    },
    announcementsSettled: () => store.settled,
    announcementShown: (a: Announcement) => void store.shown.push(a.id),
    closeAnnouncement: (a: Announcement, why: string) => {
      if (!a.dismissible) return false;
      store.closed.push([a.id, why]);
      store.set((store.bars as Announcement[]).filter((x) => x.id !== a.id));
      return true;
    },
  };
});

import { Toaster } from '@kit/states/Toast';
import kitStrings from '@kit/strings.en.json';
import { NOTE_MS } from './lateNotes';
import { ARRIVAL_GRACE_MS, NOTICE_ROOM_KEY, NoticeRow, ROOM_SETTLE_MS, SUMMARY_GRACE_MS, resetAnnouncementTimersForTests } from './notices';
import { toastQueue } from '@kit/states/Toast.store';
import { SOFT_LAUNCH_SEEN_KEY, __softLaunchSeams } from './SoftLaunchNotice';

let n = 0;
const mk = (o: Record<string, unknown> = {}): Announcement => {
  n += 1;
  const a = parseBar({
    id: `b${n}`, bar_kind: 'notice', display: 'bar', title: `Words ${n}`, bar_text: null, dismissible: true,
    auto_close_after_seconds: null, auto_close_after_views: null, link_url: null, link_label: null, bar_rev: 1, bar_views: 0,
    starts_at: null, expires_at: null, created_at: '2026-11-24T10:00:00Z', ...o,
  });
  if (!a) throw new Error('bad test bar');
  return a;
};
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-hub-announce]')).filter((r) => !r.closest('[hidden]'));
const row = (id: string) => document.querySelector<HTMLElement>(`[data-hub-announce-id="${id}"]`);
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
/** The soft-launch welcome is up: a toast over the page, never in the notice row. */
const welcome = () => toastQueue().visibleToasts.some((x) => x.content.title.startsWith('Thanks for being here early'));
const set = (b: Announcement[]) => act(() => store.set(b));
/** The same bar as a new object (what a poll hands). */
const again = (a: Announcement): Announcement => parseBar(barWire(a))!;

function reducedMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: on && q.includes('prefers-reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  }));
}
function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}
function shell(hidden = false) {
  return render(
    <>
      <NoticeRow hidden={hidden} />
      <main id="hub-main" tabIndex={-1} />
    </>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  reducedMotion(true);
  store.bars = [];
  store.listeners.clear();
  store.closed = [];
  store.shown = [];
  store.settled = true;
  resetAnnouncementTimersForTests();
  resetMaintenanceForTests();
  window.localStorage.removeItem(SOFT_LAUNCH_SEEN_KEY);
});
afterEach(() => {
  cleanup();
  for (const x of [...toastQueue().visibleToasts]) toastQueue().close(x.key);
  __softLaunchSeams.pretendLive(false);
  setVisibility('visible');
  resetMaintenanceForTests();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the stack', () => {
  it('a labelled region; the first bar shows, the rest wait behind "+N more", which opens them in place', () => {
    const [a, b, c] = [mk({ bar_kind: 'incident' }), mk({ bar_kind: 'maintenance' }), mk()];
    store.bars = [a, b, c];
    shell();
    const region = screen.getByRole('region', { name: 'Announcements' });
    expect(rows().map((r) => r.dataset.hubAnnounceId)).toEqual([a.id]);
    const more = within(region).getByRole('button', { name: '+2 more' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    const rest = more.getAttribute('aria-controls')!.split(' ').map((id) => document.getElementById(id));
    expect(rest.map((r) => r?.dataset.hubAnnounceId)).toEqual([b.id, c.id]);
    for (const r of rest) expect(r).toHaveAttribute('hidden');
    fireEvent.click(more);
    for (const r of rest) expect(r).not.toHaveAttribute('hidden');
    expect(rows().map((r) => r.dataset.hubAnnounceId)).toEqual([a.id, b.id, c.id]);
    const fewer = within(region).getByRole('button', { name: 'Show fewer' });
    expect(fewer).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(fewer);
    expect(rows()).toHaveLength(1);
  });
  it('incidents nobody may close show together (up to two) ahead of "+N more"', () => {
    const [p1, p2, p3, m] = [
      mk({ bar_kind: 'incident', dismissible: false }), mk({ bar_kind: 'incident', dismissible: false }),
      mk({ bar_kind: 'incident', dismissible: false }), mk({ bar_kind: 'maintenance' }),
    ];
    store.bars = [p1, p2, p3, m];
    shell();
    expect(rows().map((r) => r.dataset.hubAnnounceId)).toEqual([p1.id, p2.id]);
    expect(screen.getByRole('button', { name: '+2 more' })).toBeInTheDocument();
  });
  it('one bar: no toggle; the label pill names its kind; seen is reported only for bars drawn', () => {
    const [g, x] = [mk({ bar_kind: 'good_news' }), mk({ bar_kind: 'maintenance' })];
    store.bars = [g];
    shell();
    expect(screen.queryByRole('button', { name: /more/ })).toBeNull();
    expect(row(g.id)).toHaveTextContent('Good news');
    expect(row(g.id)!.getAttribute('data-hub-announce')).toBe('good_news');
    set([g, x]);
    expect(store.shown).toEqual([g.id]);
  });
  it('the four kinds and their words', () => {
    const list = [mk({ bar_kind: 'incident' }), mk({ bar_kind: 'maintenance' }), mk({ bar_kind: 'good_news' }), mk()];
    store.bars = list;
    shell();
    fireEvent.click(screen.getByRole('button', { name: '+3 more' }));
    expect(rows().map((r) => within(r).getByText(/^(Incident|Maintenance|Good news|Notice)$/).textContent)).toEqual(['Incident', 'Maintenance', 'Good news', 'Notice']);
  });
});

describe('closing', () => {
  it('a bar nobody may close has no Close', () => {
    store.bars = [mk({ bar_kind: 'incident', dismissible: false })];
    shell();
    expect(screen.queryByRole('button', { name: 'Close announcement' })).toBeNull();
  });
  it('Close: at once under reduced motion, with the reason manual', () => {
    const a = mk();
    store.bars = [a];
    shell();
    fireEvent.click(screen.getByRole('button', { name: 'Close announcement' }));
    expect(store.closed).toEqual([[a.id, 'manual']]);
    expect(screen.queryByRole('region', { name: 'Announcements' })).toBeNull();
  });
  it('with motion: the row folds (inert), then closes at the transition end, or after the fallback', () => {
    reducedMotion(false);
    const [a, b] = [mk(), mk()];
    store.bars = [a, b];
    shell();
    fireEvent.click(within(row(a.id)!).getByRole('button', { name: 'Close announcement' }));
    expect(row(a.id)).toHaveAttribute('data-hub-announce-phase', 'leaving');
    expect(row(a.id)).toHaveAttribute('inert');
    expect(store.closed).toEqual([]);
    fireEvent.transitionEnd(row(a.id)!);
    expect(store.closed).toEqual([[a.id, 'manual']]);
    fireEvent.click(within(row(b.id)!).getByRole('button', { name: 'Close announcement' }));
    tick(1_000);
    expect(store.closed).toEqual([[a.id, 'manual'], [b.id, 'manual']]);
  });
  it('the fold ends twice (height and fade) and the fallback fires too: closed once', () => {
    reducedMotion(false);
    const a = mk();
    store.bars = [a, mk()];
    shell();
    const r = row(a.id)!;
    fireEvent.click(within(r).getByRole('button', { name: 'Close announcement' }));
    fireEvent.transitionEnd(r);
    fireEvent.transitionEnd(r);
    tick(1_000);
    expect(store.closed).toEqual([[a.id, 'manual']]);
  });
  it('a bar already leaving never takes the focus: closing the next one with it still folding goes to the page', () => {
    reducedMotion(false);
    const [a, b] = [mk(), mk()];
    store.bars = [a, b];
    shell();
    fireEvent.click(screen.getByRole('button', { name: '+1 more' }));
    const closeOf = (id: string) => within(row(id)!).getByRole('button', { name: 'Close announcement' });
    closeOf(a.id).focus();
    fireEvent.click(closeOf(a.id));
    expect(row(b.id)!.contains(document.activeElement)).toBe(true);
    expect(row(a.id)).toHaveAttribute('data-hub-announce-phase', 'leaving');
    fireEvent.click(closeOf(b.id));
    expect(document.activeElement).toBe(document.getElementById('hub-main'));
  });
  it('closing the first bar while open: the next one moves up without remounting, its button keeps the focus', () => {
    const [a, b, c] = [mk(), mk(), mk()];
    store.bars = [a, b, c];
    shell();
    fireEvent.click(screen.getByRole('button', { name: '+2 more' }));
    const closeOf = (id: string) => within(row(id)!).getByRole('button', { name: 'Close announcement' });
    const bClose = closeOf(b.id);
    closeOf(a.id).focus();
    fireEvent.click(closeOf(a.id));
    expect(store.closed).toEqual([[a.id, 'manual']]);
    expect(document.activeElement).toBe(bClose);
    expect(bClose.isConnected).toBe(true);
  });
  it('with motion: closing the second bar while the first still folds, both close', () => {
    reducedMotion(false);
    const [a, b] = [mk(), mk()];
    store.bars = [a, b];
    shell();
    fireEvent.click(screen.getByRole('button', { name: '+1 more' }));
    fireEvent.click(within(row(a.id)!).getByRole('button', { name: 'Close announcement' }));
    fireEvent.click(within(row(b.id)!).getByRole('button', { name: 'Close announcement' }));
    fireEvent.transitionEnd(row(a.id)!);
    expect(row(b.id)).toHaveAttribute('data-hub-announce-phase', 'leaving');
    fireEvent.transitionEnd(row(b.id)!);
    expect(store.closed).toEqual([[a.id, 'manual'], [b.id, 'manual']]);
  });
  it('focus moves on: to the next bar, else the previous one, else the page, never <body>', () => {
    const [a, b, c] = [mk(), mk(), mk()];
    store.bars = [a, b, c];
    shell();
    fireEvent.click(screen.getByRole('button', { name: '+2 more' }));
    const closeOf = (id: string) => within(row(id)!).getByRole('button', { name: 'Close announcement' });
    closeOf(b.id).focus();
    fireEvent.click(closeOf(b.id));
    expect(row(c.id)!.contains(document.activeElement)).toBe(true);
    closeOf(c.id).focus();
    fireEvent.click(closeOf(c.id));
    expect(row(a.id)!.contains(document.activeElement)).toBe(true);
    closeOf(a.id).focus();
    fireEvent.click(closeOf(a.id));
    expect(document.activeElement).toBe(document.getElementById('hub-main'));
  });
});

describe('closing by itself', () => {
  it('after its seconds in sight, with the reason auto_seconds; the words count down under reduced motion', () => {
    const a = mk({ auto_close_after_seconds: 15 });
    store.bars = [a];
    shell();
    expect(row(a.id)).toHaveTextContent('Closes in 15 seconds');
    tick(5_000);
    expect(row(a.id)).toHaveTextContent('Closes in 10 seconds');
    tick(9_900);
    expect(store.closed).toEqual([]);
    tick(200);
    expect(store.closed).toEqual([[a.id, 'auto_seconds']]);
  });
  it('with motion: a progress line instead of words, paused while held', () => {
    reducedMotion(false);
    const a = mk({ auto_close_after_seconds: 30 });
    store.bars = [a];
    shell();
    expect(row(a.id)).not.toHaveTextContent('Closes in');
    const line = row(a.id)!.querySelector<HTMLElement>('[aria-hidden="true"][style]')!;
    expect(line.style.animationDuration).toBe('30000ms');
    expect(line.style.animationPlayState).toBe('running');
    fireEvent.pointerMove(row(a.id)!, { movementX: 4, movementY: 1 });
    expect(line.style.animationPlayState).toBe('paused');
  });
  it('a poll handing the same bar as a new object neither restarts the time nor moves the line', () => {
    reducedMotion(false);
    const a = mk({ auto_close_after_seconds: 15 });
    store.bars = [a];
    shell();
    const line = () => row(a.id)!.querySelector<HTMLElement>('[aria-hidden="true"][style]')!;
    tick(10_000);
    set([again(a)]);
    fireEvent.pointerMove(row(a.id)!, { movementX: 2, movementY: 0 });
    fireEvent.pointerLeave(row(a.id)!);
    expect(line().style.animationDelay).toBe('-0ms');
    tick(4_900);
    expect(row(a.id)).toHaveAttribute('data-hub-announce-phase', 'shown');
    tick(200);
    expect(row(a.id)).toHaveAttribute('data-hub-announce-phase', 'leaving');
    tick(1_000);
    expect(store.closed).toEqual([[a.id, 'auto_seconds']]);
  });
  it('drawn in a tab out of sight: no view counted until the tab comes into sight', () => {
    setVisibility('hidden');
    const a = mk();
    store.bars = [a];
    shell();
    expect(store.shown).toEqual([]);
    setVisibility('visible');
    expect(store.shown).toEqual([a.id]);
  });
  it('the pointer over it (once it moved) holds the time; leaving starts it again with what was left', () => {
    const a = mk({ auto_close_after_seconds: 15 });
    store.bars = [a];
    shell();
    tick(10_000);
    fireEvent.pointerMove(row(a.id)!, { movementX: 0, movementY: 0 }); // a cursor resting where the bar appeared holds nothing
    tick(1_000);
    fireEvent.pointerMove(row(a.id)!, { movementX: 3, movementY: 0 });
    tick(60_000);
    expect(store.closed).toEqual([]);
    fireEvent.pointerLeave(row(a.id)!);
    tick(3_900);
    expect(store.closed).toEqual([]);
    tick(200);
    expect(store.closed).toEqual([[a.id, 'auto_seconds']]);
  });
  it('a live edit of the seconds applies at once: added shows its full time, shortened never waits the old time', () => {
    const a = mk();
    store.bars = [a];
    shell();
    const edit = (sec: number) => parseBar({ ...barWire(a), auto_close_after_seconds: sec })!;
    set([edit(30)]);
    expect(row(a.id)).toHaveTextContent('Closes in 30 seconds');
    set([edit(300)]);
    tick(10_000);
    set([edit(15)]);
    expect(row(a.id)).toHaveTextContent('Closes in 15 seconds');
    tick(15_100);
    expect(store.closed).toEqual([[a.id, 'auto_seconds']]);
  });
  it('with motion, a shortened total: the line keeps a valid delay, the bar closes on the new total', () => {
    reducedMotion(false);
    const a = mk({ auto_close_after_seconds: 300 });
    store.bars = [a];
    shell();
    tick(10_000);
    set([parseBar({ ...barWire(a), auto_close_after_seconds: 15 })!]);
    const line = row(a.id)!.querySelector<HTMLElement>('[aria-hidden="true"][style]')!;
    expect(line.style.animationDelay).not.toMatch(/--/);
    // Drawn anew on the new total, full (15 s left of 15).
    expect(line.style.animationDuration).toBe('15000ms');
    expect(line.style.animationDelay).toBe('-0ms');
    tick(14_900);
    expect(row(a.id)).toHaveAttribute('data-hub-announce-phase', 'shown');
    tick(200);
    expect(row(a.id)).toHaveAttribute('data-hub-announce-phase', 'leaving');
  });
  it('with motion, a total cut to more than is left: the line starts at the time left, not full', () => {
    reducedMotion(false);
    const a = mk({ auto_close_after_seconds: 300 });
    store.bars = [a];
    shell();
    tick(200_000);
    set([parseBar({ ...barWire(a), auto_close_after_seconds: 150 })!]);
    const line = row(a.id)!.querySelector<HTMLElement>('[aria-hidden="true"][style]')!;
    expect(line.style.animationDuration).toBe('150000ms');
    expect(line.style.animationDelay).toBe('-50000ms');
    tick(99_900);
    expect(row(a.id)).toHaveAttribute('data-hub-announce-phase', 'shown');
    tick(200);
    expect(row(a.id)).toHaveAttribute('data-hub-announce-phase', 'leaving');
  });
  it('with motion, "Show fewer" then "+1 more": the line comes back where its time stands', () => {
    reducedMotion(false);
    const [a, b] = [mk({ bar_kind: 'incident' }), mk({ auto_close_after_seconds: 15 })];
    store.bars = [a, b];
    shell();
    const line = () => row(b.id)!.querySelector<HTMLElement>('[aria-hidden="true"][style]');
    expect(line()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+1 more' }));
    expect(line()!.style.animationDelay).toBe('-0ms');
    tick(10_000);
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(line()).toBeNull();
    tick(60_000);
    fireEvent.click(screen.getByRole('button', { name: '+1 more' }));
    expect(line()!.style.animationDelay).toBe('-10000ms');
    tick(4_900);
    expect(row(b.id)).toHaveAttribute('data-hub-announce-phase', 'shown');
    tick(200);
    expect(row(b.id)).toHaveAttribute('data-hub-announce-phase', 'leaving');
  });
  it('focus inside holds the time', () => {
    const a = mk({ auto_close_after_seconds: 15, link_url: 'https://status.hoody.com/' });
    store.bars = [a];
    shell();
    act(() => screen.getByRole('link').focus());
    tick(60_000);
    expect(store.closed).toEqual([]);
    act(() => (document.getElementById('hub-main') as HTMLElement).focus());
    tick(15_100);
    expect(store.closed).toEqual([[a.id, 'auto_seconds']]);
  });
  it('a hidden tab holds the time', () => {
    const a = mk({ auto_close_after_seconds: 15 });
    store.bars = [a];
    shell();
    setVisibility('hidden');
    tick(60_000);
    expect(store.closed).toEqual([]);
    setVisibility('visible');
    tick(15_100);
    expect(store.closed).toEqual([[a.id, 'auto_seconds']]);
  });
});

describe('words and links', () => {
  it('the text is drawn as text, never markup', () => {
    const a = mk({ bar_text: '<img src=x onerror="alert(1)"><b>bold</b>' });
    store.bars = [a];
    shell();
    const text = row(a.id)!.querySelector('[data-hub-announce-text]')!;
    expect(text.textContent).toBe('<img src=x onerror="alert(1)"><b>bold</b>');
    expect(text.getAttribute('dir')).toBe('auto');
    // No gap on the words' own (dir auto) span: it would fall on the far side when their direction is not the page's.
    expect(text.getAttribute('class')).toBeNull();
    expect(row(a.id)!.querySelector('img, b')).toBeNull();
  });
  it('an allowed web link opens in a new tab; an unsafe one is dropped and the words stay', () => {
    const [web, bad] = [mk({ link_url: 'https://docs.hoody.com/x', link_label: 'Read more' }), mk({ link_url: 'javascript:alert(1)', link_label: 'Go' })];
    store.bars = [web, bad];
    shell();
    fireEvent.click(screen.getByRole('button', { name: '+1 more' }));
    const link = within(row(web.id)!).getByRole('link', { name: /Read more/ });
    expect(link).toHaveAttribute('href', 'https://docs.hoody.com/x');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(within(row(bad.id)!).queryByRole('link')).toBeNull();
    expect(row(bad.id)).toHaveTextContent(bad.text);
  });
  it("good news with Hoody's page on X: the bar draws the outside link, in a new tab", () => {
    const a = mk({ bar_kind: 'good_news', link_url: 'https://x.com/Hoody_AI', link_label: 'Follow @Hoody_AI' });
    store.bars = [a];
    shell();
    const link = within(row(a.id)!).getByRole('link', { name: /Follow @Hoody_AI/ });
    expect(link).toHaveAttribute('href', 'https://x.com/Hoody_AI');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.getAttribute('rel')).toContain('noreferrer');
    // Between the words and the link: a space in the page's own direction, never a margin on the words' span.
    expect(link.previousSibling?.textContent).toBe('\u2002');
    // A spelling that is not the page as listed is no link; the words stay.
    const b = mk({ bar_kind: 'good_news', link_url: 'https://twitter.com/Hoody_AI', link_label: 'Follow' });
    cleanup();
    resetAnnouncementTimersForTests();
    store.bars = [b];
    shell();
    expect(within(row(b.id)!).queryByRole('link')).toBeNull();
    expect(row(b.id)).toHaveTextContent(b.text);
  });
  it("an official page with no words of its own is named by its site", () => {
    const a = mk({ bar_kind: 'good_news', link_url: 'https://t.me/hoody' });
    store.bars = [a];
    shell();
    expect(screen.getByRole('link', { name: /Hoody on Telegram/ })).toHaveAttribute('href', 'https://t.me/hoody');
    expect(screen.queryByRole('link', { name: /Learn more/ })).toBeNull();
  });
  it('a Hub link goes to its page; with no label it reads "Learn more"', () => {
    const a = mk({ link_url: '/billing?tab=plans' });
    store.bars = [a];
    shell();
    expect(screen.getByRole('link', { name: /Learn more/ })).toHaveAttribute('href', '/billing?tab=plans');
  });
});

describe('where it is not drawn', () => {
  it('under maintenance: no bars', () => {
    store.bars = [mk({ bar_kind: 'incident', dismissible: false })];
    act(() => setMaintenanceForTests({ on: true }));
    shell();
    expect(rows()).toHaveLength(0);
    act(() => setMaintenanceForTests({ on: false }));
    expect(rows()).toHaveLength(1);
  });
  it('under maintenance: no soft-launch band either, and it is not spent; it shows once maintenance ends', () => {
    __softLaunchSeams.pretendLive(true);
    act(() => setMaintenanceForTests({ on: true }));
    shell();
    expect(welcome()).toBe(false);
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBeNull();
    act(() => setMaintenanceForTests({ on: false }));
    expect(welcome()).toBe(true);
  });
  it('before the first summary: no soft-launch band and it is not spent; it shows once the summary has no bar', () => {
    __softLaunchSeams.pretendLive(true);
    store.settled = false;
    shell();
    expect(welcome()).toBe(false);
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBeNull();
    store.settled = true;
    set([]);
    expect(welcome()).toBe(true);
  });
  it('before the first summary: a summary with a notice brings its note, the welcome stays unspent', () => {
    __softLaunchSeams.pretendLive(true);
    store.settled = false;
    shell();
    const a = mk();
    store.settled = true;
    set([a]);
    expect(rows()).toHaveLength(0);
    expect(toastQueue().visibleToasts.map((x) => x.content.body)).toEqual([`\u2068${a.text}\u2069`]);
    expect(welcome()).toBe(false);
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBeNull();
  });
  it('a summary that never comes holds the soft-launch band SUMMARY_GRACE_MS at most', () => {
    __softLaunchSeams.pretendLive(true);
    store.settled = false;
    shell();
    tick(SUMMARY_GRACE_MS - 100);
    expect(welcome()).toBe(false);
    tick(200);
    expect(welcome()).toBe(true);
  });
  it('focus mode keeps only the incidents nobody may close, and marks the row pinned', () => {
    const [p, m] = [mk({ bar_kind: 'incident', dismissible: false }), mk({ bar_kind: 'maintenance' })];
    store.bars = [p, m];
    const { container } = shell(true);
    expect(rows().map((r) => r.dataset.hubAnnounceId)).toEqual([p.id]);
    expect(container.querySelector('[data-hub-notice-row]')).toHaveAttribute('data-hub-notice-pinned');
    set([m]);
    expect(rows()).toHaveLength(0);
    expect(container.querySelector('[data-hub-notice-row]')).not.toHaveAttribute('data-hub-notice-pinned');
  });
});

describe('screen readers', () => {
  const said = (kind: 'assertive' | 'polite') => document.querySelector(`[data-hub-announce-say="${kind}"]`)!.textContent;
  it('bars on screen at load are not read out; a later incident is said assertively, maintenance politely, others not', () => {
    store.bars = [mk({ bar_kind: 'incident' })];
    shell();
    expect(said('assertive')).toBe('');
    expect(rows()[0]!.querySelector('[role="alert"], [role="status"], [aria-live]')).toBeNull();
    tick(ARRIVAL_GRACE_MS);
    const i = mk({ bar_kind: 'incident', bar_text: 'Some computers cannot start' });
    const m = mk({ bar_kind: 'maintenance', bar_text: 'Planned work tonight' });
    const g = mk({ bar_kind: 'good_news', bar_text: 'New regions' });
    set([i, m, g, ...(store.bars as Announcement[])]);
    expect(said('assertive')).toBe('Incident: Some computers cannot start');
    expect(said('polite')).toBe('Maintenance: Planned work tonight');
    expect(document.body.textContent).not.toMatch(/Good news: New regions/);
  });
});

describe('the row height', () => {
  it('--shell-notice-h on :root while the row is mounted, removed after', () => {
    store.bars = [mk()];
    const r = shell();
    expect(document.documentElement.style.getPropertyValue('--shell-notice-h')).toMatch(/px$/);
    r.unmount();
    expect(document.documentElement.style.getPropertyValue('--shell-notice-h')).toBe('');
  });
});

describe('a bar that comes once the page stands', () => {
  const notes = () => [...document.querySelectorAll<HTMLElement>('[data-hub-toasts] [role="alertdialog"]')];
  const show = () => render(<><NoticeRow /><Toaster /><main id="hub-main" tabIndex={-1} /></>);
  const press = (name: string) => fireEvent.click(within(notes()[0]!).getByRole('button', { name }));

  it('good news and a notice come as a note with the row\'s words, one after the other, and move nothing', () => {
    show();
    const [g, x] = [mk({ bar_kind: 'good_news', bar_text: 'New regions' }), mk()];
    set([g, x]);
    expect(rows()).toHaveLength(0);
    expect(notes()).toHaveLength(1);
    expect(notes()[0]).toHaveTextContent('Good news');
    expect(notes()[0]).toHaveTextContent('New regions');
    expect(store.shown).toEqual([g.id]);
    tick(NOTE_MS + 100);
    expect(notes()).toHaveLength(1);
    expect(notes()[0]).toHaveTextContent(x.text);
    tick(NOTE_MS + 100);
    expect(notes()).toHaveLength(0);
    // Nobody closed them: nothing is recorded, a poll does not bring them again, and the next load has their rows.
    set([again(g), again(x)]);
    expect(notes()).toHaveLength(0);
    expect(store.closed).toEqual([]);
    cleanup();
    resetAnnouncementTimersForTests();
    show();
    expect(rows().map((r) => r.dataset.hubAnnounceId)).toEqual([g.id]);
    expect(notes()).toHaveLength(0);
  });
  it('an incident and a maintenance take their row at once', () => {
    show();
    const [i, m] = [mk({ bar_kind: 'incident' }), mk({ bar_kind: 'maintenance' })];
    set([i, m]);
    expect(rows().map((r) => r.dataset.hubAnnounceId)).toEqual([i.id]);
    expect(screen.getByRole('button', { name: '+1 more' })).toBeInTheDocument();
    expect(notes()).toHaveLength(0);
  });
  it('the × closes the bar for good; a button pressed or a time that ran out does not', () => {
    show();
    const a = mk({ link_url: 'https://docs.hoody.com/x', link_label: 'Read more' });
    set([a]);
    tick(NOTE_MS * 10); // with a button it waits
    expect(notes()).toHaveLength(1);
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    press('Read more');
    expect(opened.mock.calls[0]?.[0]).toBe('https://docs.hoody.com/x');
    expect(notes()).toHaveLength(0);
    expect(store.closed).toEqual([]);
    const b = mk();
    set([a, b]);
    press(kitStrings['toast.dismiss']);
    expect(notes()).toHaveLength(0);
    expect(store.closed).toEqual([[b.id, 'manual']]);
  });
  it('closed in another tab it goes; a new wording of a bar in the row stays in the row', () => {
    const a = mk();
    store.bars = [a];
    show();
    const edited = parseBar({ ...barWire(a), bar_rev: 2, bar_text: 'Other words' })!;
    set([edited]);
    expect(row(a.id)).toHaveTextContent('Other words');
    expect(notes()).toHaveLength(0);
    const b = mk();
    set([edited, b]);
    expect(notes()).toHaveLength(1);
    set([edited]);
    expect(notes()).toHaveLength(0);
    expect(store.closed).toEqual([]);
  });
  it('behind another tab and under maintenance it waits', () => {
    show();
    setVisibility('hidden');
    const a = mk();
    set([a]);
    expect(notes()).toHaveLength(0);
    expect(store.shown).toEqual([]);
    setVisibility('visible');
    expect(notes()).toHaveLength(1);
    act(() => setMaintenanceForTests({ on: true }));
    expect(notes()).toHaveLength(0);
    act(() => setMaintenanceForTests({ on: false }));
    expect(notes()).toHaveLength(1);
  });
});

describe('the room kept for the first look', () => {
  it('the height of the row with the width of the window, once it stands; nothing when the row is empty', () => {
    const high = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return { height: this.matches('[data-hub-notice-row]') && this.querySelector('[data-hub-announce]') ? 50 : 0 } as DOMRect;
    });
    store.bars = [mk()];
    shell();
    expect(window.localStorage.getItem(NOTICE_ROOM_KEY)).toBeNull();
    tick(ROOM_SETTLE_MS);
    expect(JSON.parse(window.localStorage.getItem(NOTICE_ROOM_KEY)!)).toEqual({ w: window.innerWidth, h: 50 });
    cleanup();
    store.bars = [];
    shell();
    tick(ROOM_SETTLE_MS);
    expect(window.localStorage.getItem(NOTICE_ROOM_KEY)).toBeNull();
    high.mockRestore();
  });
});
