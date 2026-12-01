// Vitest: the feed's groups and folds (feed.ts).
import { describe, expect, it } from 'vitest';
import type { Notice } from './data';
import { FOLD_MIN, PERIODS, ageOf, buildFeed, foldKey, periodOf } from './feed';

// Noon, local time: the day's groups are the person's calendar days.
const NOW = new Date(2026, 10, 11, 12, 0, 0).getTime();
const HOUR = 60 * 60 * 1000;
const at = (hoursAgo: number) => new Date(NOW - hoursAgo * HOUR).toISOString();
let seq = 0;
const n = (title: string, hoursAgo: number, more: Partial<Notice> = {}): Notice => ({ id: `n${++seq}`, title, message: `${title} ${seq}`, severity: 'INFO', type: 'ANNOUNCEMENT', at: at(hoursAgo), read: false, ...more });
const token = (hoursAgo: number, more: Partial<Notice> = {}) => n('API token created', hoursAgo, { severity: 'WARNING', ...more });
const failed = (hoursAgo: number) => n('Computer failed', hoursAgo, { severity: 'ERROR', type: 'STATUS_UPDATE' });

describe('groups', () => {
  it('a time files under this calendar day, the six days before it, or earlier', () => {
    expect(ageOf(at(0), NOW)).toBe('today');
    expect(ageOf(at(11.9), NOW)).toBe('today');
    expect(ageOf(at(12.1), NOW)).toBe('week');
    expect(ageOf(at(12 + 6 * 24 - 0.1), NOW)).toBe('week');
    expect(ageOf(at(12 + 6 * 24 + 0.1), NOW)).toBe('earlier');
    expect(ageOf(at(24 * 90), NOW)).toBe('earlier');
  });
  it('a time after now is today; no time, or one that does not read, is earlier', () => {
    expect(ageOf(at(-2), NOW)).toBe('today');
    expect(ageOf(null, NOW)).toBe('earlier');
    expect(ageOf('soon', NOW)).toBe('earlier');
  });
  it('what waits for the person comes first in the unread box only; the archive files everything by age', () => {
    const old = failed(24 * 30);
    expect(periodOf(old, NOW, true)).toBe('needs');
    expect(periodOf(old, NOW, false)).toBe('earlier');
    expect(periodOf(token(1), NOW, true)).toBe('today');
    expect(PERIODS).toEqual(['needs', 'today', 'week', 'earlier']);
  });
});

describe('folds', () => {
  it(`${FOLD_MIN} or more alike in one group fold into the newest; fewer stay as they are`, () => {
    const [a, b, c] = [token(3), token(1), token(2)];
    const other = n('Added to project', 1);
    const feed = buildFeed([a, b, c, other] as Notice[], NOW, true);
    expect(feed.rows.map((x) => x.id)).toEqual([b!.id, other.id]);
    expect(feed.folds.get(b!.id)?.members.map((x) => x.id)).toEqual([b!.id, c!.id, a!.id]);
    expect(feed.folds.get(b!.id)?.key).toBe(foldKey('today', 'API token created'));
    for (const x of [a, b, c]) expect(feed.foldOf.get(x!.id)).toBe(feed.folds.get(b!.id));
    expect(feed.foldOf.has(other.id)).toBe(false);

    const two = [token(1), token(2)];
    const plain = buildFeed(two, NOW, true);
    expect(plain.rows).toBe(two);
    expect(plain.folds.size).toBe(0);
  });

  it('alike means the same title in the same group: another day, or another title, is another row', () => {
    const list = [token(1), token(2), token(30), token(31), n('API token copied', 1, { severity: 'WARNING' })];
    const feed = buildFeed(list, NOW, true);
    expect(feed.rows).toBe(list);
    expect(feed.folds.size).toBe(0);
    const more = [...list, token(3), token(32)];
    const folded = buildFeed(more, NOW, true);
    expect(folded.rows.map((x) => x.id)).toEqual([list[0]!.id, list[2]!.id, list[4]!.id]);
    expect([...folded.folds.values()].map((f) => f.key)).toEqual([foldKey('today', 'API token created'), foldKey('week', 'API token created')]);
  });

  it('nothing that waits for the person folds, and neither does a kind that says something new each time', () => {
    const list = [failed(1), failed(2), failed(3), failed(4), n('Support reply', 1, { type: 'STATUS_UPDATE' }), n('Support reply', 2, { type: 'STATUS_UPDATE' }), n('Support reply', 3, { type: 'STATUS_UPDATE' })];
    const feed = buildFeed(list, NOW, true);
    expect(feed.rows).toBe(list);
    expect(feed.folds.size).toBe(0);
  });

  it('a fold opened by its key shows every notice again, each on its own row', () => {
    const list = [token(1), token(2), token(3)];
    const feed = buildFeed(list, NOW, true, new Set([foldKey('today', 'API token created')]));
    expect(feed.rows).toBe(list);
    expect(feed.folds.size).toBe(0);
    expect(feed.foldOf.size).toBe(0);
  });

  it("asked for every notice (a search is on), nothing folds: each keeps its own row and its own words", () => {
    const rows = [token(1), token(2), token(3), token(4)];
    const feed = buildFeed(rows, NOW, true, 'all');
    expect(feed.rows).toEqual(rows);
    expect(feed.folds.size).toBe(0);
    expect(feed.foldOf.size).toBe(0);
    // The same four fold into one row when nothing asks for each.
    expect(buildFeed(rows, NOW, true).rows).toHaveLength(1);
  });

  it('the open notice keeps its own row: a fold that would hide it is shown whole, the fold it stands for stays', () => {
    const list = [token(1), token(2), token(3)];
    const hiddenOpen = buildFeed(list, NOW, true, new Set(), new Set([list[2]!.id]));
    expect(hiddenOpen.rows).toBe(list);
    expect(hiddenOpen.folds.size).toBe(0);
    const leadOpen = buildFeed(list, NOW, true, new Set(), new Set([list[0]!.id]));
    expect(leadOpen.rows.map((x) => x.id)).toEqual([list[0]!.id]);
    expect(leadOpen.folds.get(list[0]!.id)?.members).toHaveLength(3);
  });

  it('a fold keeps the list order: its row stands where its newest notice stood', () => {
    const first = n('Added to project', 0.5);
    const list = [first, token(3), n('Support reply', 2, { type: 'STATUS_UPDATE' }), token(1), token(2)];
    const feed = buildFeed(list, NOW, true);
    expect(feed.rows.map((x) => x.title)).toEqual(['Added to project', 'Support reply', 'API token created']);
    expect(feed.rows[2]!.id).toBe(list[3]!.id);
  });

  it('read and unread fold together in the archive, where nothing waits', () => {
    const list = [token(1, { read: true }), token(2, { read: true }), token(3, { read: true }), failed(4)];
    const feed = buildFeed(list, NOW, false);
    expect(feed.rows.map((x) => x.id)).toEqual([list[0]!.id, list[3]!.id]);
  });
});
