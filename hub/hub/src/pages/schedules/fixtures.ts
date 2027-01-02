// Fake-API states of the schedules page for hub:dev, hub:shots, tests and specs.
import { defineFixtures, type StateOpen } from '@app/fixtures';
import { WORLD_NOW, answers, botKeyOf, buyerFixtures, fixtureWorld, reply, worldColours } from '@core';
import { sampleCalls, sampleWebCalls } from '@kit';
import type { HistoryRun } from './data';
import { routes } from './routes';
import { type Caps, type RawCronEntry, type RawCurl, type RawExec, type RawLoop, type RawSchedules, type Source, model } from './logic';

const NOW = WORLD_NOW;
const MIN = 60000;
const HOUR = 3600000;
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const inn = (ms: number) => new Date(NOW + ms).toISOString();
const run = (id: string, startedAgo: number, exit: number, tookMs = 4200) => ({ run_id: id, status: 'finished' as const, started_at: ago(startedAgo), finished_at: ago(startedAgo - tookMs), exit_code: exit });


// The computer (atlas, in Singapore) reads UTC+8. The next time its clock shows a given moment, so rows agree with their words.
const OFFSET = 8 * 3600000;
function nextLocal(match: (d: Date) => boolean, h: number, m: number): number {
  for (let day = 0; day < 40; day++) {
    const d = new Date(NOW + OFFSET + day * 24 * HOUR);
    const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m) - OFFSET;
    if (at > NOW && match(new Date(at + OFFSET))) return at;
  }
  return NOW + 24 * HOUR;
}
/** From now to the next full `step` of the UTC clock: what a rule of every so many minutes or hours runs at. */
const grid = (step: number) => step - (NOW % step);
const daily = (h: number, m: number) => nextLocal(() => true, h, m);
const weekly = (dow: number, h: number, m: number) => nextLocal((d) => d.getUTCDay() === dow, h, m);
const monthly = (dom: number, h: number, m: number) => nextLocal((d) => d.getUTCDate() === dom, h, m);
const iso = (ms: number) => new Date(ms).toISOString();

const atlas = fixtureWorld.current.name;
const computer = { name: atlas, status: 'running', tz: 'Asia/Singapore' };
const caps: Caps = { runs: true, run_now: true, loop_receipts: true, loop_list_titles: true, trigger_receipts: true };

const complete = <T,>(items: T[]): Source<T> => ({ state: 'ok', complete: true, items });
const missing = <T,>(state: Source<T>['state']): Source<T> => ({ state, complete: false, items: [] });

const entries: RawCronEntry[] = [
  { user: 'user', id: 'a1', name: 'Nightly backup', command: 'restic backup /home --password-file /root/.pw', schedule: '0 2 * * *', schedule_human: 'At 02:00', enabled: true, run_reports: true, last_run: run('r1', 15 * HOUR, 0, 94000), next_runs: [0, 1, 2, 3, 4].map((d) => iso(daily(2, 0) + d * 24 * HOUR)) },
  { user: 'user', id: 'a2', name: 'rotate-logs', command: 'logrotate /etc/logrotate.conf', schedule: '30 3 * * 1', schedule_human: 'At 03:30 on Monday', enabled: true, run_reports: true, last_run: run('r2', 3 * 24 * HOUR + 5 * HOUR, 0, 3200), next_runs: [0, 1, 2, 3, 4].map((w) => iso(weekly(1, 3, 30) + w * 7 * 24 * HOUR)) },
  { user: 'user', id: 'a3', name: 'sync-assets', command: 'rclone sync ~/assets remote:assets', schedule: '*/15 * * * *', schedule_human: 'Every 15 minutes', enabled: true, run_reports: true, last_run: run('r3', 7 * MIN, 1, 41000), next_runs: [0, 1, 2, 3, 4].map((n) => inn(grid(15 * MIN) + n * 15 * MIN)) },
  { user: 'user', id: 'a4', name: 'old-report', command: 'bash ~/bin/report.sh', schedule: '0 7 * * 1-5', schedule_human: 'At 07:00 on weekdays', enabled: false, run_reports: true, last_run: run('r4', 9 * 24 * HOUR, 0, 5200), next_runs: [] },
  { user: 'root', id: 'a5', name: '', command: '/usr/local/bin/cleanup-tmp --older-than 7d', schedule: '15 4 1 * *', schedule_human: 'At 04:15 on day 1', enabled: true, run_reports: true, next_runs: [iso(monthly(1, 4, 15))] },
  { user: 'user', id: 'a6', name: 'hoody-timer-morning-check', command: 'hoody-agent timer fire morning-check', schedule: '0 8 * * *', schedule_human: 'At 08:00', enabled: true, run_reports: true, last_run: run('r6', 1 * HOUR, 0, 21000), next_runs: [iso(daily(8, 0))] },
  { user: 'user', id: 'a7', name: 'warm-cache', command: 'curl -H "Authorization: Bearer abc123" https://example.com/warm', schedule: '@reboot', enabled: true, run_reports: true, next_runs: [] },
];
/** One-time timers of the agent: still to come, done, missed, cut off, and one whose end can't be read. */
const onceEntry = (id: string, name: string, dueIn: number, once?: RawCronEntry['once']): RawCronEntry => {
  const due = Math.floor((NOW + dueIn) / MIN) * MIN;
  const d = new Date(due);
  return {
    user: 'user', id, name: `hoody-timer-${name}`, command: `sh /home/user/.hoody/timers/${name}-0a1b2c3d4e5f/timer.sh run`, comment: `once ${iso(due).replace('.000Z', 'Z')}`,
    schedule: `${[0, 15, 30, 45].map((q) => (d.getUTCMinutes() % 15) + q).join(',')} * ${[0, 1, 2, 3, 4, 5, 6, 7].map((n) => new Date(due + n * 24 * HOUR).getUTCDate()).join(',')} ${[...new Set([0, 7].map((n) => new Date(due + n * 24 * HOUR).getUTCMonth() + 1))].join(',')} *`,
    expires_at: iso(due + 7 * 24 * HOUR + 2 * HOUR), enabled: true, run_reports: true, last_run: dueIn < 0 ? run(`o${id}`, 5 * MIN, 0, 300) : null, next_runs: [inn(10 * MIN), inn(25 * MIN)], ...(once === undefined ? {} : { once }),
  };
};
export const onceEntries: RawCronEntry[] = [
  onceEntry('o1', 'renew-the-certificate', 26 * HOUR),
  onceEntry('o2', 'send-the-invoice', -3 * HOUR, { k: 'done', at: NOW - 3 * HOUR }),
  onceEntry('o3', 'check-the-build', -28 * HOUR, { k: 'missed', at: NOW - 4 * HOUR }),
  onceEntry('o4', 'back-up-data', -5 * HOUR, { k: 'cut', at: NOW - 5 * HOUR }),
  onceEntry('o5', 'review-the-pull-request', -2 * MIN, { k: 'waiting' }),
  onceEntry('o6', 'renew-the-domain', -9 * HOUR, null),
];
/** Daily timers of the agent whose line names two hours: one the agent told of, and one nobody told of. */
const dailyTimer = (id: string, name: string, dueIn: number, told: boolean): RawCronEntry => {
  const due = Math.floor((NOW + dueIn) / MIN) * MIN;
  const d = new Date(due), h = d.getUTCHours();
  return {
    user: 'user', id, name: `hoody-timer-${name}`, command: `sh /home/user/.hoody/timers/${name}-0a1b2c3d4e5f/timer.sh run`, schedule: `${d.getUTCMinutes()} ${[(h + 23) % 24, h].sort((a, b) => a - b).join(',')} * * *`,
    enabled: true, run_reports: true, last_run: run(`p${id}`, 5 * MIN, 0, 300), next_runs: [iso(due - HOUR), iso(due), iso(due + 23 * HOUR), iso(due + 24 * HOUR)],
    timer: told ? { next: due, over: false, last: due - 24 * HOUR, daily: { at: iso(due).slice(11, 16), zone: 'UTC', days: [0, 1, 2, 3, 4, 5, 6] } } : null,
  };
};
export const dailyTimers: RawCronEntry[] = [dailyTimer('p1', 'release-check', 20 * HOUR, true), dailyTimer('p2', 'morning-summary', 15 * HOUR, false)];
// More commands than one page (50) holds, for the pager and reload tests.
const manyEntries: RawCronEntry[] = Array.from({ length: 60 }, (_, i) => ({ user: 'user', id: `m${String(i + 1).padStart(2, '0')}`, name: `Nightly backup ${i + 2}`, command: `restic backup /srv/data-${i + 2}`, schedule: '0 2 * * *', schedule_human: 'At 02:00', enabled: true, run_reports: true, next_runs: [0, 1, 2, 3, 4].map((d) => iso(daily(2, 0) + d * 24 * HOUR)) }));
const hand = [{ user: 'user', line: 12, schedule: '*/7 * * * *', schedule_human: 'Every 7 minutes', command: '/opt/legacy/poll.sh' }];

const execs: RawExec[] = [
  { scriptRel: 'default/1/nightly-digest.ts', expression: '0 6 * * *', enabled: true, nextFire: iso(daily(14, 0)) /* 06:00 UTC on the computer's clock */, lastFireAt: ago(3 * HOUR), lastFireStatus: 'ok' },
  { scriptRel: 'default/1/queue-drain.ts', expression: '*/10 * * * *', enabled: true, nextFire: inn(grid(10 * MIN)), lastFireAt: ago(6 * MIN), lastFireStatus: 'error' },
  { scriptRel: 'default/1/archive.ts', expression: '0 0 1 * *', enabled: false, lastFireStatus: 'disabled', lastFireAt: ago(30 * 24 * HOUR) },
];
const curls: RawCurl[] = [
  { id: 'c1', name: 'ping-api', cron: '0 */5 * * * *', enabled: true, next_run: inn(grid(5 * MIN)), last_run: ago(2 * MIN), last_status: 'completed', request: { url: 'https://api.example.com/health?token=hidden', method: 'GET' } },
  { id: 'c2', cron: '0 0 9 * * MON-FRI', enabled: true, next_run: iso(nextLocal((d) => d.getUTCDay() > 0 && d.getUTCDay() < 6, 17, 0)), last_run: ago(4 * HOUR), last_status: 'failed', request: { url: 'https://hooks.example.org/daily', method: 'POST' } },
];
const loops: RawLoop[] = [
  { id: 'loop_1a2b3c4d', session_id: 'sess_01', session_title: 'Watch the build', interval_ms: 10 * MIN, state: 'running', next_run_at: inn(4 * MIN), last_fire: { outcome: 'ok', started_at: ago(6 * MIN), ended_at: ago(5 * MIN) } },
  { id: 'loop_5e6f7a8b', session_id: 'sess_02', interval_ms: HOUR, state: 'error', last_error: 'loop turn reported an error', last_fire: { outcome: 'error', started_at: ago(HOUR), ended_at: ago(HOUR) } },
];

const base = (over: Partial<RawSchedules> = {}): RawSchedules => ({
  now: NOW,
  utcOffset: 8 * 3600,
  cron: { ...complete(entries), hand, caps },
  exec: complete(execs),
  curl: complete(curls),
  loop: { ...complete(loops), caps },
  programsRunning: 9,
  ...over,
});

// A schedule's history follows its own cadence, newest first, and its newest run is its Last result.
function runs(every: number, lastAgo: number, results: readonly ('ok' | 'failed' | 'lost')[], took: number, output?: string): HistoryRun[] {
  return results.map((result, i) => ({
    id: `h${every}-${i}`,
    at: NOW - lastAgo - i * every,
    result,
    exit: result === 'failed' ? 1 : null,
    tookMs: took + ((i * 7919) % 5000),
    ...(result === 'failed' && output ? { output } : {}),
  }));
}
const okRuns = (n: number, failAt?: number): ('ok' | 'failed')[] => Array.from({ length: n }, (_, i) => (i === failAt ? 'failed' : 'ok'));
const fail = 'rclone: Failed to sync: couldn\'t connect to remote:assets (dial tcp: i/o timeout)\nexit status 1';
const HISTORY: Record<string, HistoryRun[]> = {
  'cron:user/a1': runs(24 * HOUR, 15 * HOUR, okRuns(14, 5), 94000, 'restic: repository is locked by another run\nexit status 1'),
  'cron:user/a2': runs(7 * 24 * HOUR, 3 * 24 * HOUR + 5 * HOUR, okRuns(6), 3200),
  'cron:user/a3': runs(15 * MIN, 7 * MIN, ['failed', 'failed', ...okRuns(14)], 38000, fail),
  'cron:user/a4': runs(24 * HOUR, 9 * 24 * HOUR, okRuns(8), 5200),
  'cron:root/a5': [],
  'timer:user/a6': runs(24 * HOUR, 1 * HOUR, okRuns(7), 21000),
  // A web request's runs are read with their answers (`calls` below).
  'curl:c1': [],
  'curl:c2': [],
  'exec:default/1/nightly-digest.ts': runs(24 * HOUR, 3 * HOUR, okRuns(10), 12000),
  'exec:default/1/queue-drain.ts': runs(10 * MIN, 6 * MIN, ['failed', ...okRuns(11)], 8000, 'queue-drain: lock held by pid 4411\nexit status 1'),
};
const historyFor = (key: string): { data: { runs: HistoryRun[] } } => ({ data: { runs: HISTORY[key] ?? runs(24 * HOUR, 4 * HOUR, okRuns(3), 4000) } });
const histories = Object.fromEntries(model(base()).rows.map((r) => [`history:${r.key}`, historyFor(r.key)]));

const press = { outcome: 'done' as const };
// Two more running computers, and what two Bots reported.
const borealis = fixtureWorld.computer('borealis');
const granite = fixtureWorld.computer('granite');
const HOURS = Array.from({ length: 24 }, (_, h) => h);
/** From now to the next five to the hour. */
const to55 = HOUR - ((NOW + 5 * MIN) % HOUR);
const elsewhere = [
  { id: borealis.id, name: 'borealis', color: worldColours.borealis, flag: 'DE', raw: {
    ...base({
      utcOffset: 2 * 3600,
      cron: { ...complete<RawCronEntry>([
        { user: 'user', id: 'b1', name: 'Renew certificates', command: 'certbot renew', schedule: '30 4 1 * *', schedule_human: 'At 04:30 on day 1', enabled: false, run_reports: true, last_run: run('rb1', 22 * 24 * HOUR, 0, 9000), next_runs: [] },
        { user: 'user', id: 'b2', name: 'hoody-timer-inbox-triage', command: 'hoody-agent timer fire inbox-triage', schedule: '0 * * * *', schedule_human: 'Every hour', enabled: true, run_reports: true, last_run: run('rb2', NOW % HOUR || HOUR, 0, 18000), next_runs: [0, 1, 2, 3, 4].map((n) => inn(grid(HOUR) + n * HOUR)) },
        // Every hour, written as its 24 hours: the program's own words for it are a sentence of 24 times.
        { user: 'user', id: 'b3', name: 'hoody-timer-hourly-test-site', command: 'hoody-agent timer fire hourly-test-site', schedule: `55 ${HOURS.join(',')} * * *`, schedule_human: `At ${HOURS.map((h) => `${String(h).padStart(2, '0')}:55`).join(', ')} every day`, enabled: true, run_reports: true, last_run: run('rb3', HOUR - to55, 0, 21000), next_runs: [0, 1, 2, 3, 4].map((n) => inn(to55 + n * HOUR)) },
      ]), hand: [], caps },
      exec: complete([]), curl: complete([]), loop: { ...complete([]), caps },
    }), computer: borealis.id } },
  { id: granite.id, name: 'granite', color: '#14B8A6', flag: 'SG', raw: {
    ...base({
      cron: { ...complete<RawCronEntry>([
        { user: 'user', id: 'g1', name: 'Weekly error report', command: 'python3 reports/weekly.py', schedule: '0 8 * * 1', schedule_human: 'At 08:00 on Monday', enabled: true, run_reports: true, last_run: run('rg1', 4 * 24 * HOUR + 9 * HOUR, 1, 12000), next_runs: [0, 1, 2, 3, 4].map((w) => iso(weekly(1, 8, 0) + w * 7 * 24 * HOUR)) },
      ]), hand: [], caps },
      exec: complete<RawExec>([{ scriptRel: 'default/1/health-check.ts', expression: '0 */4 * * *', enabled: true, nextFire: inn(grid(4 * HOUR)), lastFireAt: ago(NOW % (4 * HOUR) || 4 * HOUR), lastFireStatus: 'ok' }]),
      curl: complete([]), loop: { ...complete([]), caps },
    }), computer: granite.id } },
];
const report = (seq: number, minutes: number, title: string, firstLine: string, failed: boolean) => ({ seq, at: NOW - minutes * MIN, title, firstLine, failed });
const NO_OTHERS = { data: { list: [], colours: worldColours, reports: { atLeast: false, rows: [] } } };
const OTHERS = { data: { list: elsewhere, colours: worldColours, reports: { atLeast: false, rows: [
  { key: botKeyOf(fixtureWorld.current.id, fixtureWorld.realms[0]!.id, 'release-notes'), name: 'release-notes', report: report(4, 95, 'Release notes', 'Three changes went out yesterday. The draft is ready to read.', false) },
] } } };
const same = { others: NO_OTHERS, calls: { data: sampleCalls(sampleWebCalls(NOW)) }, ...histories, ...Object.fromEntries(elsewhere.flatMap((c) => model(c.raw).rows.map((r) => [`history:${r.key}`, historyFor(r.key)]))), reveal: { outcome: 'done' as const, data: { text: 'restic backup /home --password-file /root/.pw --token=abc123' } }, describe: { outcome: 'done' as const, data: { next: [1, 2, 3, 4, 5].map((n) => NOW + n * 24 * HOUR) } }, act: press, save: press, readTime: { outcome: 'done' as const, data: '{"repeat":"daily","time":"08:00"}' } };

const small = base({
  cron: { ...complete(entries.slice(0, 2)), hand: [], caps },
  exec: complete([]),
  curl: complete([]),
  loop: { ...complete([]), caps },
  programsRunning: 3,
});

export default defineFixtures({
  default: 'many',
  states: {
    many: { computer: { data: computer }, schedules: { data: base() }, ...same, others: OTHERS },
    small: { computer: { data: computer }, schedules: { data: small }, ...same },
    // This computer answered in full, another one only in part.
    'elsewhere-partial': { computer: { data: computer }, schedules: { data: small }, ...same, others: { data: { ...OTHERS.data, list: elsewhere.map((c, i) => (i ? c : { ...c, raw: { ...c.raw, exec: { ...c.raw.exec, complete: false } } })) } } },
    // A current agent says in which realm a loop's chat is, so the loop leads to that chat.
    'loop-chat': { computer: { data: computer }, schedules: { data: base({ loop: { ...complete(loops.map((l) => ({ ...l, realm: fixtureWorld.realms[0]!.id }))), caps } }) }, ...same },
    attention: {
      computer: { data: computer },
      schedules: { data: base({ cron: { ...complete(entries.filter((e) => e.id === 'a3')), hand: [], caps }, exec: complete([execs[1] as RawExec]), curl: complete([curls[1] as RawCurl]), loop: { ...complete([loops[1] as RawLoop]), caps } }) },
      ...same,
    },
    'once-timers': { computer: { data: computer }, schedules: { data: base({ cron: { ...complete(onceEntries), hand: [], caps }, exec: complete([]), curl: complete([]), loop: { ...complete([]), caps } }) }, ...same },
    'daily-timers': { computer: { data: computer }, schedules: { data: base({ cron: { ...complete(dailyTimers), hand: [], caps }, exec: complete([]), curl: complete([]), loop: { ...complete([]), caps } }) }, ...same },
    empty: { computer: { data: computer }, schedules: { data: base({ cron: { ...complete([]), hand: [], caps }, exec: complete([]), curl: complete([]), loop: { ...complete([]), caps } }) }, ...same },
    loading: { computer: { data: computer }, schedules: { pending: true }, ...same },
    error: { computer: { data: computer }, schedules: { error: 'server' }, ...same },
    private: { computer: { data: computer }, schedules: { error: 'forbidden' }, ...same },
    stopped: { computer: { data: { name: atlas, status: 'stopped' } }, schedules: { pending: true }, ...same },
    // The computer is being made, or failed (the API's own status words).
    'computer-starting': { computer: { data: { name: atlas, status: 'creating' } }, schedules: { pending: true }, ...same },
    'computer-failed': { computer: { data: { name: atlas, status: 'failed' } }, schedules: { pending: true }, ...same },
    'no-computer': { computer: { data: null }, schedules: { pending: true }, ...same },
    // An account with no server: no free one for it, one it can have, in line for one, and an availability that could not be read.
    inLine: { computer: { data: null }, schedules: { pending: true }, ...same, others: NO_OTHERS, rules: buyerFixtures('inLine') },
    buyer: { computer: { data: null }, schedules: { pending: true }, ...same, others: NO_OTHERS, rules: buyerFixtures('buyer') },
    eligible: { computer: { data: null }, schedules: { pending: true }, ...same, others: NO_OTHERS, rules: buyerFixtures('eligible') },
    availabilityUnread: { computer: { data: null }, schedules: { pending: true }, ...same, others: NO_OTHERS, rules: buyerFixtures('availabilityUnread') },
    // The computer list is not known yet (no computer chosen): loading, then a failed read.
    'computers-loading': { computer: { pending: true }, schedules: { pending: true }, ...same },
    'computers-unknown': { computer: { error: 'server' }, schedules: { pending: true }, ...same },
    long: { computer: { data: computer }, schedules: { data: base({ cron: { ...complete([...entries, ...manyEntries]), hand, caps } }) }, ...same },
    // Some sources did not answer: the list is incomplete and says which.
    partial: {
      computer: { data: computer },
      schedules: { data: base({ curl: { ...missing('stopped'), saved: 2 }, exec: missing('old'), loop: { ...missing('private'), caps } }) },
      ...same,
    },
    // A source whose read failed: reading it again may list it, so its line offers that.
    'source-failed': { computer: { data: computer }, schedules: { data: base({ curl: missing('failed') }) }, ...same },
    // The agent's platform login is gone (restriction_unknown): its loops can't be read.
    'signed-out': { computer: { data: computer }, schedules: { data: base({ loop: { ...missing('signed_out'), caps } }) }, ...same },
    // The same refusal from an older agent, which does not say whether it is signed out.
    'sign-in-unsure': { computer: { data: computer }, schedules: { data: base({ loop: { ...missing('sign_in_unsure'), caps } }) }, ...same },
    // Nothing listed yet, and a source did not answer: still a way to add one, and its line offers Check again.
    'unread-empty': { computer: { data: computer }, schedules: { data: base({ cron: { ...complete([]), hand: [], caps }, exec: complete([]), curl: missing('failed'), loop: { ...complete([]), caps } }) }, ...same },
    // A new computer: the web request program was never used, so it stands still with nothing saved. Nothing is missing.
    'curl-unused': { computer: { data: computer }, schedules: { data: base({ cron: { ...complete([]), hand: [], caps }, exec: complete([]), curl: { state: 'stopped', complete: true, items: [] }, loop: { ...complete([]), caps } }) }, ...same },
    // Two web requests are saved in it, and it stands still: they do not run, and one press starts it.
    'curl-saved': {
      computer: { data: computer },
      schedules: { data: base({ cron: { ...complete([]), hand: [], caps }, exec: complete([]), curl: { ...missing('stopped'), saved: 2 }, loop: { ...complete([]), caps } }) },
      ...same,
      rules: [reply(routes.curlList, answers.ok({ items: [] }))],
    },
    // Nothing listed yet, and whether a stopped Curl has any saved could not be read: still a way to add one.
    'partial-empty': { computer: { data: computer }, schedules: { data: base({ cron: { ...complete([]), hand: [], caps }, exec: complete([]), curl: missing('stopped'), loop: { ...complete([]), caps } }) }, ...same },
    // A computer whose Curl program does not name the schedule on a job yet.
    'calls-old': { computer: { data: computer }, schedules: { data: base() }, ...same, calls: { data: sampleCalls(sampleWebCalls(NOW), true) } },
    'history-empty': { computer: { data: computer }, schedules: { data: base() }, ...same, 'history:cron:user/a1': { data: { runs: [] } } },
    'history-error': { computer: { data: computer }, schedules: { data: base() }, ...same, 'history:cron:user/a1': { error: 'server' } },
    // The newest run timed out and the kit kept its error as output, while the row's own last result (read earlier)
    // still says Worked: the failed-run line names the run History holds, and its output opens there.
    'history-timeout': { computer: { data: computer }, schedules: { data: base() }, ...same, 'history:cron:user/a1': { data: { runs: [{ id: 'h-timeout', at: NOW - 15 * HOUR, result: 'timeout', exit: null, tookMs: 30000, output: 'restic: Timed out after 30 s waiting for the repository lock' }, ...runs(24 * HOUR, 39 * HOUR, okRuns(5), 94000)] } } },
    // The newest run's `hoody` command had no login: the failed-run line says so, since Cron keeps no output.
    'history-sign-in': { computer: { data: computer }, schedules: { data: base() }, ...same, 'history:cron:user/a1': { data: { runs: [{ id: 'h-sign-in', at: NOW - 15 * HOUR, result: 'failed', exit: 77, tookMs: 900, needsSignIn: true }, ...runs(24 * HOUR, 39 * HOUR, okRuns(5), 94000)] } }, 'history:cron:root/a5': { data: { runs: [{ id: 'h-sign-in-root', at: NOW - 15 * HOUR, result: 'failed', exit: 77, tookMs: 900, needsSignIn: true }] } } },
    // Changes that do not end well: the row keeps the outcome until the user checks or dismisses it.
    'act-pending': { computer: { data: computer }, schedules: { data: base() }, ...same, act: { outcome: 'pending' } },
    'act-failed': { computer: { data: computer }, schedules: { data: base() }, ...same, act: { outcome: 'failed', code: 'disabled' } },
    'act-refused': { computer: { data: computer }, schedules: { data: base() }, ...same, act: { outcome: 'not_sent' } },
    // Core refuses a repeat press while an earlier try may have gone through.
    'act-readback': { computer: { data: computer }, schedules: { data: base() }, ...same, act: { outcome: 'not_sent', code: 'READ_BACK_FIRST' } },
    'act-slow': { computer: { data: computer }, schedules: { data: base() }, ...same, act: { outcome: 'done', delayMs: 4000 } },
    'save-pending': { computer: { data: computer }, schedules: { data: base() }, ...same, save: { outcome: 'pending' } },
    'save-failed': { computer: { data: computer }, schedules: { data: base() }, ...same, save: { outcome: 'failed', code: 'invalid' } },
    'save-slow': { computer: { data: computer }, schedules: { data: base() }, ...same, save: { outcome: 'done', delayMs: 60000 } },
    // The AI's answer about the time in a new task: words without a time, and one that is still to come.
    'time-none': { computer: { data: computer }, schedules: { data: base() }, ...same, readTime: { outcome: 'done', data: '{"repeat":"none"}' } },
    'time-slow': { computer: { data: computer }, schedules: { data: base() }, ...same, readTime: { outcome: 'done', data: '{"repeat":"none"}', delayMs: 60000 } },
    // A saved line from before the kit checked the hour: the editor opens on it and says which part is wrong.
    'preview-error': { computer: { data: computer }, schedules: { data: base({ cron: { ...complete([...entries, { user: 'user', id: 'a8', name: 'night-sweep', command: 'bash ~/bin/sweep.sh', schedule: '0 24 * * *', schedule_human: '', enabled: true, run_reports: true, next_runs: [] }]), hand, caps } }) }, ...same },
  },
});

/** Where the terminal page gate draws a state that is seen on a schedule's own detail or in the New schedule window, not on the list (StateOpen). */
export const stateOpens: Readonly<Record<string, StateOpen>> = {
  'history-timeout': { path: '?sel=cron%3Auser%2Fa1' },
  'history-sign-in': { path: '?sel=cron%3Auser%2Fa1' },
  'save-slow': { path: '?edit=new' },
  'time-none': { path: '?edit=new' },
  'time-slow': { path: '?edit=new' },
};
