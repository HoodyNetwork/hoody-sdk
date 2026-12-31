// A Docker image that was started counts as running for the daemon as soon as its script runs, also while the image still
// downloads and while a failed start waits for its next try. What it is really doing stands in its own log: the script
// writes one line at each start (docker.pure.ts START_LINE), so only what follows the last one is about this start. Where the
// log doesn't settle it (a quiet download says nothing), Docker is asked whether the container runs. A program whose log was
// not read yet, or can't be, keeps the daemon's word: nothing else tells that it is a Docker image.
import { api, defineRoute, hostEnv, type Target } from '@core';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RETRY_LINE, START_LINE } from '../runwin/docker/docker.pure';
import { dockerRuns } from '../runwin/docker/reads';
import type { Model, Row } from '../logic';

type Phase = 'downloading' | 'starting';

/** The last lines a program wrote to its error output. They may hold anything: read only through a scrub. */
export const phaseRoute = defineRoute({
  method: 'GET', path: '/api/v1/daemon/programs/:id/logs', scope: 'kit', kit: 'daemon', index: 1, query: ['type', 'lines'], secret: true, timeoutMs: 20000,
});
/** The same of one that runs only once. */
export const phaseOnceRoute = defineRoute({
  method: 'GET', path: '/api/v1/daemon/quick-start/:id/logs', scope: 'kit', kit: 'daemon', index: 1, query: ['type', 'lines'], secret: true, timeoutMs: 20000,
});

/** The program's name and the lines after its newest start; null: the log has no start of a Docker image. */
function newest(log: string): { name: string; since: string[] } | null {
  const lines = log.split('\n').map((l) => l.trim()).filter(Boolean);
  const at = lines.findLastIndex((l) => START_LINE.test(l));
  return at < 0 ? null : { name: START_LINE.exec(lines[at] ?? '')?.[1] ?? '', since: lines.slice(at + 1) };
}
// Docker says one of these first, before the program could write anything (the second one with --pull always).
const PULLS = /^(?:Unable to find image '.*' locally|\S+: Pulling from \S+)$/;
const PULLED = /^Status: (?:Downloaded newer image|Image is up to date) for /;
/** Where Docker's refusal of a start stands, -1 without one: its first line, or in or right after its download. A line that
 *  looks the same further down is the program's own. */
function refusedAt(since: readonly string[]): number {
  if (since[0]?.startsWith('docker: ')) return 0;
  if (!PULLS.test(since[0] ?? '')) return -1;
  const done = since.findIndex((l) => PULLED.test(l));
  if (done >= 0) return since[done + 1]?.startsWith('docker: ') ? done + 1 : -1;
  return since.findIndex((l) => l.startsWith('docker: '));
}

/** What the log says of the newest start. 'silent': nothing that tells whether its container runs. 'wrote': something wrote
 *  that is not Docker's download. null: it is no Docker image. */
export function phaseOf(log: string): Phase | 'silent' | 'wrote' | null {
  const since = newest(log)?.since;
  if (!since) return null;
  if (!since.length) return 'silent';
  if (since.at(-1) === RETRY_LINE || refusedAt(since) >= 0) return 'starting';
  if (!PULLS.test(since[0] ?? '')) return 'wrote';
  const done = since.findIndex((l) => PULLED.test(l));
  return done < 0 ? 'downloading' : done === since.length - 1 ? 'silent' : 'wrote';
}

const WHY_MAX = 200;
/** Docker's own sentence for the newest start, which it refused; '' without one. undefined: no next try is announced. What
 *  follows the ? of an address is left out: a registry signs its links there. */
export function refusalOf(log: string): string | undefined {
  const since = newest(log)?.since;
  if (since?.at(-1) !== RETRY_LINE) return undefined;
  const why = (since[refusedAt(since)] ?? '').replace(/^docker: (?:Error response from daemon: )?/, '').replace(/(https?:\/\/[^\s?"']+)\?[^\s"']*/g, '$1').trim();
  return why.length > WHY_MAX ? `${why.slice(0, WHY_MAX)}…` : why;
}

/** 'unread': the computer did not say. 'runs': its container does. `unsure`: Docker did not say whether it does. */
interface Says { phase: Phase | 'runs' | 'unread' | null; refused?: string; unsure?: true }
/** Docker is asked for longer than this: until it answers, nobody knows. */
const SLOW_DOCKER_MS = 3000;
async function read(r: Row, target: Target, onSlow: () => void): Promise<Says> {
  let phase: ReturnType<typeof phaseOf> = null;
  let refused: string | undefined;
  let name = '';
  const scrub = (a: unknown): void => {
    const o = a && typeof a === 'object' ? (a as Record<string, unknown>) : null;
    if (!o) return;
    if (typeof o.logs === 'string') {
      phase = phaseOf(o.logs);
      refused = refusalOf(o.logs);
      name = newest(o.logs)?.name ?? '';
    }
    for (const k of Object.keys(o)) delete o[k];
  };
  try {
    await api(r.scope === 'temporary' ? phaseOnceRoute : phaseRoute, { index: 1, target, params: { id: r.id }, query: { type: 'stderr', lines: 400 }, scrub });
  } catch {
    return { phase: 'unread' };
  }
  const log = phase as ReturnType<typeof phaseOf>;
  if (log === 'starting') return { phase: log, ...(refused !== undefined ? { refused } : {}) };
  if (log === null || log === 'downloading') return { phase: log };
  const slow = log === 'silent' ? setTimeout(onSlow, SLOW_DOCKER_MS) : undefined;
  const runs = await dockerRuns(target, name);
  clearTimeout(slow);
  if (runs !== null) return { phase: runs ? 'runs' : 'starting' };
  // Docker did not say: what the program wrote is then the best sign that it runs.
  return log === 'wrote' ? { phase: 'runs' } : { phase: 'starting', unsure: true };
}

/** A program that has been up longer isn't asked for its log, unless it was downloading or starting until now. */
const YOUNG_MS = 3600_000;
const EVERY_MS = 4000;
/** While a refused start waits for its next try, or Docker doesn't say. */
const SLOW_MS = 15_000;
/** A start younger than this may not have written its first line yet. A refused one stays refused this long into its next
 *  try: most fail again at once. */
const FRESH_MS = 10_000;
/** One this young is said to be starting until its log was read once: it may be an image that still downloads. */
const JUST_S = 60;
/** So young, an empty log says nothing: it is read again a moment later. */
const FIRST_MS = 3000;
const SOON_MS = 1500;
/** The daemon gives whole seconds, and the answer takes a moment. */
const SAME_START_MS = 3000;
/** A start that seems this much newer may still be the same one, from a list that answered late: it is asked again. */
const LATE_MS = 15_000;
/** A log that can't be read is asked for again after half a minute, then ever more rarely. */
const UNREAD_MS = 30_000;
const UNREAD_MAX_MS = 240_000;

/** May be asked: a program the person added or started once that says it runs, without a port range. */
const asked = (r: Row): boolean => r.state === 'running' && r.range === null && (r.scope === 'temporary' || (r.scope === 'yours' && r.up !== null));
/** What is shown of one. `refused`: Docker refused its last start. `first`: started a moment ago, and nothing was read of it yet.
 *  `unsure`: Docker doesn't say whether its container runs; `up`: and it started too long ago to be called starting. */
interface Known { phase: Phase; refused?: string; unsure?: true; up?: true; first?: true }
/** Docker does not say: starting in its first minute. After that the daemon's word stands, with a note that Docker doesn't say.
 *  Said once, it stays so for this start, whatever a late list or the clock makes of its age. */
const unsureOf = (x: Watch): Known => {
  x.old ||= Date.now() - x.start >= JUST_S * 1000;
  return { phase: 'starting', unsure: true, ...(x.old ? { up: true as const } : {}) };
};
/** One start of a program. `row`: as the last list gave it. `due`: when it is asked next, null once there is nothing more to
 *  ask. `lacks`: since when a refused one is no longer said to be refused. `ran`: it was known to run already; a list that
 *  answered late only made it look like a new start. `told`: its log was read, and Running is what is to be said. */
interface Watch { start: number; row: Row; due: number | null; busy: boolean; unread: number; lacks: number | null; ran: boolean; told: boolean; /** Past its first minute. */ old: boolean }
interface Shown { place: string; words: ReadonlyMap<string, Known> }
const NONE: ReadonlyMap<string, Known> = new Map();

/** The programs, with what the Docker images among them are really doing. Each young program's log is read once for each of
 *  its starts, and again every few seconds only while its image downloads or its container doesn't run yet. Each goes by its
 *  own clock: a new list, or another one that answers late, neither hurries it nor holds it up. */
export function usePhases(m: Model | null, target: Target | null): Model | null {
  const place = target?.container.id ?? '';
  const [shown, setShown] = useState<Shown>({ place, words: NONE });
  const world = useRef({ rows: [] as Row[], target, words: NONE, watches: new Map<string, Watch>(), timer: undefined as ReturnType<typeof setTimeout> | undefined });

  // Both before the page is painted: a program that just started never shows as Running first.
  // Another computer: nothing of the one before is kept, and its late answers find nobody.
  useLayoutEffect(() => {
    const w = world.current;
    return () => {
      clearTimeout(w.timer);
      Object.assign(w, { rows: [], words: NONE, watches: new Map() });
      // Also not for the day it is chosen again.
      setShown({ place, words: NONE });
    };
  }, [place]);

  useLayoutEffect(() => {
    const w = world.current;
    w.target = target;
    const say = (key: string, k: Known | null): void => {
      if (!k && !w.words.has(key)) return;
      const words = new Map(w.words);
      if (k) words.set(key, k); else words.delete(key);
      w.words = words;
      setShown({ place, words });
    };
    const look = async (r: Row, x: Watch): Promise<void> => {
      if (!w.target) return;
      x.busy = true;
      const mine = (): boolean => w.watches.get(r.key) === x;
      const says = await read(r, w.target, () => {
        const k = w.words.get(r.key);
        if (mine() && !x.ran && (!k || k.first)) say(r.key, unsureOf(x));
      });
      x.busy = false;
      // Gone, started again or on another computer meanwhile: this answer is about nothing that is shown.
      if (!mine()) return;
      const now = Date.now();
      // Read without a word of Docker's, or it can't be read: the daemon's word stands from now on. In its very first moments
      // it may only not have written yet.
      const first = !!w.words.get(r.key)?.first;
      const soon = first && says.phase === null && now - x.start < FIRST_MS;
      if (first && !soon && (says.phase === 'unread' || says.phase === null)) { x.told = says.phase === null; say(r.key, null); }
      x.unread = says.phase === 'unread' ? x.unread + 1 : 0;
      if (says.phase === 'unread') {
        // No answer changes nothing: what was said stays, and is looked at again. Without a word an old one is left alone.
        x.due = w.words.has(r.key) || now - x.start < YOUNG_MS ? now + Math.min(UNREAD_MS * 2 ** (x.unread - 1), UNREAD_MAX_MS) : null;
      } else if ((says.phase === 'downloading' || says.phase === 'starting') && !(says.unsure && x.ran)) {
        x.ran = false;
        const before = w.words.get(r.key)?.refused;
        x.lacks = says.refused !== undefined || before === undefined ? null : x.lacks ?? now;
        const refused = says.refused ?? (x.lacks !== null && now - x.lacks < FRESH_MS ? before : undefined);
        say(r.key, refused !== undefined ? { phase: 'starting', refused } : says.unsure ? unsureOf(x) : { phase: says.phase });
        x.due = now + (says.refused !== undefined || says.unsure ? SLOW_MS : EVERY_MS);
      } else {
        x.due = soon ? now + SOON_MS : says.phase === null && now - x.start < FRESH_MS ? now + EVERY_MS : null;
        x.ran ||= says.phase === 'runs';
        if (x.due === null) { x.told = true; say(r.key, null); }
      }
      pump();
    };
    // `at`: the time its timer was set for, which has come even if the clock was set back meanwhile.
    const pump = (at = 0): void => {
      clearTimeout(w.timer);
      const now = Math.max(Date.now(), at);
      let next = Infinity;
      for (const r of w.rows) {
        const x = w.watches.get(r.key);
        if (!x || x.busy || x.due === null) continue;
        if (x.due > now) next = Math.min(next, x.due);
        else if (!hostEnv().visible()) next = Math.min(next, now + EVERY_MS);
        else void look(r, x);
      }
      if (next < Infinity) w.timer = setTimeout(() => pump(next), next - now);
    };
    w.rows = target && m ? m.rows.filter(asked) : [];
    const here = new Set(w.rows.map((r) => r.key));
    // One that is on its way up keeps its words for its next start; one that is off or gone has none.
    for (const key of new Set([...w.watches.keys(), ...w.words.keys()])) {
      if (here.has(key)) continue;
      w.watches.delete(key);
      if (m && !m.rows.some((r) => r.key === key && (r.state === 'starting' || r.state === 'restarting'))) say(key, null);
    }
    for (const r of w.rows) {
      const was = w.watches.get(r.key);
      // One that runs once has no time of its start: it counts from when it was first seen.
      const start = r.up !== null ? Date.now() - r.up * 1000 : was?.start ?? Date.now();
      // The same row is the same list, drawn again later: its `up` is as old as the list.
      if (was && (was.row === r || Math.abs(was.start - start) <= SAME_START_MS)) { was.row = r; continue; }
      const late = !!was && start - was.start < LATE_MS;
      // That the last start was up long enough says nothing of a new one.
      if (!late && w.words.get(r.key)?.up) say(r.key, null);
      const leave = Date.now() - start >= YOUNG_MS && !w.words.has(r.key);
      const told = late && was.told;
      if (r.up !== null && r.up < JUST_S && !w.words.has(r.key) && !told) say(r.key, { phase: 'starting', first: true });
      w.watches.set(r.key, { start, row: r, due: leave ? null : 0, busy: false, unread: 0, lacks: null, ran: late && was.ran, told, old: late && was.old });
    }
    pump();
  }, [m, target, place]);

  return useMemo(() => {
    const words = shown.place === place ? shown.words : NONE;
    if (!m || !words.size) return m;
    let looks = 0;
    const rows = m.rows.map((r): Row => {
      const k = asked(r) ? words.get(r.key) : undefined;
      if (!k) return r;
      if (k.up) return { ...r, waits: 'unsure' };
      if (k.refused !== undefined && !r.attention && r.scope !== 'temporary') looks += 1;
      return {
        ...r, state: 'starting', up: null,
        ...(k.refused !== undefined ? { refused: k.refused, attention: true } : k.phase === 'downloading' ? { downloading: true as const } : k.first ? {} : { waits: k.unsure ? 'unsure' as const : 'image' as const }),
      };
    });
    return { ...m, rows, counts: { ...m.counts, attention: m.counts.attention + looks } };
  }, [m, shown, place]);
}
