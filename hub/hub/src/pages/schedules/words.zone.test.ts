// Vitest: a rule's hour names the clock it is kept on when that is not the reader's own (someone in Singapore whose computer
// keeps UTC reads "Every day at 00:00 UTC" for what they typed as 08:00), and says nothing when both show the same hour.
import { describe, expect, it } from 'vitest';
import { model, type RawSchedules, type SchedRow } from './logic';
import { exprText, nextShort, ruleZone, scheduleText, type Zone, zoneName } from './parts/words';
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
const said = (r: SchedRow, zone: Zone) => scheduleText(t, r, ruleZone(zone, r, NOW));

describe('the clock a rule is kept on', () => {
  it('a computer on UTC and a reader in Singapore: the rule, the editor\'s words and the next run all name UTC', () => {
    const zone: Zone = { offset: 0, mine: 'Asia/Singapore' };
    expect(said(daily('system'), zone)).toBe('Every day at 00:00 UTC');
    expect(exprText(t, 'cron', '0 0 * * 1-5', zoneName(zone, 'system', NOW))).toBe('Weekdays at 00:00 UTC');
    expect(nextShort(t, daily('system'), NOW, zone)?.clock).toBe('00:00 UTC');
    // An hour the page has no words of its own for is named too; a rule without an hour is not.
    expect(said(row({ expr: '0 9-17 * * *', human: 'Every hour from 9 to 17', zone: 'system', preset: { k: 'custom', expr: '0 9-17 * * *' } }), zone)).toBe('Every hour from 9 to 17 (UTC)');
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

  it('names a clock that is not UTC by its distance, and none that is not known or is the reader\'s own', () => {
    expect(zoneName({ offset: 5.5 * H, mine: 'UTC' }, 'system', NOW)).toBe('UTC+5:30');
    expect(zoneName({ offset: -5 * H, mine: 'UTC' }, 'system', NOW)).toBe('UTC-5');
    expect(zoneName({ offset: null, mine: 'Asia/Singapore' }, 'system', NOW)).toBe('');
    expect(zoneName({ offset: 0, mine: 'Asia/Singapore' }, 'mine', NOW)).toBe('');
  });
});
