// The Last 7 days group counts calendar days in the reader's zone, so a week that crosses a clock change keeps the
// whole boundary day. A fixed 24 h step would put 00:30 of that day in Older after fall-back.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayGroup } from './chats.logic';

const TZ = process.env.TZ;
beforeAll(() => { process.env.TZ = 'America/New_York'; });
afterAll(() => {
  if (TZ === undefined) delete process.env.TZ;
  else process.env.TZ = TZ;
});

// Local wall time in the zone set above.
const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

describe('dayGroup across daylight saving changes', () => {
  it('after the fall-back (1 Nov 2026), 00:30 on the sixth day back is still Last 7 days', () => {
    const now = at(2026, 11, 7, 12);
    // The zone is in effect: EST on the 7th, EDT on the 1st.
    expect([new Date(now).getTimezoneOffset(), new Date(at(2026, 11, 1, 0, 30)).getTimezoneOffset()]).toEqual([300, 240]);
    expect(dayGroup(at(2026, 11, 1, 0, 30), now)).toBe('week');
    expect(dayGroup(at(2026, 10, 31, 23, 59), now)).toBe('older');
  });
  it('after the spring change (8 Mar 2026), the boundary day starts at its midnight', () => {
    const now = at(2026, 3, 14, 12);
    expect(dayGroup(at(2026, 3, 8, 0, 0), now)).toBe('week');
    expect(dayGroup(at(2026, 3, 7, 23, 30), now)).toBe('older');
  });
  it('yesterday is the whole previous calendar day', () => {
    const now = at(2026, 11, 2, 0, 30);
    expect(dayGroup(at(2026, 11, 1, 0, 0), now)).toBe('yesterday');
    expect(dayGroup(at(2026, 10, 31, 23, 59), now)).toBe('week');
  });
});
