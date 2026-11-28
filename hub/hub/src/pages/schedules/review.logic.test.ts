// Vitest: the pure rules of the schedules page. Day boundaries (history labels and the failed-today count agree, in the
// computer's offset or your own named zone), proof of a command edit (the command must read back, not just any new
// revision), an unnamed entry keeps no name, run durations never NaN, and names sort in the Hub's language.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { commandOf, dayIndex, editProven, merge, model, storedName, tookMs, type RawCronEntry, type RawSchedules, type SchedRow } from './logic';
import { whenText, type T } from './parts/words';

const hub = vi.hoisted(() => ({ locale: 'en' }));
vi.mock('@kit/pure', async (orig) => ({ ...(await orig<Record<string, unknown>>()), hubLocale: () => hub.locale }));

const tz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'UTC';
});
afterAll(() => {
  process.env.TZ = tz;
});

const t = ((k: string) => k) as unknown as T;
const at = (iso: string) => Date.parse(iso);

function raw(items: RawCronEntry[], utcOffset: number | null, now: number): RawSchedules {
  const none = { state: 'ok' as const, complete: true, items: [] };
  return { now, utcOffset, cron: { state: 'ok', complete: true, items, hand: [], caps: { runs: true } }, exec: none, curl: none, loop: { ...none, caps: {} }, programsRunning: 0 };
}
const failedAt = (id: string, iso: string): RawCronEntry => ({
  user: 'user', id, name: id, command: 'x', schedule: '0 2 * * *', enabled: true, revision: 'r1',
  last_run: { run_id: `r-${id}`, status: 'finished', started_at: iso, finished_at: iso, exit_code: 1 },
});

describe('day boundaries: one day for the history and the failed-today count', () => {
  it('dayIndex counts days in a named zone, not in UTC', () => {
    // 22:00 on Jan 14 in Los Angeles is already Jan 15 in UTC.
    expect(dayIndex(at('2026-01-15T06:00:00Z'), 'America/Los_Angeles')).toBe(dayIndex(at('2026-01-14T20:00:00Z'), 'America/Los_Angeles'));
    expect(dayIndex(at('2026-01-15T06:00:00Z'), 0)).not.toBe(dayIndex(at('2026-01-14T20:00:00Z'), 0));
    expect(dayIndex(at('2026-01-15T06:00:00Z'), 'No/Such_Zone')).toBeNull();
  });
  it('with no computer offset, a run earlier the same local day is Today in a named zone (not Yesterday across UTC midnight)', () => {
    const zone = { offset: null, mine: 'America/Los_Angeles' };
    expect(whenText(t, at('2026-01-14T23:30:00Z'), at('2026-01-15T06:00:00Z'), zone)).toBe('hist.today');
    expect(whenText(t, at('2026-01-14T07:00:00Z'), at('2026-01-15T06:00:00Z'), zone)).toBe('hist.yesterday');
  });
  it('the failed-today count uses the computer offset, else the given zone, never the browser midnight', () => {
    const now = at('2026-01-15T06:00:00Z');
    // A UTC computer: a failure at 01:00 UTC is today on its clock, whatever the browser's midnight.
    expect(model(raw([failedAt('a', '2026-01-15T01:00:00Z')], 0, now), 'America/New_York').failedToday).toBe(1);
    // No offset: the person's zone counts. 12:00 on Jan 14 in Los Angeles is the same day as 22:00 there.
    expect(model(raw([failedAt('a', '2026-01-14T20:00:00Z')], null, now), 'America/Los_Angeles').failedToday).toBe(1);
    // A computer at UTC+8: 01:00 UTC is 09:00 there, while 06:00 UTC is 14:00: the same day.
    expect(model(raw([failedAt('a', '2026-01-15T01:00:00Z')], 8 * 3600, now)).failedToday).toBe(1);
    // ...and 15:00 UTC the day before is 23:00 there, yesterday.
    expect(model(raw([failedAt('a', '2026-01-14T15:00:00Z')], 8 * 3600, now)).failedToday).toBe(0);
  });
});

describe('editProven: a sent command reads back as sent', () => {
  const r = raw([{ user: 'user', id: 'e1', name: 'Job', command: 'echo old', schedule: '0 2 * * *', enabled: true, revision: 'r1' }], 0, 0);
  const before = model(r).rows[0] as SchedRow;
  const moved = (command: string) => raw([{ user: 'user', id: 'e1', name: 'Job', command, schedule: '0 2 * * *', enabled: true, revision: 'r2' }], 0, 0);
  const sent = { row: before, name: 'Job', command: 'echo new', schedule: '0 2 * * *' };
  it('a moved revision with another command proves nothing', () => {
    const other = moved('echo other');
    expect(editProven(sent, model(other).rows[0], commandOf(other, before))).toBe(false);
  });
  it('a moved revision with the sent command proves the edit', () => {
    const same = moved('echo new');
    expect(editProven(sent, model(same).rows[0], commandOf(same, before))).toBe(true);
  });
  it('a list that hides the command proves nothing', () => {
    const hidden = raw([{ user: 'user', id: 'e1', name: 'Job', schedule: '0 2 * * *', enabled: true, revision: 'r2' }], 0, 0);
    expect(commandOf(hidden, before)).toBeNull();
    expect(editProven(sent, model(hidden).rows[0], commandOf(hidden, before))).toBe(false);
  });
});

describe('an unnamed entry keeps no name', () => {
  const unnamed = (rev: string) => model(raw([{ user: 'user', id: 'u1', command: '/usr/bin/backup', schedule: '0 2 * * *', enabled: true, revision: rev }], 0, 0)).rows[0] as SchedRow;
  it('its label is the command basename, its stored name is empty', () => {
    expect(unnamed('r1').label).toEqual({ k: 'cmd', name: 'backup' });
    expect(storedName(unnamed('r1'))).toBe('');
  });
  it('a time-only edit that sent no name is proven by the entry reading back unnamed', () => {
    const before = unnamed('r1');
    const after = { ...unnamed('r2'), sched: { ...before.sched, expr: '0 3 * * *' } } as SchedRow;
    expect(editProven({ row: before, name: '', command: '', schedule: '0 3 * * *' }, after)).toBe(true);
  });
});

describe('tookMs: a duration needs both times, in order', () => {
  it('never NaN or negative', () => {
    expect(tookMs(null, 5000)).toBeNull();
    expect(tookMs(Number.NaN, 5000)).toBeNull();
    expect(tookMs(9000, 5000)).toBeNull();
    expect(tookMs(1000, 5000)).toBe(4000);
  });
});

describe('merge: names sort in the Hub language', () => {
  it('uses the Hub locale, not the default one', () => {
    const rows = model(raw([
      { user: 'user', id: 'z', name: '张', command: 'x', schedule: '@reboot', enabled: true },
      { user: 'user', id: 'l', name: '李', command: 'x', schedule: '@reboot', enabled: true },
    ], 0, 0)).rows;
    hub.locale = 'zh-Hans';
    try {
      // Pinyin: li before zhang (the default collation puts 张 first).
      expect(merge(rows).map((r) => ('name' in r.label ? r.label.name : ''))).toEqual(['李', '张']);
    } finally {
      hub.locale = 'en';
    }
  });
});
