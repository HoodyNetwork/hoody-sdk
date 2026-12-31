// The Bot's working row is steady: one row per run, replaced at once by reply text or the card, that never flashes under a
// reply whose row just landed while the Bot's read still says the turn runs (it comes back only when that lasts), and that
// leaves once, with its collapse.
import { act, render, screen } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LogPage, LogRow } from './data';
import { ActivityLog } from './parts/ActivityTab';
import S from './strings.en.json';

const row = (seq: number, o: Partial<LogRow> = {}): LogRow => ({ seq, kind: 'bot', text: `Reply ${seq}`, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: null, sender: null, ...o });
const pageOf = (to: number): LogPage => ({ rows: Array.from({ length: to }, (_, i) => row(i + 1)), live: 'up_to_date', hasOlder: false, archiveRows: 0 });
const logProps = { loading: false, error: false, onRetry: () => undefined, onLoadOlder: () => undefined, loadingOlder: false, olderFailed: false, hideTasks: false, onHideTasks: () => undefined };
const working = () => screen.queryByRole('status', { name: S['activity.working'] });
const slot = () => document.querySelector<HTMLElement>('[data-working-slot]');
const later = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(20_000_000); });
afterEach(() => { vi.useRealTimers(); });

describe('the Bot working row is steady', () => {
  it('no flash under a reply whose row just landed while the read still says the turn runs; it comes back only when that lasts', () => {
    const r = render(<ActivityLog {...logProps} working page={pageOf(3)} />);
    expect(working()).not.toBeNull();
    // Reply text replaces the row at once.
    r.rerender(<ActivityLog {...logProps} working tail="All fine." page={pageOf(3)} />);
    expect(working()).toBeNull();
    // The reply's row lands; the Bot's read has not said the turn is over yet.
    r.rerender(<ActivityLog {...logProps} working page={pageOf(4)} />);
    expect(working()).toBeNull();
    later(600);
    // The read says it is over: the row never showed.
    r.rerender(<ActivityLog {...logProps} working={false} page={pageOf(4)} />);
    later(3000);
    expect(working()).toBeNull();
  });

  it('between two parts of one reply, the row comes back once the Bot is still at work a moment later', () => {
    const r = render(<ActivityLog {...logProps} working tail="Looking." page={pageOf(3)} />);
    r.rerender(<ActivityLog {...logProps} working page={pageOf(4)} />);
    expect(working()).toBeNull();
    later(1300);
    expect(working()).not.toBeNull();
  });

  it('the row comes back even when the timer for it fires a little before the clock is there', () => {
    const r = render(<ActivityLog {...logProps} working tail="Looking." page={pageOf(3)} />);
    r.rerender(<ActivityLog {...logProps} working page={pageOf(4)} />);
    vi.setSystemTime(Date.now() - 50); // the clock is 50 ms behind the timer
    later(1210); // the timer has fired and drawn; by the clock the moment isn't over
    expect(working()).toBeNull();
    later(100);
    expect(working()).not.toBeNull();
  });

  it('a running Bot shows the row at once; when the turn ends it stands a moment, collapses, then is gone', () => {
    const r = render(<ActivityLog {...logProps} working page={pageOf(3)} />);
    expect(working()).not.toBeNull();
    r.rerender(<ActivityLog {...logProps} working={false} page={pageOf(3)} />);
    expect(working()).not.toBeNull();
    later(750);
    expect(slot()!.hasAttribute('data-leaving')).toBe(true);
    later(250);
    expect(working()).toBeNull();
  });

  it('a read that flips the turn off and on again within the moment keeps the same row', () => {
    const r = render(<ActivityLog {...logProps} working page={pageOf(3)} />);
    const first = slot();
    later(800);
    r.rerender(<ActivityLog {...logProps} working={false} page={pageOf(3)} />);
    later(100);
    r.rerender(<ActivityLog {...logProps} working page={pageOf(3)} />);
    later(1000);
    expect(slot()).toBe(first);
    expect(slot()!.hasAttribute('data-leaving')).toBe(false);
  });
});
