// What the padlock may say about a computer: one rule for the list, the cards, the Overview and the one-line summary, whatever
// the order in which the answers come. After a change of rules it says "closed" or "open" again only once a read of the rules
// shows a later version than the one the change was made against, and shows it in force; the list row counts again only once it
// was read after that. Until then the change is on its way; when the rules or the list cannot be read, that is what it says. A
// computer whose rules were not changed here is as its list row says.
import type { ProjectRules } from './access.logic';

export type LockScope = 'computer' | 'project' | 'both' | 'none';
/** A change sent from this tab (or first seen on its way): the version it was made against, when, when a read first showed a
 *  later version, and whether one showed it in force. */
export interface RulesChange { from: number; at: number; seen?: number; held?: boolean }
/** The last answer held for a document: its version, whether it closes, whether the API says it is not in force yet, when it
 *  was read, and whether the read after it failed. */
export interface RulesRead { version: number; closes: boolean; onWay: boolean; at: number; failed: boolean }
export interface LockFacts {
  /** The list row's word, when its page of the list was read, and whether the read after it failed. */
  listed: LockScope | undefined;
  listedAt: number;
  listFailed?: boolean;
  own?: RulesRead | undefined;
  project?: RulesRead | undefined;
  /** Asked, and no answer was ever held. */
  ownFailed?: boolean;
  projectFailed?: boolean;
  /** Whether the project has rules, as read with the computer's own. */
  projectHas?: { value: ProjectRules; at: number; failed: boolean } | undefined;
  ownChange?: RulesChange | undefined;
  projectChange?: RulesChange | undefined;
}
/** `way`: saved, not known to be in force. `unread`: that, and asking failed. `scope`: newer than the row. `listed`: the row.
 *  What is missing: a read of the computer's own rules, of its project's, or of the list. */
export type LockSays = { kind: 'way' | 'unread'; own?: boolean; project?: boolean; list?: boolean } | { kind: 'listed' } | { kind: 'scope'; scope: LockScope };

/** A read this long after a change that still shows the version from before it: the change did not go through. */
export const CHANGE_LOST_MS = 60_000;
/** A list read may have been sent before the change and answer after it. The list is asked again this long after a change is
 *  seen, which ends such a read: only an answer from after that is known to be newer. */
export const LIST_AGAIN_MS = 600;

export const scopeBy = (own: boolean, project: ProjectRules | undefined): LockScope =>
  project === 'yes' ? (own ? 'both' : 'project') : own ? 'computer' : 'none';

/** Several changes may go out one right after the other, each against the version the one before it made: a read from before
 *  any of them is from before the last. */
const isBefore = (read: RulesRead, change: RulesChange): boolean => read.version <= change.from;
const isLost = (read: RulesRead | undefined, change: RulesChange): boolean =>
  !!read && isBefore(read, change) && read.at >= change.at + CHANGE_LOST_MS;
/** When the change was first seen as saved. Undefined before that. */
export const seenAt = (read: RulesRead | undefined, change: RulesChange): number | undefined =>
  change.seen ?? (read && !isBefore(read, change) ? read.at : undefined);
/** Whether this read shows the change in force. */
export const holdsIn = (read: RulesRead | undefined, change: RulesChange): boolean => !!read && !isBefore(read, change) && !read.onWay;

function waits(read: RulesRead | undefined, change: RulesChange | undefined, failed = false): 'way' | 'unread' | null {
  if (!read) return change ? (failed ? 'unread' : 'way') : null;
  return (!!change && isBefore(read, change)) || read.onWay ? (read.failed ? 'unread' : 'way') : null;
}

/** What is still open of the changes sent from this tab, by the reads of the rules alone. */
function pendingOf(f: LockFacts) {
  // Seen in force, and the list read after it: over, also when the answers about the rules are no longer held.
  const isOver = (read: RulesRead | undefined, change: RulesChange) =>
    !read && change.held === true && change.seen !== undefined && f.listedAt > change.seen + LIST_AGAIN_MS;
  const open = (read: RulesRead | undefined, change: RulesChange | undefined) =>
    change && !isLost(read, change) && !isOver(read, change) ? change : undefined;
  const ownChange = open(f.own, f.ownChange), projectChange = open(f.project, f.projectChange);
  return {
    ownChange, ownWaits: waits(f.own, ownChange, f.ownFailed), projectWaits: waits(f.project, projectChange, f.projectFailed),
    projectSeen: projectChange ? seenAt(f.project, projectChange) : undefined,
  };
}

/** Whether the rules read last may be told in words ("Everyone"): for a place that reads both documents itself, so the list has no
 *  say in it. After a change of the project's rules, only once it was asked again whether the project has some. */
export function rulesSay(f: LockFacts): 'holds' | 'way' | 'unread' {
  const { ownWaits, projectWaits, projectSeen } = pendingOf(f);
  if (ownWaits === 'unread' || projectWaits === 'unread') return 'unread';
  if (ownWaits || projectWaits) return 'way';
  const has = f.projectHas;
  if (projectSeen === undefined || (has && !has.failed && has.at >= projectSeen)) return 'holds';
  return has?.failed ? 'unread' : 'way';
}

export function lockSays(f: LockFacts): LockSays {
  const { ownChange, ownWaits, projectWaits, projectSeen } = pendingOf(f);
  if (ownWaits || projectWaits) {
    return { kind: ownWaits === 'unread' || projectWaits === 'unread' ? 'unread' : 'way', own: ownWaits !== null, project: projectWaits !== null };
  }
  const own = f.own;
  // Whether the row says that the computer has rules of its own.
  const rowCloses = f.listed === undefined ? undefined : f.listed === 'computer' || f.listed === 'both';
  const differs = !!own && rowCloses !== undefined && own.closes !== rowCloses;
  // The row says otherwise than an older read of the rules: changed elsewhere since, and maybe not in force yet.
  if (own && differs && own.at <= f.listedAt) return { kind: own.failed ? 'unread' : 'way', own: true };
  const has = f.projectHas;
  // Right after a change of the project's rules only the list says it: a read of whether it has some may have been sent before.
  const hasIsNew = projectSeen === undefined || (has !== undefined && has.at > projectSeen + LIST_AGAIN_MS);
  if (own && !own.failed && own.at > f.listedAt && has && !has.failed && has.at > f.listedAt && has.value !== 'unknown' && hasIsNew) {
    return { kind: 'scope', scope: scopeBy(own.closes, has.value) };
  }
  // In force, and the row may still be from before the change.
  const seen = Math.max(ownChange ? seenAt(own, ownChange) ?? 0 : 0, projectSeen ?? 0);
  if (seen > 0 && f.listedAt <= seen + LIST_AGAIN_MS) return { kind: f.listFailed ? 'unread' : 'way', list: true };
  // A newer read of the computer's own rules wins over the row, which still says what it knows of the project's.
  if (own && differs && !own.failed) return { kind: 'scope', scope: scopeBy(own.closes, f.listed === 'project' || f.listed === 'both' ? 'yes' : 'no') };
  return { kind: 'listed' };
}
