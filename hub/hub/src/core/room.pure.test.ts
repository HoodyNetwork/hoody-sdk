import { describe, expect, it } from 'vitest';
import { diskLevel, memoryLevel } from './room.pure';

const GB = 1024 ** 3;
const disk = (free: number, total: number, before?: 'ok' | 'low' | 'full') => diskLevel((total - free) * GB, total * GB, before);

describe('room: disk', () => {
  it('75 GB: fine with 8 GB free, low with 7, full under 1', () => {
    expect([disk(34, 75), disk(8, 75), disk(7, 75), disk(1.1, 75), disk(0.9, 75), disk(0, 75)]).toEqual(['ok', 'ok', 'low', 'low', 'full', 'full']);
  });
  it('a large disk is not low while 20 GB are free', () => {
    expect([disk(150, 2000), disk(21, 2000), disk(19, 2000), disk(0.5, 2000)]).toEqual(['ok', 'ok', 'low', 'full']);
  });
  it('a small disk is not full with 1 GB free of 10', () => {
    expect([disk(1.1, 10), disk(0.9, 10), disk(0.1, 10)]).toEqual(['ok', 'low', 'full']);
  });
  it('a level ends later than it begins', () => {
    expect([disk(8, 75, 'ok'), disk(8, 75, 'low'), disk(9.1, 75, 'low')]).toEqual(['ok', 'low', 'ok']);
    expect([disk(1.5, 75, 'low'), disk(1.5, 75, 'full'), disk(2.1, 75, 'full')]).toEqual(['low', 'full', 'low']);
  });
  it('unknown is not fine: no size, a size of 0, no use', () => {
    expect([diskLevel(5, 0), diskLevel(5, null), diskLevel(undefined, 5), diskLevel(Number.NaN, 5)]).toEqual([null, null, null, null]);
  });
  it('more used than the size is full', () => {
    expect(diskLevel(80 * GB, 75 * GB)).toBe('full');
  });
});

describe('room: memory', () => {
  const at = (min: number, part: number) => ({ at: min * 60_000, used: part * 6 * GB, total: 6 * GB });
  it('one high reading, or three within minutes, say nothing', () => {
    expect(memoryLevel([at(0, 0.97)])).toBe('ok');
    expect(memoryLevel([at(0, 0.97), at(1, 0.97), at(2, 0.97)])).toBe('ok');
  });
  it('three high readings over 20 minutes are low, one lower between them is not', () => {
    expect(memoryLevel([at(0, 0.92), at(12, 0.95), at(24, 0.91)])).toBe('low');
    expect(memoryLevel([at(0, 0.92), at(12, 0.7), at(24, 0.91)])).toBe('ok');
  });
  it('nothing read is null', () => {
    expect(memoryLevel([])).toBeNull();
  });
});
