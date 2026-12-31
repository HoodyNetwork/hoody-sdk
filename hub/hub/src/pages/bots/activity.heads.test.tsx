// Vitest: who speaks in a Bot's talk as it is read. The Bot's name and the time stand over the first of its answers that
// came together; after a rest, on another day or after the person's message they come again. The person's own message, written here, has no line: its side says whose it is, its foot says when.
import { render } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { dayLineOf, newRun } from '@kit/chat/dayLine';
import type { LogPage, LogRow } from './data';
import { ActivityLog } from './parts/ActivityTab';

const at = (h: number, m: number, day = 6) => new Date(2026, 10, day, h, m).toISOString();
const row = (seq: number, when: string, o: Partial<LogRow> = {}): LogRow => ({ seq, kind: 'bot', text: `Reply ${seq}`, at: when, raw: null, delegateTitle: null, sender: null, ...o });
const heads = (rows: LogRow[], reading = true) => {
  const page: LogPage = { rows, live: 'up_to_date', hasOlder: false, archiveRows: 0 };
  const { container, unmount } = render(
    <ActivityLog loading={false} error={false} onRetry={() => undefined} onLoadOlder={() => undefined} loadingOlder={false} olderFailed={false} onHideTasks={() => undefined} hideTasks={false} botName="scout" page={page} reading={reading} />,
  );
  const seen = [...container.querySelectorAll<HTMLElement>('ol > li[data-seq]')].filter((li) => li.dataset.kind === undefined).map((li) => !li.querySelector('[class*="quietByline"]'));
  const days = container.querySelectorAll('[data-day]').length;
  unmount();
  return { seen, days };
};

describe('who speaks in a talk', () => {
  it('answers within a few minutes stand under one name; after more than 15 minutes it comes again', () => {
    expect(heads([row(1, at(10, 0)), row(2, at(10, 3)), row(3, at(10, 18)), row(4, at(10, 34))]).seen).toEqual([true, false, false, true]);
  });
  it('the person\'s own message has no line over it, and the answer to it has one', () => {
    expect(heads([row(1, at(10, 0)), row(2, at(10, 1), { kind: 'user', text: 'go on' }), row(3, at(10, 2))]).seen).toEqual([true, false, true]);
  });
  it('a task row between two answers begins nothing', () => {
    expect(heads([row(1, at(10, 0)), row(2, at(10, 1), { kind: 'note', text: 'a note' }), row(3, at(10, 2))]).seen).toEqual([true, false]);
  });
  it('another day has its line, and the name again, also a few minutes later', () => {
    expect(heads([row(1, at(23, 55)), row(2, at(0, 2, 7))])).toEqual({ seen: [true, true], days: 2 });
  });
  it('a Board tile keeps every name', () => {
    expect(heads([row(1, at(10, 0)), row(2, at(10, 3))], false).seen).toEqual([true, true]);
  });
  it('a time that is not known begins anew and has no day', () => {
    expect(newRun(undefined, 5)).toBe(true);
    expect(newRun(Number.NaN, 5)).toBe(true);
    expect(dayLineOf(0, undefined)).toBeNull();
  });
});
