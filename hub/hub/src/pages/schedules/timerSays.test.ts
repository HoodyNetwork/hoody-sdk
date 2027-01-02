// Vitest: an agent's repeating timer is told by what the agent says of it, never by its cron line, which names both hours the timer can have on
// the computer's clock over a year, and every day also for a timer of some days. Seen live: "Every day at 20:14 and 21:14", "in 58 minutes" a
// minute after it rang, and "ran 6 seconds ago" for a look that rang nobody. The lines below are those the real timer.sh wrote on a computer
// whose clock stood on UTC and then on New York, with the date in January and in July.
import { describe, expect, it } from 'vitest';
import { type Call, loadSchedules } from './live';
import { model } from './logic';
import { ruleClock, scheduleText } from './parts/words';
import strings from './strings.en.json';
import type { TimerKnown } from './timerSays';

const t = ((k: string, o?: Record<string, unknown>) => {
  const n = o?.count as number | undefined;
  const raw = (strings as Record<string, string>)[n === undefined ? k : `${k}_${n === 1 ? 'one' : 'other'}`] ?? k;
  return raw.replace(/\{\{(\w+)\}\}/g, (_m, x: string) => String(o?.[x] ?? ''));
}) as never;

const H = 3_600_000, DAY = 24 * H;
const NOW = Date.UTC(2027, 0, 1, 19, 16, 20);
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const ID = 'release-check-0a1b2c3d4e5f';
const FOLDER = `/home/user/.hoody/timers/${ID}`;
const iso = (at: number) => new Date(at).toISOString();
/** The runs cron names for a line of hours, from `now` on, by a clock `offset` seconds from UTC. */
const runs = (line: string, now: number, offset: number): string[] => {
  const [m, h] = line.split(' ') as [string, string];
  const hours = h === '*' ? Array.from({ length: 24 }, (_, i) => i) : h.split(',').map(Number);
  const from = Math.floor((now + offset * 1000) / DAY) * DAY - offset * 1000;
  return Array.from({ length: 7 }, (_, d) => hours.flatMap((x) => m.split(',').map((y) => from + d * DAY + x * H + Number(y) * 60_000))).flat().filter((at) => at >= now).slice(0, 5).map(iso);
};
const entry = {
  type: 'managed', user: 'user', id: '0a1b2c3d-0000-4000-8000-00000000000a', name: 'hoody-timer-release-check', command: `sh ${FOLDER}/timer.sh run`,
  enabled: true, run_reports: true, revision: 'r1', last_run: { run_id: 'x1', status: 'finished', started_at: iso(NOW - 6000), finished_at: iso(NOW - 6000), exit_code: 0 },
};
const answer = { timer_id: ID, label: 'x', kind: 'reminder', rings: true, when: 'x', over: false, paused: false, session_id: 's' };
const dubai = { ...answer, zone: 'Asia/Dubai', at: '23:14', days: ALL, next_run: '2027-01-02T19:14:00Z', last_run: { at: '2027-01-01T19:14:00Z', result: 'worked' } };
const LINE = '14 14,15 * * *';
const TOMORROW = Date.UTC(2027, 0, 2, 19, 14);

interface World { line?: string; says?: () => Promise<unknown>; conf?: () => Promise<unknown>; supported?: string[]; agent?: string; row?: object; offset?: number | null; now?: number; known?: TimerKnown }
async function load({ line = LINE, says = () => Promise.resolve(dubai), conf = () => Promise.reject({ status: 404 }), supported = ['timer_look'], agent = 'running', row = {}, offset = -5 * 3600, now = NOW, known = new Map() }: World = {}) {
  const asked: string[] = [];
  const e = { ...entry, schedule: line, next_runs: runs(line, now, offset ?? 0), ...row };
  const rest: Partial<Record<string, unknown>> = {
    overview: { programs: [{ name: 'hoody-agent', status: agent, states_known: true }] }, info: { features: ['entries_all', 'next_runs'], ...(offset === null ? {} : { utc_offset_seconds: offset }) },
    entries: { total: 1, entries: [e] }, runs: { runs: [] }, execList: { schedules: [] }, loops: { items: [], meta: { total: 0 } },
  };
  const call: Call = (name, input) => {
    if (name === 'timer') { asked.push(String(input?.params?.timer)); return says(); }
    if (name === 'conf') { asked.push(`/${input?.params?.parts?.join('/')}`);
      // The files program gives only the lines the pattern names.
      const named = new RegExp(String(input?.query?.pattern ?? '^$'));
      return conf().then((text) => ({ matches: String(text).split('\n').filter((line) => named.test(line)).map((line) => ({ line })) }));
    }
    return Promise.resolve(rest[name] ?? {});
  };
  const raw = await loadSchedules(call, () => Promise.resolve({ supported }), () => now, { timers: known });
  const r = model(raw, 'utc').rows[0]!;
  const rule = (mine: string) => scheduleText(t, r, ruleClock({ offset, mine }, r, now));
  return { raw, r, asked, rule };
}

it('shows its one time a day, its true next run and its own last one', async () => {
  const { r, asked, rule } = await load();
  expect(asked).toEqual([ID]);
  expect(rule('Europe/Berlin')).toBe('Every day at 20:14');
  expect(rule('Asia/Tokyo')).toBe('Every day at 04:14');
  expect(r.next).toEqual({ at: TOMORROW });
  expect(r.upcoming).toEqual([TOMORROW, TOMORROW + DAY]);
  expect(r.last).toEqual({ k: 'chat', at: Date.UTC(2027, 0, 1, 19, 14) });
  // The entry itself stays what it is, for Advanced.
  expect(r.sched.expr).toBe(LINE);
});

describe('the lines of the real script, for 08:00 there', () => {
  const JAN = Date.UTC(2027, 0, 8, 12, 0), JUL = Date.UTC(2027, 6, 9, 12, 0);
  const NY_JAN = -5 * 3600, NY_JUL = -4 * 3600;
  it.each([
    // zone, now, the computer's offset, its line, the next run of a daily one, of a Monday one
    ['America/New_York', JAN, 0, '0 12,13 * * *', '2027-01-08T13:00:00Z', '2027-01-11T13:00:00Z'],
    ['America/New_York', JUL, 0, '0 12,13 * * *', '2027-07-09T12:00:00Z', '2027-07-12T12:00:00Z'],
    ['Europe/Paris', JAN, 0, '0 6,7 * * *', '2027-01-09T07:00:00Z', '2027-01-11T07:00:00Z'],
    ['Europe/Paris', JUL, 0, '0 6,7 * * *', '2027-07-10T06:00:00Z', '2027-07-12T06:00:00Z'],
    ['Asia/Dubai', JAN, 0, '0 4 * * *', '2027-01-09T04:00:00Z', '2027-01-11T04:00:00Z'],
    ['Asia/Dubai', JUL, 0, '0 4 * * *', '2027-07-10T04:00:00Z', '2027-07-12T04:00:00Z'],
    ['America/New_York', JAN, NY_JAN, '0 8 * * *', '2027-01-08T13:00:00Z', '2027-01-11T13:00:00Z'],
    ['America/New_York', JUL, NY_JUL, '0 8 * * *', '2027-07-09T12:00:00Z', '2027-07-12T12:00:00Z'],
    ['Europe/Paris', JAN, NY_JAN, '0 2,3 * * *', '2027-01-09T07:00:00Z', '2027-01-11T07:00:00Z'],
    ['Europe/Paris', JUL, NY_JUL, '0 2,3 * * *', '2027-07-10T06:00:00Z', '2027-07-12T06:00:00Z'],
    ['Asia/Dubai', JAN, NY_JAN, '0 0,23 * * *', '2027-01-09T04:00:00Z', '2027-01-11T04:00:00Z'],
    ['Asia/Dubai', JUL, NY_JUL, '0 0,23 * * *', '2027-07-10T04:00:00Z', '2027-07-12T04:00:00Z'],
  ] as const)('%s, %d, a clock %d s from UTC: one time, by the agent and by the file', async (zone, now, offset, line, daily, monday) => {
    for (const [days, next, words, file] of [[ALL, daily, /^Every day at 08:00$/, '1234567'], [['mon'], monday, /^(?!Every day)\D*Mon\D* 08:00$/, '1']] as const) {
      const says = () => Promise.resolve({ ...answer, zone, at: '08:00', days, next_run: next });
      const by = await load({ line, now, offset, says });
      expect(by.rule(zone)).toMatch(words);
      expect(by.r.next).toEqual({ at: Date.parse(next) });
      expect(by.r.upcoming[0]).toBe(Date.parse(next));
      // An older agent: the days and the hour are known, and no next run is named that may never come.
      const old = await load({ line, now, offset, supported: [], conf: () => Promise.resolve(`PERIOD=86400\nZONE=${zone}\nDAYS=${file}\nAT=08:00\n`) });
      expect(old.asked).toEqual([`${FOLDER}/conf`]);
      expect(old.rule(zone)).toMatch(words);
      if (!('k' in old.r.next)) expect(old.r.next).toEqual({ at: Date.parse(next) });
    }
  });

  it('every 1, 6 and 12 hours: as often as it runs, on both clocks', async () => {
    const every = (h: number) => () => Promise.resolve({ ...answer, every_seconds: h * 3600, next_run: '2027-01-08T12:14:00Z' });
    // An hourly line is asked about, as one of every two hours reads the same on a clock with summer time; its words stay.
    for (const [h, line, n] of [[1, '14 * * * *', 1], [6, '14 0,6,12,18 * * *', 0], [12, '14 0,12 * * *', 0]] as const) {
      const { asked, r } = await load({ line, now: JAN, offset: 0, says: every(h), row: { next_runs: ['2027-01-08T12:14:00Z'] } });
      expect([asked.length, r.sched.every, r.next]).toEqual([n, undefined, { at: Date.parse('2027-01-08T12:14:00Z') }]);
    }
    const hourly = ['2027-01-08T12:14:00Z', '2027-01-08T13:14:00Z', '2027-01-08T14:14:00Z'];
    const two = await load({ line: '14 * * * *', now: JAN, offset: NY_JAN, says: every(2), row: { next_runs: hourly } });
    expect([two.r.sched.every, two.r.upcoming]).toEqual([2 * H, [Date.parse(hourly[0]!), Date.parse(hourly[2]!)]]);
    const old = await load({ line: '14 * * * *', now: JAN, offset: 0, supported: [], conf: () => Promise.resolve('PERIOD=3600\nZONE=\n'), row: { next_runs: hourly } });
    expect(old.r.next).toEqual({ at: Date.parse(hourly[0]!) });
    // Two minutes of every hour: one every half hour, or an hourly one where summer time is half an hour (Lord Howe).
    const halves = ['2027-01-08T12:14:00Z', '2027-01-08T12:44:00Z', '2027-01-08T13:14:00Z'];
    const howe = await load({ line: '14,44 * * * *', now: JAN, offset: 0, says: every(1), row: { next_runs: halves } });
    expect([howe.r.sched.every, howe.r.upcoming]).toEqual([H, [Date.parse(halves[0]!), Date.parse(halves[2]!)]]);
    const half = await load({ line: '14,44 * * * *', now: JAN, offset: 0, says: every(0.5), row: { next_runs: halves } });
    expect([half.r.sched.every, half.r.upcoming]).toEqual([undefined, halves.map((x) => Date.parse(x))]);
    for (const [h, line] of [[6, '14 1,2,7,8,13,14,19,20 * * *'], [12, '14 7,8,19,20 * * *']] as const) {
      const { r, rule } = await load({ line, now: JAN, offset: NY_JAN, says: every(h) });
      expect(r.sched.every).toBe(h * H);
      expect(rule('Europe/Paris')).toContain(String(h));
      expect(r.next).toEqual({ at: Date.parse('2027-01-08T12:14:00Z') });
      for (const at of r.upcoming) expect((at - Date.parse('2027-01-08T12:14:00Z')) % (h * H)).toBe(0);
    }
  });
});

it('a run that is on another day on the computer\'s clock keeps the day it has there', async () => {
  const says = { ...answer, zone: 'Europe/Berlin', at: '00:30', days: ['mon'], next_run: '2027-01-03T23:30:00Z' };
  const { r, rule } = await load({ line: '30 22,23 * * *', offset: 0, says: () => Promise.resolve(says) });
  expect(r.sched.rule).toBe('30 23 * * 0');
  expect(rule('Europe/Berlin')).toMatch(/Mon\D* 00:30$/);
});

it('a look that rang nobody is no run', async () => {
  const { last_run: _none, ...never } = dubai;
  expect((await load({ says: () => Promise.resolve(never) })).r.last).toEqual({ k: 'not_yet' });
});

it('one that is over says so; one the person switched off stays paused, with its one time', async () => {
  const over = { ...dubai, over: true, rings: false, next_run: undefined };
  expect((await load({ says: () => Promise.resolve(over) })).r.next).toEqual({ k: 'over' });
  const off = await load({ row: { enabled: false } });
  expect([off.r.next, off.r.paused, off.r.upcoming, off.r.sched.rule]).toEqual([{ k: 'paused' }, true, [], '14 14 * * *']);
});

it('an agent that names no run to come is believed, and one the line lists none for is shown', async () => {
  const still = { ...dubai, paused: true, next_run: undefined };
  expect((await load({ line: '14 19 * * *', offset: 0, says: () => Promise.resolve(still) })).r.next).toEqual({ k: 'unknown' });
  expect((await load({ row: { next_runs: [] } })).r.next).toEqual({ at: TOMORROW });
});

it('the computer\'s clock not known: still one time, on the reader\'s clock', async () => {
  const { rule, r } = await load({ offset: null });
  expect(rule('Europe/Berlin')).toBe('Every day at 20:14');
  expect(r.next).toEqual({ at: TOMORROW });
});

it('the hour that comes twice in autumn is not named as two runs', async () => {
  const now = Date.UTC(2027, 9, 30, 12, 0), next = Date.UTC(2027, 9, 31, 0, 30);
  const says = () => Promise.resolve({ ...answer, zone: 'Europe/Paris', at: '02:30', days: ALL, next_run: iso(next) });
  const { r } = await load({ line: '30 0,1 * * *', now, offset: 0, says });
  expect(r.upcoming).toEqual([next, next + 25 * H]);
});

it('told by nobody: no next run that may never come, and the list is whole', async () => {
  const none = () => Promise.reject({ status: 404 });
  for (const w of [{ supported: [] }, { agent: 'stopped' }, { says: none }, { says: () => Promise.reject({ kind: 'timeout', status: 0 }) }, { says: () => Promise.resolve({ ...dubai, timer_id: 'another-0a1b2c3d4e5f' }) }, { conf: () => Promise.resolve('SID=x\n'), says: none }] as World[]) {
    const { raw, r, rule } = await load(w);
    expect(raw.cron).toMatchObject({ state: 'ok', complete: true });
    expect([r.next, r.upcoming]).toEqual([{ k: 'unknown' }, []]);
    // Nor are both hours of its line said as its own.
    expect(rule('Europe/Berlin')).toBe(strings['next.unknown']);
  }
  expect((await load({ supported: [], row: { next_runs: [] } })).r.next).toEqual({ k: 'unknown' });
  // Nor does its file know the next run where the line lists none.
  expect((await load({ supported: [], conf: () => Promise.resolve('ZONE=Asia/Dubai\nDAYS=1\nAT=23:14\n'), row: { next_runs: [] } })).r.next).toEqual({ k: 'unknown' });
  expect((await load({ supported: [], row: { enabled: false } })).r.next).toEqual({ k: 'paused' });
});

it('a person\'s own line keeps its two hours, and nobody is asked', async () => {
  for (const row of [{ name: 'release-check' }, { command: 'sh /tmp/x.sh' }]) {
    const { asked, rule, r } = await load({ row, offset: 0 });
    expect(asked).toEqual([]);
    expect(rule('UTC')).toBe('Every day at 14:14 and 15:14');
    expect('at' in r.next).toBe(true);
  }
});

describe('few questions', () => {
  it('not again while its next run is to come and its entry neither changed nor ran; its file once', async () => {
    const known: TimerKnown = new Map();
    expect((await load({ known })).asked).toHaveLength(1);
    const again = await load({ known });
    expect([again.asked, again.r.next]).toEqual([[], { at: TOMORROW }]);
    expect((await load({ known, row: { last_run: { ...entry.last_run, run_id: 'x2' } } })).asked).toHaveLength(1);
    // Its days can change without a change of its entry: after five minutes it is asked again.
    expect((await load({ known, now: NOW + 6 * 60_000, row: { last_run: { ...entry.last_run, run_id: 'x2' } } })).asked).toHaveLength(1);
    // A changed entry does not carry the former answer while the new one is awaited or missing.
    const moved = await load({ known, row: { revision: 'r2' }, says: () => Promise.reject({ status: 500 }) });
    expect(moved.r.next).toEqual({ k: 'unknown' });
    const old: World = { known: new Map(), supported: [], conf: () => Promise.resolve('ZONE=Asia/Dubai\nDAYS=1234567\nAT=23:14\n') };
    expect((await load(old)).asked).toHaveLength(1);
    expect((await load(old)).asked).toEqual([]);
  });

  it('a few at a time, at most 40 in one reading, those that come first', async () => {
    const hex = (i: number) => i.toString(16).padStart(12, '0');
    const entries = Array.from({ length: 60 }, (_, i) => ({ ...entry, schedule: LINE, id: `0a1b2c3d-0000-4000-8000-${hex(i)}`, command: entry.command.replace('0a1b2c3d4e5f', hex(i)), next_runs: [iso(NOW + (60 - i) * 60_000)] }));
    const rest: Partial<Record<string, unknown>> = { overview: { programs: [{ name: 'hoody-agent', status: 'running' }] }, info: { features: ['entries_all', 'next_runs'], utc_offset_seconds: 0 }, entries: { total: 60, entries }, runs: { runs: [] }, execList: { schedules: [] }, loops: { items: [], meta: { total: 0 } } };
    const asked: string[] = [];
    let [running, most] = [0, 0];
    const call: Call = async (name, input) => {
      if (name !== 'timer') return rest[name] ?? {};
      asked.push(String(input?.params?.timer));
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 1));
      running -= 1;
      return { ...dubai, timer_id: input?.params?.timer };
    };
    const timers: TimerKnown = new Map();
    const read = () => loadSchedules(call, () => Promise.resolve({ supported: ['timer_look'] }), () => NOW, { timers });
    await read();
    expect([asked.length, most, asked[0]]).toEqual([40, 4, `release-check-${hex(59)}`]);
    await read();
    expect(new Set(asked).size).toBe(60);
    await read();
    expect(asked).toHaveLength(60);
  });
});
