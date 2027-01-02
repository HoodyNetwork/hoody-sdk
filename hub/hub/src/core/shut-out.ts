// shut-out.ts: why a computer's access rules keep this Hub out. The one place that knows it: every page's notice
// (kit/data/ShutOut.tsx) reads it here, so the same computer is never explained in two ways. Which computers refused is noted by
// shut-note.ts.
//
// Contract, in plain words:
//   - It only reads. No rule is ever written from here.
//   - Nothing is read until a notice asks (askShutOut), and then only about computers that refused: the project once (its name and
//     whose it is), its rules once, and a computer's own rules only where the list of computers says that it has some or does
//     not say. All of it only for the project's owner in a session of the account: somebody else's rules and an access key's
//     are never read, because an answer holds the groups' passwords and keys. What is kept of an answer has none
//     (access-doc.ts).
//   - A read that failed says so ('unread') and is not repeated by itself: readShutOutAgain is the person's press.
//     A write of rules from anywhere in the Hub drops what was read (rulesChanged), and a computer that refused is read once more a
//     few times: when it lets the Hub in, its refusal is over and the pages read again by themselves.
//   - Everything goes with the account it was read for.
import { useSyncExternalStore } from 'react';
import { accessRulesRoute, EVERYONE_RANGE, projectRulesRoute, rulesFrom, type AccessRules } from './access-doc';
import { projectReadRoute } from './agent-signin';
import { api } from './api';
import { browserKnows, letsInNow, loginToHand } from './computer-login';
import { loggingOut, tokenSession, type Target } from './ctx';
import { createListeners } from './listeners';
import { defineQuery, queryClient } from './query';
import { dropRefusal, dropScopes, notedFor, onRulesWrite, onShutNotes, refusalOf, refusedComputers, resetShutNotes, scopeOf, syncShutNotes, type RulesOf, type ShutWhere } from './shut-note';

/** Whose a project is, and its name (null: it has none). The request and its cache entry are the ones of project-owner.ts, which this
 *  module does not import: the app's reset (dispose.ts) loads this one early, before a page's first use of that one. */
interface ProjectFacts { readonly owner: string; readonly name: string | null }
const projectRead = defineQuery(projectReadRoute, { input: (pid: string) => ({ params: { pid } }) });
const projectFacts = (pid: string): Promise<ProjectFacts | null> => projectRead.fetch(pid).then((raw) => {
  const d = (raw as { data?: { id?: unknown; user_id?: unknown; alias?: unknown } | null } | null)?.data;
  if (d?.id !== pid || typeof d.user_id !== 'string' || d.user_id === '') return null;
  return { owner: d.user_id, name: typeof d.alias === 'string' && d.alias !== '' ? d.alias : null };
});

/** 'rules': a rule lets only others in. 'linksOff': the addresses are switched off. 'script': a script on the address refused. */
export type ShutKind = 'rules' | 'linksOff' | 'script';
/** Who may change the rules: this account as the owner, only the owner (somebody else), or only the owner because this session is
 *  an access key's. */
export type ShutMay = 'owner' | 'member' | 'key';
export type ShutGroup = Pick<AccessRules['groups'][number], 'name' | 'kind' | 'range'>;

export interface ShutOut {
  readonly computer: string;
  readonly project: string;
  /** null: not read yet, or not known. */
  readonly projectName: string | null;
  /** 'unread': whose it is, or the rules, could not be read. */
  readonly at: 'reading' | 'known' | 'unread';
  readonly kind: ShutKind;
  readonly may: ShutMay | null;
  /** Where the rules stand; null while not known. */
  readonly where: ShutWhere | null;
  /** Who the rules let in: the project's groups first. A group that opens nothing is left out, and so is one of everyone: this Hub
   *  is in it too and was refused, so it opens only something else ("Also open to everyone", a website). */
  readonly lets: readonly ShutGroup[];
  /** There is such a group of everyone. */
  readonly sites?: true;
  /** Whoever is in no group is kept out. */
  readonly closed: boolean;
}

type Read<T> = T | 'unread' | 'reading';
const projects = new Map<string, Read<ProjectFacts>>();
const projectDocs = new Map<string, Read<AccessRules>>();
const ownDocs = new Map<string, Read<AccessRules>>();
/** Counts the accounts and the changes of rules: an answer asked for before one is dropped. */
let turn = 0;
const listeners = createListeners();
let rev = 0;
let views = new Map<string, ShutOut>();
function changed(): void { rev++; views = new Map(); listeners.emit(); }
function forget(): void {
  for (const m of [projects, projectDocs, ownDocs, probed]) m.clear();
  turn++;
}
let shutIds: ReadonlySet<string> = new Set();
onShutNotes((newAccount) => {
  if (newAccount) { forget(); stopTries(); }
  const before = shutIds;
  shutIds = new Set(refusedComputers().keys());
  changed();
  const open = newAccount ? [] : [...before].filter((id) => !shutIds.has(id));
  if (open.length > 0) readAgain(open);
});
/** These computers let the Hub in by now: every shown read that they had refused goes out once more. After the page's own reads of
 *  the same change, which are not sent twice. */
function readAgain(ids: readonly string[]): void {
  setTimeout(() => {
    void queryClient.refetchQueries({
      type: 'active',
      predicate: (q) => {
        const e = q.state.error as { code?: unknown; computer?: unknown } | null;
        return q.state.fetchStatus === 'idle' && typeof e?.computer === 'string' && ids.includes(e.computer) && refusalOf(e.computer) === undefined && typeof e.code === 'string' && REFUSED.includes(e.code);
      },
    }, { cancelRefetch: false });
  }, 0);
}
/** The codes a read fails with while the rules keep this Hub out. */
const REFUSED: readonly string[] = ['ACCESS_DENIED', 'ACCESS_DENIED_BY_RULE'];

/** Whether whoever is in no group gets in: the computer's own default where it sets one, else its project's, else yes. */
const letsEverybody = (project: AccessRules | null | undefined, own: AccessRules | null | undefined): boolean => own?.allowByDefault ?? project?.allowByDefault ?? true;
/** Whether the addresses are switched off, and by which document: the computer's own word counts where it says one. */
const addressesOffAt = (project: AccessRules | null | undefined, own: AccessRules | null | undefined): 'computer' | 'project' | null =>
  own?.proxy === false ? 'computer' : own?.proxy !== true && project?.proxyOff ? 'project' : null;
/** Whether these rules, alone, say anything about who gets in. */
const speaks = (d: AccessRules): boolean => d.groups.length > 0 || d.grants.length > 0 || d.allowByDefault === false || d.proxyOff || d.hooks > 0;

function letsOf(project: AccessRules | null, own: AccessRules | null): ShutGroup[] {
  const out = new Map<string, ShutGroup>();
  const opens = (name: string): boolean => [project, own].some((d) => d?.grants.some((g) => g.group === name && g.programs.some((p) => p.rule !== 'none')) === true);
  // A computer's group of the same name takes the project's place.
  for (const g of [...(project?.groups ?? []), ...(own?.groups ?? [])]) if (opens(g.name)) out.set(g.name, g);
  return [...out.values()];
}

function look(id: string): ShutOut | null {
  const r = refusalOf(id);
  if (!r) return null;
  const pid = r.target.project.id, facts = projects.get(pid);
  const says = [...r.programs.values()], script = says.every((x) => x === 'script');
  if (says.every((x) => x === 'silent')) {
    const known = tokenSession() ? null : why(id, pid, facts, false);
    // No answer proves nothing by itself: only rules that were read and let nobody else in explain it.
    return known?.at === 'known' && known.may === 'owner' && (known.closed || known.kind === 'linksOff') ? known : null;
  }
  return why(id, pid, facts, script);
}
/** Whether a notice has to ask the rules before it can say anything about this computer (shut-note.ts ShutSays). */
export function shutSuspect(id: string): boolean {
  const r = refusalOf(id);
  return r !== undefined && [...r.programs.values()].every((x) => x === 'silent');
}

function why(id: string, pid: string, facts: Read<ProjectFacts> | undefined, script: boolean): ShutOut {
  const base = { computer: id, project: pid, projectName: null, kind: script ? 'script' as const : 'rules' as const, may: null, where: null, lets: [], closed: false };
  if (tokenSession()) return { ...base, at: 'known', may: 'key' };
  if (facts === undefined || facts === 'reading') return { ...base, at: 'reading' };
  if (facts === 'unread') return { ...base, at: 'unread' };
  const named = { ...base, projectName: facts.name };
  if (facts.owner !== notedFor()) return { ...named, at: 'known', may: 'member' };
  const scope = scopeOf(id);
  const own = scope === 'project' || scope === 'none' ? null : ownDocs.get(id), theirs = scope === 'computer' ? null : projectDocs.get(pid);
  const mine = { ...named, may: 'owner' as const };
  if (own === 'unread' || theirs === 'unread') return { ...mine, at: 'unread' };
  if (own === undefined || own === 'reading' || theirs === undefined || theirs === 'reading') return { ...mine, at: 'reading' };
  const p = theirs && speaks(theirs) ? theirs : null, c = own && speaks(own) ? own : null;
  const offAt = addressesOffAt(theirs, own);
  if (offAt) return { ...mine, at: 'known', kind: 'linksOff', where: offAt };
  const all = letsOf(p, c), lets = all.filter((g) => g.range !== EVERYONE_RANGE);
  return { ...mine, at: 'known', where: p && c ? 'both' : c ? 'computer' : p ? 'project' : null, lets, ...(lets.length < all.length ? { sites: true as const } : {}), closed: !letsEverybody(theirs, own) };
}

/** Why this computer keeps this Hub out, or null while none of its programs refused it. The same object until something changes. */
export function shutOut(id: string): ShutOut | null {
  if (loggingOut()) return null;
  const had = views.get(id);
  if (had) return had;
  const now = look(id);
  if (now) views.set(id, Object.freeze(now));
  return now;
}

/** Whether it keeps this Hub out of a whole program: not where a script refuses one address of one that answers at others. */
export function shutWhole(id: string): boolean {
  const r = refusalOf(id);
  return shutOut(id) !== null && r !== undefined && [...r.programs.keys()].some((p) => !r.partly.has(p));
}

/** One read per key, kept until rulesChanged or the person's Try again. */
function read<T extends object>(into: Map<string, Read<T>>, key: string, ask: () => Promise<T | null>, then?: () => void): void {
  if (into.has(key)) return;
  const at = turn;
  into.set(key, 'reading');
  void ask().catch(() => null).then((v) => {
    if (at !== turn) return;
    into.set(key, v ?? 'unread');
    changed();
    then?.();
  });
}
/** Reads what a notice about these computers has to say and does not know yet (see the contract). */
export function askShutOut(ids: readonly string[]): void {
  syncShutNotes();
  if (notedFor() === null || tokenSession() || loggingOut()) return;
  for (const id of ids) {
    const r = refusalOf(id);
    if (!r) continue;
    const pid = r.target.project.id;
    read(projects, pid, () => projectFacts(pid), () => askShutOut([...refusedComputers()].filter(([x, y]) => y.target.project.id === pid && ids.includes(x)).map(([x]) => x)));
    const facts = projects.get(pid);
    if (facts === undefined || typeof facts === 'string' || facts.owner !== notedFor()) continue;
    const scope = scopeOf(id);
    if (scope !== 'computer') read(projectDocs, pid, () => api(projectRulesRoute, { params: { pid } }).then(rulesFrom));
    if (scope !== 'project' && scope !== 'none') read(ownDocs, id, () => api(accessRulesRoute, { params: { id } }).then(rulesFrom));
    // The saved rules keep nobody out: the refusal is from before they changed.
    const w = shutOut(id);
    if (w?.at === 'known' && w.kind === 'rules' && !w.closed) tryAgainSoon(id);
  }
}
/** Computers a place asked about (probeShutOut), by when. */
const probed = new Map<string, number>();
const PROBE_MS = 60_000, PROBE_AGAIN_MS = 5_000;
/** For a place that calls none of a computer's programs by itself: one harmless read of its agent's address, where the list of
 *  computers says that it has access rules and nothing was refused yet. What it says is noted like any call's (shut-note.ts). */
export function probeShutOut(t: Target, more = 2): void {
  syncShutNotes();
  const id = t.container.id, scope = scopeOf(id), now = globalThis.performance.now(), at = probed.get(id), place = { target: t, program: 'agent-1' };
  if (notedFor() === null || loggingOut() || scope === undefined || scope === 'none' || refusalOf(id) || (at !== undefined && now - at < PROBE_MS)) return;
  probed.set(id, now);
  void loginToHand(place, undefined, true).then((x) => {
    // Cut, or an answer that decides nothing: asked again a little later, unless something else asked or the account changed.
    if (x !== null || more === 0 || refusalOf(id) || browserKnows(place)) return;
    setTimeout(() => { if (probed.get(id) === now) { probed.delete(id); probeShutOut(t, more - 1); } }, PROBE_AGAIN_MS);
  });
}
/** The person's Try again: what could not be read for these computers is asked once more. A script's refusal is forgotten, so that the
 *  reads it refused go out again: nothing tells this page when a script was changed. */
export function readShutOutAgain(ids: readonly string[]): void {
  for (const id of ids) {
    const pid = refusalOf(id)?.target.project.id ?? '';
    if (projects.get(pid) === 'unread') projects.delete(pid);
    if (projectDocs.get(pid) === 'unread') projectDocs.delete(pid);
    if (ownDocs.get(id) === 'unread') ownDocs.delete(id);
    if (shutOut(id)?.kind === 'script') dropRefusal(id);
  }
  changed();
  askShutOut(ids);
}
/** Rules were written, of this computer or this project: what was read of them is old, and the computers that refused may let this
 *  Hub in within seconds. */
export function rulesChanged(o: RulesOf): void {
  // An answer on its way was asked for before the change: it is dropped, and asked for again.
  turn++;
  for (const m of [projects, projectDocs, ownDocs] as readonly Map<string, unknown>[]) for (const [k, v] of m) if (v === 'reading') m.delete(k);
  const ids = 'computer' in o ? [o.computer] : [...refusedComputers()].filter(([, r]) => r.target.project.id === o.project).map(([id]) => id);
  if ('computer' in o) ownDocs.delete(o.computer); else projectDocs.delete(o.project);
  dropScopes(ids, 'project' in o ? o.project : undefined);
  // A place that asked under the rules of before asks again.
  if ('computer' in o) probed.delete(o.computer); else probed.clear();
  for (const id of ids) { stopTries(id); tryAgainSoon(id); }
  changed();
}
onRulesWrite(rulesChanged);

/** Seconds after a change of the rules at which a computer that refused is read once more: a change is in force after 5 to 20. */
const TRIES = [3, 7, 12, 20, 35] as const;
/** null: all of them were made, until the rules change again. */
const tries = new Map<string, ReturnType<typeof setTimeout> | null>();
function stopTries(id?: string): void {
  for (const [k, t] of tries) if (id === undefined || k === id) { if (t !== null) clearTimeout(t); tries.delete(k); }
}
/** One harmless read of a program that refused, until it lets this Hub in: the pages then read again by themselves. */
function tryAgainSoon(id: string, n = 0): void {
  const after = TRIES[n], who = notedFor();
  if (tries.has(id) || !refusalOf(id)) return;
  if (after === undefined) { tries.set(id, null); return; }
  tries.set(id, setTimeout(() => {
    const r = refusalOf(id), program = r && [...r.programs.keys()][0];
    if (!r || program === undefined || notedFor() !== who) { tries.delete(id); return; }
    void letsInNow({ target: r.target, program }).then((yes) => {
      tries.delete(id);
      if (notedFor() !== who) return;
      if (yes) dropRefusal(id); else tryAgainSoon(id, n + 1);
    });
  }, (after - (TRIES[n - 1] ?? 0)) * 1000));
}

export const onShutOut = (fn: () => void): (() => void) => listeners.add(fn);
const revNow = (): number => rev;
/** Counts the changes: a reader that asks shutOut while it renders calls this. */
export function useShutOutRev(): number { return useSyncExternalStore(onShutOut, revNow, revNow); }

/** Back to the boot state (dispose.ts resetCoreSteps). */
export function resetShutOut(): void {
  stopTries();
  shutIds = new Set();
  resetShutNotes();
  forget();
  changed();
}
