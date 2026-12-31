import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, observeRead } from './api';
import { computerStanding } from './computer';
import { alive, capture } from './ctx';
import { hostEnv } from './host-env';
import { localSetting } from './prefs';
import { queryClient, useCore } from './query';
import { onAuthPurge } from './realm';
import { keepRoom } from './room';
import { isoTime, isRecord, recordOrEmpty } from './shape';
import { computerStatsRoute, projectStatsRoute } from './sharedReads';
import { tellTogether } from './tellTogether';

export interface VersionFact {
  readonly id: string;
  readonly at: number;
  readonly started: string | null;
  readonly programs: { running: string; newest: string; ready: boolean } | null;
  /** Put away with "Later" less than a day ago: its band is not drawn. Its tag and its row in a menu stand all the time. */
  readonly later: boolean;
}

export function exactStart(row: Record<string, unknown>): string | null {
  const v = row.started_at;
  return row.started_at_exact === true && typeof v === 'string' && /T\d\d:\d\d:\d\d/.test(v) && (isoTime(v) ?? Infinity) <= Date.now() ? v : null;
}

export function versionPrograms(raw: unknown): VersionFact['programs'] {
  if (!isRecord(raw)) return null;
  const { running_version: running, available_version: newest, update_ready: ready } = raw;
  const valid = (v: unknown): v is string => typeof v === 'string' && /^\d{8}-\d{6}$/.test(v);
  return valid(running) && valid(newest) && typeof ready === 'boolean' ? { running, newest, ready } : null;
}

type Computer = { id: string; project_id: string; status: string; server_expired?: boolean };
type Entry = { fact?: VersionFact; failed?: number; pending?: symbol; generation: number };
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let projects = Promise.resolve();
let revision = 0;
let invalidation = 0;
const changed = () => { revision++; for (const l of listeners) l(); };
// Project after project answers, hundreds in a large account.
const changedByMany = tellTogether(changed);
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => revision;
const key = (id: string) => JSON.stringify([capture().account, id]);
const later = (id: string) => localSetting('hub.v3.pane.computers.versionLater.{uid}.' + id, { account: true });
/** "Later" puts the words away for a day, and only for that version. */
export const LATER_MS = 24 * 60 * 60_000;
/** When the words come back; null: they were not put away, or their day is over. A moment that is still to come (this device's clock
 *  was set back) and a value without one (an older Hub kept only the version) put nothing away. */
function laterUntil(id: string, newest: string): number | null {
  const [version, at] = (later(id).get() ?? '').split('|');
  const since = Number(at || NaN), now = Date.now();
  return version === newest && since <= now && now < since + LATER_MS ? since + LATER_MS : null;
}
// Age only decides whether to read again, never whether the fact is known: a line that stands can always be pressed. A computer can
// be restarted from anywhere, so "ready", and the start one computer's page names, are asked for again after a minute.
const fresh = (e: Entry, one: boolean) => {
  const now = Date.now();
  if (!e.fact) return e.failed !== undefined && now - e.failed < 10 * 60_000;
  return now - Math.max(e.fact.at, e.failed ?? 0) < (one || e.fact.programs?.ready ? 60_000 : 30 * 60_000);
};

export function knownVersion(id: string): VersionFact | undefined {
  return entries.get(key(id))?.fact;
}

export function useKnownVersion(id: string) {
  const get = () => knownVersion(id);
  return useSyncExternalStore(subscribe, get, get);
}

export function laterVersion(fact: VersionFact): void {
  if (!fact.programs?.ready || entries.get(key(fact.id))?.fact !== fact) return;
  later(fact.id).set(`${fact.programs.newest}|${Date.now()}`);
  changed();
}

export function forgetVersion(id: string): void {
  const k = key(id);
  invalidation++;
  entries.set(k, { generation: (entries.get(k)?.generation ?? 0) + 1 });
  changed();
}

/** The server says that a restart is done: its version is read again now. The old fact stands until that answer is here. */
export function recheckVersion(id: string): void {
  const k = key(id);
  const e = entries.get(k);
  if (!e?.fact) { forgetVersion(id); return; }
  invalidation++;
  entries.set(k, { generation: e.generation + 1, fact: { ...e.fact, at: 0 } });
  changed();
}

export function resetVersions(): void {
  entries.clear();
  projects = Promise.resolve();
  changed();
}
onAuthPurge(resetVersions);

// A later usage answer or a restart supersedes even a project read still on its way.
function begin(id: string) {
  const k = key(id);
  const e: Entry = entries.get(k) ?? { generation: 0 };
  const token = Symbol();
  e.pending = token;
  entries.set(k, e);
  return (raw: unknown, failed: boolean, cancelled = false) => {
    if (entries.get(k) !== e || e.pending !== token) return;
    // The page was left: nothing was learnt, and the next page may ask at once.
    if (cancelled) { delete e.pending; return; }
    const data = recordOrEmpty(raw);
    const row: Record<string, unknown> = data.id === undefined || data.id === id ? data : {};
    const at = Date.now();
    const programs = versionPrograms(row.hoody_programs);
    entries.set(k, failed ? { generation: e.generation, failed: at, ...(e.fact ? { fact: e.fact } : {}) } : {
      generation: e.generation,
      fact: { id, at, started: exactStart(row), programs, later: false },
    });
  };
}

observeRead(computerStatsRoute, (input) => {
  const id = input.params?.id;
  const ctx = input.ctx ?? capture();
  if (typeof id !== 'string' || !alive(ctx)) return () => undefined;
  const finish = begin(id);
  return (answer, failed) => {
    const data = recordOrEmpty(answer).data;
    finish(data, failed, input.signal?.aborted === true);
    // The same answer tells how full the disk is (room.ts); a row that names another computer is nobody's.
    if (!failed && alive(ctx) && isRecord(data) && (data.id === undefined || data.id === id)) keepRoom([{ ...data, id }]);
    changed();
  };
});

type Group = [string, string[]];

type UsageRead = () => Promise<unknown>;

async function read(groups: Group[], active: () => boolean, usage?: UsageRead): Promise<void> {
  for (const [project, ids] of groups) {
    if (!active()) return;
    const due = ids.filter((id) => {
      const e = entries.get(key(id));
      return !e || (!e.pending && !fresh(e, !project));
    });
    if (!due.length) continue;
    if (!project) {
      await (usage ? usage() : api(computerStatsRoute, { params: { id: due[0]! } })).catch(() => undefined);
      continue;
    }
    const pending = due.map((id) => ({ id, finish: begin(id) }));
    const answer = await api(projectStatsRoute, { params: { pid: project } }).catch(() => null);
    const stats = recordOrEmpty(recordOrEmpty(answer).data).stats;
    const rows = new Map<string, unknown>();
    if (Array.isArray(stats)) for (const row of stats) {
      if (isRecord(row) && typeof row.id === 'string') rows.set(row.id, rows.has(row.id) ? null : row);
    }
    for (const { id, finish } of pending) finish(rows.get(id), !Array.isArray(stats));
    changedByMany();
  }
}

/** A question about restarting these computers opens: what is older than a minute is asked again, and the question goes by the answer. */
export function askVersions(ids: readonly string[]): void {
  void read(ids.map((id): Group => ['', [id]]), () => true);
}

/** These computers are seen not running: what was known about them is over, also when somebody else restarts them. */
function useOver(ids: readonly string[]) {
  const over = JSON.stringify(ids);
  useEffect(() => {
    for (const id of JSON.parse(over) as string[]) if (knownVersion(id)) forgetVersion(id);
  }, [over]);
}

function useStats(groups: Group[], usage?: UsageRead) {
  const { account, gen } = useCore();
  useSyncExternalStore(subscribe, snapshot, snapshot);
  const refresh = invalidation;
  const plan = JSON.stringify(groups);
  useEffect(() => {
    if (!account || plan === '[]') return;
    const ctx = capture();
    let live = true;
    let off: (() => void) | undefined;
    let looks = false;
    const active = (): boolean => {
      if (!live || !alive(ctx) || !hostEnv().visible()) return false;
      if (!queryClient.isFetching()) return true;
      start();
      return false;
    };
    const start = () => {
      if (!live || !alive(ctx) || !hostEnv().visible()) return;
      if (queryClient.isFetching()) {
        // Only an answer or a removal can end the last read, and one look covers all of them that come together: the look goes through every query.
        off ??= queryClient.getQueryCache().subscribe((e) => {
          if (looks || (e.type !== 'updated' && e.type !== 'removed')) return;
          looks = true;
          setTimeout(() => { looks = false; if (off) start(); }, 50);
        });
        return;
      }
      off?.();
      off = undefined;
      const todo = JSON.parse(plan) as Group[];
      if (todo[0]?.[0]) projects = projects.then(() => read(todo, active)).catch(() => undefined);
      else void read(todo, active, usage);
    };
    const stop = hostEnv().onVisibilityChange(start);
    queueMicrotask(start);
    return () => { live = false; off?.(); stop(); };
  }, [account, gen, plan, refresh, usage]);
  const facts = new Map<string, VersionFact>();
  let back = Infinity;
  for (const [, ids] of groups) for (const id of ids) {
    const f = knownVersion(id);
    if (!f) continue;
    const until = f.programs?.ready ? laterUntil(id, f.programs.newest) : null;
    if (until !== null) back = Math.min(back, until);
    facts.set(id, until === null ? f : { ...f, later: true });
  }
  // A page that stays open brings the words back by itself.
  useEffect(() => {
    if (back === Infinity) return undefined;
    // A little after it: a timer that fires a moment early would find the day not over, and no other one is set.
    const timer = setTimeout(changed, Math.max(0, back - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [back]);
  return facts;
}

/** `running`: it may be read now. `over`: its own row says that it does not run. */
export function useNewVersion(id: string | undefined, running: boolean, usage?: UsageRead, over = false) {
  useOver(id && over ? [id] : []);
  const facts = useStats(id && running ? [['', [id]]] : [], usage);
  const identity = id && key(id);
  const entry = identity ? entries.get(identity) : undefined;
  const generation = entry?.generation ?? 0;
  const [opened, setOpened] = useState({ identity, generation });
  if (opened.identity !== identity) setOpened({ identity, generation });
  const restarted = opened.identity === identity && generation > opened.generation;
  const since = running && restarted && entry?.fact?.programs?.ready === false ? entry.fact.started : null;
  return { fact: id ? facts.get(id) : undefined, since };
}

export function useNewVersions(computers: readonly Computer[] | undefined) {
  const groups = new Map<string, string[]>();
  for (const c of computers ?? []) {
    if (!c.id || !c.project_id || computerStanding(c) !== 'running') continue;
    const ids = groups.get(c.project_id) ?? [];
    ids.push(c.id);
    groups.set(c.project_id, ids);
  }
  useOver((computers ?? []).filter((c) => c.id && computerStanding(c) !== 'running').map((c) => c.id));
  return useStats([...groups]);
}
