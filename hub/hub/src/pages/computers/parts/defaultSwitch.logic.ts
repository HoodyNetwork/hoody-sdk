// The account's default computer: the one parser of the API's default-candidates answer, and the pure rules the
// badge, the "Make default…" item and the guided delete of the default read. No React, no requests.
//
// The wire (GET /computers/default-candidates, base host, sign-in sessions only):
//   { data: { current_default: {id, name, valid} | null, can_switch, switch_blocked, computers: [ {id, name, project_id,
//     server_id, is_default, eligible, reason, delete_blocked} ] } }
// Parsed at the boundary: every field read is checked, a contradiction (two defaults, a default row the current_default
// does not name, an eligible row with a reason, a blocked switch without why) makes the whole answer unknown (null).
// A reason or block code the Hub has no words for keeps its code and reads in general words ('other').
import type { Computer } from '../types';

export interface CandidateRow {
  readonly id: string;
  readonly name: string;
  readonly projectId: string;
  readonly serverId: string | null;
  readonly isDefault: boolean;
  readonly eligible: boolean;
  /** Why it can't be the default (an API code), null when eligible. */
  readonly reason: string | null;
  /** What a delete of it would still be refused for, ignoring the default refusal itself (an API code). */
  readonly deleteBlocked: string | null;
}

export interface Candidates {
  readonly current: { readonly id: string; readonly name: string; readonly valid: boolean } | null;
  readonly canSwitch: boolean;
  readonly switchBlocked: string | null;
  /** In the API's order: First project first, then the API's own preference. */
  readonly rows: readonly CandidateRow[];
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : null);
const CODE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const id = (v: unknown): v is string => typeof v === 'string' && v !== '';
const codeOrNull = (v: unknown): string | null | undefined => (v === null ? null : typeof v === 'string' && CODE.test(v) ? v : undefined);

function rowOf(v: unknown): CandidateRow | null {
  const x = rec(v);
  if (!x) return null;
  const reason = codeOrNull(x.reason);
  const deleteBlocked = codeOrNull(x.delete_blocked);
  const serverId = x.server_id === null ? null : id(x.server_id) ? x.server_id : undefined;
  if (!id(x.id) || typeof x.name !== 'string' || !id(x.project_id) || serverId === undefined) return null;
  if (typeof x.is_default !== 'boolean' || typeof x.eligible !== 'boolean' || reason === undefined || deleteBlocked === undefined) return null;
  // An eligible row names no reason; a row that is neither eligible nor the default says why.
  if (x.eligible && reason !== null) return null;
  if (!x.eligible && !x.is_default && reason === null) return null;
  return { id: x.id, name: x.name, projectId: x.project_id, serverId, isDefault: x.is_default, eligible: x.eligible, reason, deleteBlocked };
}

/** The answer as the Hub reads it, or null when any field read is missing, malformed or contradicts another. */
export function candidatesOf(raw: unknown): Candidates | null {
  const d = rec(rec(raw)?.data);
  if (!d) return null;
  let current: Candidates['current'];
  if (d.current_default === null) current = null;
  else {
    const c = rec(d.current_default);
    if (!c || !id(c.id) || typeof c.name !== 'string' || typeof c.valid !== 'boolean') return null;
    current = { id: c.id, name: c.name, valid: c.valid };
  }
  const switchBlocked = codeOrNull(d.switch_blocked);
  if (typeof d.can_switch !== 'boolean' || switchBlocked === undefined) return null;
  // A blocked switch says why; an open one names nothing.
  if (d.can_switch === (switchBlocked !== null)) return null;
  if (!Array.isArray(d.computers)) return null;
  const rows: CandidateRow[] = [];
  const seen = new Set<string>();
  for (const v of d.computers) {
    const r = rowOf(v);
    if (!r || seen.has(r.id)) return null;
    seen.add(r.id);
    rows.push(r);
  }
  // At most one default, and it is the one current_default names.
  const defaults = rows.filter((r) => r.isDefault);
  if (defaults.length > 1) return null;
  if (defaults[0] && defaults[0].id !== current?.id) return null;
  return { current, canSwitch: d.can_switch, switchBlocked, rows };
}

/** The codes the Hub has its own words for; any other reads as 'other'. */
export const REASONS = [
  'DEFAULT_NOT_IN_FIRST_PROJECT', 'DEFAULT_COMPUTER_STATE', 'DEFAULT_SERVER_NOT_ELIGIBLE', 'DEFAULT_SERVER_UNSUPPORTED',
  'NO_BASE_FREE_SERVER', 'DEFAULT_SUPPORT_REQUIRED', 'DEFAULT_BEING_PREPARED', 'COMPUTER_OPERATION_IN_PROGRESS',
  'COMPUTER_CHANGED_DURING_REQUEST',
] as const;
export type Reason = (typeof REASONS)[number] | 'other';
export const DELETE_BLOCKS = ['LAST_COMPUTER_ON_FREE_SERVER', 'SUBSERVER_DORMANT', 'COMPUTER_SERVER_MISSING', 'COMPUTER_QUARANTINED', 'COMPUTER_FINALIZING'] as const;
export type DeleteBlock = (typeof DELETE_BLOCKS)[number] | 'other';

export const reasonOf = (code: string): Reason => ((REASONS as readonly string[]).includes(code) ? (code as Reason) : 'other');
export const deleteBlockOf = (code: string): DeleteBlock => ((DELETE_BLOCKS as readonly string[]).includes(code) ? (code as DeleteBlock) : 'other');

/** The codes a make-default refusal may carry (routes.ts declares them, so core keeps them). */
export const MAKE_DEFAULT_CODES = REASONS;
/** The codes the changed DELETE adds (routes.ts declares them on both delete routes). */
export const DELETE_CODES = ['COMPUTER_IS_DEFAULT', 'LAST_COMPUTER_ON_FREE_SERVER'] as const;

/** A live default: the account's default whose server has not ended. Its delete is guided; an expired one deletes directly. */
export const liveDefault = (c: Pick<Computer, 'is_default' | 'server_expired'>): boolean => c.is_default === true && c.server_expired !== true;

/** Where the person may change the default: a sign-in session (not a key) with All realms shown. */
export const switchPlace = (account: boolean, shownRealm: string): boolean => account && shownRealm === 'all';

/** Whose computer it is, from the projects list: the signed-in account's own, someone else's, or not known yet (the
 *  projects not read, the project not listed, its owner or the account unknown). */
export type Ownership = 'own' | 'other' | 'unknown';
export function ownershipOf(c: Pick<Computer, 'project_id'>, projects: readonly { id: string; owner?: string }[] | undefined, uid: string | null | undefined): Ownership {
  const project = projects?.find((p) => p.id === c.project_id);
  if (!project || !project.owner || !uid) return 'unknown';
  return project.owner === uid ? 'own' : 'other';
}

/** What Delete does on one computer. The row's own flag and the place are judged first, ownership after:
 *  - `plain`: not a live default, the page's normal typed delete;
 *  - `guided`: the owner's live default in a sign-in session under All realms;
 *  - `off`: a live default anywhere else, never the plain delete: `elsewhere` (a key session or a realm view),
 *    `checking` (whose it is not known yet), `notYours` (another account's default). */
export type DeleteGate = { kind: 'plain' } | { kind: 'guided' } | { kind: 'off'; why: 'elsewhere' | 'checking' | 'notYours' };
export function deleteGate(c: Pick<Computer, 'is_default' | 'server_expired'>, ownership: Ownership, place: boolean): DeleteGate {
  if (!liveDefault(c)) return { kind: 'plain' };
  if (!place) return { kind: 'off', why: 'elsewhere' };
  if (ownership === 'unknown') return { kind: 'off', why: 'checking' };
  if (ownership === 'other') return { kind: 'off', why: 'notYours' };
  return { kind: 'guided' };
}

/** A refused typed delete that must read the default state again before any further confirmation: the changed
 *  DELETE's own codes, and any 409 (something changed meanwhile). */
export const deleteRefusedForDefault = (r: { outcome: string; code?: string; status?: number }): boolean =>
  r.outcome === 'failed' && ((DELETE_CODES as readonly string[]).includes(r.code ?? '') || r.status === 409);

/** What the "Make default…" item of one computer is, from the candidates read. */
export type MenuDefault =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'unread' }
  | { kind: 'on' }
  | { kind: 'off'; reason: Reason };

/** `own`: the computer's project is the signed-in account's (known from the projects list). A computer the candidates
 *  answer does not list is not the owner's own: no item. The default itself has none either. */
export function menuDefault(c: Pick<Computer, 'id' | 'is_default'>, own: boolean, read: { data: Candidates | undefined; isError: boolean }): MenuDefault {
  if (!read.data) return !own || c.is_default === true ? { kind: 'none' } : read.isError ? { kind: 'unread' } : { kind: 'loading' };
  const row = read.data.rows.find((r) => r.id === c.id);
  if (!row || row.isDefault) return { kind: 'none' };
  if (!read.data.canSwitch && read.data.switchBlocked) return { kind: 'off', reason: reasonOf(read.data.switchBlocked) };
  return row.eligible ? { kind: 'on' } : { kind: 'off', reason: reasonOf(row.reason ?? '') };
}

/** The guided delete of the default, from one candidates read, for the computer `id` about to be deleted.
 *  `stop`: say why and offer no switch; `none`: no other computer can be the default; `pick`: the eligible others, in
 *  the API's order (the first is preselected); `free`: it is no longer the default and nothing blocks its delete, so
 *  the normal typed delete comes next. */
export type GuidedStep =
  | { kind: 'stop'; why: { switch: Reason } | { delete: DeleteBlock } }
  | { kind: 'none' }
  | { kind: 'pick'; rows: readonly CandidateRow[] }
  | { kind: 'free' }
  | { kind: 'gone' };

export function guidedStep(cands: Candidates, idToDelete: string): GuidedStep {
  const row = cands.rows.find((r) => r.id === idToDelete);
  if (!row) return { kind: 'gone' };
  if (row.deleteBlocked) return { kind: 'stop', why: { delete: deleteBlockOf(row.deleteBlocked) } };
  if (!row.isDefault) return { kind: 'free' };
  if (!cands.canSwitch) return { kind: 'stop', why: { switch: reasonOf(cands.switchBlocked ?? '') } };
  const rows = cands.rows.filter((r) => r.eligible && !r.isDefault && r.id !== idToDelete);
  return rows.length ? { kind: 'pick', rows } : { kind: 'none' };
}

/** A make-default is proved only by a fresh candidates answer that names the sent computer the default. */
export function makeDefaultProves(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const want = rec(identity)?.computer;
  if (!id(want)) return undefined;
  return (answers[0] ?? []).some((a) => {
    const c = a as Candidates | null;
    return !!c && Array.isArray(c.rows) && c.current?.id === want && c.rows.some((r) => r.id === want && r.isDefault);
  }) ? 'applied' : undefined;
}
