// Vitest: a timer that runs once, in Schedules. Its entry rings every 15 minutes for a week, and none of that may show: the row says when it
// is due, then "Done" or "Missed" with its time, and nothing that looks like a run still to come. Its end is known only from the timer's own
// file (live.ts onceStates); a file that can't be read is no news, and an entry that says nothing of itself reads as before.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { onceTime } from '@kit/pure';
import { onceEntries } from './fixtures';
import { type Call, type ReadName, loadSchedules } from './live';
import { merge, model, type Model, nextAt, proofOf, type SchedRow } from './logic';
import page from './page';
import { agoText, nextShort, zoneOf } from './parts/words';
import strings from './strings.en.json';

const DUE = Date.UTC(2026, 11, 26, 14, 0);
const HOUR = 3_600_000;
const ID = '0a1b2c3d-0000-4000-8000-00000000000a';
const entry = (over: object = {}) => ({
  type: 'managed', user: 'user', id: ID, name: 'hoody-timer-call-mum', comment: 'once 2026-12-26T14:00:00Z', command: 'sh /home/user/.hoody/timers/call-mum-0a1b2c3d4e5f/timer.sh run',
  schedule: '0,15,30,45 * 26,27,28,29,30,31,1,2 12,1 *', schedule_human: 'Every 15 minutes on these days', expires_at: '2027-01-02T16:00:00Z', enabled: true, run_reports: true,
  next_runs: ['2026-12-26T14:00:00Z', '2026-12-26T14:15:00Z', '2026-12-26T14:30:00Z'], ...over,
});
const w = { asked: [] as string[], file: null as unknown };
beforeEach(() => { w.asked = []; w.file = null; });
/** The page's own load, `now` read from the clock given, and what it makes of the one entry for a reader in `mine`. */
async function read(now: () => number, over: object = {}, runs: object[] = [], mine = 'Europe/Berlin'): Promise<Model> {
  const answers: Partial<Record<ReadName, unknown>> = {
    overview: { programs: [] }, health: {}, info: { features: ['entries_all', 'run_now'], utc_offset_seconds: 28800 }, entries: { total: 1, entries: [entry(over)] }, runs: { runs }, execList: { schedules: [] },
  };
  const call: Call = (name, input) => {
    if (name !== 'once') return Promise.resolve(answers[name] ?? {});
    w.asked.push([input?.params?.parts].flat().join('/'));
    return w.file instanceof Error || (w.file as { status?: number } | null)?.status ? Promise.reject(w.file as Error) : Promise.resolve(w.file);
  };
  return model(await loadSchedules(call, () => Promise.resolve({ supported: [] }), now), mine);
}
const row = async (now: number, over: object = {}, runs: object[] = []): Promise<SchedRow> => (await read(() => now, over, runs)).rows[0]!;
const ran = (over: object) => [{ user: 'user', entry_id: ID, run_id: 'r1', status: 'finished', exit_code: 1, started_at: '2026-12-26T14:15:00Z', finished_at: '2026-12-26T14:15:01Z', ...over }];
const file = (state: string, at = '') => ({ due: '2026-12-26T14:00:00Z', state, at });

describe('the row', () => {
  it('before its time: due then, once, and its file is not read', async () => {
    const r = await row(DUE - HOUR);
    expect(r).toMatchObject({ sched: { once: DUE, zone: 'mine' }, next: { at: DUE }, upcoming: [DUE], last: { k: 'not_yet' }, can: { pause: true, del: true } });
    expect(r.sched.expr ?? r.sched.human ?? r.sched.preset).toBeUndefined();
    expect(r.can.history ?? r.can.edit ?? r.can.run).toBeUndefined();
    expect(w.asked).toEqual([]);
  });

  it.each([['done', DUE + 31_000], ['missed', DUE], ['cut', DUE + 31_000]] as const)('%s: over, with its time, no next run and nothing left to pause', async (state, at) => {
    w.file = file(state, '2026-12-26T14:00:31Z');
    const r = await row(DUE + 3 * HOUR);
    expect(w.asked).toEqual(['home/user/.hoody/timers/call-mum-0a1b2c3d4e5f/once.json']);
    expect(r).toMatchObject({ next: { k: 'over' }, upcoming: [], last: { k: `once_${state}`, at }, paused: false, attention: false, goes: Date.UTC(2027, 0, 2, 16, 0) });
    expect(r.can).toEqual({ pause: false, del: true });
  });

  it('due and not settled yet: due now, never the entry\'s next look', async () => {
    w.file = file('waiting');
    expect(await row(DUE + 5 * 60_000)).toMatchObject({ next: { k: 'due' }, upcoming: [], last: { k: 'once_open' }, can: { pause: true } });
  });

  it('"due now" ends when no run can come late any more: an hour, and the ring after it', async () => {
    w.file = file('waiting');
    const at = async (minutes: number) => { const { next, last } = await row(DUE + minutes * 60_000); return [next, last]; };
    expect(await at(74)).toEqual([{ k: 'due' }, { k: 'once_open' }]);
    expect(await at(75)).toEqual([{ k: 'unknown' }, { k: 'once_open' }]);
    expect(await at(3 * 24 * 60)).toEqual([{ k: 'unknown' }, { k: 'once_open' }]);
  });

  it.each([['failed', {}], ['lost', { status: 'lost' }]] as const)('not settled and its last run %s: that is said at every hour, and it needs a look', async (k, over) => {
    w.file = file('waiting');
    for (const hours of [0.25, 1, 24, 72]) expect(await row(DUE + hours * HOUR, {}, ran(over))).toMatchObject({ last: { k }, attention: true });
    // A later run that ended well, or the timer's own end, and it is over with.
    expect(await row(DUE + HOUR, {}, ran({ ...over, status: 'finished', exit_code: 0 }))).toMatchObject({ last: { k: 'once_open' }, attention: false });
    w.file = file('done', '2026-12-26T14:15:31Z');
    expect(await row(DUE + HOUR, {}, ran(over))).toMatchObject({ last: { k: 'once_done' }, attention: false });
  });

  it('the reader\'s clock is two hours slow: a run after its time says that it has come, and its file is read', async () => {
    w.file = file('done', '2026-12-26T14:00:31Z');
    expect(await row(DUE - 2 * HOUR, {}, ran({ exit_code: 0 }))).toMatchObject({ next: { k: 'over' }, last: { k: 'once_done' } });
    w.file = file('waiting');
    expect(await row(DUE - 2 * HOUR, {}, ran({ exit_code: 0 }))).toMatchObject({ next: { k: 'due' }, last: { k: 'once_open' } });
  });

  it('due now, it stands before what comes later', async () => {
    w.file = file('waiting');
    const due = await row(DUE + 5 * 60_000);
    const later = (at: number): SchedRow => ({ ...due, key: `cron:user/${at}`, next: { at } });
    const [soon, tomorrow] = [later(DUE + HOUR), later(DUE + 26 * HOUR)];
    expect(merge([tomorrow, soon, due]).map((r) => r.key)).toEqual([due.key, soon.key, tomorrow.key]);
    expect(nextAt(due)).toBe(DUE);
  });

  it('a run that ended while the list was read is just over, never still to come', () => {
    expect(agoText(DUE + 8000, DUE)).toBe(agoText(DUE, DUE));
    expect(agoText(DUE - 3 * HOUR, DUE)).toBe('3 hours ago');
    // Counted as on every page: an hour from 60 minutes on.
    expect(agoText(DUE - HOUR, DUE)).toBe('1 hour ago');
  });

  it.each([['no file', { status: 404 }], ['a program that does not answer', { status: 502 }], ['a file of another timer', { ...file('done', '2026-12-26T14:00:31Z'), due: '2026-12-25T14:00:00Z' }]])('%s: once, and nothing about its end', async (_what, answer) => {
    w.file = answer;
    const r = await row(DUE + HOUR, {}, ran({ exit_code: 0 }));
    expect(r).toMatchObject({ sched: { once: DUE }, next: { k: 'unknown' }, last: { k: 'unknown' } });
  });

  it('paused, it says so; and over, it is not "paused" any more', async () => {
    w.file = file('waiting');
    expect(await row(DUE - HOUR, { enabled: false })).toMatchObject({ next: { k: 'paused' }, paused: true });
    w.file = file('missed', '2026-12-26T17:15:00Z');
    expect(await row(DUE + 4 * HOUR, { enabled: false })).toMatchObject({ next: { k: 'over' }, paused: false });
  });

  it('its entry past its end before anything was settled: ended, never "due now", and nothing left to pause', async () => {
    w.file = file('waiting');
    const r = await row(DUE + 9 * 24 * HOUR, { expired: true, next_runs: [] });
    expect(r).toMatchObject({ next: { k: 'expired' }, upcoming: [], last: { k: 'unknown' }, paused: false, can: { pause: false, del: true } });
    // Settled, it is over, and how it ended counts.
    w.file = file('done', '2026-12-26T14:00:31Z');
    expect(await row(DUE + 9 * 24 * HOUR, { expired: true })).toMatchObject({ next: { k: 'over' }, last: { k: 'once_done' } });
  });

  it('says when its entry goes only while that is still to come', async () => {
    w.file = file('done', '2026-12-26T14:00:31Z');
    const goes = Date.UTC(2027, 0, 2, 16, 0);
    expect([(await row(goes - HOUR)).goes, (await row(goes + HOUR)).goes]).toEqual([goes, undefined]);
  });

  it.each([true, false])('a press on its switch whose answer was lost is proven by the entry, also once the timer is over (on: %s)', async (enabled) => {
    const before = await row(DUE - HOUR);
    w.file = file('done', '2026-12-26T14:00:31Z');
    const after = await read(() => DUE + HOUR, { enabled });
    expect(after.rows[0]!.paused).toBe(false);
    expect([true, false].map((on) => proofOf(after, before, { act: 'pause', enabled: on }))).toEqual(enabled ? ['proven', 'unproven'] : ['unproven', 'proven']);
  });

  it('falls due while the list is read: still to come in this list, never due with its file not asked for', async () => {
    let at = DUE - 1;
    expect((await read(() => at++)).rows[0]).toMatchObject({ next: { at: DUE }, last: { k: 'not_yet' } });
    expect(w.asked).toEqual([]);
  });

  it.each([['failed', {}], ['lost', { status: 'lost' }]] as const)('its file says nothing and its last look %s: that is said, and it needs a look', async (k, over) => {
    w.file = { status: 404 };
    expect(await row(DUE + HOUR, {}, ran(over))).toMatchObject({ next: { k: 'unknown' }, last: { k }, attention: true });
  });

  it('counts as failed today by the reader\'s own day', async () => {
    w.file = { status: 404 };
    // 26 December, ten in the evening in New York; the computer's own clock says 27 December, eleven in the morning.
    const now = () => Date.UTC(2026, 11, 27, 3, 0);
    expect((await read(now, {}, ran({}), 'America/New_York')).failedToday).toBe(1);
    expect((await read(now, {}, ran({}), 'Asia/Tokyo')).failedToday).toBe(0);
  });

  it('its next run is written on the reader\'s own clock', async () => {
    const r = await row(DUE - 3 * HOUR);
    const zone = { offset: 28_800, mine: 'America/New_York' };
    const t = (() => '') as unknown as Parameters<typeof nextShort>[0];
    expect(nextShort(t, r, DUE - 3 * HOUR, zone)?.clock).toBe('09:00');
    expect(zoneOf(zone, r.sched.zone)).toBe('America/New_York');
  });

  it('as timers are made today, one line by the computer\'s clock: once, at its time, with its history', async () => {
    const today = { comment: null, schedule: '0 22 26 12 *', expires_at: '2026-12-26T16:00:00Z' };
    const r = await row(DUE - HOUR, { ...today, next_runs: ['2026-12-26T14:00:00Z'] });
    expect(r).toMatchObject({ sched: { once: DUE, zone: 'mine' }, next: { at: DUE }, upcoming: [DUE], can: { history: true, pause: true, del: true } });
    expect(await row(DUE + HOUR, { ...today, next_runs: [] }, ran({ exit_code: 0 }))).toMatchObject({ sched: { once: DUE }, upcoming: [], last: { k: 'chat' } });
    expect(w.asked).toEqual([]);
  });

  it('the second of two equal hours in autumn: its line names every hour of that day, and its next run is its time', async () => {
    const every = { comment: null, schedule: '0 * 26 12 *', expires_at: '2026-12-26T16:00:00Z', next_runs: ['2026-12-26T12:00:00Z', '2026-12-26T13:00:00Z', '2026-12-26T14:00:00Z'] };
    expect(await row(DUE - 3 * HOUR, every)).toMatchObject({ sched: { once: DUE }, next: { at: DUE }, upcoming: [DUE] });
    expect(await row(DUE + HOUR / 2, { ...every, next_runs: ['2026-12-26T15:00:00Z'] })).toMatchObject({ next: { k: 'none' }, upcoming: [] });
    expect(await row(DUE - 3 * HOUR, { ...every, enabled: false })).toMatchObject({ next: { k: 'paused' }, upcoming: [] });
  });

  it('an entry that says nothing of itself reads as before', async () => {
    const r = await row(DUE - HOUR, { comment: null });
    expect(r).toMatchObject({ sched: { human: 'Every 15 minutes on these days' }, last: { k: 'none_since' }, can: { history: true, pause: true } });
    expect(r.upcoming).toHaveLength(3);
  });
});

describe('the page', () => {
  beforeAll(async () => { await import('./view'); }, 60_000);
  const open = async (key: string) => {
    await renderPage(page, { state: 'once-timers', path: `/schedules?sel=${encodeURIComponent(`timer:user/${key}`)}` });
    return within(await screen.findByRole('region', { name: /detail/i }));
  };
  it('a command, whose times move with the computer\'s zone, leads to where the zone is changed', async () => {
    await renderPage(page, { path: '/schedules?sel=cron%3Auser%2Fa3' });
    const pane = within(await screen.findByRole('region', { name: /detail/i }));
    expect(await pane.findByRole('button', { name: strings['d.zoneChangeName'] })).toBeInTheDocument();
  });

  it('one that is due now does not hide which comes next', async () => {
    await renderPage(page, { state: 'once-timers', path: '/schedules' });
    // The one that is due says so (never "a minute ago": it has not run), and the next one stands under it with its day.
    const due = await screen.findByText(strings['bf.due']);
    const list = within(due.closest('ul')!);
    expect(list.getByRole('button', { name: 'renew-the-certificate' }).closest('li')).toHaveTextContent('tomorrow');
  });

  const due = (id: string) => Date.parse(onceEntries.find((e) => e.id === id)!.comment!.slice(5));

  it('a missed one: "Once" and its time, "Missed", why it stays, and no history of the looks', async () => {
    const pane = await open('o3');
    expect(pane.getByText(strings['p.once'].replace('{{at}}', onceTime(due('o3'))))).toBeInTheDocument();
    expect(pane.getByText(new RegExp(`^${strings['last.once_missed']} · \\S.*\\d\\d:\\d\\d`))).toBeInTheDocument();
    expect(pane.getByText(strings['next.over'])).toBeInTheDocument();
    expect(pane.getByText(strings['once.missed'])).toBeInTheDocument();
    expect(pane.queryByText(strings['detail.history'])).toBeNull();
    expect(pane.queryByRole('switch')).toBeNull();
    expect(pane.getByText(strings['detail.advanced'])).toBeInTheDocument();
    expect(pane.queryByText(strings['e.expr'])).toBeNull();
    expect(pane.queryByText(/\d+,\d+,\d+,\d+ \*/)).toBeNull();
  });

  it('one still to come can be paused', async () => {
    const pane = await open('o1');
    expect(pane.getByRole('switch')).toBeInTheDocument();
    expect(pane.queryByText(strings['next.over'])).toBeNull();
    // Its time is on the reader's own clock, so nothing is said of the computer's.
    expect(pane.queryByText(strings['tip.zoneSystem'])).toBeNull();
  });
});
