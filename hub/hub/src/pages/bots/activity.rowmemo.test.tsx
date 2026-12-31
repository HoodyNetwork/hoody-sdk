// The Activity log draws again on every token of a live reply: the rows already there are not drawn again (LogItem is
// memoized, and the file Bot and a runtime row's place, made anew on each render, compare by their fields).
// A long thread: the log hands its rows to React in parts, so a new row at the end, a token of a reply or older rows above make no
// element for the rows that are the same, and the box that scrolls the log is not searched for again at each of them.
import type * as JsxDev from 'react/jsx-dev-runtime';
import { render } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import type { LogPage, LogRow } from './data';
import { ActivityLog, LogItem } from './parts/ActivityTab';

const h = vi.hoisted(() => ({ drawn: 0, made: [] as unknown[] }));
// Every element that is made, by its kind.
vi.mock('react/jsx-dev-runtime', async (orig) => {
  const m = await orig<typeof JsxDev>();
  return { ...m, jsxDEV: (...a: Parameters<typeof m.jsxDEV>) => { h.made.push(a[0]); return m.jsxDEV(...a); } };
});
// The copied words are asked for once per drawn message row (the rows' texts start "Reply" or "Edited"; the live reply has no Copy).
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, MessageCopy: (p: { text: string }) => { if (/^(Reply|Edited)/.test(p.text)) h.drawn++; return null; } };
});

const row = (seq: number, o: Partial<LogRow> = {}): LogRow => ({ seq, kind: 'bot', text: `Reply ${seq}`, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: null, sender: null, ...o });
const page: LogPage = { rows: [row(1), row(2), row(3)], live: 'up_to_date', hasOlder: false, archiveRows: 0 };
const logProps = { loading: false, error: false, onRetry: () => undefined, onLoadOlder: () => undefined, loadingOlder: false, olderFailed: false, hideTasks: false, onHideTasks: () => undefined };
const fileBot = () => ({ key: 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief', uid: 'u1', editable: true });
const placeOf = () => null;

// The clock stands still unless a test moves it (a row is drawn again when the time moves on a step).
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.parse('2026-11-06T10:00:30Z')); h.drawn = 0; });
afterEach(() => { vi.useRealTimers(); });

describe('the log rows on a live reply', () => {
  it('a row\'s relative time moves on: after ten minutes the next render draws every row again', () => {
    const r = render(<ActivityLog {...logProps} page={page} fileBot={fileBot()} tail="Look" />);
    h.drawn = 0;
    vi.setSystemTime(Date.parse('2026-11-06T10:10:30Z'));
    r.rerender(<ActivityLog {...logProps} page={page} fileBot={fileBot()} tail="Looking" />);
    expect(h.drawn).toBe(3);
    expect(r.container.querySelector('time')?.textContent).toMatch(/10 minutes/);
  });
  it('a new token draws no row again (a fresh file Bot object of the same Bot included)', () => {
    const r = render(<ActivityLog {...logProps} page={page} fileBot={fileBot()} placeOf={placeOf} tail="Look" />);
    expect(h.drawn).toBe(3);
    h.drawn = 0;
    r.rerender(<ActivityLog {...logProps} page={page} fileBot={fileBot()} placeOf={placeOf} tail="Looking" />);
    r.rerender(<ActivityLog {...logProps} page={page} fileBot={fileBot()} placeOf={placeOf} tail="Looking at" />);
    expect(h.drawn).toBe(0);
  });
  it('a row that changed, or another Bot, is drawn again', () => {
    const r = render(<ActivityLog {...logProps} page={page} fileBot={fileBot()} tail="Look" />);
    h.drawn = 0;
    const edited = { ...page, rows: [page.rows[0]!, page.rows[1]!, row(3, { text: 'Edited' })] };
    r.rerender(<ActivityLog {...logProps} page={edited} fileBot={fileBot()} tail="Look" />);
    expect(h.drawn).toBe(1);
    h.drawn = 0;
    r.rerender(<ActivityLog {...logProps} page={edited} fileBot={{ ...fileBot(), uid: 'u2' }} tail="Look" />);
    expect(h.drawn).toBe(3);
  });
});

describe('a thread of 500 rows', () => {
  const NOW = Date.parse('2026-11-06T10:00:00Z');
  const said = (seq: number, o: Partial<LogRow> = {}) => row(seq, { kind: seq % 2 ? 'user' : 'bot', text: `Message ${seq}`, at: new Date(NOW - 9_000_000 + seq * 1000).toISOString(), ...o });
  const rows = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => said(from + i));
  const log = (all: LogRow[], o: { tail?: string; hideTasks?: boolean } = {}) => <ActivityLog {...logProps} page={{ ...page, rows: all }} reading {...o} />;
  const items = () => [...document.querySelectorAll<HTMLElement>('ol > li[data-seq]')];
  const madeIn = (f: () => void) => { h.made = []; f(); return h.made.filter((k) => k === LogItem).length; };
  const all = rows(1, 500);

  beforeEach(() => { vi.setSystemTime(NOW); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('a new row at the end makes elements for the last rows alone, and no old row changes its element', () => {
    const r = render(log(all));
    const before = items();
    const made = madeIn(() => r.rerender(log([...all, said(501)])));
    expect(items()).toHaveLength(501);
    expect(made).toBeGreaterThan(0);
    expect(made).toBeLessThanOrEqual(25);
    expect(items().slice(0, 500).every((li, i) => li === before[i])).toBe(true);
  });

  it('rows that come one by one never move an old row to another element', () => {
    const r = render(log(all));
    const before = items();
    for (const to of [501, 524, 525, 526, 551]) r.rerender(log([...all, ...rows(501, to)]));
    expect(items()).toHaveLength(551);
    expect(items().slice(0, 500).every((li, i) => li === before[i])).toBe(true);
  });

  it('older rows loaded above, and task updates hidden, leave the other rows the elements they were', () => {
    const later = rows(113, 500);
    const r = render(log(later));
    const before = items();
    r.rerender(log([...rows(1, 112), ...later]));
    expect(items()).toHaveLength(500);
    expect(items().slice(112).every((li, i) => li === before[i])).toBe(true);
    const mixed = later.map((x) => (x.seq % 10 === 0 ? { ...x, kind: 'gone' as const } : x));
    r.rerender(log(mixed));
    const kept = items().filter((li) => li.dataset.kind === undefined);
    r.rerender(log(mixed, { hideTasks: true }));
    expect(items()).toHaveLength(kept.length);
    expect(items().every((li, i) => li === kept[i])).toBe(true);
  });

  it('a token of a reply makes no row element, also when five seconds have passed', () => {
    const r = render(log(all, { tail: 'Look' }));
    // The reply is a row itself: that one alone, in each drawing its words set off.
    expect(madeIn(() => r.rerender(log(all, { tail: 'Looking' })))).toBeLessThanOrEqual(2);
    vi.setSystemTime(NOW + 5_000);
    expect(madeIn(() => r.rerender(log(all, { tail: 'Looking at' })))).toBeLessThanOrEqual(2);
  });

  it('a time is said anew exactly when its words change', () => {
    // (The reply being written is the last row; it names no time yet.)
    const words = () => items()[0]!.querySelector('time')!.textContent;
    const fresh = said(501, { kind: 'bot', at: new Date(NOW).toISOString() });
    const r = render(log([fresh], { tail: 'a' }));
    for (const [later, want] of [[5, /^5 seconds/], [46, /^46 seconds/], [61, /^1 minute/], [119, /^1 minute/], [121, /^2 minutes/], [3_599, /^59 minutes/], [3_601, /^1 hour/], [79_201, /^22 hours/]] as const) {
      vi.setSystemTime(NOW + later * 1000);
      r.rerender(log([fresh], { tail: `a${later}` }));
      expect(words()).toMatch(want);
    }
  });

  it('a token of a reply does not search for the scrolling box again', () => {
    const r = render(log(all, { tail: 'Look' }));
    const asked = vi.spyOn(window, 'getComputedStyle');
    r.rerender(log(all, { tail: 'Looking' }));
    expect(asked).not.toHaveBeenCalled();
  });
});
