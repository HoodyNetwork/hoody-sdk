// Vitest: a rule's hour names the clock it is kept on when that is not the reader's own (someone in Singapore whose computer
// keeps UTC reads "Every day at 00:00 UTC" for what they typed as 08:00), and says nothing when both show the same hour.
import { describe, expect, it } from 'vitest';
import { model, type RawSchedules, type SchedRow } from './logic';
import { exprText, nextShort, ruleClock, ruleZone, scheduleText, type Zone, zoneName } from './parts/words';
import strings from './strings.en.json';

// The page's own spelling of keys: plural keys pick _one/_other; {{x}} placeholders are filled.
const t = ((k: string, o?: Record<string, unknown>) => {
  const n = o?.count as number | undefined;
  const raw = (strings as Record<string, string>)[n === undefined ? k : `${k}_${n === 1 ? 'one' : 'other'}`] ?? k;
  return raw.replace(/\{\{(\w+)\}\}/g, (_m, x: string) => String(o?.[x] ?? ''));
}) as never;

const NOW = Date.UTC(2026, 11, 27, 20, 0);
const H = 3600;
const row = (sched: SchedRow['sched'], at = Date.UTC(2026, 11, 28, 0, 0)): SchedRow => ({ sched, next: { at } }) as unknown as SchedRow;
const daily = (zone: 'system' | 'utc') => row({ expr: '0 0 * * *', zone, preset: { k: 'daily', h: 0, m: 0 } });
/** On the program's clock, as the terminal and an opened schedule say it, beside runs on that clock. */
const said = (r: SchedRow, zone: Zone) => scheduleText(t, r, { own: ruleZone(zone, r, NOW) });
/** On the reader's clock, as the list and the sentences say it. */
const mine = (r: SchedRow, zone: Zone, now = NOW) => scheduleText(t, r, ruleClock(zone, r, now));

describe('the clock a rule is kept on', () => {
  it('a computer on UTC and a reader in Singapore: the rule, the editor\'s words and the next run all name UTC', () => {
    const zone: Zone = { offset: 0, mine: 'Asia/Singapore' };
    expect(said(daily('system'), zone)).toBe('Every day at 00:00 UTC');
    expect(exprText(t, 'cron', '0 0 * * 1-5', zoneName(zone, 'system', NOW))).toBe('Weekdays at 00:00 UTC');
    expect(nextShort(t, daily('system'), NOW, zone)?.clock).toBe('00:00 UTC');
    // An hour of a rhythm is named too; a rule without an hour is not.
    expect(said(row({ expr: '0 9-17 * * *', human: 'Every hour from 9 to 17', zone: 'system', preset: { k: 'custom', expr: '0 9-17 * * *' } }), zone)).toBe('Every hour, 09:00 to 17:00 UTC');
    // What has no words here is as the program wrote it.
    expect(said(row({ expr: '0 9 1 * 1', human: 'Cron schedule: 0 9 1 * 1', zone: 'system' }), zone)).toBe('Cron schedule: 0 9 1 * 1 (UTC)');
    expect(said(row({ expr: '*/15 * * * *', human: 'Every 15 minutes', zone: 'system', preset: { k: 'every', n: 15 } }), zone)).toBe('Every 15 minutes');
  });

  it('a computer and a reader on the same hour: nothing is added', () => {
    const zone: Zone = { offset: 8 * H, mine: 'Asia/Singapore' };
    expect(said(daily('system'), zone)).toBe('Every day at 00:00');
    expect(nextShort(t, daily('system'), NOW, zone)?.clock).toBe('08:00');
    // A script and a web address are kept on UTC on every computer.
    expect(said(daily('utc'), zone)).toBe('Every day at 00:00 UTC');
  });

  it('a line with a time zone of its own names none: which one it is, the computer does not say', () => {
    const zone: Zone = { offset: 0, mine: 'Asia/Singapore' };
    const none = { items: [], hand: [], caps: {}, state: 'ok', complete: true };
    const line = (tz_override: boolean) => model({ now: NOW, cron: { ...none, items: [{ id: '1', user: 'me', schedule: '0 8 * * *', command: 'true', enabled: true, tz_override }] }, exec: none, curl: none, loop: none } as unknown as RawSchedules).rows[0]!;
    expect(said(line(false), zone)).toBe('Every day at 08:00 UTC');
    expect(said(line(true), zone)).toBe('Every day at 08:00');
  });

  it('on the reader\'s clock the rule and the next run beside it never contradict each other', () => {
    const singapore: Zone = { offset: 0, mine: 'Asia/Singapore' };
    expect(mine(daily('system'), singapore)).toBe('Every day at 08:00');
    // The computer's clock is not known, or the schedule has a time zone of its own: the next run (00:00 UTC, 08:00 here) says so.
    expect(mine(daily('system'), { offset: null, mine: 'Asia/Singapore' })).toBe('Every day at 00:00, on its own clock');
    expect(mine(row({ expr: '0 0 * * *', zone: 'system', own: true }), singapore)).toBe('Every day at 00:00, on its own clock');
    expect(mine(row({ expr: '*/15 * * * *', zone: 'system', own: true }), singapore)).toBe('Every 15 minutes');
    // Not known, and the next run shows that it is the reader's hour after all.
    expect(mine(daily('system'), { offset: null, mine: 'UTC' })).toBe('Every day at 00:00');
    // The reader's clock changes on 28 March 2027, before the next run: the words are of the clock that run stands on.
    const march = Date.UTC(2027, 2, 27, 12), monthly = row({ expr: '0 6 1 * *', zone: 'utc' }, Date.UTC(2027, 3, 1, 6));
    expect(mine(monthly, { offset: 0, mine: 'Europe/Berlin' }, march)).toBe('Monthly on day 1 at 08:00');
    // The computer's clock changes before it: its distance is known for now only, so the rule stays on it, named.
    expect(mine(row({ expr: '0 6 1 * *', zone: 'system' }, Date.UTC(2027, 3, 1, 4)), { offset: 3600, mine: 'UTC' }, march)).toBe('Monthly on day 1 at 06:00 UTC+1');
  });

  it('a clock that is not known: a run that would fit on other clocks too proves nothing', () => {
    const unknown: Zone = { offset: null, mine: 'UTC' };
    const noon = Date.UTC(2026, 11, 28, 12, 0);
    expect(mine(row({ expr: '0 9-17 * * *', zone: 'system' }, noon), unknown)).toBe('Every hour, 09:00 to 17:00, on its own clock');
    // One time a day fits on one clock only, and an even step reads the same on every clock that gives this run.
    expect(mine(row({ expr: '0 12 * * *', zone: 'system' }, noon), unknown)).toBe('Every day at 12:00');
    expect(mine(row({ expr: '*/15 * * * *', zone: 'system' }, noon), unknown)).toBe('Every 15 minutes');
    // Known, or the reader's own: nothing to prove.
    expect(mine(row({ expr: '0 9-17 * * *', zone: 'system' }, noon), { offset: 0, mine: 'UTC' })).toBe('Every hour, 09:00 to 17:00');
    expect(mine(row({ expr: '0 9-17 * * *', zone: 'mine' }, noon), unknown)).toBe('Every hour, 09:00 to 17:00');
  });

  it('reader and computer on the same clock, which changes before the next run: no other clock is named beside it', () => {
    const march = Date.UTC(2027, 2, 27, 12);
    // 06:00 in Berlin on 1 April is 04:00 UTC; the computer's distance is known as of now, an hour less.
    expect(mine(row({ expr: '0 6 1 * *', zone: 'system' }, Date.UTC(2027, 3, 1, 4)), { offset: 3600, mine: 'Europe/Berlin' }, march)).toBe('Monthly on day 1 at 06:00');
  });

  it('names a clock that is not UTC by its distance, and none that is not known or is the reader\'s own', () => {
    expect(zoneName({ offset: 5.5 * H, mine: 'UTC' }, 'system', NOW)).toBe('UTC+5:30');
    expect(zoneName({ offset: -5 * H, mine: 'UTC' }, 'system', NOW)).toBe('UTC-5');
    expect(zoneName({ offset: null, mine: 'Asia/Singapore' }, 'system', NOW)).toBe('');
    expect(zoneName({ offset: 0, mine: 'Asia/Singapore' }, 'mine', NOW)).toBe('');
  });
});
