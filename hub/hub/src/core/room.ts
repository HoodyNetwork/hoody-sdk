// How much disk each server has left, for every page that shows or warns of it: what was read, one level per server, and the slow
// check that keeps it true while the Hub is in sight.
//
// Contract, in plain words:
//   - The disk belongs to the server: all its computers fill it. The best figure is the server's own (serverRuntimeRoute, `exact`).
//     A shared server may not give it; then the last reading of each of its computers is added up. That sum leaves out snapshots
//     and computers this Hub does not list, so what is left is "at most" that.
//   - Every stats answer any page reads is kept here (one computer's, a project's): the check asks only for what is missing.
//   - The check: once a little after the Hub opens, then every ROOM_EVERY_MS, only while the Hub is in sight, one request after
//     another with a pause between. A project is asked in one request, and only when a computer of it runs; a computer is never
//     asked itself, so nothing wakes. What failed is tried once in a turn, and after FAILS times in a row not for REST_MS.
//   - All tabs share the readings (one stored setting of the account), and a Web Lock lets one of them ask at a time: a second
//     tab finds them fresh and asks nothing.
//   - A level is said once: `roomSaid` keeps what was told, and a server that has room again is forgotten.
//
// Old readings and unknown computers, one rule for all cases (serverRooms, settleRooms, keepPlaces):
//   1. A notice (`told`) rests on fresh readings alone: at most OLD_MS old. A listed computer that is off writes nothing, so a
//      reading made since it stopped (`off`) stays fresh while it is kept. Known limit: one that ran and stopped again while no
//      Hub was open still counts as off since before, by its old reading, until ANEW_OFF_MS.
//   2. The page (`used`, `level`) counts older readings too, up to KEEP_MS, also of computers this list does not hold. It then says
//      "about", and from when they are (`old`); "at least" where one was never read (`sure` is false). They can bring "low", never
//      "full". Together more than the disk holds, they are wrong, and only the fresh ones count.
//   3. A computer is gone only when the whole list of all realms lacks it, or the Hub's own delete was confirmed. One that a
//      realm's list or a page of a long list lacks is not known, and goes on counting.
//   4. A warning ends by a good reading (`good`), never by a failed or a missing one, and one by the server's own figure only by a
//      newer figure of its own: the sum knows nothing of snapshots.
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { api, observeRead } from './api';
import { computerStanding } from './computer';
import { alive, capture } from './ctx';
import { hostEnv } from './host-env';
import { localSetting, type LocalSetting } from './prefs';
import { onAuthPurge } from './realm';
import { MEMORY_READINGS, MEMORY_SPAN_MS, diskLevel, type MemoryReading, type RoomLevel } from './room.pure';
import { isGone } from './settling';
import { serversRoute } from './setup';
import { isRecord, recordOrEmpty } from './shape';
import { projectStatsRoute, serverRuntimeRoute } from './sharedReads';
import { tellTogether } from './tellTogether';

export const ROOM_EVERY_MS = 15 * 60_000;
export const ROOM_START_MS = 20_000;
export const ROOM_GAP_MS = 2_000;
const AGAIN_MS = 60_000;
const FAILS = 3;
const REST_MS = 6 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const OLD_MS = 60 * 60_000;
const KEEP_MS = 8 * DAY_MS;
/** One that is off is read anew before its reading is dropped. */
const ANEW_OFF_MS = 6 * DAY_MS;

/** What is read of a listed computer. */
export interface RoomRow { readonly id: string; readonly project_id?: string | undefined; readonly server_id?: string | null | undefined; readonly status?: unknown; readonly server_expired?: unknown }
export interface ServerRoom {
  readonly server: string;
  readonly computers: readonly string[];
  readonly used: number;
  readonly total: number;
  readonly free: number;
  /** The server's own figure; without it `free` is the most that can be left. */
  readonly exact: boolean;
  /** Every computer known on it has a fresh reading, and the list is whole. Without it more may be in use. */
  readonly sure: boolean;
  /** When the oldest reading in `used` that is not fresh was made; none: all are fresh. */
  readonly old?: number | undefined;
  /** `used` is the server's own older figure, which holds its warning up. */
  readonly last: boolean;
  /** What the page shows. */
  readonly level: RoomLevel;
  /** What a notice may say, with the room left by the same readings. */
  readonly told: RoomLevel;
  readonly toldFree: number;
  /** All listed computers have a fresh reading: a lower level is a good reading, and ends a warning. */
  readonly good: boolean;
  /** The computer whose page says it and offers the ways out: a running one where there is one. */
  readonly open: string;
}

/** [when, used, total]; a total of 0: a computer on a whole machine, which has no size of its own. */
type Reading = readonly [number, number, number];
interface Kept { readonly own: Readonly<Record<string, Reading>>; readonly exact: Readonly<Record<string, Reading>>; readonly level: Readonly<Record<string, RoomLevel>>; readonly said: Readonly<Record<string, RoomLevel>>; /** Computer: the server it was last seen on. */ readonly on: Readonly<Record<string, string>>; /** Computer: since when it is seen off. */ readonly off: Readonly<Record<string, number>>; /** Server: the level its own figure gave last. */ readonly by: Readonly<Record<string, RoomLevel>> }
const NONE: Kept = { own: {}, exact: {}, level: {}, said: {}, on: {}, off: {}, by: {} };

// Made on first use: this module loads before the session is there.
let made: LocalSetting | undefined;
const setting = (): LocalSetting => (made ??= localSetting('hub.v3.pane.room.{uid}', { account: true }));
const size = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const readings = (v: unknown): Record<string, Reading> => Object.fromEntries(Object.entries(recordOrEmpty(v)).filter((x): x is [string, Reading] => Array.isArray(x[1]) && x[1].length === 3 && x[1].every(size)));
const levels = (v: unknown): Record<string, RoomLevel> => Object.fromEntries(Object.entries(recordOrEmpty(v)).filter((x): x is [string, RoomLevel] => x[1] === 'ok' || x[1] === 'low' || x[1] === 'full'));
const places = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(recordOrEmpty(v)).filter((x): x is [string, string] => typeof x[1] === 'string'));
const times = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(recordOrEmpty(v)).filter((x): x is [string, number] => size(x[1])));

let raw: string | null = null;
let parsed: Kept = NONE;
function kept(): Kept {
  const now = setting().get();
  if (now === raw) return parsed;
  raw = now;
  try {
    const v = recordOrEmpty(now === null ? null : JSON.parse(now));
    parsed = { own: readings(v.own), exact: readings(v.exact), level: levels(v.level), said: levels(v.said), on: places(v.on), off: times(v.off), by: levels(v.by) };
  } catch {
    parsed = NONE;
  }
  return parsed;
}
function write(change: Partial<Kept>): void {
  const old = (r: Readonly<Record<string, Reading>>) => Object.fromEntries(Object.entries(r).filter(([, x]) => Date.now() - x[0] < KEEP_MS));
  const next = { ...kept(), ...change };
  setting().set(JSON.stringify({ ...next, own: old(next.own), exact: old(next.exact) }));
}

/** Rows of stats answers, whoever asked for them. */
export function keepRoom(rows: readonly unknown[]): void {
  const at = Date.now();
  const own: Record<string, Reading> = {};
  for (const row of rows) {
    const x = recordOrEmpty(row), root = recordOrEmpty(recordOrEmpty(x.disk).root);
    // A host that could not be read answers 0 of 0 for its computers: no reading, and the last one stays.
    if (typeof x.id === 'string' && size(root.usage) && size(root.total) && root.usage + root.total > 0) own[x.id] = [at, root.usage, root.total];
  }
  if (Object.keys(own).length) write({ own: { ...kept().own, ...own } });
}

observeRead(projectStatsRoute, (input) => {
  const ctx = input.ctx ?? capture();
  return (answer, failed) => {
    const stats = recordOrEmpty(recordOrEmpty(answer).data).stats;
    if (!failed && alive(ctx) && Array.isArray(stats)) keepRoom(stats);
  };
});

const runs = (r: RoomRow) => !r.server_expired && computerStanding(r as Parameters<typeof computerStanding>[0]) === 'running';
const byServer = (rows: readonly RoomRow[]): Map<string, RoomRow[]> => {
  const out = new Map<string, RoomRow[]>();
  for (const r of rows) if (r.server_id && !r.server_expired) out.set(r.server_id, [...(out.get(r.server_id) ?? []), r]);
  return out;
};

// The computers the Hub lists, as its one runner has them: a part that knows only one computer finds its neighbours here.
let listed: readonly RoomRow[] = [];
/** That list has every computer of its realm. */
let listedWhole = true;

/** The room of every server of these computers that is known, by the rule at the top of this file. */
export function serverRooms(rows: readonly RoomRow[], from: Omit<Kept, 'said'> = kept(), now = Date.now(), whole = listedWhole): ServerRoom[] {
  const out: ServerRoom[] = [];
  const shown = new Set(rows.map((r) => r.id));
  for (const [server, on] of byServer(rows)) {
    const parts = [
      ...on.map((r) => ({ id: r.id, listed: true, off: !runs(r) })),
      ...Object.entries(from.on).flatMap(([id, at]) => (at === server && !shown.has(id) ? [{ id, listed: false, off: false }] : [])),
    ].map((r) => {
      const x = from.own[r.id], x1 = x && x[2] > 0 && now - x[0] < KEEP_MS ? x : undefined;
      return { ...r, x: x1, fresh: !!x1 && (now - x1[0] < OLD_MS || (r.off && sinceOff(x1, from.off[r.id]))) };
    });
    const sum = (of: typeof parts) => of.reduce((n, k) => n + (k.x?.[1] ?? 0), 0);
    const newest = (of: typeof parts) => of.reduce<Reading | undefined>((a, k) => (k.x && (!a || k.x[0] > a[0]) ? k.x : a), undefined);
    const fresh = parts.filter((k) => k.fresh);
    const before = from.level[server], stands = !!before && before !== 'ok';
    // Old readings alone say nothing new, but they keep a warning that stands.
    const own = newest(fresh.some((k) => k.listed) || !stands ? fresh.filter((k) => k.listed) : parts);
    const host = from.exact[server];
    const exact = host && host[2] > 0 && now - host[0] < OLD_MS ? host : undefined;
    // The server's own older figure, while the warning it brought stands.
    // A disk that has been made larger since is another disk.
    const latest = own && newest(parts), larger = !!host && !!latest && latest[2] > host[2] * 1.1 && latest[0] > host[0];
    const last = !exact && stands && host && !larger && now - host[0] < KEEP_MS && host[2] > 0 && (from.by[server] ?? 'ok') !== 'ok' ? host : undefined;
    const total = (exact ?? last)?.[2] ?? latest?.[2];
    if (total === undefined) continue;
    // A computer without a reading does not hold a warning up. That is one never read, or one whose reading was dropped after
    // KEEP_MS: then a warning can end before the computer is read again, and be told once more.
    const good = !!exact || (!last && parts.every((k) => k.fresh || !k.listed || !k.x));
    const some = fresh.length && sum(parts) > total && (good || !stands || !!last) ? fresh : parts;
    const used = Math.min(total, exact?.[1] ?? Math.max(last?.[1] ?? 0, sum(some))), read = exact ? used : Math.min(total, sum(fresh));
    const all = diskLevel(used, total, before), told = diskLevel(read, total, before);
    if (!all || !told) continue;
    // Which of the two is shown: more by its computers is their sum.
    const counts = last && last[1] >= sum(some) ? last : undefined;
    const late = exact ? [] : counts ? [counts[0]] : some.flatMap((k) => (k.x && !k.fresh ? [k.x[0]] : []));
    out.push({
      server, computers: on.map((r) => r.id), used, total, free: total - used, exact: !!exact,
      sure: !!exact || (!counts && whole && fresh.length === parts.length),
      old: late.length ? Math.min(...late) : undefined, last: !!counts,
      level: all === 'full' && told !== 'full' && (good || before !== 'full') ? 'low' : all,
      told, toldFree: total - read, good,
      open: (on.find(runs) ?? on[0]!).id,
    });
  }
  return out;
}
/** A computer that is off: its files are as they were read when that was after it stopped, or shortly before. */
const sinceOff = (x: Reading, off: number | undefined): boolean => off !== undefined && x[0] > off - OLD_MS;
/** Remembers which server each computer was last seen on, and since when one is off. */
function keepPlaces(rows: readonly RoomRow[], whole: boolean): void {
  const { on: was, off: before } = kept(), everything = whole && capture().realm === 'all';
  const now: Record<string, string> = everything ? {} : Object.fromEntries(Object.entries(was).filter(([id]) => !isGone({ id })));
  const off = Object.fromEntries(Object.entries(before).filter(([id]) => now[id]));
  for (const r of rows) {
    if (r.server_id && !r.server_expired) now[r.id] = r.server_id; else delete now[r.id];
    if (now[r.id] && !runs(r)) off[r.id] = before[r.id] ?? Date.now(); else delete off[r.id];
  }
  const text = (o: object) => JSON.stringify(Object.entries(o).sort());
  if (text(now) !== text(was) || text(off) !== text(before)) write({ on: now, off });
}

const listeners = new Set<() => void>();
// Readings come project after project, hundreds in a large account: the pages hear of them together.
const heard = tellTogether(() => { for (const l of [...listeners]) l(); });
let unhear: (() => void) | undefined;
const subscribe = (l: () => void) => {
  unhear ??= setting().subscribe(heard);
  listeners.add(l);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) { unhear?.(); unhear = undefined; }
  };
};
let revision = 0;
let turns = 0;
const snapshot = () => { const k = kept(); if (k !== snapshot.kept) { snapshot.kept = k; revision++; } return revision + turns; };
snapshot.kept = NONE;

// Worked out once for all who ask, and again after a minute: a reading grows old by itself.
let worked: { rows: readonly RoomRow[]; at: string; rooms: readonly ServerRoom[] } | undefined;
function roomsNow(): readonly ServerRoom[] {
  const at = `${snapshot()}|${Math.floor(Date.now() / 60_000)}|${listedWhole}`;
  if (worked?.rows !== listed || worked.at !== at) worked = { rows: listed, at, rooms: serverRooms(listed) };
  return worked.rooms;
}
/** The rooms of all listed computers. `shows`: what a part shows of one, if not all of it (nothing: false): it is drawn again only when
 *  that changes, not with every reading. */
export function useRooms(shows: (room: ServerRoom) => unknown = (room) => room): readonly ServerRoom[] {
  const last = useRef<readonly ServerRoom[] | null>(null);
  const says = (rooms: readonly ServerRoom[]) => JSON.stringify(rooms.map(shows).filter(Boolean));
  const get = (): readonly ServerRoom[] => {
    const now = roomsNow();
    if (last.current !== now && (!last.current || says(last.current) !== says(now))) last.current = now;
    return last.current;
  };
  return useSyncExternalStore(subscribe, get, get);
}
/** The room of the server these computers are on. */
export function useRoomOf(rows: readonly RoomRow[]): ServerRoom | undefined {
  const at = useSyncExternalStore(subscribe, snapshot, snapshot);
  const all = useSyncExternalStore(subscribe, () => listed, () => listed);
  const mine = JSON.stringify(rows.map(({ id, project_id, server_id, status, server_expired }) => ({ id, project_id, server_id, status, server_expired })));
  return useMemo(() => {
    const own = JSON.parse(mine) as RoomRow[];
    const ids = new Set(own.map((r) => r.id));
    const near = all.filter((r) => !ids.has(r.id) && own.some((x) => x.server_id === r.server_id));
    return serverRooms([...own, ...near])[0];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` stands for what is kept
  }, [mine, all, at]);
}

const RANK: Readonly<Record<RoomLevel, number>> = { ok: 0, low: 1, full: 2 };
/** Keeps the levels shown now (each ends later than it began) and answers what nobody was told yet. */
export function settleRooms(rooms: readonly ServerRoom[]): ServerRoom[] {
  const k = kept();
  const level = { ...k.level }, said = { ...k.said }, by = { ...k.by };
  let moved = false;
  for (const r of rooms) {
    // Only a good reading takes a level down: half of the readings must not end a warning, or it would come again.
    const key = r.server, was = level[key] ?? 'ok', told = said[key] ?? 'ok';
    if (RANK[r.level] > RANK[was] || (r.good && r.level !== was)) { level[key] = r.level; moved = true; }
    if (r.good && RANK[told] > RANK[r.level]) { said[key] = r.level; moved = true; }
  }
  for (const r of rooms) if (r.exact && by[r.server] !== r.level) { by[r.server] = r.level; moved = true; }
  if (moved) write({ level, said, by });
  return rooms.filter((r) => RANK[r.told] > RANK[said[r.server] ?? 'ok']);
}
/** The person has been told, or sees it where they are. */
export function roomSaid(server: string, level: RoomLevel): void {
  // Never down from here: only a good reading ends what was said (settleRooms).
  if (RANK[level] > RANK[kept().said[server] ?? 'ok']) write({ said: { ...kept().said, [server]: level } });
}

// ---- memory: a computer's own readings, kept while the Hub is open ----

export const MEMORY_EVERY_MS = 15 * 60_000;
let memory = new Map<string, readonly MemoryReading[]>();
onAuthPurge(() => resetRoomCheck());
/** Adds a reading and answers the row of them. A long pause starts a new row: nothing is known of the time between. */
export function noteMemory(id: string, r: MemoryReading): readonly MemoryReading[] {
  const was = memory.get(id) ?? [], last = was[was.length - 1];
  // A page opened again and again must not make three readings of one moment; one that shows room again counts at once.
  if (last && r.at - last.at < MEMORY_SPAN_MS / (MEMORY_READINGS - 1) && r.total - r.used <= r.total * 0.1) return was;
  const row = [...(last && r.at - last.at > 3 * MEMORY_EVERY_MS ? [] : was), r].slice(-MEMORY_READINGS);
  memory.set(id, row);
  return row;
}

// ---- the slow check ----

let shared: 'ask' | 'none' = 'ask';
let direct = true;
let rentals: { at: number; ids: Map<string, { id: string; whole: boolean }> } | null = null;
/** The last try of each request, and how many before it failed in a row. */
let failed = new Map<string, { n: number; at: number }>();
export function resetRoomCheck(): void {
  shared = 'ask';
  direct = true;
  rentals = null;
  failed = new Map();
  listed = [];
  listedWhole = true;
  memory = new Map();
}
const refused = (e: unknown): boolean => isRecord(e) && (e.status === 401 || e.status === 403 || e.code === 'TOKEN_SESSION_REFUSED');

/** One round: asks for what no tab has read since ROOM_EVERY_MS. `active` ends it (hidden, another account). */
export async function roomRound(rows: readonly RoomRow[], active: () => boolean, gap = ROOM_GAP_MS): Promise<number> {
  let sent = 0;
  const due = (x: Reading | undefined) => !x || Date.now() - x[0] >= ROOM_EVERY_MS - ROOM_START_MS;
  // One try in a turn, however often the person comes back to the tab and whatever came of it; after FAILS failures a long rest.
  const may = (key: string) => {
    const f = failed.get(key);
    return active() && (!f || Date.now() - f.at >= (f.n < FAILS ? ROOM_EVERY_MS - ROOM_START_MS : REST_MS));
  };
  const ask = async <T>(key: string, send: () => Promise<T>): Promise<{ v: T } | { e: unknown }> => {
    if (sent > 0) await new Promise((r) => { setTimeout(r, gap); });
    if (!active()) return { e: null };
    sent++;
    try {
      const v = await send();
      failed.set(key, { n: 0, at: Date.now() });
      return { v };
    } catch (e) {
      // Ended from here (out of sight, another realm): no failure of the server's.
      if (!active()) return { e: null };
      failed.set(key, { n: (failed.get(key)?.n ?? 0) % FAILS + 1, at: Date.now() });
      return { e };
    }
  };
  const on = byServer(rows.filter(runs));
  const whole = (server: string) => rentals?.ids.get(server)?.whole ?? (on.get(server) ?? []).some((r) => kept().own[r.id]?.[2] === 0);

  if (direct && on.size > 0 && (!rentals || Date.now() - rentals.at > 4 * ROOM_EVERY_MS) && may('servers')) {
    const got = await ask('servers', () => api(serversRoute));
    const list = 'v' in got ? recordOrEmpty(got.v).data : undefined;
    if (Array.isArray(list)) {
      const ids = new Map<string, { id: string; whole: boolean }>();
      for (const x of list as unknown[]) {
        const r = recordOrEmpty(x), v = recordOrEmpty(r.server), server = r.server_id ?? v.id;
        // The list keeps ended rentals of the same server too.
        if (typeof server === 'string' && r.status !== 'expired' && r.status !== 'terminated') ids.set(server, { id: typeof r.id === 'string' ? r.id : server, whole: v.is_vm === false });
      }
      rentals = { at: Date.now(), ids };
    } else if ('e' in got && refused(got.e)) direct = false;
  }
  for (const server of on.keys()) {
    if (!direct || (!whole(server) && shared === 'none' && !kept().exact[server]) || !due(kept().exact[server]) || !may(server)) continue;
    const got = await ask(server, () => api(serverRuntimeRoute, { params: { id: rentals?.ids.get(server)?.id ?? server } }));
    if ('v' in got) {
      const d = recordOrEmpty(recordOrEmpty(got.v).data), disk = recordOrEmpty(d.scope === 'server' ? d.storage : d.disk);
      const total = disk.total_bytes ?? disk.limit_bytes;
      if (d.stale !== true && size(disk.used_bytes) && size(total) && total > 0) write({ exact: { ...kept().exact, [server]: [Date.now(), disk.used_bytes, total] } });
    } else if (got.e) {
      // This sign-in may not ask at all; or shared servers do not give the figure here.
      if (refused(got.e)) direct = false;
      else if (!whole(server) && !kept().exact[server]) shared = 'none';
    }
  }
  // A computer that is off fills no more, but what it holds counts: beside a running one its project is asked once after it
  // stopped, then not for days. The answer comes from the server; no computer is started or asked for it.
  const everyone = byServer(rows);
  const needs = (r: RoomRow) => { const x = kept().own[r.id]; if (runs(r)) return due(x); const f = failed.get(r.project_id!); return (!x || Date.now() - x[0] > ANEW_OFF_MS || !sinceOff(x, kept().off[r.id])) && !(f?.n === 0 && Date.now() - f.at < DAY_MS && f.at >= (kept().off[r.id] ?? 0)); };
  const projects = new Map<string, RoomRow[]>();
  for (const server of on.keys()) {
    if (whole(server) || !due(kept().exact[server])) continue;
    for (const r of everyone.get(server) ?? []) if (r.project_id) projects.set(r.project_id, [...(projects.get(r.project_id) ?? []), r]);
  }
  for (const [project, computers] of projects) {
    if (!computers.some(needs) || !may(project)) continue;
    await ask(project, () => api(projectStatsRoute, { params: { pid: project } }));
  }
  return sent;
}

/** Runs the check for the Hub's list of computers. Mounted once, by the shell. */
export function useRoomWatch(rows: readonly RoomRow[] | undefined, account: string | null, /** Changes with the realm and the session: a watch that began before belongs to neither. */ scope = '', /** `rows` is the realm's whole list. */ whole = true): readonly ServerRoom[] {
  useEffect(() => {
    listed = account && rows ? rows : [];
    listedWhole = whole;
    if (account && rows) keepPlaces(rows, whole);
    for (const l of [...listeners]) l();
  }, [rows, account, whole]);
  const has = !!account && !!rows?.some(runs);
  useEffect(() => {
    if (!has) return;
    const ctx = capture();
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const active = () => live && alive(ctx) && hostEnv().visible();
    const turn = async () => {
      const locks = hostEnv().locks;
      let ran = false;
      const run = () => { ran = true; return roomRound(listed, active).then(() => undefined); };
      try {
        await (locks ? locks.request('hub-room:' + account, { ifAvailable: true }, (lock) => (lock ? run() : undefined)) : run());
      } catch { /* no lock, no check from this tab: the next turn asks again */ }
      // What is shown grows old by itself when nothing new comes.
      turns++;
      for (const l of [...listeners]) l();
      // Another tab is at it: this one looks soon what is still missing (it may show another realm).
      plan(ran ? ROOM_EVERY_MS : AGAIN_MS);
    };
    const plan = (ms: number) => {
      clearTimeout(timer);
      if (active()) timer = setTimeout(() => void turn(), ms);
    };
    const off = hostEnv().onVisibilityChange(() => plan(ROOM_START_MS));
    plan(ROOM_START_MS);
    return () => { live = false; clearTimeout(timer); off(); };
  }, [has, account, scope]);
  return useRooms(noticeOf);
}
/** What a notice rests on (shell/room/RoomWatch.tsx, settleRooms). */
const noticeOf = (r: ServerRoom) => [r.server, r.level, r.told, r.good, r.exact, r.open, r.told === 'ok' ? 0 : r.toldFree];
