// Pure rules of the snapshots feature: names, the list answer, and what proves a sent change.

import { realmSetOf, stringOrEmpty as str } from '@core';

export interface Snapshot {
  name: string;
  alias: string | null;
  createdAt: string;
  /** When the snapshot was last restored or started a computer; null until then. A restore and a copy both move it,
   *  so it proves neither (a restore is proved by the computer's receipt: restoreProved). */
  lastUsedAt: string | null;
  expiresAt: string | null;
  /** The snapshot also holds the computer's running state (memory), not only its files. */
  stateful: boolean;
  size: number | null;
}

/** One computer's snapshots as the list read selects them (`max` is null when the API names no cap). */
export interface SnapshotList {
  id: string;
  count: number;
  max: number | null;
  items: Snapshot[];
  /** The answer carried a snapshot array. Without one nothing is known, and the tab says the list could not be read. */
  listed: boolean;
  /** Every row was readable and its count (when it names one) agrees with the rows: only then can a missing name
   *  prove a delete, or a present one a take. */
  complete: boolean;
}

type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// An ISO 8601 date-time with a zone (the API's created_at). Date.parse alone also reads a date with no time and rolls an
// impossible calendar day over (a 30th of February reads as a day of March), so the calendar fields are checked as written.
const ISO_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
function realTime(v: string): boolean {
  const m = ISO_TIME.exec(v);
  if (!m) return false;
  const [y, mo, d, h, mi, sec] = m.slice(1, 7).map((x) => Number(x ?? '0')) as [number, number, number, number, number, number];
  const u = new Date(Date.UTC(y, mo - 1, d, h, mi, sec));
  return u.getUTCFullYear() === y && u.getUTCMonth() === mo - 1 && u.getUTCDate() === d && u.getUTCHours() === h && u.getUTCMinutes() === mi && u.getUTCSeconds() === sec && Number.isFinite(Date.parse(v));
}

/** A created time the read can stand on: an ISO 8601 date-time whose calendar fields are real (realTime). Two
 *  snapshots of one name are told apart by it (the API names a snapshot by its name alone), so a row without one is
 *  shown but proves nothing and binds no action. */
const createdOf = (v: unknown): string => (typeof v === 'string' && realTime(v) ? v : '');

/** GET /computers/:id/snapshots, newest first. Rows without a name are left out (the list is then not complete). An
 *  answer that names another computer is not this computer's list at all: nothing is listed, so it shows as unread and
 *  proves nothing; one that names no computer is shown but not complete (nothing binds it to this computer). It is not
 *  complete either when a row has no readable created time, when two rows share a name, or when a `snapshot_count`
 *  is not the number of rows sent. */
export function snapshotsOf(raw: unknown, id: string): SnapshotList {
  const d = obj(obj(raw)?.data);
  if (d?.computer_id !== undefined && d.computer_id !== id) return { id, count: 0, max: null, items: [], listed: false, complete: false };
  const bound = d?.computer_id === id;
  const listed = Array.isArray(d?.snapshots);
  const rows: unknown[] = listed ? (d?.snapshots as unknown[]) : [];
  let dated = true;
  const items = rows.flatMap((x): Snapshot[] => {
    const s = obj(x);
    const name = str(s?.name);
    if (!s || !name) return [];
    const createdAt = createdOf(s.created_at);
    if (!createdAt) dated = false;
    return [{ name, alias: str(s.alias) || null, createdAt, lastUsedAt: str(s.last_used_at) || null, expiresAt: str(s.expires_at) || null, stateful: s.stateful === true, size: num(s.size) }];
  });
  items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  const unique = new Set(items.map((x) => x.name)).size === items.length;
  const counted = d?.snapshot_count === undefined || d.snapshot_count === rows.length;
  return {
    id, count: num(d?.snapshot_count) ?? items.length, max: num(d?.max_snapshots), items, listed,
    complete: listed && bound && counted && dated && unique && items.length === rows.length,
  };
}

/**
 * A name the API keeps as sent: it turns an alias into the snapshot name by keeping letters, digits, `_` and `-`,
 * stripping `-`/`_` at both ends and cutting at 64. A name that already passes is kept whole, so the list shows
 * exactly the sent name (the proof of a lost answer).
 */
export const SNAP_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}[A-Za-z0-9]$/;
export const validSnapName = (v: string): boolean => SNAP_RE.test(v);

/** The longest alias the API takes (UpdateSnapshotAliasRequest / CreateSnapshotRequest). */
export const MAX_LABEL = 100;
/** The characters the API refuses in an alias (the same rule as the API's own): control and format
 *  characters, default-ignorable code points, lone surrogates, private use, and every space but the ASCII space, except
 *  ZWNJ/ZWJ, variation and Mongolian selectors and the visible prepended marks; the three subdivision flags are allowed. */
const ALLOWED_FORMAT = '\\u{200C}\\u{200D}\\u{FE00}-\\u{FE0F}\\u{E0100}-\\u{E01EF}\\u{180B}-\\u{180F}\\u{0600}-\\u{0605}\\u{06DD}\\u{070F}\\u{0890}\\u{0891}\\u{08E2}\\u{110BD}\\u{110CD}';
const REFUSED = new RegExp(`(?![ ${ALLOWED_FORMAT}])[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Z}\\p{Default_Ignorable_Code_Point}]`, 'u');
const FLAG = /\u{1F3F4}\u{E0067}\u{E0062}(?:\u{E0065}\u{E006E}\u{E0067}|\u{E0073}\u{E0063}\u{E0074}|\u{E0077}\u{E006C}\u{E0073})\u{E007F}/gu;
const hidden = (v: string): boolean => REFUSED.test(v.replace(FLAG, ' '));
/** A new label for a snapshot: empty removes it (null); otherwise at most MAX_LABEL characters, none hidden. Returns
 *  the clean label, null for none, or undefined when it is not valid. */
export function cleanLabel(raw: string): string | null | undefined {
  const v = raw.trim();
  if (v === '') return null;
  // The API counts characters (code points), not UTF-16 units: an emoji is one.
  return [...v].length <= MAX_LABEL && !hidden(v) ? v : undefined;
}

/** The days a new snapshot is kept: empty is none sent (the server's default); otherwise a whole number of 1 to 3650.
 *  Returns the days, null for none, or undefined when it is not valid. */
export function cleanExpiry(raw: string): number | null | undefined {
  const v = raw.trim();
  if (v === '') return null;
  if (!/^\d{1,4}$/.test(v)) return undefined;
  const n = Number(v);
  return n >= 1 && n <= 3650 ? n : undefined;
}

/** Only a running or stopped computer can take a snapshot (the Backups tab's Take and the computer menu's item). */
export const canTakeNow = (status: string | undefined): boolean => status === 'running' || status === 'stopped';

/** snap-YYYYMMDD-HHMM in UTC; freeName adds a suffix when the list already holds it. */
export function defaultSnapName(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `snap-${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}-${p(now.getUTCHours())}${p(now.getUTCMinutes())}`;
}

/** `base`, or base-2, base-3 … when the list already holds it (the API refuses a duplicate name). */
export function freeName(base: string, taken: readonly Snapshot[]): string {
  const names = new Set(taken.flatMap((s) => [s.name, s.alias ?? '']));
  if (!names.has(base)) return base;
  for (let n = 2; n < 100; n++) if (!names.has(`${base}-${n}`)) return `${base}-${n}`;
  return base;
}

/** The suggested name of a computer made from a snapshot: "<computer>-<snapshot>", within the 100-character limit. */
export function copyNameFrom(computer: string, snapshot: string): string {
  return `${computer}-${snapshot}`.slice(0, 100).replace(/[-_]+$/, '');
}

/** A taken snapshot is proved only by a fresh, complete list of that computer showing the sent name, and only for a
 *  take sent after a fresh, complete list lacked that name (`fresh`): otherwise a snapshot of that name may be an older
 *  one the API refused to take again. Anything else proves nothing. */
export function snapshotProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = (identity ?? {}) as { computer?: string; name?: string; fresh?: unknown };
  if (!i.computer || !i.name || i.fresh !== true) return undefined;
  return (answers[0] ?? []).some((a) => {
    const l = a as SnapshotList | undefined;
    return !!l && l.complete && l.id === i.computer && l.items.some((s) => s.name === i.name);
  })
    ? 'applied'
    : undefined;
}

/** A rename is proved only by a fresh list of that computer in which the snapshot carries exactly the sent label (none
 *  when the label was removed); anything else proves nothing. */
export function snapshotRenamedProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = (identity ?? {}) as { computer?: string; name?: string; alias?: string | null };
  if (!i.computer || !i.name || i.alias === undefined) return undefined;
  return (answers[0] ?? []).some((a) => {
    const l = a as SnapshotList | undefined;
    const x = l && l.complete && l.id === i.computer ? l.items.find((y) => y.name === i.name) : undefined;
    return !!x && x.alias === i.alias;
  })
    ? 'applied'
    : undefined;
}

/** A deleted snapshot is proved only by a fresh, complete list of that computer without the sent name; anything else
 *  (a malformed answer, an unreadable row) proves nothing. */
export function snapshotGoneProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = (identity ?? {}) as { computer?: string; name?: string };
  if (!i.computer || !i.name) return undefined;
  return (answers[0] ?? []).some((a) => {
    const l = a as SnapshotList | undefined;
    return !!l && l.complete && l.id === i.computer && !l.items.some((s) => s.name === i.name);
  })
    ? 'applied'
    : undefined;
}

/** A restore is proved only by its computer's own row (the detail read) whose receipt names the request id that
 *  restore was sent with: the API writes it once the host confirmed that restore, and never for another one. Another
 *  id, no receipt, a row of another computer or a hold without a request id proves nothing (it stays held: another
 *  restore may have been recorded after it, or its receipt is still being published). No time is compared. */
export function restoreProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = (identity ?? {}) as { computer?: unknown; requestId?: unknown };
  if (typeof i.computer !== 'string' || !i.computer || typeof i.requestId !== 'string' || !i.requestId) return undefined;
  return (answers[0] ?? []).some((a) => {
    const r = obj(a);
    return !!r && r.id === i.computer && r.last_restore_request_id === i.requestId;
  })
    ? 'applied'
    : undefined;
}

/** A held restore whose computer row (the receipt read) is this computer's and names ANOTHER restore's request id. The
 *  API records only a later restore over an earlier one, so if that other restore came after this one, no read can
 *  confirm this one any more; it may also be an earlier restore while this one is still being published (no order is
 *  exposed, and times are never compared). The band says both. None recorded, or no row yet, is neither. */
export function restoreOvertaken(held: Record<string, unknown> | null, row: unknown): boolean {
  const r = obj(row);
  const sent = held?.requestId;
  return typeof sent === 'string' && sent !== '' && !!r && r.id === held?.computer
    && typeof r.last_restore_request_id === 'string' && r.last_restore_request_id !== '' && r.last_restore_request_id !== sent;
}

/** A computer made from a snapshot is proved only by a row of the computers list that the list did not show at the
 *  press (`before`), with the sent name, project and server, in the realm it was sent under (`realm`: a copy sent in a
 *  realm is put in that realm only; 'all', the base host, counts a row of any realm), that names exactly the sent
 *  origin (source computer, snapshot, and the snapshot's created time as sent), that was handed to the host
 *  (copy_dispatched_at: before that the API may still refuse it and remove the row) and has not failed. No `before`
 *  (no whole list at the press) or no `realm` proves nothing: `before` is the shown realm's list, so a row of an earlier
 *  copy of the same snapshot that lives only in another realm, read under All realms, would read as this one. */
export function copyFromProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = (identity ?? {}) as { computer?: unknown; snapshot?: unknown; createdAt?: unknown; name?: unknown; project?: unknown; server?: unknown; before?: unknown; realm?: unknown };
  const before = Array.isArray(i.before) ? (i.before as unknown[]) : null;
  const filled = (v: unknown): v is string => typeof v === 'string' && v !== '';
  if (!before || !filled(i.computer) || !filled(i.snapshot) || !filled(i.createdAt) || !filled(i.name) || !filled(i.project) || !filled(i.server) || !filled(i.realm)) return undefined;
  const realm = i.realm;
  // Membership by core's strict reader (realmSetOf): a realm_ids list holding anything but realm ids proves none.
  const inRealm = (v: unknown) => realm === 'all' || !!realmSetOf(v)?.includes(realm);
  // Each fresh answer of the list read is one page of rows.
  return (answers[0] ?? []).flatMap((page) => (Array.isArray(page) ? page : [])).some((a) => {
    const r = obj(a);
    return !!r && filled(r.id) && !before.includes(r.id) && r.name === i.name && r.project_id === i.project && r.server_id === i.server
      && r.source_computer_id === i.computer && r.source_snapshot === i.snapshot && r.source_snapshot_created_at === i.createdAt
      && filled(r.copy_dispatched_at) && r.status !== 'failed' && inRealm(r.realm_ids);
  })
    ? 'applied'
    : undefined;
}
