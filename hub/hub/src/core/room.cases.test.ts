// Old readings and unknown computers: the four rules at the top of room.ts, one row for each case. A server of 75 GB, "low" under
// 7.5 GB free; computer 1 is the listed one, 2 its neighbour.
import { describe, expect, it } from 'vitest';
import { serverRooms, type RoomRow, type ServerRoom } from './room';
import type { RoomLevel } from './room.pure';

const GB = 1024 ** 3, H = 60 * 60_000, DAY = 24 * H, NOW = Date.UTC(2027, 0, 5);
const id = (c: string) => c.repeat(24), S = id('c');
const row = (c: string, status = 'running'): RoomRow => ({ id: id(c), project_id: id('a'), server_id: S, status });

interface Case {
  rule: 1 | 2 | 3 | 4;
  name: string;
  /** Computers in the list; default: 1 runs. */
  rows?: RoomRow[];
  /** Used GB, the age of the reading, and the disk's size where it is not 75. */
  own?: Record<string, readonly [number, number, number?]>;
  /** For how long one is off; default: since its reading. */
  off?: Record<string, number>;
  /** The server's own figure: used, total, age. */
  host?: readonly [number, number, number];
  /** Seen on this server, whoever listed them. */
  on?: string[];
  before?: RoomLevel;
  /** The level the server's own figure gave; default: the one before. */
  by?: RoomLevel;
  whole?: boolean;
  /** Null: nothing is shown for this server. */
  is: Partial<Record<'level' | 'told', RoomLevel>> & { sure?: boolean; good?: boolean; last?: boolean; old?: number; usedGb?: number; toldFreeGb?: number } | null;
}

const CASES: Case[] = [
  // 1. A notice rests on fresh readings alone.
  { rule: 1, name: 'a neighbour of another realm, read 3 hours ago: shown, not told', own: { 1: [38, 0], 2: [35, 3 * H] }, on: ['1', '2'], is: { level: 'low', told: 'ok', sure: false, old: 3 * H } },
  { rule: 1, name: 'the same neighbour read just now: told', own: { 1: [38, 0], 2: [35, 0] }, on: ['1', '2'], is: { level: 'low', told: 'low', sure: true, toldFreeGb: 2 } },
  { rule: 1, name: 'one deleted elsewhere two days ago tells nothing', own: { 1: [38, 0], 2: [35, 2 * DAY] }, on: ['1', '2'], is: { told: 'ok' } },
  { rule: 1, name: 'a listed neighbour that runs, read 2 hours ago: not told', rows: [row('1'), row('2')], own: { 1: [40, 0], 2: [30, 2 * H] }, is: { level: 'low', told: 'ok', sure: false } },
  { rule: 1, name: 'a listed neighbour that is off keeps its files: told', rows: [row('1'), row('2', 'stopped')], own: { 1: [40, 0], 2: [30, 5 * DAY] }, is: { level: 'low', told: 'low', sure: true } },
  { rule: 1, name: 'one that went on running after its reading and is off now: read anew first', rows: [row('1'), row('2', 'stopped')], own: { 1: [40, 0], 2: [30, 5 * DAY] }, off: { 2: 0 }, is: { level: 'low', told: 'ok', sure: false } },
  { rule: 1, name: 'full by what was read just now is told as full', own: { 1: [74.8, 0], 2: [1, 2 * DAY] }, on: ['1', '2'], is: { level: 'full', told: 'full' } },
  { rule: 1, name: 'what is told gives the room by the fresh readings', own: { 1: [69, 0], 2: [5, 3 * H] }, on: ['1', '2'], is: { told: 'low', toldFreeGb: 6 } },
  // 2. The page counts older readings, says so, and calls nothing full by them.
  { rule: 2, name: 'an old reading brings "almost full" at most', own: { 1: [40, 0], 2: [34.8, 2 * DAY] }, on: ['1', '2'], is: { level: 'low', told: 'ok', usedGb: 75, sure: false, old: 2 * DAY } },
  { rule: 2, name: 'together more than the disk holds: the old one is wrong, only the fresh one counts', own: { 1: [40, 0], 2: [60, 2 * DAY] }, on: ['1', '2'], is: { level: 'ok', told: 'ok', usedGb: 40, sure: false, old: undefined } },
  { rule: 2, name: 'space was made on a full disk: an old reading does not keep it full', own: { 1: [54, 0], 2: [20.8, 2 * DAY] }, on: ['1', '2'], before: 'full', is: { level: 'low', told: 'ok' } },
  { rule: 2, name: 'a neighbour never read: at least', own: { 1: [35, 0] }, on: ['1', '2'], is: { level: 'ok', sure: false } },
  { rule: 2, name: 'a list that is not whole: at least', own: { 1: [35, 0] }, whole: false, is: { level: 'ok', sure: false, good: true } },
  { rule: 2, name: 'a reading older than eight days is dropped', own: { 1: [35, 0], 2: [35, 9 * DAY] }, on: ['1', '2'], is: { level: 'ok', usedGb: 35, sure: false } },
  { rule: 2, name: 'old readings alone, with no warning before: nothing is known', own: { 1: [70, 2 * H] }, is: null },
  // 3. Who is not listed here is not gone (the lists themselves: room.test.ts).
  { rule: 3, name: 'a neighbour this realm does not list still counts', own: { 1: [35, 0], 2: [35, 0] }, on: ['1', '2'], is: { usedGb: 70, level: 'low' } },
  { rule: 3, name: 'one that is known to be gone does not', own: { 1: [35, 0], 2: [35, 0] }, on: ['1'], is: { usedGb: 35, level: 'ok', sure: true } },
  // 4. A warning ends by a good reading only.
  { rule: 4, name: 'a shared server that can no longer be read keeps its warning, with its age', own: { 1: [74.8, 5 * H] }, before: 'full', is: { level: 'full', told: 'ok', good: false, old: 5 * H } },
  { rule: 4, name: 'a whole machine that can no longer be read keeps its warning, with its age', host: [950, 957, 5 * H], before: 'low', is: { level: 'low', told: 'ok', usedGb: 950, good: false, old: 5 * H } },
  { rule: 4, name: 'a whole machine without a warning says nothing by an old figure', host: [950, 957, 5 * H], is: null },
  { rule: 4, name: 'of two old figures the newer one counts', own: { 1: [40, 3 * DAY] }, host: [70, 75, 2 * H], before: 'low', is: { level: 'low', usedGb: 70, good: false } },
  { rule: 4, name: 'the same with the computer off', rows: [row('1', 'stopped')], own: { 1: [40, 3 * DAY] }, host: [70, 75, 2 * H], before: 'low', is: { level: 'low', usedGb: 70, good: false } },
  { rule: 4, name: 'half of the listed computers read: no good reading', rows: [row('1'), row('2')], own: { 1: [35, 0], 2: [35, 12 * H] }, before: 'low', is: { level: 'low', good: false } },
  { rule: 4, name: 'half of them read on a full disk: it stays full', rows: [row('1'), row('2')], own: { 1: [40, 0], 2: [34.8, 2 * H] }, before: 'full', is: { level: 'full', told: 'ok', good: false } },
  { rule: 4, name: 'half of them read, together more than the disk holds: the warning stays', rows: [row('1'), row('2')], own: { 1: [38, 0], 2: [39, 2 * H] }, before: 'low', is: { level: 'low', told: 'ok', good: false } },
  { rule: 4, name: "a warning by the server's own figure, snapshots too: the sum of its computers does not end it", own: { 1: [20, 0, 40] }, host: [37, 40, 10 * H], before: 'low', is: { level: 'low', told: 'ok', usedGb: 37, good: false, last: true } },
  { rule: 4, name: 'its computers hold more by now than its old figure said: their sum is shown, fresh', own: { 1: [72, 0] }, host: [70, 75, 5 * H], before: 'low', is: { level: 'low', told: 'low', usedGb: 72, last: false, sure: true, old: undefined, good: false } },
  { rule: 4, name: 'an old figure of the server that never warned holds nothing up', own: { 1: [40, 0] }, host: [67, 75, 5 * H], before: 'low', by: 'ok', is: { level: 'ok', usedGb: 40, good: true } },
  { rule: 4, name: 'one that warned and has fallen a little since, not enough to end it: it still holds the warning up', own: { 1: [40, 0] }, host: [67, 75, 5 * H], before: 'low', by: 'low', is: { level: 'low', told: 'ok', usedGb: 67, last: true, good: false } },
  { rule: 4, name: 'the same on a whole machine, whose computers have no size', own: { 1: [40, 0, 0] }, host: [935, 957, 5 * H], before: 'low', by: 'low', is: { level: 'low', usedGb: 935, last: true } },
  { rule: 4, name: 'a sum that can not be does not stand before its own figure', own: { 1: [50, 0], 2: [35, 2 * DAY] }, on: ['1', '2'], host: [70, 75, 2 * H], before: 'low', is: { level: 'low', usedGb: 70, last: true, old: 2 * H } },
  { rule: 4, name: 'the disk was made larger: that is a good reading', own: { 1: [60, 0, 150], 2: [30, 2 * DAY] }, on: ['1', '2'], host: [70, 75, DAY], before: 'low', is: { level: 'ok', usedGb: 90, good: true } },
  { rule: 4, name: 'a listed computer that never gave a reading does not hold a warning up', rows: [row('1'), row('2', 'failed')], own: { 1: [20, 0] }, before: 'low', is: { level: 'ok', good: true, sure: false } },
  { rule: 4, name: 'all listed ones read, with room: a good reading, also beside an old one from another realm', own: { 1: [10, 0], 2: [35, 3 * H] }, on: ['1', '2'], before: 'low', is: { level: 'ok', good: true, sure: false } },
  { rule: 4, name: "the server's own fresh figure is a good reading whatever its computers say", own: { 1: [70, 5 * H] }, host: [30, 75, 0], before: 'low', is: { level: 'ok', good: true, sure: true, usedGb: 30 } },
];

const brief = (r: ServerRoom) => ({ level: r.level, told: r.told, sure: r.sure, good: r.good, last: r.last, old: r.old === undefined ? undefined : NOW - r.old, usedGb: Math.round(r.used / GB), toldFreeGb: Math.round(r.toldFree / GB) });

describe('old readings and unknown computers', () => {
  it.each(CASES)('rule $rule: $name', (c) => {
    const [room] = serverRooms(c.rows ?? [row('1')], {
      own: Object.fromEntries(Object.entries(c.own ?? {}).map(([k, [gb, age, total = 75]]) => [id(k), [NOW - age, gb * GB, total * GB] as const])),
      off: Object.fromEntries(Object.entries(c.own ?? {}).map(([k, [, age]]) => [id(k), NOW - (c.off?.[k] ?? age)])),
      exact: c.host ? { [S]: [NOW - c.host[2], c.host[0] * GB, c.host[1] * GB] } : {},
      level: c.before ? { [S]: c.before } : {},
      by: c.by ?? c.before ? { [S]: (c.by ?? c.before)! } : {},
      on: Object.fromEntries((c.on ?? []).map((k) => [id(k), S])),
    }, NOW, c.whole ?? true);
    if (!c.is) expect(room).toBeUndefined();
    else expect(room && brief(room)).toMatchObject(c.is);
  });
});
