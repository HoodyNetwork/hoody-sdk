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
const failed = (hoursAgo: number, more: Partial<Notice> = {}) => n('Computer failed', hoursAgo, { severity: 'ERROR', type: 'STATUS_UPDATE', ...more });
/** Unread notices wait (the Inbox adds the ones this visit showed under Needs you). */
const waits = (x: Notice) => !x.read;
/** buildFeed for a list in which nothing was read during the visit. */
const feedOf = (list: readonly Notice[], open?: ReadonlySet<string> | 'all', keep?: ReadonlySet<string>) => buildFeed(list, NOW, waits, waits, open, keep);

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
  it('what waits for the person comes first while it waits; read long ago, it files by its age', () => {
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
    const feed = feedOf([a, b, c, other] as Notice[]);
    expect(feed.rows.map((x) => x.id)).toEqual([b!.id, other.id]);
    expect(feed.folds.get(b!.id)?.members.map((x) => x.id)).toEqual([b!.id, c!.id, a!.id]);
    expect(feed.folds.get(b!.id)?.key).toBe(foldKey('today', 'API token created', true));
    for (const x of [a, b, c]) expect(feed.foldOf.get(x!.id)).toBe(feed.folds.get(b!.id));
    expect(feed.foldOf.has(other.id)).toBe(false);

    const two = [token(1), token(2)];
    const plain = feedOf(two);
    expect(plain.rows).toBe(two);
    expect(plain.folds.size).toBe(0);
  });

  it('alike means the same title in the same group: another day, or another title, is another row', () => {
    const list = [token(1), token(2), token(30), token(31), n('API token copied', 1, { severity: 'WARNING' })];
    const feed = feedOf(list);
    expect(feed.rows).toBe(list);
    expect(feed.folds.size).toBe(0);
    const more = [...list, token(3), token(32)];
    const folded = feedOf(more);
    expect(folded.rows.map((x) => x.id)).toEqual([list[0]!.id, list[2]!.id, list[4]!.id]);
    expect([...folded.folds.values()].map((f) => f.key)).toEqual([foldKey('today', 'API token created', true), foldKey('week', 'API token created', true)]);
  });

  it('nothing that waits for the person folds, and neither does a kind that says something new each time', () => {
    const list = [failed(1), failed(2), failed(3), failed(4), n('Support reply', 1, { type: 'STATUS_UPDATE' }), n('Support reply', 2, { type: 'STATUS_UPDATE' }), n('Support reply', 3, { type: 'STATUS_UPDATE' })];
    const feed = feedOf(list);
    expect(feed.rows).toBe(list);
    expect(feed.folds.size).toBe(0);
  });

  it('a fold opened by its key shows every notice again, each on its own row', () => {
    const list = [token(1), token(2), token(3)];
    const feed = feedOf(list, new Set([foldKey('today', 'API token created', true)]));
    expect(feed.rows).toBe(list);
    expect(feed.folds.size).toBe(0);
    expect(feed.foldOf.size).toBe(0);
  });

  it("asked for every notice (a search is on), nothing folds: each keeps its own row and its own words", () => {
    const rows = [token(1), token(2), token(3), token(4)];
    const feed = feedOf(rows, 'all');
    expect(feed.rows).toEqual(rows);
    expect(feed.folds.size).toBe(0);
    expect(feed.foldOf.size).toBe(0);
    // The same four fold into one row when nothing asks for each.
    expect(feedOf(rows).rows).toHaveLength(1);
  });

  it('the open notice keeps its own row: a fold that would hide it is shown whole, the fold it stands for stays', () => {
    const list = [token(1), token(2), token(3)];
    const hiddenOpen = feedOf(list, new Set(), new Set([list[2]!.id]));
    expect(hiddenOpen.rows).toBe(list);
    expect(hiddenOpen.folds.size).toBe(0);
    const leadOpen = feedOf(list, new Set(), new Set([list[0]!.id]));
    expect(leadOpen.rows.map((x) => x.id)).toEqual([list[0]!.id]);
    expect(leadOpen.folds.get(list[0]!.id)?.members).toHaveLength(3);
  });

  it('a fold keeps the list order: its row stands where its newest notice stood', () => {
    const first = n('Added to project', 0.5);
    const list = [first, token(3), n('Support reply', 2, { type: 'STATUS_UPDATE' }), token(1), token(2)];
    const feed = feedOf(list);
    expect(feed.rows.map((x) => x.title)).toEqual(['Added to project', 'Support reply', 'API token created']);
    expect(feed.rows[2]!.id).toBe(list[3]!.id);
  });

  it('an unread notice never stands behind a read one: read ones and unread ones fold apart', () => {
    // The newest is read, two older ones are not: three rows, so both unread ones are in sight with their own words.
    const few = [token(1, { read: true }), token(2), token(3)];
    expect(feedOf(few).rows).toBe(few);
    const many = [token(1, { read: true }), token(2), token(3), token(4), token(5, { read: true }), token(6, { read: true })];
    const feed = feedOf(many);
    expect(feed.rows.map((x) => x.id)).toEqual([many[0]!.id, many[1]!.id]);
    for (const fold of feed.folds.values()) expect(new Set(fold.members.map((m) => m.read)).size).toBe(1);
  });

  it('one read during the visit stays with its fold, so no row moves under the reader', () => {
    const list = [token(1, { read: true }), token(2), token(3)];
    const here = buildFeed(list, NOW, waits, () => true);
    expect(here.rows.map((x) => x.id)).toEqual([list[0]!.id]);
    expect(here.folds.get(list[0]!.id)?.members).toHaveLength(3);
  });

  it('read ones that needed the person never fold while they stand under Needs you', () => {
    const stood = [failed(1, { read: true }), failed(2), failed(3)];
    expect(buildFeed(stood, NOW, () => true, () => true).rows).toBe(stood);
  });
});
