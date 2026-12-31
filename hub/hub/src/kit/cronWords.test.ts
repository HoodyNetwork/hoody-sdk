import { describe, expect, it } from 'vitest';
import { cronTimes, nextRuns } from './cron';
import { cronText } from './cronWords';

const H24 = Array.from({ length: 24 }, (_, h) => h).join(',');

describe('a schedule in words', () => {
  // [expression, minutes the reader is ahead of UTC, words]
  const cases: [string, number, string | null][] = [
    [`55 ${H24} * * *`, 0, 'Every hour at :55'],
    [`55 ${H24} * * *`, 480, 'Every hour at :55'],
    ['55 0-23 * * *', -300, 'Every hour at :55'],
    // Time zones of half and quarter hours.
    ['55 * * * *', 330, 'Every hour at :25'],
    ['55 * * * *', 345, 'Every hour at :40'],
    ['0 9 * * *', 330, 'Every day at 14:30'],
    ['0 1 * * *', -570, 'Every day at 15:30'],
    ['* * * * *', 330, 'Every minute'],
    ['*/15 * * * *', 0, 'Every 15 minutes'],
    ['0,15,30,45 * * * *', 0, 'Every 15 minutes'],
    ['5-59/10 * * * *', 0, 'Every 10 minutes'],
    ['0,30 * * * *', 480, 'Every 30 minutes'],
    ['0,10 * * * *', 0, 'Every hour at minutes 00 and 10'],
    ['*/7 * * * *', 0, 'Every hour at minutes 00, 07 and 7 more'],
    ['55 */6 * * *', 0, 'Every 6 hours from 00:55'],
    ['0 */2 * * *', 60, 'Every 2 hours from 01:00'],
    // Steps that do not fill the day have no rhythm to the end of it.
    ['0 */5 * * *', 0, 'Every day at 00:00, 05:00 and 3 more'],
    ['0 9-17 * * *', 0, 'Every hour, 09:00 to 17:00'],
    // Across midnight.
    ['0 9-17 * * *', 480, 'Every hour, 17:00 to 01:00'],
    ['0 22-23,0-4 * * *', 0, 'Every hour, 22:00 to 04:00'],
    // Kept to some days it is no night: Monday has 00:00 to 04:00, Saturday has nothing.
    ['0 22-23,0-4 * * 1-5', 0, 'Weekdays at 00:00, 01:00 and 5 more'],
    ['0 22-23,0-4 1 * *', 0, 'Monthly on day 1 at 00:00, 01:00 and 5 more'],
    ['0 22-23,0-4 * 1 *', 0, 'Every day at 00:00, 01:00 and 5 more (January)'],
    ['0 22 * * *', 180, 'Every day at 01:00'],
    ['*/15 9-17 * * 1-5', 0, 'Every 15 minutes, 09:00 to 17:45 (Monday – Friday)'],
    ['0 9 * * 1-5', 0, 'Weekdays at 09:00'],
    ['0 9 * * MON-FRI', 60, 'Weekdays at 10:00'],
    ['0 22 * * 1-5', 480, 'Every Tuesday – Saturday at 06:00'],
    ['0 2 * * 1', -180, 'Every Sunday at 23:00'],
    ['0 10 * * 1,3', 0, 'Every Monday, Wednesday at 10:00'],
    // Only some of its runs change the day: said on its own clock.
    ['0 10,20 * * 1', 480, 'Every Monday at 10:00 and 20:00 UTC'],
    ['0 * * * 1-5', 480, 'Every hour at :00 (Monday – Friday, UTC)'],
    ['0 3 1 * *', 480, 'Monthly on day 1 at 11:00'],
    ['0 20 1 * *', 480, 'Monthly on day 1 at 20:00 UTC'],
    ['0 8 1,15 * *', 0, 'Monthly on day 1 and 15 at 08:00'],
    ['0 0 1 1,7 *', 0, 'Monthly on day 1 at 00:00 (January and July)'],
    ['0 1,2,5,9,14,20,23 * * *', 0, 'Every day at 01:00, 02:00 and 5 more'],
    ['0 8,20 * * *', 0, 'Every day at 08:00 and 20:00'],
    // The web program: a seconds field, and weekdays by name only (it counts them from another day).
    ['0 0 9 * * MON-FRI', 480, 'Weekdays at 17:00'],
    ['0 0 9 * * 2', 0, null],
    ['30 0 9 * * *', 0, null],
    ['@daily', 120, 'Every day at 02:00'],
    ['@hourly', 0, 'Every hour at :00'],
    ['@reboot', 480, 'When the computer starts'],
    // A date together with a weekday, a field out of range, no expression.
    ['0 8 1 * 1', 0, null],
    ['0 24 * * *', 0, null],
    ['', 0, null],
  ];
  it.each(cases)('%s, %i minutes ahead', (expr, ahead, words) => {
    expect(cronText(expr, { ahead, own: ahead ? 'UTC' : '' })).toBe(words);
  });

  it('the moved times are the times it really runs at on that clock', () => {
    const now = Date.UTC(2026, 11, 30, 10);
    for (const [expr, ahead] of cases) {
      const moved = cronTimes(expr, ahead), runs = nextRuns(expr, now, 0, 60);
      if (!moved || !runs.ok) continue;
      for (const at of runs.runs) {
        const d = new Date(at + ahead * 60000);
        expect(moved.times, expr).toContain(d.getUTCHours() * 60 + d.getUTCMinutes());
        if (moved.weekdays) expect(moved.weekdays, expr).toContain(d.getUTCDay());
        if (moved.dates) expect(moved.dates, expr).toContain(d.getUTCDate());
      }
    }
  });
});
