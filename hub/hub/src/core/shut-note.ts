// shut-note.ts: which computers refused this Hub for their access rules, and where the list of computers says those rules stand.
// Notes only, in this page's memory; what they mean is shut-out.ts. On its own so that kit.ts can tell it every answer: it
// imports nothing that sends a request.
//
// Contract, in plain words:
//   - A refusal is the proxy's own code for the caller (edgeCodes.ts 'locked'), told by kit.ts's exchange and by nothing else. A
//     program's own 403 has no such code: it is no access rule.
//   - A Hub opened from disk can read no refusal of a computer: the browser gives it no answer at all. There a call without an
//     answer to a computer that has rules is noted as 'silent': a question for the rules themselves (shut-out.ts), no finding.
//     A page can call a computer before the list said whether it has rules: that silence waits for the list (`early`).
//   - It ends for a program with its next answer that is no such refusal (its own error, or a login asked for, came past the rules
//     too), and for the computer with its last refused program. A script can refuse one address of a program and let the others
//     through: its refusal ends with a good answer of the same address, else the page would read it again without end. Such a
//     program is `partly` shut: the read that failed gives the reason, and no whole page does for it.
//   - Everything goes with the account it was noted for.
import { loggingOut, snapshot, subscribe as onCore, type Target } from './ctx';
import { programOf } from './hosts';
import { isPlainRecord } from './shape';

/** 'rules': no rule lets this caller in. 'script': a script on the address refused it. 'silent': nothing this page can read, a
 *  question for the rules (shut-out.ts) and no finding. */
export type ShutSays = 'rules' | 'script' | 'silent';
export type ShutWhere = 'project' | 'computer' | 'both';
export interface Refusal { readonly target: Target; readonly programs: ReadonlyMap<string, ShutSays>; /** Those of the programs that answer at other addresses. */ readonly partly: ReadonlySet<string> }
interface Noted { readonly target: Target; readonly programs: Map<string, ShutSays>; /** By program: the addresses a script refused. */ readonly at: Map<string, Set<string>>; readonly partly: Set<string> }

let owner: string | null = null;
const refusals = new Map<string, Noted>();
const scopes = new Map<string, ShutWhere | 'none'>();
const listeners = new Set<(newAccount: boolean) => void>();
function tell(newAccount: boolean): void {
  for (const l of [...listeners]) { try { l(newAccount); } catch { /* the listener's own */ } }
}
/** The account whose notes these are; null while nobody is signed in. */
export const notedFor = (): string | null => owner;
export function syncShutNotes(): void {
  const now = loggingOut() ? null : snapshot().account;
  if (now === owner) return;
  owner = now;
  forget();
  tell(true);
}
/** When a computer let this Hub in (a monotonic clock): the refusal of a call that went out before it is old. */
const since = new Map<string, number>();
/** By computer and program: calls without an answer from before the list said where the computer's rules stand. Noted once it does. */
const early = new Map<string, Map<string, Target>>();
function forget(): void { for (const m of [refusals, scopes, since, early]) m.clear(); }
onCore(syncShutNotes);

const LOCKED: Readonly<Record<string, ShutSays>> = { 'ACCESS_DENIED': 'rules', 'ACCESS_DENIED_BY_RULE': 'script' };
/** Answers given before the rules are looked at: they say nothing about who gets in. */
const UNDECIDED: readonly string[] = ['ACCESS_RULES_PENDING', 'COMPUTER_STOPPED', 'COMPUTER_PAUSED', 'COMPUTER_STARTING', 'COMPUTER_PROVISIONING'];

/** One HTTP answer of a call to a computer (kit.ts's exchange); `code` is the refusal's code, `sentAt` when the call went out (a
 *  monotonic clock; left out: just now). */
export function noteShutAnswer(t: Target | null | undefined, url: string, status: number, code: string | null, sentAt?: number): void {
  const program = t ? programOf(url, t) : null;
  if (!t || program === null) return;
  syncShutNotes();
  const id = t.container.id;
  const says = status === 403 && code !== null && Object.hasOwn(LOCKED, code) ? LOCKED[code]! : null;
  if (says !== null) { early.get(id)?.delete(program); if (sentAt === undefined || sentAt >= (since.get(id) ?? 0)) put(t, program, says, pathOf(url)); return; }
  if (status === 429 || (code !== null && UNDECIDED.includes(code))) return;
  early.get(id)?.delete(program);
  const was = refusals.get(id), at = was?.at.get(program);
  if (!was?.programs.has(program)) return;
  if (at) {
    at.delete(pathOf(url));
    if (at.size > 0) { if (!was.partly.has(program)) { was.partly.add(program); tell(false); } return; }
    was.at.delete(program);
  }
  was.partly.delete(program);
  was.programs.delete(program);
  if (was.programs.size === 0) refusals.delete(id);
  tell(false);
}
const pathOf = (url: string): string => /^(?:[a-z]+:\/\/[^/?#]*)?([^?#]*)/i.exec(url)![1]!;
/** One of its programs let this Hub in after its rules changed: the refusals of the others are from before, and so are those of calls
 *  still out. */
export function dropRefusal(id: string): void {
  since.set(id, globalThis.performance.now());
  early.delete(id);
  if (refusals.delete(id)) tell(false);
}
/** A call to a computer that got no answer, on a page opened from disk (see the contract). */
export function noteShutSilence(t: Target | null | undefined, url: string): void {
  const program = t ? programOf(url, t) : null;
  if (!t || program === null) return;
  syncShutNotes();
  const id = t.container.id, scope = scopes.get(id);
  if (scope === undefined) early.set(id, (early.get(id) ?? new Map<string, Target>()).set(program, t));
  else if (scope !== 'none') put(t, program, 'silent');
}
function put(t: Target, program: string, says: ShutSays, path?: string): void {
  const id = t.container.id, had = refusals.get(id), now: Noted = had ?? { target: t, programs: new Map(), at: new Map(), partly: new Set() };
  if (says === 'script' && path !== undefined) now.at.set(program, (now.at.get(program) ?? new Set()).add(path));
  else now.at.delete(program);
  // No rule lets it in: that holds for all of the program.
  const whole = says !== 'script' && now.partly.delete(program);
  if (now.programs.get(program) === says && !whole) return;
  now.programs.set(program, says);
  if (!had) refusals.set(id, now);
  tell(false);
}

const SCOPES: readonly unknown[] = ['project', 'computer', 'both', 'none'];
/** The rows of a successful read of the shown account's computers (power.ts): where the rules of each stand. */
export function noteShutRows(list: readonly unknown[]): void {
  syncShutNotes();
  let moved = false;
  for (const r of list) {
    if (!isPlainRecord(r) || typeof r.id !== 'string' || !SCOPES.includes(r.proxy_permissions_scope)) continue;
    const now = r.proxy_permissions_scope as ShutWhere | 'none';
    // News also without a refusal: a place that only asks where rules are (shut-out.ts probeShutOut) can ask now.
    if (scopes.get(r.id) !== now) { scopes.set(r.id, now); moved = moved || now !== 'none' || refusals.has(r.id); }
  }
  if (moved) tell(false);
  for (const [id, by] of [...early]) {
    const scope = scopes.get(id);
    if (scope === undefined) continue;
    early.delete(id);
    if (scope !== 'none') for (const [program, t] of by) put(t, program, 'silent');
  }
}

/** Whose rules a write was for. */
export type RulesOf = { readonly computer: string } | { readonly project: string };
const RULES = /^\/(computers|projects)\/:[a-z]+\/proxy\/permissions(?:\/|$)/;
const writers = new Set<(of: RulesOf) => void>();
export function onRulesWrite(fn: (of: RulesOf) => void): void { writers.add(fn); }
/** A Hoody API call ended (api.ts), whichever page sent it and however it ended: when it wrote access rules, what was read of them is
 *  old. */
export function noteRulesWrite(method: string, path: string, params: Readonly<Record<string, unknown>> | null | undefined): void {
  const m = method === 'GET' ? null : RULES.exec(path), id = m && params ? params[m[1] === 'computers' ? 'id' : 'pid'] : null;
  if (typeof id !== 'string') return;
  for (const w of [...writers]) { try { w(m![1] === 'computers' ? { computer: id } : { project: id }); } catch { /* the listener's own */ } }
}

export const refusalOf = (id: string): Refusal | undefined => refusals.get(id);
export const refusedComputers = (): ReadonlyMap<string, Refusal> => refusals;
export const scopeOf = (id: string): ShutWhere | 'none' | undefined => scopes.get(id);
/** Rules were saved: the row's word about these computers is old (`none given`: about all of them), and so is a silence that still
 *  waits for it. `project`: the rules were those of this project, which hold for its silent computers too. */
export function dropScopes(ids?: readonly string[], project?: string): void {
  if (!ids) { scopes.clear(); early.clear(); return; }
  for (const id of ids) { scopes.delete(id); early.delete(id); }
  if (project !== undefined) for (const [id, by] of [...early]) if ([...by.values()].some((t) => t.project.id === project)) early.delete(id);
}
/** Told after each change; true when the notes of another account went. */
export function onShutNotes(fn: (newAccount: boolean) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function resetShutNotes(): void { owner = null; forget(); }
