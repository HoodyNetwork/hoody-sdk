// What a notice says about computers whose access rules keep this Hub out (core/shut-out.ts knows why). The computers with the
// same reason stand together; ShutOut.tsx draws the groups.
import { errorComputer, shutOut, shutSuspect, type ShutOut } from '@core';
import { infoOf } from '../states/errorDetails.pure';
import { byLocale } from '../lang';
import { maskId } from './Ids.pure';

/** A computer a page could not read. */
export interface ShutRow {
  readonly computer: string;
  /** Left out: the top bar's list names it. */
  readonly name?: string | undefined;
}

export interface ShutGroupView {
  readonly key: string;
  readonly rows: readonly ShutRow[];
  /** One of them: they all have the same reason. */
  readonly why: ShutOut;
  /** Those that also have rules of their own beside their project's. */
  readonly own: readonly ShutRow[];
}

/** What a failed read says about its computer: its address refused this Hub ('said'), or gave this page nothing it can read
 *  ('silent', only on a Hub opened from disk: core names the computer of a call without an answer nowhere else, kit.ts). The second
 *  is access rules' doing only where the rules say so. */
function refusedAt(error: unknown): { id: string; how: 'said' | 'silent' } | null {
  if (error == null) return null;
  const info = infoOf(error), id = info.outcome === 'failed' ? errorComputer(info) : null;
  if (id === null) return null;
  if (info.code === 'ACCESS_DENIED' || info.code === 'ACCESS_DENIED_BY_RULE') return { id, how: 'said' };
  return info.status === null && info.code === 'NETWORK' ? { id, how: 'silent' } : null;
}
/** The computer whose access rules refused this read, or null for every other failure. */
export function shutComputerOf(error: unknown): string | null {
  const at = refusedAt(error);
  return at !== null && (at.how === 'said' || shutOut(at.id) !== null) ? at.id : null;
}
/** The refusal is past: the computer let this Hub in since. The page's read is old, and nobody is told the earlier reason again. */
export function shutIsPast(error: unknown): boolean {
  const at = refusedAt(error);
  return at?.how === 'said' && shutOut(at.id) === null;
}
/** The computer whose rules have to be read before anything can be said about this failure. */
export function shutSuspectOf(error: unknown): string | null {
  const at = refusedAt(error);
  return at !== null && shutSuspect(at.id) ? at.id : null;
}

let listFmt: (() => Intl.ListFormat) | undefined;
const HEX24 = /[0-9a-f]{24}/gi;
/** Names in the reader's own way of listing them. A name that is an id is shortened. */
export const namesOf = (names: readonly string[]): string => (listFmt ??= byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' })))().format(names.map((n) => n.replace(HEX24, maskId)));

/** Who the rules let in, as one word list and what kind it is: the groups by name, or the addresses when every one is a range. */
export function letsWords(why: ShutOut): { kind: 'groups' | 'ips' | 'nobody'; words: string; count: number } {
  const { lets } = why;
  if (lets.length === 0) return { kind: 'nobody', words: '', count: 0 };
  if (lets.every((g) => g.kind === 'ip' && g.range !== undefined)) return { kind: 'ips', words: namesOf(lets.map((g) => g.range!.replace(/\/32$/, ''))), count: lets.length };
  return { kind: 'groups', words: namesOf(lets.map((g) => g.name)), count: lets.length };
}

/** What makes two computers one line of the notice. */
const reasonOf = (w: ShutOut): string => JSON.stringify([w.at, w.kind, w.may, w.closed, w.project,
  // The project's rule is the reason for all of its computers; rules of their own are told apart by who they let in.
  w.where === 'computer' ? w.lets.map((g) => [g.name, g.range]) : 'project']);

export function shutGroups(rows: readonly ShutRow[]): readonly ShutGroupView[] {
  const out = new Map<string, { rows: ShutRow[]; own: ShutRow[]; why: ShutOut }>();
  const seen = new Set<string>();
  for (const row of rows) {
    const why = seen.has(row.computer) ? null : shutOut(row.computer);
    if (!why) continue;
    seen.add(row.computer);
    const key = reasonOf(why), g = out.get(key) ?? { rows: [], own: [], why };
    out.set(key, g);
    g.rows.push(row);
    // The words name the project's groups: of the computers in it, one without rules of its own speaks for them.
    if (g.why.where === 'both' && why.where === 'project') g.why = why;
    if (why.where === 'both') g.own.push(row);
  }
  return [...out].map(([key, g]) => ({ key, ...g }));
}
