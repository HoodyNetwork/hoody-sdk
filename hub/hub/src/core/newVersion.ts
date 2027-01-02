import { startTransition, useEffect, useReducer, useRef, useState } from 'react';
import { sincePress } from './answersTogether';
import { api, observeRead } from './api';
import { computerStanding } from './computer';
import { alive, capture, subscribe as subscribeCore, vgen } from './ctx';
import { hostEnv } from './host-env';
import { usePatience } from './patience';
import { localSetting } from './prefs';
import { queryClient, useCore } from './query';
import { onAuthPurge } from './realm';
import { keepRoom } from './room';
import { isoTime, isRecord, recordOrEmpty } from './shape';
import { computerStatsRoute, projectStatsRoute } from './sharedReads';

export interface VersionFact {
  readonly id: string;
  readonly at: number;
  readonly started: string | null;
  readonly programs: { running: string; newest: string; ready: boolean } | null;
  /** Put away with "Later" less than a day ago: its band is not drawn. Its tag and its row in a menu stand all the time. */
  readonly later: boolean;
  /** From an earlier visit: this computer has not said its version yet since the Hub was opened. Gone with its answer. */
  readonly kept?: true;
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
/** `asks`: what is known stands, and is read again at the next chance (askVersionAgain). `single`: what is pending reads this computer
 *  alone, not its whole project. */
type Entry = { fact?: VersionFact; failed?: number; pending?: symbol; single?: boolean; generation: number; asks?: true };
/** What was learnt, with each answer. One computer's own page and everything that is pressed go by it. */
const entries = new Map<string, Entry>();
/** What the pages were told: the parts that name many computers go by it, so that no drawing in between shows half of a round. */
let shown: ReadonlyMap<string, Entry> = new Map();
const listeners = new Set<() => void>();
let places: { taken: number; readonly wait: (() => void)[] } = { taken: 0, wait: [] };
let revision = 0;
let invalidation = 0;

/** A round of reads tells what it has after so long, and again at its end. */
export const FIRST_MS = 3_000;
/** While a round goes on for longer, it tells so often at most. */
const MORE_MS = 10_000;
/** What comes outside of a round is told once nothing more has come for so long. */
const QUIET_MS = 250;
/** Nobody has pressed anything for so long: only then the pages are told, or the next project is asked. */
export const PRESS_MS = 1_000;
interface Round { from: number; readonly left: Set<string> }
const rounds = new Set<Round>();
/** When something was learnt that the pages do not know; null: they know all. `last`: the newest of it. `ended`: a round is over. */
let owed: { since: number; last: number; ended: boolean } | null = null;
let told = -Infinity;
/** A page was called and does not stand yet: until when it is waited for. */
let comingUntil = -Infinity;
/** It stands since a moment: what was held for it is not told into its first drawing. */
let heldUntil = -Infinity;
let due: ReturnType<typeof setTimeout> | undefined;
const clock = () => globalThis.performance.now();

const changed = () => {
  revision++;
  shown = new Map(entries);
  keepReady();
  owed = null;
  told = clock();
  for (const l of listeners) l();
};
/** How long the pages are not told yet. */
function tellIn(o: NonNullable<typeof owed>): number {
  const now = clock();
  let at = now;
  if (!o.ended) {
    const from = Math.min(...[...rounds].map((r) => r.from));
    at = from < Infinity
      ? (told < from + FIRST_MS ? from + FIRST_MS : told + MORE_MS)
      : Math.min(Math.max(o.last + QUIET_MS, told + FIRST_MS), Math.max(o.since, told) + FIRST_MS);
  }
  // Somebody who types for a minute holds it back for a while, not for good.
  if (now - o.since < READS_MS) at = Math.max(at, now - sincePress() + PRESS_MS);
  return Math.max(0, at - now, comingUntil - now, heldUntil - now);
}
/** Tells the pages what was learnt once it is time: in the background, so that a press is drawn first. */
function tellLater(): void {
  clearTimeout(due);
  if (!owed) return;
  due = setTimeout(() => {
    if (!owed) return;
    if (tellIn(owed) > 0) tellLater(); else startTransition(changed);
  }, tellIn(owed));
}
function learnt(ended = false): void {
  // Nothing that is drawn shows a version: whoever comes finds all of it.
  if (!listeners.size) { changed(); return; }
  const now = clock();
  owed = { since: owed?.since ?? now, last: now, ended: ended || owed?.ended === true };
  tellLater();
}
/** A round is over, or nobody waits for it any more. */
function endRound(round: Round): void {
  if (rounds.delete(round) && owed) learnt(true);
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** What `says` says, drawn again only when that changes, not with every answer. `of`: what it is about. No useSyncExternalStore: that
 *  always draws at once, and holds up a press. */
function useSays<T>(of: string, says: () => T): T {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  const at = `${revision}|${of}`;
  const [first] = useState(() => ({ at, is: says() }));
  const drawn = useRef(first);
  const is = drawn.current.at === at ? drawn.current.is : says();
  const ask = useRef(says);
  const look = useRef(() => { if (!Object.is(ask.current(), drawn.current.is)) draw(); });
  useEffect(() => {
    drawn.current = { at, is };
    ask.current = says;
    // Something is told after the drawing and before this effect: look again.
    if (at !== `${revision}|${of}`) look.current();
  });
  useEffect(() => subscribe(look.current), []);
  return is;
}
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

// The new versions that wait are remembered on this device, so that the next visit names them before the computers have said it again.
// Only "ready" is: a remembered "nothing waits" could hide one. It is read again all the same, and goes with the first answer that says
// otherwise, with a restart, and when the computer is seen not running.
const KEPT_MS = 7 * 24 * 60 * 60_000;
type Kept = Readonly<Record<string, readonly [running: string, newest: string, at: number]>>;
const keptSetting = () => localSetting('hub.v3.pane.computers.versionsReady.{uid}', { account: true });
/** As last read or written here: null before. */
let keptNow: { account: string; raw: string | null; of: Kept } | null = null;
function keptReady(): Kept {
  const account = capture().account;
  if (!account) return {};
  hearTabs();
  if (keptNow?.account !== account) {
    const raw = keptSetting().get();
    keptNow = { account, raw, of: storedReady(raw) };
  }
  return keptNow.of;
}
let deaf: (() => void) | undefined;
/** What another tab takes out (the computer is up to date, or was restarted there) is not named here any longer either. */
function hearTabs(): void {
  if (deaf) return;
  const setting = keptSetting();
  deaf = setting.subscribe(() => {
    const account = capture().account, raw = setting.get();
    if (!account || keptNow?.account !== account || keptNow.raw === raw) return;
    keptNow = { account, raw, of: storedReady(raw) };
    learnt();
  });
}
/** As it stands on this device: another tab writes it too. */
function storedReady(stored: string | null): Kept {
  const of: Record<string, readonly [string, string, number]> = {}, now = Date.now();
  let raw: unknown;
  try { raw = JSON.parse(stored ?? '{}'); } catch { /* Not what this Hub wrote: nothing is remembered. */ }
  for (const [id, v] of Object.entries(recordOrEmpty(raw))) {
    if (!Array.isArray(v)) continue;
    const at: unknown = v[2], is = versionPrograms({ running_version: v[0], available_version: v[1], update_ready: true });
    if (is && typeof at === 'number' && at <= now && now < at + KEPT_MS) of[id] = [is.running, is.newest, at];
  }
  return of;
}
/** What was noted already: what another tab has learnt since is not overwritten with it. */
const noted = new WeakSet<object>();
function keepReady(): void {
  // Also told while there is no session yet.
  if (!entries.size) return;
  const account = capture().account;
  if (!account) return;
  const news = [...entries].flatMap(([k, e]) => {
    const [whose, id] = JSON.parse(k) as [string, string], is = e.fact ?? e;
    if (whose !== account || (!e.fact && !e.generation) || noted.has(is)) return [];
    noted.add(is);
    return [[id, e] as const];
  });
  if (!news.length) return;
  const of: Record<string, Kept[string]> = { ...storedReady(keptSetting().get()) };
  let other = false;
  for (const [id, e] of news) {
    const p = e.fact?.programs, was = of[id];
    // An answer without a version says nothing about the one that waits; a restart (its fact has no time any more, or is gone) ends it.
    const at = e.fact?.at ?? 0;
    if (p?.ready && at) {
      // By the day: the same answer, minute after minute, is not written each time.
      if (was?.[0] === p.running && was[1] === p.newest && at - was[2] < LATER_MS) continue;
      of[id] = [p.running, p.newest, at];
    } else if (was && (p || !e.fact)) delete of[id];
    else continue;
    other = true;
  }
  if (!other) return;
  const raw = JSON.stringify(of);
  keptNow = { account, raw, of };
  keptSetting().set(raw);
}
/** What is remembered of this computer, as long as it has said nothing itself. */
function keptVersion(id: string): VersionFact | undefined {
  const e = shown.get(key(id));
  const v = e?.fact || e?.generation ? undefined : keptReady()[id];
  // The week ends also in a tab that stays open.
  return v && Date.now() < v[2] + KEPT_MS ? { id, at: v[2], started: null, programs: { running: v[0], newest: v[1], ready: true }, later: false, kept: true } : undefined;
}
/** Only an earlier visit says that a new version waits there: this computer has not said it itself yet. */
export const versionRemembered = (id: string): boolean => !entries.get(key(id))?.fact && keptVersion(id) !== undefined;

// Age only decides whether to read again, never whether the fact is known: a line that stands can always be pressed. A computer can
// be restarted from anywhere, so "ready", and the start one computer's page names, are asked for again after a minute.
const fresh = (e: Entry, one: boolean) => {
  if (e.asks) return false;
  const now = Date.now();
  if (!e.fact) return e.failed !== undefined && now - e.failed < 10 * 60_000;
  return now - Math.max(e.fact.at, e.failed ?? 0) < (one || e.fact.programs?.ready ? 60_000 : AGAIN_MS);
};

export function knownVersion(id: string): VersionFact | undefined {
  return entries.get(key(id))?.fact;
}
const shownVersion = (id: string) => shown.get(key(id))?.fact;

/** The computers that somebody looks at by themselves (their own page, an open question about their restart), and in how many places:
 *  what comes for them is told at once. */
const watched = new Map<string, number>();
function watch(ids: readonly string[]): () => void {
  for (const id of ids) watched.set(id, (watched.get(id) ?? 0) + 1);
  return () => { for (const id of ids) { const n = (watched.get(id) ?? 1) - 1; if (n) watched.set(id, n); else watched.delete(id); } };
}
/** While this stands, what comes for these computers is told at once. Not for a list that shows many. */
export function useVersionsAtOnce(ids: readonly string[]): void {
  const of = JSON.stringify(ids);
  useEffect(() => {
    const on = JSON.parse(of) as string[], back = watch(on);
    if (on.some((id) => knownVersion(id) !== shownVersion(id))) changed();
    return back;
  }, [of]);
}

/** `shows`: the one thing of it that is shown, for a part that stands once for each computer: it is drawn again only when that changes. */
export function useKnownVersion(id: string): VersionFact | undefined;
export function useKnownVersion<T extends string | boolean | null | undefined>(id: string, shows: (fact: VersionFact | undefined) => T): T;
export function useKnownVersion(id: string, shows?: (fact: VersionFact | undefined) => unknown): unknown {
  return useSays(key(id), (): unknown => { const fact = shownVersion(id); return shows ? shows(fact) : fact; });
}

export function laterVersion(fact: VersionFact): void {
  // By what it says: a part is not drawn again for a newer answer that says the same.
  const now = (knownVersion(fact.id) ?? keptVersion(fact.id))?.programs;
  if (!fact.programs?.ready || !now?.ready || now.newest !== fact.programs.newest) return;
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

/** Computers that gave no answer answer again: perhaps somebody restarted them from elsewhere. Their starts are read again soon; the old
 *  facts stand until then, and nothing says that they were restarted, so what is remembered of them stays too. */
export function askVersionAgain(ids: readonly string[]): void {
  const known = ids.filter((id) => knownVersion(id));
  if (!known.length) return;
  invalidation++;
  for (const id of known) { const { generation, fact } = entries.get(key(id))!; entries.set(key(id), { generation, fact: fact!, asks: true }); }
  // After an outage they come back one by one: the pages are told of all together, and ask once.
  if (known.some((id) => watched.has(id))) changed(); else learnt();
}

export function resetVersions(): void {
  entries.clear();
  for (const k of [...ends.keys()]) goOn(k);
  deaf?.();
  deaf = undefined;
  rounds.clear();
  comingUntil = heldUntil = -Infinity;
  places = { taken: 0, wait: [] };
  shownView = vgen();
  stands = null;
  quietUntil = -Infinity;
  changed();
  keptNow = null;
}
onAuthPurge(() => {
  const account = capture().account;
  resetVersions();
  // It is taken off the device with the account: nothing read before that is named again.
  if (account) keptNow = { account, raw: null, of: {} };
});

/** Who waits for the end of a read that is under way. They look for themselves what is known then. */
const ends = new Map<string, (() => void)[]>();
function goOn(k: string): void {
  const waiting = ends.get(k);
  ends.delete(k);
  for (const go of waiting ?? []) go();
}
/** The read of this one computer's version that is under way, until it has ended; null: there is none. Whoever needs the answer waits
 *  for it: a second read takes its place, and its answer is thrown away. Not the read of a whole project: that one is only as fast as
 *  its slowest server. */
export function versionComing(id: string): Promise<void> | null {
  const k = key(id), e = entries.get(k);
  if (!e?.pending || !e.single) return null;
  return new Promise((done) => { ends.set(k, [...(ends.get(k) ?? []), done]); });
}

// A later usage answer or a restart supersedes even a project read still on its way.
function begin(id: string, single: boolean) {
  const k = key(id);
  const e: Entry = entries.get(k) ?? { generation: 0 };
  const token = Symbol();
  e.pending = token;
  e.single = single;
  entries.set(k, e);
  return (raw: unknown, failed: boolean, cancelled = false) => {
    // What waits runs after this function: the answer is noted by then.
    goOn(k);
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
    // The pages are told later (learnt), all of a round together.
    revision++;
  };
}


observeRead(computerStatsRoute, (input) => {
  const id = input.params?.id;
  const ctx = input.ctx ?? capture();
  if (typeof id !== 'string' || !alive(ctx)) return () => undefined;
  const finish = begin(id, true);
  return (answer, failed) => {
    const data = recordOrEmpty(answer).data;
    finish(data, failed, input.signal?.aborted === true);
    // The same answer tells how full the disk is (room.ts); a row that names another computer is nobody's.
    if (!failed && alive(ctx) && isRecord(data) && (data.id === undefined || data.id === id)) keepRoom([{ ...data, id }]);
    if (watched.has(id)) changed(); else learnt();
  };
});

type Group = [string, string[]];

type UsageRead = () => Promise<unknown>;

/** So many projects are asked at the same time. */
export const AT_ONCE = 3;

/** Reads the projects from so many places at once, whoever asks: who comes later takes a place as soon as one is free, so a project that
 *  does not answer holds one place and not the others. */
function readAll(groups: Group[], active: () => boolean, round: Round): void {
  const left = groups.values(), at = places;
  const work = () => {
    at.taken++;
    void read(left, active, undefined, round).catch(() => undefined).then(() => { at.taken--; at.wait.shift()?.(); });
  };
  for (let i = 0; i < AT_ONCE; i++) if (at.taken < AT_ONCE) work(); else at.wait.push(work);
}

async function read(groups: Iterable<Group>, active: () => boolean, usage?: UsageRead, round?: Round): Promise<void> {
  const left = groups[Symbol.iterator]();
  const said = (project: string) => { if (round?.left.delete(project) && !round.left.size) endRound(round); };
  // Their turn first, then the next one: what is taken is also asked.
  while (active()) {
    const group = left.next();
    if (group.done) return;
    const [project, ids] = group.value;
    const due = ids.filter((id) => {
      const e = entries.get(key(id));
      return !e || (!e.pending && !fresh(e, !project));
    });
    if (!due.length) { said(project); continue; }
    if (!project) {
      await (usage ? usage() : api(computerStatsRoute, { params: { id: due[0]! } })).catch(() => undefined);
      // Somebody opened this computer, or is asked about its restart.
      if (owed) changed();
      continue;
    }
    if (round?.left.size && !rounds.has(round)) { round.from = clock(); rounds.add(round); }
    const pending = due.map((id) => ({ id, finish: begin(id, false) }));
    const answer = await api(projectStatsRoute, { params: { pid: project } }).catch(() => null);
    const stats = recordOrEmpty(recordOrEmpty(answer).data).stats;
    const rows = new Map<string, unknown>();
    if (Array.isArray(stats)) for (const row of stats) {
      if (isRecord(row) && typeof row.id === 'string') rows.set(row.id, rows.has(row.id) ? null : row);
    }
    for (const { id, finish } of pending) finish(rows.get(id), !Array.isArray(stats));
    // Somebody is asked about the restart of one of them.
    if (pending.some(({ id }) => watched.has(id))) changed(); else learnt();
    said(project);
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
    // Also what is on its way: an answer from before the stop would be taken for the version after it.
    for (const id of JSON.parse(over) as string[]) if (knownVersion(id) || keptVersion(id) || entries.get(key(id))?.pending) forgetVersion(id);
  }, [over]);
}

/** The versions let every other read go first. One that has been open for so long is silent: it holds nothing back any more. */
export const TURN_MS = 4_000;
/** Reads that follow one another hold them back for so long at most, all together, so that a new version is heard of on a slow line too:
 *  TURN_MS, and with more projects than are asked at once this. */
export const READS_MS = 15_000;
/** Once their turn has come, other reads hold them back for TURN_MS at a time, and for so long in the whole round: a line that is never
 *  quiet does not put them off again and again. A page that is called still comes first. */
export const ROUND_MS = 30_000;
/** A page that stays open and in sight asks again by itself so long after the last answer: a new version may come out meanwhile. */
export const AGAIN_MS = 30 * 60_000;
/** The answers of a round came one after the other: the next one waits so long, and asks them all. */
const GATHER_MS = 60_000;
/** With more projects than are asked at once, nothing begins for so long after a page is there. */
export const OPENING_MS = 2_000;
/** Nor from the press on, for so long at most if the page does not come: what is drawn meanwhile makes it later. */
const COMING_MS = 10_000;

const cache = queryClient.getQueryCache();
// By a clock that nobody sets back: a wait must not last until the day is the same again.
const began = new WeakMap<object, number>();
cache.subscribe((e) => { if (e.type === 'updated' && e.action.type === 'fetch') began.set(e.query, globalThis.performance.now()); });
let shownView = vgen(), quietUntil = -Infinity;
/** The path of the page that stands; null: nobody has said it yet. */
let stands: string | null = null;
subscribeCore(() => {
  if (shownView === vgen()) return;
  // Counted back: another session begins, and no page was opened.
  const opened = vgen() > shownView;
  shownView = vgen();
  stands = opened ? capture().view : null;
  quietUntil = opened ? clock() + OPENING_MS : -Infinity;
  stood();
});
/** The page that was called stands. */
function stood(): void {
  if (comingUntil === -Infinity) return;
  comingUntil = -Infinity;
  if (!owed) return;
  // It is drawn now and finds all that was learnt; what stands beside it, the menu say, is told a moment later.
  shown = new Map(entries);
  revision++;
  heldUntil = clock() + QUIET_MS;
  tellLater();
}
/** The page at `path` was called from the one at `from`; the shell says it at the press. The page called may stand already: one that was
 *  loaded is shown before the shell can say it, and a person may go back before the page they called has come. */
export function pageOpens(path: string, from: string): void {
  stands ??= from;
  const now = clock();
  if (stands === path) { quietUntil = Math.min(quietUntil, now + OPENING_MS); stood(); return; }
  quietUntil = now + COMING_MS;
  // Nor is the page that is being left told anything.
  comingUntil = now + COMING_MS;
}

/** For how long the versions wait still, if no other read ends before; 0: their turn. `since`: when their wait began. `early`: a few
 *  projects that have never been asked: they go along with the page's own reads, only not before the page that was called stands.
 *  `most`: for how long other reads may hold them back. */
function holds(many: boolean, since: number, most: number, early = false): number {
  const now = globalThis.performance.now();
  if (early) return Math.max(0, comingUntil - now);
  let until = many ? quietUntil : now;
  // After a press nothing more is asked for a moment.
  if (many && now - since < READS_MS) until = Math.max(until, now - sincePress() + PRESS_MS);
  if (now - since < most && queryClient.isFetching() > 0) for (const q of cache.getAll()) {
    if (q.state.fetchStatus !== 'fetching') continue;
    const at = began.get(q) ?? now;
    began.set(q, at);
    if (now - at < TURN_MS) until = Math.max(until, at + TURN_MS);
  }
  return Math.max(0, until - now);
}

/** What a caller shows of the versions. 'one': all of a single computer's; 'list': whether a new one waits, or that is not known, and since when it runs;
 *  'ready': only the ones that wait. */
type Shows = 'one' | 'list' | 'ready';
const factFor = (shows: Shows) => (shows === 'one' ? knownVersion : (id: string) => shownVersion(id) ?? keptVersion(id));
const saysOf = (groups: Group[], shows: Shows): string => JSON.stringify(groups.flatMap(([, ids]) => ids.flatMap((id) => {
  const f = factFor(shows)(id), ready = f?.programs?.ready === true;
  if (!f || (shows === 'ready' && !ready)) return [];
  return [[id, ready && [f.programs?.running, f.programs?.newest, laterUntil(id, f.programs?.newest ?? ''), f.kept], shows !== 'ready' && [f.started, !f.programs], shows === 'one' && [f.at, f.programs]]];
})));

function useStats(groups: Group[], shows: Shows, usage?: UsageRead) {
  const { account, gen } = useCore();
  const plan = JSON.stringify(groups);
  useSays(`${account}|${plan}`, () => `${invalidation}|${saysOf(groups, shows)}`);
  const refresh = invalidation;
  useEffect(() => {
    if (!account || plan === '[]') return;
    const ctx = capture();
    let live = true;
    let off: (() => void) | undefined;
    let looks = false;
    // The page's own reads go first, but one computer that never answers must not hold back what is known of all the others.
    const todo = JSON.parse(plan) as Group[], many = todo.length > AT_ONCE;
    const round: Round = { from: 0, left: new Set(todo.map(([project]) => project)) };
    const early = () => !many && shows !== 'one' && todo.some(([, ids]) => ids.some((id) => !entries.has(key(id))));
    const own = shows === 'one' ? todo.flatMap(([, ids]) => ids) : [];
    const unwatch = watch(own);
    let turn: ReturnType<typeof setTimeout> | undefined;
    // When nothing held them back last. Once they have waited long enough it is their turn until that happens again, not for one read only.
    let since = globalThis.performance.now();
    // Of this round: whether its turn has come once, since when it is held back now, and for how long it was before.
    let came = false, heldFrom: number | null = null, held = 0;
    const most = () => (many ? Math.min(came ? TURN_MS : READS_MS, Math.max(0, ROUND_MS - held)) : TURN_MS);
    const anew = () => {
      since = globalThis.performance.now(); came = false; heldFrom = null; held = 0;
      for (const [project] of todo) round.left.add(project);
      start();
    };
    const active = (): boolean => {
      if (!live || !alive(ctx) || !hostEnv().visible()) return false;
      const now = globalThis.performance.now();
      if (holds(many, now, most(), early()) === 0) { since = now; return true; }
      if (holds(many, since, most()) === 0) return true;
      start();
      return false;
    };
    const start = () => {
      if (!live || !alive(ctx) || !hostEnv().visible()) return;
      clearTimeout(turn);
      const now = globalThis.performance.now(), wait = holds(many, since, most(), early());
      if (wait > 0) {
        heldFrom ??= now;
        // Looked at again within a second: the page that was called may stand long before the longest wait for it is over.
        turn = setTimeout(start, Math.min(wait, 1_000));
        // Only an answer or a removal can end the last read, and one look covers all of them that come together: the look goes through every query.
        off ??= cache.subscribe((e) => {
          if (looks || (e.type !== 'updated' && e.type !== 'removed')) return;
          looks = true;
          setTimeout(() => { looks = false; if (off) start(); }, 50);
        });
        return;
      }
      off?.();
      off = undefined;
      // The quiet around a page that was called does not count: that page comes first however often one is called.
      if (heldFrom !== null) held += Math.max(0, now - Math.max(heldFrom, quietUntil));
      heldFrom = null;
      came = true;
      if (todo[0]?.[0]) readAll(todo, active, round);
      else void read(todo, active, usage);
    };
    let again: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(again);
      // Behind another window nothing is asked; the way back asks at once.
      if (!live || !hostEnv().visible()) return;
      let next = Infinity;
      for (const [, ids] of todo) for (const id of ids) {
        const e = entries.get(key(id)), at = Math.max(e?.fact?.at ?? 0, e?.failed ?? 0);
        // One that has not answered yet belongs to the round that goes on.
        if (at) next = Math.min(next, at + AGAIN_MS + GATHER_MS);
      }
      const left = next - Date.now();
      if (left <= 0) anew();
      again = setTimeout(look, Math.min(AGAIN_MS, Math.max(GATHER_MS, left)));
    };
    const stop = hostEnv().onVisibilityChange(() => { anew(); clearTimeout(again); again = setTimeout(look, GATHER_MS); });
    queueMicrotask(start);
    again = setTimeout(look, GATHER_MS);
    return () => {
      live = false;
      clearTimeout(turn);
      clearTimeout(again);
      off?.();
      stop();
      unwatch();
      // What is still on its way for it is told like a read of its own.
      round.left.clear();
      endRound(round);
    };
  }, [account, gen, plan, refresh, shows, usage]);
  const facts = new Map<string, VersionFact>();
  let back = Infinity;
  for (const [, ids] of groups) for (const id of ids) {
    const f = factFor(shows)(id);
    if (!f) continue;
    const until = f.programs?.ready ? laterUntil(id, f.programs.newest) : null;
    if (until !== null) back = Math.min(back, until);
    if (f.kept) back = Math.min(back, f.at + KEPT_MS);
    facts.set(id, until === null ? f : { ...f, later: true });
  }
  // A page that stays open brings the words back by itself, and drops what has been remembered for a week.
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
  const facts = useStats(id && running ? [['', [id]]] : [], 'one', usage);
  const identity = id && key(id);
  const entry = identity ? entries.get(identity) : undefined;
  const generation = entry?.generation ?? 0;
  const [opened, setOpened] = useState({ identity, generation });
  if (opened.identity !== identity) setOpened({ identity, generation });
  const restarted = opened.identity === identity && generation > opened.generation;
  const since = running && restarted && entry?.fact?.programs?.ready === false ? entry.fact.started : null;
  return { fact: id ? facts.get(id) : undefined, since };
}

const LIST = 'list';
/** Whether the versions of these running computers are still being read, and which could not be read. `late`: one of them takes too long
 *  (patience.ts). It has no name here: the reads go one after the other, so it may be any other one that holds it back, and the computer
 *  itself may well answer. Only beside useNewVersions of the same ones, which reads them; an old answer stands until the next one is
 *  here. Drawn again when one of these words changes, not with each answer. `computers`: undefined while their list is read, and
 *  `listLate` once that takes too long. `asked`: false while nothing is asked for yet, so no wait has begun. */
export function useVersionsHeard(computers: readonly Computer[] | undefined, asked = true): { reading: boolean; unread: readonly string[]; late: boolean; listLate: boolean } {
  const running = (computers ?? []).filter((c) => c.id && c.project_id && computerStanding(c) === 'running').map((c) => c.id);
  const failed = (id: string) => !shownVersion(id) && shown.get(key(id))?.failed !== undefined;
  const open = (id: string) => !shownVersion(id) && !failed(id);
  // It has answered, and the page is told in a moment: it does not take too long.
  const silent = (id: string) => { const e = entries.get(key(id)); return !e?.fact && e?.failed === undefined; };
  const waits = computers ? running.filter(open) : [LIST];
  const ends = usePatience(asked ? waits : [], (ended) => !computers || ended.some(silent));
  const over = (id: string) => ends(id) && (id === LIST || silent(id));
  const late = computers ? waits.filter(over) : [];
  // After `late`: one that takes too long and one that is still waited for are two different words.
  useSays(`${running.join()}|${late.join()}`, () => JSON.stringify([running.some((id) => open(id) && !late.includes(id)), late.some(open), running.filter(failed)]));
  return { reading: waits.some((id) => !over(id)), unread: running.filter(failed), late: late.length > 0, listLate: !computers && over(LIST) };
}

/** `shows`: 'ready' for a caller that shows only the ones a new version waits for: the others' answers draw nothing there. */
export function useNewVersions(computers: readonly Computer[] | undefined, shows: 'list' | 'ready' = 'list') {
  const groups = new Map<string, string[]>();
  for (const c of computers ?? []) {
    if (!c.id || !c.project_id || computerStanding(c) !== 'running') continue;
    const ids = groups.get(c.project_id) ?? [];
    ids.push(c.id);
    groups.set(c.project_id, ids);
  }
  useOver((computers ?? []).filter((c) => c.id && computerStanding(c) !== 'running').map((c) => c.id));
  return useStats([...groups], shows);
}
