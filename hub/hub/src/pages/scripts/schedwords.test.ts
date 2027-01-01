// Vitest: a schedule in words, on the shared preset model (kit/cron.ts via @kit/pure). The three old
// presets read as they always did; the other preset shapes have words too; any other expression has those of the Schedules page
// (kit/cronWords.ts). What neither can say is null, shown as written.
import { makeT } from '@kit';
import { describe, expect, it } from 'vitest';
import { cronOf, saysHour, schedChange, schedText } from './parts/schedWords';
import strings from './strings.en.json';

const t = makeT(strings);

describe('schedText', () => {
  it('keeps the words the list always used for the three old presets', () => {
    expect(schedText(t, '0 * * * *')).toBe(strings['sched.hourly']);
    expect(schedText(t, '0 8 * * *')).toBe(strings['sched.daily']);
    expect(schedText(t, '0 8 * * 1')).toBe(strings['sched.weekly']);
    expect(schedText(t, '  0   8 * *  1 ')).toBe('Every Monday at 8:00');
  });

  it('names every preset shape of the Schedules editor', () => {
    expect(schedText(t, '*/15 * * * *')).toBe('Every 15 minutes');
    expect(schedText(t, '30 * * * *')).toBe('Every hour at 30 minutes past');
    expect(schedText(t, '5 9 * * 1-5')).toBe('Weekdays at 9:05');
    expect(schedText(t, '0 18 * * 1,3,5')).toBe('Every Monday, Wednesday, Friday at 18:00');
    expect(schedText(t, '0 6 15 * *')).toBe('On day 15 of each month at 6:00');
  });

  it('says any other expression as the Schedules page does, on its own clock (UTC)', () => {
    expect(schedText(t, '* * * * *')).toBe('Every minute');
    expect(schedText(t, '0 9 * 1 *')).toMatch(/09:00 UTC.*January/);
  });

  it('leaves what neither can say, and no schedule, unnamed', () => {
    expect(schedText(t, 'whenever')).toBeNull();
    expect(schedText(t, '')).toBeNull();
    expect(schedText(t, undefined)).toBeNull();
    expect(cronOf(' 0  8 * * * ')).toBe('0 8 * * *');
  });

  it('says a change in words, and as written where both would read the same', () => {
    expect(schedChange(t, { before: '0 * * * *', after: '0 8 * * *' })).toEqual({ before: strings['sched.hourly'], after: strings['sched.daily'] });
    expect(schedChange(t, { before: null, after: '0 8 * * *' })).toEqual({ before: null, after: strings['sched.daily'] });
    const long = { before: '0 8,10,13,17 * * *', after: '0 8,10,14,18 * * *' };
    expect(schedText(t, long.before)).toBe(schedText(t, long.after));
    expect(schedChange(t, long)).toEqual(long);
  });

  it('knows which words already say the hour, so the next run is not told twice', () => {
    for (const c of ['0 8 * * *', '5 9 * * 1-5', '0 8 * * 1', '0 6 15 * *']) expect(saysHour(c), c).toBe(true);
    for (const c of ['*/15 * * * *', '30 * * * *', '*/7 * * * *', '']) expect(saysHour(c), c).toBe(false);
  });
});
