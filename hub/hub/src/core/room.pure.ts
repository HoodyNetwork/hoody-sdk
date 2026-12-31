// How much room a server's disk and memory have left, as one of three levels. Every page that warns reads it here.
//
// Contract, in plain words:
//   - Disk is low when less than a tenth is free AND that is less than 20 GB: a tenth of a large disk is still a lot of room.
//   - Disk is full when less than 1 GB is free (on a disk under 50 GB: less than 2 %). The next larger write may fail.
//   - A level ends a little later than it began, so a disk at the limit does not switch back and forth.
//   - Memory in use is no fault. It is low only when at most a tenth was free in three readings in a row, over 20 minutes or more.
//     The figure must leave out the file cache, which is given back when programs need it.
//   - A size or a use that is not known gives null, never "ok".
export type RoomLevel = 'ok' | 'low' | 'full';

const GB = 1024 ** 3;
const LOW = { part: 0.1, free: 20 * GB };
const LOW_ENDS = { part: 0.12, free: 24 * GB };
const FULL = { part: 0.02, free: GB };

const known = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** `before`: the level shown until now, for the later end. */
export function diskLevel(used: number | null | undefined, total: number | null | undefined, before?: RoomLevel | null): RoomLevel | null {
  if (!known(used) || !known(total) || total === 0) return null;
  const free = Math.max(0, total - used);
  const fullAt = Math.min(FULL.free, total * FULL.part);
  if (free < (before === 'full' ? fullAt * 2 : fullAt)) return 'full';
  const line = before === 'low' || before === 'full' ? LOW_ENDS : LOW;
  return free < Math.min(line.free, total * line.part) ? 'low' : 'ok';
}

export interface MemoryReading { readonly at: number; readonly used: number; readonly total: number }
export const MEMORY_READINGS = 3;
export const MEMORY_SPAN_MS = 20 * 60_000;

/** The newest reading last. */
export function memoryLevel(readings: readonly MemoryReading[]): 'ok' | 'low' | null {
  const last = readings.slice(-MEMORY_READINGS);
  if (!last.length || !last.every((r) => known(r.used) && known(r.total) && r.total > 0)) return null;
  const high = last.every((r) => r.total - r.used <= r.total * 0.1);
  return high && last.length === MEMORY_READINGS && last[last.length - 1]!.at - last[0]!.at >= MEMORY_SPAN_MS ? 'low' : 'ok';
}
