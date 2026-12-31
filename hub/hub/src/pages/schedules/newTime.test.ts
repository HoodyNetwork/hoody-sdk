// Vitest: the time rules of the New schedule window. A time is typed on the person's own clock and saved on the clock its program
// keeps; the first run shown is computed from the rule that is saved, so the window can never say more than it does.
import { describe, expect, it } from 'vitest';
import { WHEN0, clockChange, firstRun, offsetOf, ruleOf, ruleProblem, whenOf, fieldsOf, FIELDS0, type When } from './newTime';

const H = 3600;
const NOW = Date.UTC(2026, 9, 23, 9, 0); // Friday 23 October 2026, 09:00 UTC
const w = (p: Partial<When>): When => ({ ...WHEN0, ...p });

describe('ruleOf: the rule on the program\'s own clock', () => {
  it('a command on the same clock is written as typed', () => {
    expect(ruleOf('cron', w({ k: 'daily', h: 8 }), 0)).toBe('0 8 * * *');
    expect(ruleOf('cron', w({ k: 'weekdays', h: 8, m: 30 }), 0)).toBe('30 8 * * 1-5');
    expect(ruleOf('cron', w({ k: 'weekly', h: 9, days: [1, 4] }), 0)).toBe('0 9 * * 1,4');
    expect(ruleOf('cron', w({ k: 'every', every: 15 }), 0)).toBe('*/15 * * * *');
    expect(ruleOf('cron', w({ k: 'hourly', m: 5 }), 0)).toBe('5 * * * *');
    expect(ruleOf('cron', w({ k: 'reboot' }), 0)).toBe('@reboot');
  });
  it('another clock moves the hour, and the day when it has to', () => {
    // 02:00 in Singapore is 18:00 the day before on a UTC computer.
    expect(ruleOf('cron', w({ k: 'daily', h: 2 }), -8 * H)).toBe('0 18 * * *');
    expect(ruleOf('cron', w({ k: 'weekly', h: 2, days: [1] }), -8 * H)).toBe('0 18 * * 0');
    expect(ruleOf('cron', w({ k: 'weekdays', h: 2 }), -8 * H)).toBe('0 18 * * 0,1,2,3,4');
    // India: half an hour moves the minute too.
    expect(ruleOf('cron', w({ k: 'hourly', m: 0 }), -5.5 * H)).toBe('30 * * * *');
  });
  it('a minute outside the hour has no rule, on no clock', () => {
    for (const m of [75, 60, -1, 2.5, Number.NaN]) for (const shift of [0, -5.5 * H]) expect(ruleOf('cron', w({ k: 'hourly', m }), shift)).toBeNull();
  });
  it('a day of the month that is another day there has no rule', () => {
    expect(ruleOf('cron', w({ k: 'monthly', dom: 1, h: 2 }), -8 * H)).toBeNull();
    expect(ruleOf('cron', w({ k: 'monthly', dom: 1, h: 12 }), -8 * H)).toBe('0 4 1 * *');
  });
  it('a web address has a field for seconds first, and its days by name', () => {
    expect(ruleOf('curl', w({ k: 'every', every: 5 }), 0)).toBe('0 */5 * * * *');
    expect(ruleOf('curl', w({ k: 'weekly', h: 2, days: [1] }), -8 * H)).toBe('0 0 18 * * SUN');
    expect(ruleOf('curl', w({ k: 'reboot' }), 0)).toBeNull();
  });
  it('once names its day; a web address names the year too, so it never comes back', () => {
    const once = Date.UTC(2026, 11, 31, 22, 30);
    expect(ruleOf('cron', w({ k: 'once', once }), 0)).toBe('30 22 31 12 *');
    expect(ruleOf('curl', w({ k: 'once', once }), 0)).toBe('0 30 22 31 12 * 2026');
    expect(ruleOf('cron', w({ k: 'once', once: null }), 0)).toBeNull();
  });
});

describe('firstRun', () => {
  it('is the moment the saved rule comes next', () => {
    // 08:00 in Singapore, on a computer in UTC: midnight UTC.
    expect(firstRun('cron', w({ k: 'daily', h: 8 }), NOW, { program: 0, mine: 8 * H })).toEqual({ at: Date.UTC(2026, 9, 24, 0, 0), k: 'at' });
    expect(firstRun('curl', w({ k: 'every', every: 5 }), NOW, { program: 0, mine: 8 * H })).toEqual({ at: Date.UTC(2026, 9, 23, 9, 5), k: 'at' });
  });
  it('a moment gone by never comes, and says so', () => {
    expect(firstRun('cron', w({ k: 'once', once: NOW - 1 }), NOW, { program: 0, mine: 0 })).toEqual({ at: null, k: 'past' });
    expect(firstRun('cron', w({ k: 'custom', custom: '0 0 31 2 *' }), NOW, { program: 0, mine: 0 })).toEqual({ at: null, k: 'never' });
  });
  it('a day of the month that is another day there is said as that', () => {
    expect(firstRun('cron', w({ k: 'monthly', dom: 1, h: 2 }), NOW, { program: 0, mine: 8 * H })).toEqual({ at: null, k: 'day' });
  });
  it('a clock that is not known is asked, never guessed', () => {
    expect(firstRun('cron', w({ k: 'daily', h: 8 }), NOW, { program: null, mine: 8 * H })).toEqual({ at: null, k: 'ask', rule: '0 8 * * *' });
    // Names of days: only the computer reads them.
    expect(firstRun('cron', w({ k: 'custom', custom: '0 8 * * mon' }), NOW, { program: 0, mine: 0 })).toEqual({ at: null, k: 'ask', rule: '0 8 * * mon' });
    // A web address's own rule is checked when it is saved: nothing here can ask for it.
    expect(firstRun('curl', w({ k: 'custom', custom: '0 0 9 * * MON-FRI' }), NOW, { program: 0, mine: 0 })).toEqual({ at: null, k: 'later' });
  });
  it('no time, no run', () => {
    expect(firstRun('cron', null, NOW, { program: 0, mine: 0 })).toEqual({ at: null, k: 'none' });
    expect(firstRun('cron', w({ k: 'reboot' }), NOW, { program: 0, mine: 0 })).toEqual({ at: null, k: 'start' });
  });
});

describe('ruleProblem: a typed rule that can never be right, told while it is typed', () => {
  it('five fields for a command, a field out of range by its name', () => {
    expect(ruleProblem('cron', '0 8 * * *')).toBeNull();
    expect(ruleProblem('cron', '0 24 * * *')).toEqual({ k: 'range', field: 'hour', min: 0, max: 23 });
    expect(ruleProblem('cron', '0 8 * * * *')).toEqual({ k: 'shape' });
    expect(ruleProblem('cron', '0 8 *')).toEqual({ k: 'short' });
    expect(ruleProblem('cron', '')).toEqual({ k: 'short' });
    expect(ruleProblem('cron', '@daily')).toBeNull();
  });
  it('six or seven fields for a web address', () => {
    expect(ruleProblem('curl', '0 0 9 * * MON-FRI')).toBeNull();
    expect(ruleProblem('curl', '0 0 9 * * MON-FRI 2027')).toBeNull();
    expect(ruleProblem('curl', '0 9 * * *')).toEqual({ k: 'short' });
    expect(ruleProblem('curl', '0 0 9 * * * 2027 1')).toEqual({ k: 'shape' });
  });
});

describe('the fields a person fills in', () => {
  it('say no time until they are complete', () => {
    expect(whenOf(FIELDS0)).toBeNull();
    expect(whenOf({ ...FIELDS0, c: 'daily', time: '08:0' })).toBeNull();
    expect(whenOf({ ...FIELDS0, c: 'daily', time: '08:00' })).toMatchObject({ k: 'daily', h: 8, m: 0 });
    expect(whenOf({ ...FIELDS0, c: 'weekly', time: '08:00', days: [] })).toBeNull();
    expect(whenOf({ ...FIELDS0, c: 'm30' })).toMatchObject({ k: 'every', every: 30 });
  });
  it('a time goes into the fields and comes back the same', () => {
    for (const x of [w({ k: 'daily', h: 8 }), w({ k: 'every', every: 10 }), w({ k: 'weekly', h: 9, days: [1, 3] }), w({ k: 'monthly', h: 7, m: 5, dom: 12 }), w({ k: 'hourly', m: 3 })]) {
      expect(whenOf(fieldsOf(x))).toMatchObject({ k: x.k, ...(x.k === 'every' ? { every: x.every } : {}), ...(x.k === 'weekly' ? { days: x.days } : {}) });
    }
  });
});

describe('clocks', () => {
  it('reads a zone\'s distance from UTC', () => {
    expect(offsetOf('Asia/Singapore', NOW)).toBe(8 * H);
    expect(offsetOf('Asia/Kolkata', NOW)).toBe(5.5 * H);
  });
  it('finds the day the clocks change, and none where they never do', () => {
    const c = clockChange('Europe/Berlin', NOW);
    expect(c?.by).toBe(-H);
    expect(c && new Date(c.at).getUTCDate()).toBe(25);
    expect(clockChange('Asia/Singapore', NOW)).toBeNull();
  });
});
