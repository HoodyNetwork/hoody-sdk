// The one timer that reads a plan being set up again (joinSettingUpPoll): however many parts of the page join, one
// read is sent per tick, and none while the last has not answered, so a slow answer is waited for and still lands.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTING_UP_MS, joinSettingUpPoll } from './data';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('the shared poll of a plan being set up', () => {
  it('five parts of the page: one read a tick, not five', async () => {
    const reads = Array.from({ length: 5 }, () => vi.fn(() => Promise.resolve()));
    const leave = reads.map((r) => joinSettingUpPoll(r));
    await vi.advanceTimersByTimeAsync(SETTING_UP_MS * 3);
    expect(reads.reduce((n, r) => n + r.mock.calls.length, 0)).toBe(3);
    leave.forEach((l) => l());
    await vi.advanceTimersByTimeAsync(SETTING_UP_MS * 3);
    expect(reads.reduce((n, r) => n + r.mock.calls.length, 0)).toBe(3);
  });

  it('an answer slower than the tick is waited for: no second read is sent over it', async () => {
    let answer: () => void = () => {};
    const read = vi.fn(() => new Promise<void>((done) => { answer = done; }));
    const leave = [joinSettingUpPoll(read), joinSettingUpPoll(() => read())];
    await vi.advanceTimersByTimeAsync(SETTING_UP_MS * 4);
    expect(read).toHaveBeenCalledTimes(1);
    answer();
    await vi.advanceTimersByTimeAsync(SETTING_UP_MS);
    expect(read).toHaveBeenCalledTimes(2);
    leave.forEach((l) => l());
  });

  it('a part that leaves hands the read to the ones still there; a failed read does not stop the timer', async () => {
    const gone = vi.fn(() => Promise.resolve());
    const stays = vi.fn(() => Promise.reject(new Error('down')));
    const leaveGone = joinSettingUpPoll(gone);
    const leaveStays = joinSettingUpPoll(stays);
    await vi.advanceTimersByTimeAsync(SETTING_UP_MS);
    expect(gone).toHaveBeenCalledTimes(1);
    leaveGone();
    await vi.advanceTimersByTimeAsync(SETTING_UP_MS * 2);
    expect(gone).toHaveBeenCalledTimes(1);
    expect(stays).toHaveBeenCalledTimes(2);
    leaveStays();
  });
});
