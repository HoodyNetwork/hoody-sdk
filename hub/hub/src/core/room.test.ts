// drawn: the slow check hangs on hooks mounting, timers and the tab being in sight
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, api, bootFixtureCore, computerStatsRoute, keepRoom, memoryLevel, noteMemory, projectStatsRoute, reply, resetRoomCheck, roomRound, roomSaid, serverRooms, serverRuntimeRoute, serversRoute, settleGone, settleRooms, useRooms, useRoomWatch, type FixtureRule, type RoomRow } from './index';
import { ROOM_EVERY_MS, ROOM_START_MS } from './room';

const GB = 1024 ** 3;
const id = (c: string) => c.repeat(24);
const P = id('a'), Q = id('b'), S = id('c'), T = id('d');
const row = (c: string, o: Partial<RoomRow> = {}): RoomRow => ({ id: id(c), project_id: P, server_id: S, status: 'running', ...o });
const disk = (c: string, used: number, total = 75) => ({ id: id(c), disk: { root: { usage: used * GB, total: total * GB } } });

let sent: string[] = [];
function boot(o: { stats?: Record<string, unknown[]>; runtime?: FixtureRule; servers?: unknown[]; fail?: boolean; realm?: string | undefined } = {}) {
  sent = [];
  const log = <T,>(name: string, v: T) => { sent.push(name); return v; };
  bootFixtureCore({ ...(o.realm ? { realm: o.realm } : {}), rules: [
    o.runtime ?? reply(serverRuntimeRoute, () => log('runtime', answers.refused(503, 'RUNTIME_UNAVAILABLE'))),
    reply(serversRoute, () => log('servers', answers.ok({ data: o.servers ?? [] }))),
    reply(projectStatsRoute, (r) => {
      const pid = r.path.includes(Q) ? Q : P;
      return log('stats ' + pid[0], o.fail ? answers.refused(502, 'COMPUTER_HOST_COMMAND_FAILED') : answers.ok({ data: { stats: o.stats?.[pid] ?? [] } }));
    }),
    reply(computerStatsRoute, () => log('one', answers.ok({ data: disk('1', 70) }))),
  ] });
}
const yes = () => true;
const stats = () => sent.filter((x) => x.startsWith('stats'));
beforeEach(() => { resetRoomCheck(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('the room of a server', () => {
  it('adds up all its computers, a stopped one too: each alone would look fine', () => {
    boot();
    keepRoom([disk('1', 40), disk('2', 30)]);
    const [room] = serverRooms([row('1'), row('2', { status: 'stopped' })]);
    expect(room).toMatchObject({ server: S, used: 70 * GB, total: 75 * GB, free: 5 * GB, exact: false, level: 'low' });
  });

  it('a whole machine has no size of its own, and an ended server no room', () => {
    boot();
    keepRoom([disk('1', 40, 0), disk('2', 74)]);
    expect(serverRooms([row('1')])).toEqual([]);
    expect(serverRooms([row('2', { server_expired: true })])).toEqual([]);
  });

  it('a part that shows only how full a server is, is not drawn for a reading that leaves that as it was', async () => {
    boot();
    vi.useFakeTimers();
    keepRoom([disk('1', 40)]);
    const rows = [row('1')];
    renderHook(() => useRoomWatch(rows, id('f')));
    let draws = 0;
    const shown = renderHook(() => { draws++; return useRooms((r) => r.level); });
    const all = renderHook(() => useRooms());
    const before = draws;
    await act(async () => { keepRoom([disk('1', 41)]); await vi.advanceTimersByTimeAsync(500); });
    expect(all.result.current[0]?.used).toBe(41 * GB);
    expect(draws).toBe(before);
    await act(async () => { keepRoom([disk('1', 74.5)]); await vi.advanceTimersByTimeAsync(500); });
    expect(shown.result.current[0]?.level).toBe('full');
    expect(draws).toBe(before + 1);
  });

  it('a part of one server is not drawn for another one, and sees at once what it begins to show', async () => {
    boot();
    vi.useFakeTimers();
    keepRoom([disk('1', 40), disk('2', 40)]);
    const rows = [row('1'), row('2', { server_id: T })];
    renderHook(() => useRoomWatch(rows, id('f')));
    let draws = 0;
    const part = renderHook(({ used }: { used: boolean }) => { draws++; return useRooms((r) => r.server === S && (used ? r.used : r.level)); }, { initialProps: { used: false } });
    const before = draws;
    await act(async () => { keepRoom([disk('2', 74.5), disk('1', 41)]); await vi.advanceTimersByTimeAsync(500); });
    expect(draws).toBe(before);
    part.rerender({ used: true });
    expect(part.result.current.find((r) => r.server === S)?.used).toBe(41 * GB);
  });

  it('a running computer read long ago is not known any more', () => {
    boot();
    vi.useFakeTimers({ toFake: ['Date'] });
    keepRoom([disk('1', 74)]);
    vi.setSystemTime(Date.now() + 2 * 60 * 60_000);
    expect(serverRooms([row('1')])).toEqual([]);
  });

  it('one that was asked while it ran and has stopped since is asked again at once, then not for a day', async () => {
    boot({ stats: { [P]: [disk('1', 40)], [Q]: [disk('2', 30)] } });
    vi.useFakeTimers({ toFake: ['Date'] });
    const both = [row('1'), row('2', { project_id: Q })];
    renderHook(() => useRoomWatch(both, id('f'))).unmount();
    await roomRound(both, () => true, 0);
    sent.length = 0;
    vi.setSystemTime(Date.now() + 3 * 60 * 60_000);
    const later = [row('1'), row('2', { project_id: Q, status: 'stopped' })];
    renderHook(() => useRoomWatch(later, id('f'))).unmount();
    await roomRound(later, () => true, 0);
    expect(stats()).toContain('stats b');
    expect(serverRooms(later)[0]).toMatchObject({ level: 'low', told: 'low', good: true });
    sent.length = 0;
    vi.setSystemTime(Date.now() + 60 * 60_000);
    await roomRound(later, () => true, 0);
    expect(stats()).toEqual(['stats a']);
  });

  it('one that stopped while the Hub was open keeps its reading for days; one found off is read anew', () => {
    boot();
    vi.useFakeTimers({ toFake: ['Date'] });
    keepRoom([disk('1', 74), disk('2', 74)]);
    const off = [row('1', { status: 'stopped' })];
    renderHook(() => useRoomWatch(off, id('f'))).unmount();
    vi.setSystemTime(Date.now() + 2 * 24 * 60 * 60_000);
    const late = [...off, row('2', { status: 'stopped', server_id: id('d') })];
    renderHook(() => useRoomWatch(late, id('f'))).unmount();
    expect(serverRooms(late).map((r) => r.server)).toEqual([S]);
  });

  it('is learnt from the read a computer makes when it is opened', async () => {
    boot();
    await api(computerStatsRoute, { params: { id: id('1') } });
    expect(serverRooms([row('1')])[0]?.level).toBe('low');
  });
});

describe('one round', () => {
  it('asks one request for each project, never a computer, and nothing for those that are off', async () => {
    boot({ stats: { [P]: [disk('1', 40), disk('2', 30)] } });
    await roomRound([row('1'), row('2'), row('3', { status: 'stopped', project_id: Q, server_id: T })], yes, 0);
    expect(stats()).toEqual(['stats a']);
    expect(sent).not.toContain('one');
    expect(serverRooms([row('1'), row('2')])[0]?.level).toBe('low');
  });

  it('nothing runs: no request at all', async () => {
    boot();
    expect(await roomRound([row('1', { status: 'stopped' })], yes, 0)).toBe(0);
    expect(sent).toEqual([]);
  });

  it('asks shared servers for their own figure once; without it the sum is used', async () => {
    boot({ stats: { [P]: [disk('1', 40)], [Q]: [disk('2', 40)] } });
    const rows = [row('1'), row('2', { project_id: Q, server_id: T })];
    await roomRound(rows, yes, 0);
    await roomRound(rows, yes, 0);
    expect(sent.filter((x) => x === 'runtime')).toHaveLength(1);
    expect(stats()).toEqual(['stats a', 'stats b']);
  });

  it("takes the server's own figure where there is one, by the id of its rental, and then no project", async () => {
    let asked = '';
    boot({
      servers: [{ id: id('e'), server_id: S, server: { is_vm: false } }],
      runtime: reply(serverRuntimeRoute, (r) => { asked = r.path; return answers.ok({ data: { scope: 'server', storage: { used_bytes: 950 * GB, total_bytes: 957 * GB } } }); }),
    });
    await roomRound([row('1')], yes, 0);
    expect(asked).toContain(id('e'));
    expect(stats()).toEqual([]);
    expect(serverRooms([row('1')])[0]).toMatchObject({ exact: true, free: 7 * GB, level: 'low' });
  });

  it('an answer without a reading is not asked for again in the same turn', async () => {
    boot();
    for (let i = 0; i < 4; i++) await roomRound([row('1')], yes, 0);
    expect(stats()).toHaveLength(1);
  });

  it('a sign-in that may not ask for servers is not asked with again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let asked = 0;
    boot({ servers: [{ id: id('e'), server_id: S, server: { is_vm: false } }], runtime: reply(serverRuntimeRoute, () => { asked++; return answers.refused(403, 'INSUFFICIENT_PERMISSIONS'); }) });
    for (let i = 0; i < 6; i++) { await roomRound([row('1')], yes, 0); vi.setSystemTime(Date.now() + ROOM_EVERY_MS); }
    expect(asked).toBe(1);
    expect(sent.filter((x) => x === 'servers')).toHaveLength(1);
  });

  it('what another tab has just read is not asked again', async () => {
    boot();
    keepRoom([disk('1', 40)]);
    await roomRound([row('1')], yes, 0);
    expect(stats()).toEqual([]);
  });

  it('after a failure tries once in a turn, and rests for hours after the third', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    boot({ fail: true });
    const later = (ms: number) => { vi.setSystemTime(Date.now() + ms); };
    for (let i = 0; i < 4; i++) await roomRound([row('1')], yes, 0);
    expect(stats()).toHaveLength(1);
    for (let i = 0; i < 6; i++) { later(ROOM_EVERY_MS); await roomRound([row('1')], yes, 0); }
    expect(stats()).toHaveLength(3);
    later(6 * 60 * 60_000);
    await roomRound([row('1')], yes, 0);
    expect(stats()).toHaveLength(4);
  });

  it('a host that could not be read (0 of 0) leaves the last reading, and the project is asked again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    boot({ stats: { [P]: [{ id: id('1'), status: 'Unknown', memory: null, disk: { root: { total: 0, usage: 0 } } }] } });
    keepRoom([disk('1', 72)]);
    for (let i = 0; i < 2; i++) { vi.setSystemTime(Date.now() + ROOM_EVERY_MS); await roomRound([row('1')], yes, 0); }
    expect(stats()).toHaveLength(2);
    expect(serverRooms([row('1')])[0]?.level).toBe('low');
  });

  it('asks once for the project of a computer that is off, when another one on its server runs: what it holds counts', async () => {
    boot({ stats: { [P]: [disk('1', 10)], [Q]: [disk('2', 60)] } });
    const rows = [row('1'), row('2', { status: 'stopped', project_id: Q })];
    keepRoom([disk('1', 10)]);
    expect(serverRooms(rows)[0]).toMatchObject({ sure: false });
    await roomRound(rows, yes, 0);
    await roomRound(rows, yes, 0);
    expect(stats()).toEqual(['stats b']);
    expect(serverRooms(rows)[0]).toMatchObject({ sure: true, level: 'low' });
  });

  it('ends when the Hub goes out of sight', async () => {
    boot();
    let left = 1;
    await roomRound([row('1'), row('2', { project_id: Q, server_id: T })], () => left-- > 0, 0);
    expect(sent.length).toBeLessThanOrEqual(1);
  });
});

describe('the watch', () => {
  const rows = [row('1')];
  const see = (v: 'visible' | 'hidden') => { vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(v); vi.spyOn(document, 'hidden', 'get').mockReturnValue(v === 'hidden'); act(() => { document.dispatchEvent(new Event('visibilitychange')); }); };
  const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  it('reads after a little while, then every quarter of an hour, and not while hidden', async () => {
    vi.useFakeTimers();
    boot({ stats: { [P]: [disk('1', 40)] } });
    see('visible');
    renderHook(() => useRoomWatch(rows, id('f')));
    await pass(ROOM_START_MS - 1000);
    expect(sent).toEqual([]);
    await pass(10_000);
    expect(stats()).toHaveLength(1);
    await pass(ROOM_EVERY_MS + 10_000);
    expect(stats()).toHaveLength(2);
    see('hidden');
    await pass(4 * ROOM_EVERY_MS);
    expect(stats()).toHaveLength(2);
    see('visible');
    await pass(ROOM_START_MS + 10_000);
    expect(stats()).toHaveLength(3);
  });

  it('signed out: nothing', async () => {
    vi.useFakeTimers();
    boot();
    renderHook(() => useRoomWatch(rows, null));
    await pass(2 * ROOM_EVERY_MS);
    expect(sent).toEqual([]);
  });
});

describe('what is said', () => {
  it('each level once, and again only after there was room', () => {
    boot();
    const look = (used: number) => { keepRoom([disk('1', used)]); return settleRooms(serverRooms([row('1')])).map((r) => r.level); };
    expect(look(40)).toEqual([]);
    expect(look(70)).toEqual(['low']);
    roomSaid(S, 'low');
    expect(look(71)).toEqual([]);
    expect(look(74.8)).toEqual(['full']);
    roomSaid(S, 'full');
    expect(look(74.8)).toEqual([]);
    expect(look(40)).toEqual([]);
    expect(look(70)).toEqual(['low']);
  });
});

describe('half of the readings', () => {
  const rows = [row('1'), row('2', { project_id: Q })];
  const look = () => settleRooms(serverRooms(rows)).map((r) => r.told);

  it('do not end a warning, so it does not come again when the rest is read', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    boot();
    keepRoom([disk('1', 35), disk('2', 35)]);
    expect(look()).toEqual(['low']);
    roomSaid(S, 'low');
    vi.setSystemTime(Date.now() + 12 * 60 * 60_000);
    keepRoom([disk('1', 35)]);
    expect(look()).toEqual([]);
    expect(serverRooms(rows)[0]).toMatchObject({ level: 'low', sure: false });
    keepRoom([disk('2', 35)]);
    expect(look()).toEqual([]);
  });

  it('an old reading alone tells nothing new', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    boot();
    keepRoom([disk('2', 60)]);
    vi.setSystemTime(Date.now() + 12 * 60 * 60_000);
    keepRoom([disk('1', 12)]);
    expect(look()).toEqual([]);
  });

  it('a computer that failed on its full disk is told of too', () => {
    boot();
    keepRoom([disk('1', 74.8)]);
    expect(settleRooms(serverRooms([row('1', { status: 'failed' })])).map((r) => [r.told, r.open])).toEqual([['full', id('1')]]);
  });

  it('a host that can no longer be read does not take a warning back, and tells nothing new', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    boot();
    keepRoom([disk('1', 74.8)]);
    look();
    roomSaid(S, 'full');
    vi.setSystemTime(Date.now() + 5 * 60 * 60_000);
    expect(serverRooms([row('1')])[0]).toMatchObject({ level: 'full', sure: false });
    expect(settleRooms(serverRooms([row('1')]))).toEqual([]);
  });

  it('seen at a lower level that is not sure: the higher one is not told a second time', () => {
    boot();
    keepRoom([disk('1', 74.8)]);
    look();
    roomSaid(S, 'full');
    roomSaid(S, 'low');
    expect(look()).toEqual([]);
  });

  // Which lists prove that a computer is gone: 2 is missing from the second list.
  const lists = [
    { name: "a realm's whole list: not known, it goes on counting", realm: undefined, whole: true, used: 70 },
    { name: 'the first page of all realms: not known either', realm: 'all', whole: false, used: 70 },
    { name: 'the whole list of all realms: gone', realm: 'all', whole: true, used: 35 },
    { name: "the Hub's own delete was confirmed: gone, whatever list", realm: undefined, whole: true, deleted: true, used: 35 },
  ];
  it.each(lists)('missing from $name', ({ realm, whole, deleted, used }) => {
    boot({ realm });
    keepRoom([disk('1', 35), disk('2', 35)]);
    const watch = renderHook(({ on }) => useRoomWatch(on, id('f'), '', whole), { initialProps: { on: rows } });
    expect(watch.result.current[0]?.used).toBe(70 * GB);
    if (deleted) act(() => settleGone(id('2')));
    watch.rerender({ on: [rows[0]!] });
    expect(watch.result.current[0]).toMatchObject({ used: used * GB, level: used === 70 ? 'low' : 'ok' });
  });

  it('room was made and is gone again: told a second time, also beside an old reading from another realm', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    boot();
    renderHook(() => useRoomWatch(rows, id('f'))).unmount();
    keepRoom([disk('1', 69), disk('2', 1)]);
    const here = () => settleRooms(serverRooms([row('1')])).map((r) => r.told);
    expect(here()).toEqual(['low']);
    roomSaid(S, 'low');
    vi.setSystemTime(Date.now() + 3 * 60 * 60_000);
    keepRoom([disk('1', 10)]);
    expect(here()).toEqual([]);
    keepRoom([disk('1', 70)]);
    expect(here()).toEqual(['low']);
  });

  it('a realm that lists one of two computers still counts the other: the same level, nothing said again', () => {
    boot();
    keepRoom([disk('1', 35), disk('2', 35)]);
    renderHook(() => useRoomWatch(rows, id('f'))).unmount();
    expect(look()).toEqual(['low']);
    roomSaid(S, 'low');
    expect(serverRooms([row('1')])[0]).toMatchObject({ used: 70 * GB, level: 'low', sure: true, computers: [id('1')] });
    settleRooms(serverRooms([row('1')]));
    expect(look()).toEqual([]);
  });
});

describe('memory', () => {
  it('a page opened every seven minutes comes to a warning too', () => {
    boot();
    const at = Date.now();
    const levels = [0, 7, 14, 21, 28, 35].map((m) => memoryLevel(noteMemory(id('7'), { at: at + m * 60_000, used: 95, total: 100 })));
    expect(levels.at(-1)).toBe('low');
    expect(levels[1]).not.toBe('low');
  });

  it('a reading with room again counts at once', () => {
    boot();
    const at = Date.now();
    noteMemory(id('8'), { at, used: 95, total: 100 });
    expect(noteMemory(id('8'), { at: at + 60_000, used: 20, total: 100 })).toHaveLength(2);
  });

  it('keeps a row of readings and starts anew after a long pause', () => {
    boot();
    const at = Date.now(), min = 60_000, r = (m: number) => ({ at: at + m * min, used: 95, total: 100 });
    noteMemory(id('9'), r(0));
    expect(noteMemory(id('9'), r(1))).toHaveLength(1);
    noteMemory(id('9'), r(15));
    expect(noteMemory(id('9'), r(30))).toHaveLength(3);
    expect(noteMemory(id('9'), r(120))).toHaveLength(1);
  });
});
