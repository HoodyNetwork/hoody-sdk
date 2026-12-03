// Vitest: the rules and words behind the list's times, counts and marks.
// - A past run is written on the clock its row's next runs use (UTC for scripts and web requests), so History never reads
//   hours after the next run.
// - Runs under two hours away count minutes; a run days away counts calendar days on the clock its date is written in.
// - A stopped Curl is an unread source (it never lists its saved jobs): the count says "At least".
// - A run later on the same calendar day counts hours, never "tomorrow"; "failed today" counts each row on its
//   History's clock.
// - A web request with a body and no method is POST; an IPv6 host is kept whole.
// - A saved line with a field out of range says so and needs a look, and it is not a failure of today.
// - Names sort by their numbers ("2" before "10"); a named web request keeps its method and host; a timer's "In chat"
//   is not a success.
// - An agent timer is counted under Agent, with the loops; a schedule that runs at start says "At start" in its cell.
import { afterEach, describe, expect, it } from 'vitest';
import { installLanguage } from '@kit/lang';
import defaultFixtures from './fixtures';
import { type RawCronEntry, type RawSchedules, badExpr, curlTarget, merge, model } from './logic';
import { lastTone, nextCellText, nextText, relText, runLine, whenText } from './parts/words';
import strings from './strings.en.json';

const t = (k: string, v?: Record<string, unknown>): string => (strings as Record<string, string>)[k]!.replace(/\{\{(\w+)\}\}/g, (m, n: string) => (v && n in v ? String(v[n]) : m));
const T = t as unknown as Parameters<typeof whenText>[0];
const state = (name: keyof typeof defaultFixtures.states): RawSchedules => (defaultFixtures.states[name].schedules as { data: RawSchedules }).data;
const MIN = 60000;
const HOUR = 60 * MIN;
// The fixtures' now, 09:00 UTC; the computer is 8 hours ahead (17:00 there).
const NOW = Date.UTC(2026, 9, 23, 9, 0);
const zone = { offset: 8 * 3600, mine: 'UTC' };

afterEach(() => installLanguage('en', null, []));

describe('a past run is written on its row’s clock', () => {
  it('UTC for a script or web request, the computer’s clock for a command', () => {
    const at = NOW - 6 * MIN;
    expect(whenText(T, at, NOW, zone, 'utc')).toBe('Today 08:54');
    expect(whenText(T, at, NOW, zone, 'system')).toBe('Today 16:54');
    expect(whenText(T, at, NOW, zone)).toBe('Today 16:54');
  });

  it('the day is that clock’s day too', () => {
    // 20:00 UTC yesterday is 04:00 today on the computer.
    const at = NOW - 13 * HOUR;
    expect(whenText(T, at, NOW, zone, 'utc')).toBe('Yesterday 20:00');
    expect(whenText(T, at, NOW, zone, 'system')).toBe('Today 04:00');
  });
});

describe('how far away a run is', () => {
  it('counts minutes under two hours', () => {
    expect(relText(NOW + 53 * MIN, NOW, 'utc')).toBe('in 53 minutes');
    expect(relText(NOW + 68 * MIN, NOW, 'utc')).toBe('in 68 minutes');
    expect(relText(NOW + 3 * HOUR, NOW, 'utc')).toBe('in 3 hours');
    expect(relText(NOW + 8 * MIN, NOW, 'utc')).toBe('in 8 minutes');
  });

  it('counts days on the clock the date is written in', () => {
    // The computer shows Oct 23, 17:00. A run at its Oct 25, 02:00 is 33 hours away: two days there, not "tomorrow".
    const run = Date.UTC(2026, 9, 24, 18, 0);
    expect(relText(run, NOW, zone.offset)).toBe('in 2 days');
    expect(runLine(T, run, NOW, zone)).toContain('in 2 days');
    expect(runLine(T, run, NOW, zone)).toContain('Oct 25');
    // The same moment for a UTC row is Oct 24 there: tomorrow.
    expect(relText(run, NOW, 'utc')).toBe('tomorrow');
    expect(runLine(T, run, NOW, zone, 'utc')).toContain('Oct 24');
  });
});

describe('what counts as an unread source', () => {
  it('a stopped Curl is one: it never lists its saved jobs, so none is ever known', () => {
    const m = model(state('partial-empty'));
    expect(m.sources.curl.complete).toBe(false);
    expect(m.atLeast).toBe(true);
    expect(m.unchecked).toEqual(['curl']);
    expect(m.empty).toBe(false);
  });

  it('a source that could not be listed still is', () => {
    expect(model(state('partial')).atLeast).toBe(true);
    expect(model(state('partial')).unchecked).toEqual(['exec', 'curl', 'loop']);
    expect(model(state('source-failed')).unchecked).toEqual(['curl']);
  });
});

describe('a saved line the computer can never run', () => {
  const m = model(state('preview-error'));
  const row = m.rows.find((r) => r.key === 'cron:user/a8')!;

  it('says it is invalid and needs a look', () => {
    expect(row.next).toEqual({ k: 'invalid' });
    expect(row.attention).toBe(true);
    expect(nextText(T, row, NOW, zone)).toBe(strings['next.invalid']);
  });

  it('is not a failure of today, and other rows without a run stay as they were', () => {
    expect(m.failedToday).toBe(model(state('many')).failedToday);
    expect(m.rows.find((r) => r.key === 'cron:user/a7')!.next).toEqual({ k: 'reboot' });
    expect(m.rows.find((r) => r.key === 'cron:user/a4')!.next).toEqual({ k: 'paused' });
  });

  it('with a last run that worked today it still is not a failure of today', () => {
    const raw = state('many');
    const ok = { run_id: 'ok1', status: 'finished' as const, started_at: new Date(raw.now - 5 * MIN).toISOString(), finished_at: new Date(raw.now - 4 * MIN).toISOString(), exit_code: 0 };
    const bad: RawCronEntry = { user: 'user', id: 'b1', name: 'bad-hour', command: 'true', schedule: '0 24 * * *', enabled: true, run_reports: true, next_runs: [], last_run: ok };
    const one = model({ ...raw, cron: { ...raw.cron, items: [bad], hand: [] }, exec: { ...raw.exec, items: [] }, curl: { ...raw.curl, items: [] }, loop: { ...raw.loop, items: [] } });
    expect(one.rows[0]!.attention).toBe(true);
    expect(one.failedToday).toBe(0);
  });

  it('judges only a field out of range, never a name or a macro', () => {
    expect(badExpr('0 24 * * *')).toBe(true);
    expect(badExpr('0 2 * * *')).toBe(false);
    expect(badExpr('0 2 * * MON')).toBe(false);
    expect(badExpr('@daily')).toBe(false);
  });

  it('a valid line with no run listed stays "Not scheduled"', () => {
    const raw = state('many');
    const quiet: RawCronEntry = { user: 'user', id: 'q1', name: 'quiet', command: 'true', schedule: '0 2 * * *', enabled: true, run_reports: true, next_runs: [] };
    const r = model({ ...raw, cron: { ...raw.cron, items: [quiet] } }).rows.find((x) => x.key === 'cron:user/q1')!;
    expect(r.next).toEqual({ k: 'none' });
    expect(r.attention).toBe(false);
  });
});

describe('small rules', () => {
  it('names sort by their numbers', () => {
    const rows = model(state('long')).rows.filter((r) => 'name' in r.label && /^Nightly backup \d+$/.test(r.label.name));
    const names = merge(rows).map((r) => ('name' in r.label ? r.label.name : ''));
    expect(names.indexOf('Nightly backup 2')).toBeLessThan(names.indexOf('Nightly backup 10'));
    expect(names.indexOf('Nightly backup 9')).toBeLessThan(names.indexOf('Nightly backup 10'));
  });

  it('a web request keeps its method and host, never its path or query', () => {
    const r = model(state('many')).rows.find((x) => x.key === 'curl:c1')!;
    expect(r.target).toEqual({ method: 'GET', host: 'api.example.com' });
  });

  it('a timer’s "In chat" is not drawn as a success', () => {
    expect(lastTone({ k: 'chat' })).toBe('neutral');
    expect(lastTone({ k: 'worked' })).toBe('ok');
  });

  it('an agent timer is counted under Agent, never under Commands', () => {
    const rows = model(state('many')).rows;
    expect(rows.filter((r) => r.src === 'timer').map((r) => r.kind)).toEqual(['loops']);
    expect(rows.filter((r) => r.kind === 'commands').every((r) => r.src === 'cron' || r.src === 'raw')).toBe(true);
  });

  it('a schedule that runs at start says "At start" in its list cell, and the whole words in the detail', () => {
    const r = model(state('many')).rows.find((x) => 'k' in x.next && x.next.k === 'reboot')!;
    expect(nextCellText(T, r, NOW, zone)).toBe(strings['next.rebootShort']);
    expect(nextText(T, r, NOW, zone)).toBe(strings['next.reboot']);
  });
});

describe('a web request target (method and host only)', () => {
  it('with no method saved, a body makes it POST and no body GET', () => {
    expect(curlTarget({ url: 'https://api.example.com/x', method: null, json: { a: 1 } }).method).toBe('POST');
    expect(curlTarget({ url: 'https://api.example.com/x', method: null, json: null }).method).toBe('POST');
    expect(curlTarget({ url: 'https://api.example.com/x', method: null, data: 'a=1', form: null }).method).toBe('POST');
    expect(curlTarget({ url: 'https://api.example.com/x', method: null, form: { a: '1' } }).method).toBe('POST');
    expect(curlTarget({ url: 'https://api.example.com/x', method: null, data: null, form: null }).method).toBe('GET');
    expect(curlTarget({ url: 'https://api.example.com/x', method: 'put', json: { a: 1 } }).method).toBe('PUT');
  });

  it('a named row with a body and no method says POST in its target', () => {
    const raw = state('many');
    const m = model({ ...raw, curl: { state: 'ok', complete: true, items: [{ id: '11111111-1111-4111-8111-111111111111', name: 'hook', cron: '0 0 * * * *', enabled: true, request: { url: 'https://api.example.com/x', method: null, json: { a: 1 } } }] } });
    expect(m.rows.find((r) => r.src === 'curl')?.target).toEqual({ method: 'POST', host: 'api.example.com' });
  });

  it('an IPv6 host is kept whole', () => {
    expect(curlTarget({ url: 'https://[2001:db8::1]/health' }).host).toBe('[2001:db8::1]');
    expect(curlTarget({ url: 'https://user@[2001:db8::1]:8443/x' }).host).toBe('[2001:db8::1]');
    expect(curlTarget({ url: 'https://api.example.com:8443/x' }).host).toBe('api.example.com');
  });
});

describe('a run later on the same day', () => {
  it('23 hours away on the same calendar day counts hours, never "tomorrow"', () => {
    const now = Date.parse('2026-01-15T00:15:00Z');
    expect(relText(Date.parse('2026-01-15T23:15:00Z'), now, 'utc')).toBe('in 23 hours');
    // The next calendar day stays "tomorrow".
    expect(relText(Date.parse('2026-01-16T00:20:00Z'), now, 'utc')).toBe('tomorrow');
  });
});

describe('"failed today" counts on the clock of the History beside it', () => {
  // A UTC+8 computer: a script (UTC row) failed at 23:30 UTC, and it is 00:30 UTC the next day (08:30 there).
  const now = Date.parse('2026-01-16T00:30:00Z');
  const at = Date.parse('2026-01-15T23:30:00Z');
  const none = { state: 'ok' as const, complete: true, items: [] };
  const raw = (): RawSchedules => ({
    now, utcOffset: 8 * 3600, programsRunning: 1,
    cron: { state: 'ok', complete: true, hand: [], caps: { runs: true }, items: [] },
    exec: { state: 'ok', complete: true, items: [{ scriptRel: 'a.ts', expression: '30 23 * * *', enabled: true, lastFireStatus: 'error', lastFireAt: new Date(at).toISOString(), nextFire: null }] },
    curl: none, loop: { ...none, caps: {} },
  } as unknown as RawSchedules);

  it('a script that failed yesterday in UTC is not counted, and its History says Yesterday', () => {
    const m = model(raw());
    const row = m.rows[0]!;
    expect(row.attention).toBe(true);
    expect(whenText(T, at, now, { offset: 8 * 3600, mine: 'UTC' }, row.sched.zone)).toMatch(/^Yesterday/);
    expect(m.failedToday).toBe(0);
  });

  it('the same failure an hour later in UTC is today on both', () => {
    const later = Date.parse('2026-01-16T00:10:00Z');
    const r = raw();
    (r.exec.items[0] as unknown as { lastFireAt: string }).lastFireAt = new Date(later).toISOString();
    const m = model(r);
    expect(whenText(T, later, now, { offset: 8 * 3600, mine: 'UTC' }, m.rows[0]!.sched.zone)).toMatch(/^Today/);
    expect(m.failedToday).toBe(1);
  });
});

describe('the long list (page.spec reloads its page 2 of Commands)', () => {
  it('holds 67 commands: its agent timer is under Agent, so page 2 at 50 a page holds 17', () => {
    const m = model(state('long'));
    expect(m.rows.filter((r) => r.kind === 'commands')).toHaveLength(67);
  });
});

describe('the next-run words the list reads', () => {
  it('keeps no key that no code reads (the earlier zone-suffixed next-run lines are gone)', () => {
    for (const k of ['next.at', 'next.atBoth', 'next.atLocal', 'zone.computer']) expect(Object.hasOwn(strings, k), k).toBe(false);
    for (const k of ['next.row', 'next.rowMine', 'next.unknown', 'next.rebootShort']) expect(Object.hasOwn(strings, k), k).toBe(true);
  });
});
