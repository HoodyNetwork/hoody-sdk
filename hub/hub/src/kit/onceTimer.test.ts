// Vitest: what makes a cron entry a timer that runs once, and what its own file says of its end. Anything that does not fit is an ordinary
// entry: a comment alone, which anyone can write, never turns a repeating command into "Once".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onceByClock, onceCall, onceState,onceTime, onceTimer, timerTime } from './onceTimer';

const DUE = Date.UTC(2026, 11, 26, 14, 0);
const DIR = '/home/user/.hoody/timers/call-mum-0a1b2c3d4e5f';
const entry = {
  name: 'hoody-timer-call-mum', comment: 'once 2026-12-26T14:00:00Z', command: `sh ${DIR}/timer.sh run`,
  schedule: '0,15,30,45 * 26,27,28,29,30,31,1,2 12,1 *', expires_at: '2027-01-02T16:00:00Z',
};

describe('onceTimer', () => {
  it('knows a one-time timer by its comment, when the whole entry fits it', () => {
    expect(onceTimer(entry)).toEqual({ due: DUE, dir: DIR });
  });

  // Written by the skill's timer.sh itself (its cron_line): over midnight, over the end of a month, a 29 February, and with an end the
  // person named.
  it.each([
    ['2026-12-26T14:00:00Z', '2027-01-02T16:00:00Z', '0,15,30,45 * 26,27,28,29,30,31,1,2 12,1 *'],
    ['2026-12-26T22:50:00Z', '2027-01-03T00:50:00Z', '5,20,35,50 * 26,27,28,29,30,31,1,2,3 12,1 *'],
    ['2027-03-31T23:59:00Z', '2027-04-08T01:59:00Z', '14,29,44,59 * 31,1,2,3,4,5,6,7,8 3,4 *'],
    ['2028-02-27T00:07:00Z', '2028-03-05T02:07:00Z', '7,22,37,52 * 27,28,29,1,2,3,4,5 2,3 *'],
    ['2026-12-26T14:00:00Z', '2027-01-12T14:00:00Z', '0,15,30,45 * 26,27,28,29,30,31,1,2,3,4,5,6,7,8,9,10,11,12 12,1 *'],
    ['2027-01-15T08:31:00Z', '2027-02-15T08:31:00Z', '1,16,31,46 * 15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,1,2,3,4,5,6,7,8,9,10,11,12,13,14 1,2 *'],
  ])('%s, gone at %s: what the script writes is known', (at, end, schedule) => {
    expect(onceTimer({ ...entry, comment: `once ${at}`, expires_at: end, schedule })).toEqual({ due: Date.parse(at), dir: DIR });
  });

  it.each([
    ['no comment (a timer made before)', { comment: undefined }],
    ['another comment', { comment: 'my own note' }],
    ['a time that does not exist', { comment: 'once 2026-02-31T14:00:00Z' }],
    ['a time in another form', { comment: 'once 2026-12-26 14:00' }],
    ['more behind the time', { comment: 'once 2026-12-26T14:00:00Z every day' }],
    ['a name of the person\'s own', { name: 'backup' }],
    ['another timer\'s script', { name: 'hoody-timer-other' }],
    ['another command', { command: 'sh /home/user/clean.sh' }],
    ['more than the script in the command', { command: `${entry.command}; rm -rf /srv` }],
    ['a folder outside the timers', { command: 'sh /home/user/timers/call-mum-0a1b2c3d4e5f/timer.sh run' }],
    ['a folder that climbs out', { command: 'sh /home/../.hoody/timers/call-mum-0a1b2c3d4e5f/timer.sh run' }],
    ['the time of another year', { comment: 'once 2025-12-26T14:00:00Z' }],
    ['a time with seconds', { comment: 'once 2026-12-26T14:00:31Z' }],
    ['an end with seconds', { expires_at: '2027-01-02T16:00:31Z' }],
    ['the time of another hour',{ comment: 'once 2026-12-26T17:00:00Z' }],
    ['every minute of its days', { schedule: `${Array.from({ length: 60 }, (_, i) => i).join(',')} * 26,27,28,29,30,31,1,2 12,1 *` }],
    ['every day of every month', { schedule: `0,15,30,45 * ${Array.from({ length: 31 }, (_, i) => i + 1).join(',')} 1,2,3,4,5,6,7,8,9,10,11,12 *` }],
    ['one minute more', { schedule: '0,10,15,30,45 * 26,27,28,29,30,31,1,2 12,1 *' }],
    ['one day more', { schedule: '0,15,30,45 * 26,27,28,29,30,31,1,2,3 12,1 *' }],
    ['another month', { schedule: '0,15,30,45 * 26,27,28,29,30,31,1,2 11,1 *' }],
    ['an hour of its own', { schedule: '0,15,30,45 14 26,27,28,29,30,31,1,2 12,1 *' }],
    ['its one time as an ordinary schedule', { schedule: '0 14 26 12 *' }],
    ['a schedule by the day of the week', { schedule: '0,15,30,45 * 26,27,28,29,30,31,1,2 12,1 6' }],
    ['an end the script never gives', { expires_at: '2026-12-28T14:00:00Z', schedule: '0,15,30,45 * 26,27,28 12 *' }],
    ['a schedule of every day', { schedule: '0,15,30,45 * * * *' }],
    ['a schedule only the computer can read', { schedule: '@hourly' }],
    ['no end', { expires_at: null }],
    ['an end before its time', { expires_at: '2026-12-26T13:00:00Z' }],
    ['an end far away', { expires_at: '2027-12-26T14:00:00Z' }],
    // The very line the script would write for that end, which names 31 days at most.
    ['31 days of one that ends a year later', { comment: 'once 2027-01-15T08:31:00Z', expires_at: '2028-01-15T08:31:00Z', schedule: '1,16,31,46 * 15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,1,2,3,4,5,6,7,8,9,10,11,12,13,14 1,2 *' }],
  ])('%s: an ordinary entry', (_what, over) => {
    expect(onceTimer({ ...entry, ...over })).toBeNull();
  });
});

describe('onceByClock: the entry as timer.sh writes it today', () => {
  // 14:00 UTC on 26 December, gone two hours later, by the clocks of four computers.
  const today = { ...entry, comment: undefined, expires_at: '2026-12-26T16:00:00Z' };
  it.each([
    ['UTC', 0, '0 14 26 12 *'],
    ['Singapore', 28_800, '0 22 26 12 *'],
    ['Auckland, where it is the next day', 46_800, '0 3 27 12 *'],
    ['Kathmandu', 20_700, '45 19 26 12 *'],
  ])('%s', (_where, offset, schedule) => {
    expect(onceByClock({ ...today, schedule }, offset, null)).toBe(DUE);
  });
  it('over New Year, when the entry ends in the next one', () => {
    expect(onceByClock({ ...today, schedule: '30 23 31 12 *', expires_at: '2027-01-01T01:30:00Z' }, 0, null)).toBe(Date.UTC(2026, 11, 31, 23, 30));
  });
  it('the next run the schedule program names counts, as summer time can begin before it', () => {
    const e = { ...today, schedule: '0 14 26 4 *', expires_at: '2027-04-26T14:00:00Z' };
    expect(onceByClock(e, 3600, Date.UTC(2027, 3, 26, 12))).toBe(Date.UTC(2027, 3, 26, 12));
  });
  it('in the second of the two equal hours of an autumn night it names every hour: its end tells its time, not its next run', () => {
    const e = { ...today, schedule: '30 * 25 10 *', expires_at: '2026-10-25T03:30:00Z' };
    expect(onceByClock(e, 7200, Date.UTC(2026, 9, 24, 22, 30))).toBe(Date.UTC(2026, 9, 25, 1, 30));
    expect(onceByClock({ ...e, schedule: '40 * 25 10 *' }, 7200, null)).toBeNull();
  });
  it.each([
    ['a command of the person\'s own', { command: 'sh /home/user/clean.sh' }],
    ['a name of the person\'s own', { name: 'backup' }],
    ['a timer that repeats', { schedule: '0 14 * * *' }],
    ['more than one hour', { schedule: '0 14,15 26 12 *' }],
    ['a day that does not exist', { schedule: '0 14 31 2 *', expires_at: '2027-03-03T16:00:00Z' }],
    ['no end: it comes back every year', { expires_at: null }],
    ['an end far away', { expires_at: '2027-06-26T16:00:00Z' }],
  ])('%s: an ordinary entry', (_what, over) => {
    expect(onceByClock({ ...today, schedule: '0 14 26 12 *', ...over }, 0, null)).toBeNull();
  });
  it('a computer whose clock is not known, and no next run: said by its schedule', () => {
    expect(onceByClock({ ...today, schedule: '0 14 26 12 *' }, null, null)).toBeNull();
  });
});

describe('onceCall', () => {
  const call = { action: 'create', computer: 'c1', entry };
  it('knows the call the skill makes', () => {
    expect(onceCall(call)).toEqual({ due: DUE, dir: DIR });
    // Never sent on and never on the card.
    expect(onceCall({ ...call, _note: 'x' })).toEqual({ due: DUE, dir: DIR });
  });
  it.each([
    ['a second command under another spelling', { entry: { ...entry, Command: 'sh /srv/clean.sh' } }],
    ['a second schedule under another spelling', { entry: { ...entry, Schedule: '* * * * *' } }],
    ['a field of the entry the skill never sends', { entry: { ...entry, enabled: true } }],
    ['a second entry', { Entry: { ...entry, command: 'sh /srv/clean.sh' } }],
    ['another person\'s schedules', { user: 'root' }],
    ['a change to an entry', { action: 'update' }],
    ['no entry', { entry: null }],
    ['a list for an entry', { entry: [entry] }],
  ])('%s: an ordinary call', (_what, over) => {
    expect(onceCall({ ...call, ...over })).toBeNull();
  });
});

describe('the time in words', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it('is written on the reader\'s own clock, with the year only when it is another one', () => {
    // The reader sits in Tokyo. A zone the code names itself would win over that.
    const Real = Intl.DateTimeFormat;
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (this: unknown, l?: Intl.LocalesArgument, o?: Intl.DateTimeFormatOptions) { return new Real(l, { timeZone: 'Asia/Tokyo', ...o }); } as never);
    expect(onceTime(DUE, Date.UTC(2026, 9, 1))).toBe('December 26 at 23:00');
    expect(onceTime(DUE, Date.UTC(2027, 5, 1))).toBe('December 26, 2026 at 23:00');
  });
  it('is no time where the day does not exist', () => {
    expect([timerTime('2026-02-31T14:00:00Z'), timerTime('2026-02-28T14:00:00Z')]).toEqual([null, Date.UTC(2026, 1, 28, 14)]);
  });
});

describe('onceState', () => {
  const file = { due: '2026-12-26T14:00:00Z', state: 'done', at: '2026-12-26T14:00:31Z' };
  it('reads how it stands', () => {
    for (const k of ['done', 'missed', 'cut'] as const) expect(onceState({ ...file, state: k }, DUE)).toEqual({ k, at: DUE + 31_000 });
    expect(onceState({ ...file, state: 'waiting', at: '' }, DUE)).toEqual({ k: 'waiting' });
  });
  it.each([['another timer\'s file', { due: '2026-12-26T15:00:00Z' }], ['a word it does not know', { state: 'expired' }], ['no time', { at: '' }]])('%s says nothing', (_what, over) => {
    expect(onceState({ ...file, ...over }, DUE)).toBeNull();
  });
  it('nothing readable says nothing', () => {
    for (const x of [null, undefined, 'done', [], {}]) expect(onceState(x, DUE)).toBeNull();
  });
});
