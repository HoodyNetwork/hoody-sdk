// The Activity log draws again on every token of a live reply: the rows already there are not drawn again (LogItem is
// memoized, and the file Bot and a runtime row's place, made anew on each render, compare by their fields).
import { render } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Logic from './logic';
import type { LogPage, LogRow } from './data';
import { ActivityLog } from './parts/ActivityTab';

const h = vi.hoisted(() => ({ drawn: 0 }));
// messageText runs once per drawn message row (the rows' texts start "Reply" or "Edited"; the live reply's are its tail).
vi.mock('./logic', async (orig) => {
  const l = await orig<typeof Logic>();
  return { ...l, messageText: (t: string) => { if (/^(Reply|Edited)/.test(t)) h.drawn++; return l.messageText(t); } };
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
