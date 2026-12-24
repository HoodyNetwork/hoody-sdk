// The Domains page's data: every read and write, declared once over core (coreSource). Each read turns the API's answer
// into the page's shape through its one parser (logic.ts); an answer that does not parse is a failed read, never a
// guess. Each write is one press: core sends it once, and an answer that never came is held until a fresh read proves
// it (proves, below) or the person stops tracking it.
//
// Locks (one held change at a time per thing):
//   - DNS: every record write of one domain shares the lock 'domains.dns' keyed by the domain. Each write carries the
//     version it was made against (If-Match), so a second write while the first is unknown would only be refused.
//   - Point and unpoint share 'domains.point', keyed by the domain.
//   - Contacts share 'domains.contact', keyed by the contact (a new contact by 'new').
//   - A purchase: 'domains.buy' keyed by the name, a renewal: 'domains.renew' keyed by the domain: one order of a thing at a
//     time, whichever tab or panel pressed (core refuses the second unsent). Only the retry of a held one, the same key and
//     the same choices, has a lock of its own (`resend`: named by the hold it repeats, so one at a time too), so it is not
//     refused while the try it repeats is held: however often it leaves, the API answers its key with the first order. Auto-renew: 'domains.renewal' keyed by the domain (one
//     setting change at a time).
//
// Money (register, renew): the idempotency key rides in the body and is the page's, made once per checkout (data
// below: BuyVars.key) and kept with a held send (its identity), so a send whose answer was lost is sent again only with
// the same key and the same choices: the API then answers the first order and charges nothing more. A refusal made
// before any charge is recorded under its key by the API, so the next press after one uses a new key.
// What a held change keeps is its identity below: names, ids and digests, never a contact's details.
//
// Proofs of a lost answer (Check again only reads):
//   - a record added or changed: the fresh records show a record with exactly the sent fields (the id, for a change);
//   - a record deleted: the fresh records of that domain no longer hold its id (ids are never reused);
//   - the whole set replaced: the person's own records are exactly the set that was sent;
//   - point: the domain shows the point at the sent computer with the sent redirect; unpoint: no point;
//   - a contact changed: it shows every sent field; deleted: it is gone; made the default: it is the default;
//   - a new contact: no read can tell (the API takes no key for it and names nothing a list could match), so Check
//     again keeps it unknown and Stop tracking is the way out;
//   - a purchase: the name's own row shows (a row that was not there at the press: `before`); a renewal: the domain's
//     expiry is no longer the one it was sent against; auto-renew: the domain shows the sent setting.
import {
  SourceError, api, capture, coreSource, downloadApi, errorInfo, meRoute, mintSecret, newKey, outcomeOf, sendingChanges, useChangesVersion, useCore, type Ctx, type HeldRow, type HeldSecret, type SourceResult,
  type SourceTable,
} from '@core';
import { hash53 } from '@core/pure';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  agreementUrlOf, contactBody, dataOf, ownRecords, parseAccepted, parseAutoRenew, parseCheck, parseContacts, parseDnsList, parseDnsWrite, parseDomain, parseDomainPage, parseLimits, parseOrder, parseOrderPage,
  addYearsUtc, parseLockAnswer, parseNameserversAnswer, parsePointAnswer, parseQuote, parseRegistrant, parseRegistrantAnswer, parseRegistrantChange, parseRegistrantRules, parseTlds, parsePrivacyDefault, parseTransferRequestAnswer, parseVerification,
  parseWhoisPrivacyAnswer, registerBody, renewBody, requestPending,
  canonicalRecord, isChecked, recordKey, recordLine, recordStateKey, type ApexMode, type CheckResult, type Contact, type ContactFields, type DnsList, type Domain, type DomainPage, type Limits, type Order, type OrderPage,
  type Owner, type PointAnswer, type Quote, type RecordInput, type RegistrantChange, type RegistrantFull, type Tld,
} from './logic';
import type { EndingContactRules } from './contactChecks';
import { routes } from './routes';
import { uniqueById, walkBreak } from './walk';

/** What a proof read says about a held change (core's verdict). */
type ReadVerdict = 'applied' | 'not_applied' | undefined;

/** The parsed answer, or a thrown read error when it does not parse (the read shows its error state). */
function must<T>(v: T | null, what: string): T {
  if (v === null) throw new Error('domains: unreadable ' + what);
  return v;
}
const sel = <T>(parse: (d: unknown) => T | null, what: string) => (raw: unknown): T => must(parse(dataOf(raw)), what);

/** The API's request budgets (x-request-timeout) for a buy and a renewal: past them the call is held, never left busy. */
export const REGISTER_TIMEOUT_MS = 45_000;
export const RENEW_TIMEOUT_MS = 35_000;
/** The most domains one list read asks for (the API's page cap): a person holds far fewer. */
export const LIST_LIMIT = 200;
/** The most orders one read asks for (the API's page cap). */
export const ORDERS_LIMIT = 200;

/** The records of one domain, with the domain they were read for (a proof reads only its own domain's answers). */
export interface DomainRecords extends DnsList {
  readonly domain: string;
}
export interface OrdersParams {
  /** The domain row's id. */
  readonly domain: string;
  readonly cursor: string | null;
}
export interface QuoteParams {
  readonly name: string;
  readonly years: number;
  /** register (the default) or renew one of the account's domains. */
  readonly action?: 'register' | 'renew';
  /** A renewal's quote is keyed on the expiry it renews from (never sent): a renewal that moved it reads a fresh quote. */
  readonly exp?: string | null;
  /** And on the renewal's phase (never sent): before the expiry, or in grace; crossing the expiry reads a fresh quote. */
  readonly phase?: 'term' | 'grace';
}

// ── Change variables ──
export interface RecordAddVars {
  readonly domain: string;
  /** The version the form opened at (pinned then; never the version read at the press). */
  readonly etag: string;
  readonly record: RecordInput;
  /** Ids of records that already looked like this one when the form opened: a lost add is proved only by another. */
  readonly before?: readonly string[];
}
export interface RecordSetVars extends RecordAddVars {
  readonly id: string;
}
export interface RecordRemoveVars {
  readonly domain: string;
  readonly etag: string;
  readonly id: string;
  /** The record as its line ("www A 192.0.2.10"): the held band names it. */
  readonly line?: string;
}
export interface RecordsReplaceVars {
  readonly domain: string;
  readonly etag: string;
  readonly records: readonly RecordInput[];
}
export interface PointVars {
  readonly domain: string;
  readonly computerId: string;
  /** null: a program without a port (the read's own value, sent back as it came). */
  readonly port: number | null;
  readonly apex: ApexMode;
  readonly replaceConflicts: boolean;
  /** The records in the way the page showed: the API deletes them only if they are exactly the ones in the way now. */
  readonly replaceIds?: readonly string[];
  /** The etag of the records read the Replace consent was given on: records changed since are refused (412), never deleted. */
  readonly recordsEtag?: string;
  /** The program and path the point serves, when the domain read gave them (kept on a re-point); else the API's default. */
  readonly program?: string;
  readonly targetPath?: string | null;
  /** What the domain pointed at when the press happened: a re-point the reads could not tell apart from it is unprovable. */
  readonly prev?: { readonly computerId: string; readonly apex: ApexMode | 'other' | null; readonly port: number | null } | null;
}
export interface UnpointVars {
  readonly domain: string;
}
export interface ContactAddVars {
  readonly fields: ContactFields;
  readonly isDefault: boolean;
  /** The Idempotency-Key: a held try's key (core keeps it with the hold, across a reload and other tabs) when this press
   *  retries it, else a new one. The same key with the same details returns the same contact, never a second one. */
  readonly key: string;
  /** This press (a new one each press): its own lock, so a retry is not refused while the try it repeats is held. */
  readonly press: string;
}
export interface ContactSetVars {
  readonly id: string;
  /** Only the fields that changed since the form opened, as the API's body keys (logic contactChanges). */
  readonly changes: Readonly<Record<string, string | null>>;
}
export interface ContactIdVars {
  readonly id: string;
}
export interface BuyVars {
  readonly name: string;
  readonly years: number;
  readonly owner: Owner;
  readonly autoRenew: boolean;
  /** The total the person was shown: never charged above it. */
  readonly maxCents: number;
  /** The checkout's idempotency key (logic isBuyKey): the same for every send of these same choices. */
  readonly key: string;
  /** Only on the retry of a held send (its key and choices again): the hold it repeats, which names this retry's lock.
   *  Two tabs that repeat the same one share it, so core sends one of them; a retry of a retry has another. */
  readonly resend?: string;
  /** The ids of the account's rows of this name before the press (null: not known, so no read can prove the buy). */
  readonly before: readonly string[] | null;
  /** WHOIS privacy as chosen (always sent; undefined only when repeating a held send that was made without it). */
  readonly whoisPrivacy?: boolean;
  /** An ending without WHOIS privacy: the buyer accepted that the contact details may be shown in public WHOIS. */
  readonly acceptPublicWhois?: boolean;
}
export interface RenewVars {
  readonly domain: string;
  readonly years: number;
  /** The expiry the person was shown: the API renews only while it is still this one (never twice). */
  readonly expected: string;
  readonly maxCents: number;
  readonly key: string;
  /** As BuyVars.resend. */
  readonly resend?: string;
  /** The domain row it is sent for (its proof reads only that row). */
  readonly domainId?: string;
}
export interface VerifySendVars {
  readonly domain: string;
}
export interface LockVars {
  readonly domain: string;
  readonly lock: boolean;
  readonly domainId?: string;
}
export interface NameserversVars {
  readonly domain: string;
  readonly mode: 'hoody' | 'custom';
  /** mode custom: the host names, as sent (logic nsHosts). */
  readonly hosts: readonly string[];
  /** The transfer lock was on when the change was sent (kept in the held identity, never sent). */
  readonly lockedBefore?: boolean;
}
/** A change of the owner: a saved contact becomes the LEGAL owner (proof, agreement, the 60-day lock choice), or only
 *  the owner's address and phone change (no proof). The password travels in the body only, never in the identity. */
export type OwnerVars =
  | { readonly domain: string; readonly kind: 'legal'; readonly contactId: string; readonly optOutLock: boolean; readonly password: string }
  | { readonly domain: string; readonly kind: 'address'; readonly changes: Readonly<Record<string, string | null>> };
export interface AutoRenewVars {
  readonly domain: string;
  readonly on: boolean;
  /** Sent only when changed (turning auto-renew off keeps the lead time as it was). */
  readonly leadDays?: number;
  /** The setting the drawer opened with: changed elsewhere since, the API changes nothing (DOMAIN_AUTO_RENEW_CHANGED). */
  readonly expected?: boolean;
}
export interface WhoisPrivacyVars {
  readonly domain: string;
  readonly on: boolean;
  readonly domainId?: string;
}
/** A request for the transfer code Hoody gets for the owner: the password travels in the body only, never in the identity. */
export interface TransferCodeRequestVars {
  readonly domain: string;
  readonly password: string;
  /** The request the tab showed at the press (one whose code was sent, or that was refused), or null: a read that still
   *  shows it does not prove the new one. */
  readonly prior: string | null;
  readonly domainId?: string;
}
export interface TransferCodeCancelVars {
  readonly domain: string;
  /** The request it withdraws (a read showing it settled, or another one open, proves the cancel). */
  readonly request: string;
  readonly domainId?: string;
}

// Records go out in the API's stored form, so what is read back is exactly what was sent (canonicalRecord).
const recordBody = (input: RecordInput): Record<string, unknown> => {
  const r = canonicalRecord(input);
  return {
  type: r.type,
  name: r.name,
  value: r.value,
  ...(r.priority !== undefined ? { priority: r.priority } : {}),
  ...(r.weight !== undefined ? { weight: r.weight } : {}),
  ...(r.port !== undefined ? { port: r.port } : {}),
  ...(r.ttl !== undefined ? { ttl: r.ttl } : {}),
  };
};
const digest = (s: string): string => hash53(s).toString(36);
// A set's digest takes each record's cache time where it was sent with one (a TTL-only change is a change to prove).
const setDigest = (rs: readonly { type: string; name: string; value: string; priority?: number | null; weight?: number | null; port?: number | null; ttl?: number | null }[]): string =>
  digest(rs.map(recordStateKey).sort().join('\u0001'));

/** The fresh records of one domain among a read-back's answers. */
const recordsOf = (answers: readonly (readonly unknown[])[], i: number, domain: unknown): DomainRecords[] =>
  ((answers[i] ?? []) as (DomainRecords | null | undefined)[]).filter((a): a is DomainRecords => !!a && a.domain === domain);
/** The row a control change was sent for, kept in its identity (`i`) when the press knew it. */
const rowOf = (v: { readonly domainId?: string }): { i?: string } => (v.domainId ? { i: v.domainId } : {});
/** The domains of a name among a read-back's answers; with `rowId` (the row the change was sent for) only that row, so an
 *  ended row of the same name (a failed registration in the list) never vetoes a proof. */
const domainsOf = (answers: readonly (readonly unknown[])[], i: number, name: unknown, rowId?: string): Domain[] =>
  ((answers[i] ?? []) as (Domain | null | undefined)[]).filter((d): d is Domain => !!d && d.name === name && (rowId === undefined || d.id === rowId));
const contactsOf = (answers: readonly (readonly unknown[])[], i: number): Contact[] =>
  ((answers[i] ?? []) as (readonly Contact[] | null | undefined)[]).flatMap((l) => (Array.isArray(l) ? l : []));

/** Identities kept by a held change (never a secret, never a contact's details). A record's `line` ("files A 192.0.2.21",
 *  cut to HELD_LINE_MAX) is what its held band names. */
/** `t`: the cache time an add or a change was sent with; `tt`: a replace's records were sent with theirs (both absent on a
 *  domain whose DNS takes none: the read is then compared without it). */
interface RecordIdent { readonly d: string; readonly op: 'add' | 'set' | 'remove' | 'replace'; readonly id?: string; readonly k?: string; readonly before?: readonly string[]; readonly line?: string; readonly t?: number; readonly tt?: true }
/** The longest record line a held band names (a long TXT value is cut with an ellipsis). */
const HELD_LINE_MAX = 80;
const heldLine = (line: string): string => (line.length > HELD_LINE_MAX ? `${line.slice(0, HELD_LINE_MAX - 1)}…` : line);
/** The record line a held record change names, or null (a replace names none). */
export const heldRecordLine = (identity: unknown): string | null => {
  const line = (identity as { line?: unknown } | null)?.line;
  return typeof line === 'string' && line !== '' ? line : null;
};
/** `same`: the sent point equals the one it replaced as far as a read can show (no port in the read): no read proves it. */
/** `prog`/`path`: the program and path sent (a point to the same computer and port over another program is another point). */
interface PointIdent { readonly d: string; readonly op: 'point' | 'unpoint'; readonly c?: string; readonly apex?: ApexMode; readonly port?: number | null; readonly same?: boolean; readonly prog?: string; readonly path?: string | null }
/** `keys`/`vals`: the changed fields' names and a digest of their sent values (never the values themselves). */
/** `def`: a new contact's default flag as sent (the retry with the same key must send it again, or the API refuses it). */
interface ContactIdent { readonly c: string; readonly op: 'add' | 'set' | 'remove' | 'default'; readonly keys?: readonly string[]; readonly k?: string; readonly def?: boolean }

/** A held change no read can prove (its identity says so): its band offers only the warned Stop tracking. */
export const unprovableHold = (identity: unknown): boolean => {
  // Only a new contact (its identity names no contact yet) and a re-point a read cannot tell apart: a held record add
  // keeps Check again (recordProves can prove it). Read as any of the identities (a contact's, a point's or a record's).
  const i = identity as { readonly op?: (ContactIdent | PointIdent | RecordIdent)['op']; readonly c?: string; readonly same?: boolean } | null;
  return (i?.op === 'add' && i?.c === 'new') || i?.same === true;
};

const recordProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as RecordIdent | undefined;
  if (!id) return undefined;
  const reads = recordsOf(answers, 0, id.d);
  if (reads.length === 0) return undefined;
  // Sent with a cache time: proved only by a read naming that same number (a change of the TTL alone too). A read that
  // names none proves nothing (unknown). Sent without one (the domain's DNS takes none): not compared.
  const ttlSame = (r: { ttl: number | null }): boolean => id.t === undefined || r.ttl === id.t;
  const ok = reads.every((l) => {
    // An added record: one of the person's own with exactly the sent fields that was not there when the form opened.
    if (id.op === 'add') return l.items.some((r) => r.managedBy === null && digest(recordKey(r)) === id.k && ttlSame(r) && !(id.before ?? []).includes(r.id));
    if (id.op === 'set') return l.items.some((r) => r.id === id.id && digest(recordKey(r)) === id.k && ttlSame(r));
    if (id.op === 'remove') return !l.items.some((r) => r.id === id.id);
    // A set sent with cache times is proved only when every record reads back with its own sent number: a record read
    // without one keeps its digest apart from the sent one (unknown, never applied), and only that record's.
    const own = ownRecords(l.items);
    return setDigest(own.map((r) => ({
      type: r.type, name: r.name, value: r.value, ...(r.priority !== null ? { priority: r.priority } : {}), ...(r.weight !== null ? { weight: r.weight } : {}), ...(r.port !== null ? { port: r.port } : {}),
      ...(id.tt ? { ttl: r.ttl } : {}),
    }))) === id.k;
  });
  return ok ? 'applied' : undefined;
};

const pointProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as PointIdent | undefined;
  if (!id) return undefined;
  const reads = domainsOf(answers, 0, id.d);
  if (reads.length === 0) return undefined;
  if (id.op === 'point' && id.same) return undefined;
  const ok = reads.every((d) =>
    id.op === 'unpoint'
      ? d.pointKnown && d.point === null
      // A read with no port is "not known" only from an older API that sends no program either; a program without a port
      // (a terminal) is a different point than one sent with a port.
      : d.point !== null && d.point.computerId === id.c && d.point.apex === id.apex && (d.point.program === null || id.port === undefined || d.point.port === id.port)
        // The program and path sent, where the read shows them (an older held point kept neither).
        && (id.prog === undefined || d.point.program === null || d.point.program === id.prog)
        // A held point compares its path whenever it kept one (an older hold kept none: undefined).
        && (id.path === undefined || d.point.program === null || (d.point.targetPath ?? null) === (id.path ?? null)),
  );
  return ok ? 'applied' : undefined;
};

const contactProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as ContactIdent | undefined;
  if (!id || id.op === 'add') return undefined;
  const rows = contactsOf(answers, 0);
  if ((answers[0] ?? []).length === 0) return undefined;
  const row = rows.find((c) => c.id === id.c);
  if (id.op === 'remove') return row === undefined ? 'applied' : undefined;
  if (!row) return undefined;
  if (id.op === 'default') return row.isDefault ? 'applied' : undefined;
  if (!row.details || !id.keys) return undefined;
  const got = contactBody(row.details);
  return digest(JSON.stringify(id.keys.map((k) => got[k] ?? null))) === id.k ? 'applied' : undefined;
};

/** A held purchase keeps its key and the choices it was sent with (never the owner's details: `c` is a saved contact's id,
 *  or 'new'; `u` the saved contact's updated_at that was sent with it, null when none was), so the same send can be made
 *  again, and the rows of its name that were there before (its proof). */
/** `wp`: the WHOIS privacy choice sent (absent: a send made without it, repeated without it); `pw`: the public-WHOIS
 *  acceptance sent. */
export interface BuyIdent {
  readonly n: string; readonly op: 'buy'; readonly key: string; readonly y: number; readonly max: number; readonly ar: boolean; readonly c: string; readonly u?: string | null;
  readonly before: readonly string[] | null; readonly wp?: boolean; readonly pw?: boolean;
}
/** `i` (on the control changes): the domain row the change was sent for; its proof reads only that row. */
export interface RenewIdent { readonly d: string; readonly op: 'renew'; readonly key: string; readonly y: number; readonly max: number; readonly exp: string; readonly i?: string }
interface AutoRenewIdent { readonly d: string; readonly op: 'autorenew'; readonly on: boolean; readonly lead?: number }
interface LockIdent { readonly d: string; readonly op: 'lock'; readonly lock: boolean; readonly i?: string }
interface PrivacyIdent { readonly d: string; readonly op: 'privacy'; readonly on: boolean; readonly i?: string }
/** `prior`: the request that was open at the press (a cancel names it; a new request is proved by another one open). */
interface CodeRequestIdent { readonly d: string; readonly op: 'codeRequest' | 'codeCancel'; readonly prior?: string | null; readonly i?: string }
/** `lk`: the transfer lock was on at the press (a move unlocks and relocks it: off after an unconfirmed move = not relocked). */
interface NsIdent { readonly d: string; readonly op: 'ns'; readonly mode: 'hoody' | 'custom'; readonly k: string; readonly lk?: boolean }
/** `keys`/`k`: an address change's fields and a digest of their sent values (never the values). A legal change names
 *  the contact it sent (its id): no read can tell its outcome apart while the registry confirms it, so it is unprovable. */
interface OwnerIdent { readonly d: string; readonly op: 'owner' | 'address'; readonly c?: string; readonly keys?: readonly string[]; readonly k?: string; readonly same?: boolean }
interface VerifyIdent { readonly d: string; readonly op: 'verify'; readonly same: true }

const buyProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as BuyIdent | undefined;
  if (!id || id.before === null) return undefined;
  // A row of this name the account did not have at the press, made with this press's choices: the order was made (its
  // outcome is on the order). A new row with other choices (another session's purchase of the name) proves nothing.
  return domainsOf(answers, 0, id.n).some((d) => buyMade(id, d)) ? 'applied' : undefined;
};
/** This row of the name is what this purchase made. */
export const buyMade = (id: BuyIdent, d: Domain): boolean => id.before !== null && !id.before.includes(d.id) && madeAsSent(id, d);
/** A new row shows the choices this purchase was sent with, as far as the read says them: its auto-renew, its WHOIS
 *  privacy, and (once registered) an expiry its registration day plus the years sent (a day's slack either way). */
function madeAsSent(id: BuyIdent, d: Domain): boolean {
  if (d.renewal && d.renewal.autoRenew !== null && d.renewal.autoRenew !== id.ar) return false;
  if (id.wp !== undefined && d.whoisPrivacy && d.whoisPrivacy.enabled !== null && d.whoisPrivacy.enabled !== id.wp) return false;
  if (d.registeredAt && d.expiresAt) {
    const target = addYearsUtc(Date.parse(d.registeredAt), id.y);
    const at = Date.parse(d.expiresAt);
    if (Number.isFinite(target) && Number.isFinite(at) && Math.abs(at - target) > 86_400_000) return false;
  }
  return true;
}
const renewProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as RenewIdent | undefined;
  if (!id) return undefined;
  const reads = domainsOf(answers, 0, id.d, id.i);
  // The years asked for were added: the expiry is the one sent against plus those years (a day's slack for the registry's
  // rounding). Another move (an auto-renew, another session) proves nothing: the same key sent again then answers
  // DOMAIN_EXPIRY_CHANGED, a recorded refusal that settles this send.
  return reads.length > 0 && reads.every((d) => renewReached(id, d.expiresAt)) ? 'applied' : undefined;
};
/** A domain's expiry shows this renewal was made: the expiry it was sent against plus its years, within a day either way
 *  (the registry's rounding). An expiry moved further (a longer renewal from elsewhere) does not show this one. */
export function renewReached(id: Pick<RenewIdent, 'exp' | 'y'>, expiresAt: string | null): boolean {
  const sent = Date.parse(id.exp);
  if (!Number.isFinite(sent) || expiresAt === null) return false;
  const target = addYearsUtc(sent, id.y);
  const at = Date.parse(expiresAt);
  return at >= target - 86_400_000 && at <= target + 86_400_000;
}
const autoRenewProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as AutoRenewIdent | undefined;
  if (!id) return undefined;
  const reads = domainsOf(answers, 0, id.d);
  return reads.length > 0 && reads.every((d) => d.renewal?.autoRenew === id.on && (id.lead === undefined || d.renewal?.leadDays === id.lead)) ? 'applied' : undefined;
};
const lockProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as LockIdent | undefined;
  if (!id) return undefined;
  const reads = domainsOf(answers, 0, id.d, id.i);
  return reads.length > 0 && reads.every((d) => d.transferLock === id.lock) ? 'applied' : undefined;
};
const privacyProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as PrivacyIdent | undefined;
  if (!id) return undefined;
  const reads = domainsOf(answers, 0, id.d, id.i);
  return reads.length > 0 && reads.every((d) => d.whoisPrivacy?.enabled === id.on) ? 'applied' : undefined;
};
/** A request: the domain shows a request that is not the one shown at the press (`prior`: a request whose code was sent,
 *  or that was refused, stays in the read until a new one replaces it), being worked on or already further along (its
 *  code sent, or refused). A cancel: the request it named is no longer being worked on. */
const codeRequestProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as CodeRequestIdent | undefined;
  if (!id) return undefined;
  const reads = domainsOf(answers, 0, id.d, id.i).filter((d) => d.transferOut !== null);
  if (reads.length === 0) return undefined;
  const pending = (d: Domain) => requestPending(d.transferOut?.request);
  const made = (d: Domain) => {
    const r = d.transferOut?.request;
    return !!r && (pending(d) || r.status === 'sent' || r.status === 'refused') && (id.prior == null || r.id !== id.prior);
  };
  if (id.op === 'codeRequest') return reads.every(made) ? 'applied' : undefined;
  return reads.every((d) => !pending(d) || d.transferOut?.request?.id !== id.prior) ? 'applied' : undefined;
};
const nsKey = (mode: string, hosts: readonly string[]) => digest(`${mode}\u0001${[...hosts].sort().join(',')}`);
const nsProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as NsIdent | undefined;
  if (!id) return undefined;
  const reads = domainsOf(answers, 0, id.d);
  return reads.length > 0 && reads.every((d) => d.nameservers?.mode === id.mode && nsKey(id.mode, id.mode === 'custom' ? d.nameservers.hosts : []) === id.k) ? 'applied' : undefined;
};
/** The address fields of a registrant read, as the API's contact keys. */
const addressOf = (r: RegistrantFull): Record<string, string | null> => ({
  phone: r.phone, address1: r.address1, address2: r.address2, city: r.city, state: r.state, postal_code: r.postalCode, country: r.country,
});
const ownerProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = identity as OwnerIdent | undefined;
  if (!id || id.op !== 'address' || !id.keys) return undefined;
  const reads = ((answers[0] ?? []) as ({ domain: string; registrant: RegistrantFull } | null | undefined)[]).filter((a) => !!a && a.domain === id.d);
  if (reads.length === 0) return undefined;
  return reads.every((a) => digest(JSON.stringify(id.keys!.map((k) => addressOf(a!.registrant)[k] ?? null))) === id.k) ? 'applied' : undefined;
};

/** A held purchase that can be sent again as it was: a saved contact (its id and the updated_at sent with it) is enough;
 *  typed details are not kept. A hold that kept no updated_at (an older tab's) offers Check again and Stop tracking only:
 *  sent again without it, the send would be another order, or skip the check of an owner edited since. */
export const buyResendable = (identity: unknown): boolean => {
  const i = identity as BuyIdent | null;
  return i?.op === 'buy' && i.c !== 'new' && i.u !== undefined;
};

export const table = {
  reads: {
    domains: { route: routes.domains, input: (cursor: string | null) => ({ query: { limit: LIST_LIMIT, ...(cursor ? { cursor } : {}) } }), select: sel<DomainPage>(parseDomainPage, 'domains') },
    domain: { route: routes.domain, input: (name: string) => ({ params: { domain: name } }), select: sel<Domain>(parseDomain, 'domain') },
    // The account's row of a name, or none (DOMAIN_NOT_FOUND reads as null): the checkout's read before a buy and its proof.
    nameRow: { route: routes.domain, input: (name: string) => ({ params: { domain: name } }), select: sel<Domain>(parseDomain, 'domain'), absentOn: ['DOMAIN_NOT_FOUND'] },
    limits: { route: routes.limits, select: sel<Limits>(parseLimits, 'limits') },
    tlds: { route: routes.tlds, select: sel<Tld[]>(parseTlds, 'tlds'), staleTime: 300_000 },
    // The same catalogue's WHOIS privacy default for a new registration (null: not said).
    privacyDefault: { route: routes.tlds, select: (raw: unknown): boolean | null => parsePrivacyDefault(dataOf(raw)), staleTime: 300_000 },
    // Availability changes slowly and each check counts against a per-minute limit: an answer is kept a minute.
    // Find a domain sends its checks through its own runner (useCheckRun), never through this read, so a purchase's
    // read-back (buyReads) never sends a search's batches again all at once.
    check: { route: routes.check, input: (names: string) => ({ query: { names }, abortFetch: true as const }), select: sel<CheckResult[]>(parseCheck, 'check'), staleTime: 60_000 },
    quote: {
      route: routes.quote,
      input: (p: QuoteParams) => ({ query: { name: p.name, action: p.action ?? 'register', years: p.years, ...(p.action === 'renew' ? {} : { registration_mode: 'own_name' }) } }),
      select: sel<Quote>(parseQuote, 'quote'),
      staleTime: 60_000,
    },
    records: {
      route: routes.records,
      input: (name: string) => ({ params: { domain: name } }),
      select: (raw: unknown, name: string): DomainRecords => ({ ...must(parseDnsList(dataOf(raw)), 'records'), domain: name }),
    },
    contacts: { route: routes.contacts, select: sel<Contact[]>(parseContacts, 'contacts') },
    /** The owner on record, whole, with the domain it was read for (an address change proves itself by it). */
    registrant: {
      route: routes.registrant,
      input: (name: string) => ({ params: { domain: name } }),
      select: (raw: unknown, name: string): RegistrantRead => ({
        domain: name, registrant: must(parseRegistrant(dataOf(raw)), 'registrant'), rules: parseRegistrantRules(dataOf(raw)), latestChange: parseRegistrantChange(dataOf(raw)),
        agreementUrl: agreementUrlOf(dataOf(raw)),
      }),
    },
    /** Whether the account has a password: a transfer code and a change of the owner ask for it then. */
    me: {
      route: meRoute,
      select: (raw: unknown): { hasPassword: boolean | null } => {
        const v = (dataOf(raw) as { has_password?: unknown } | null)?.has_password;
        return { hasPassword: typeof v === 'boolean' ? v : null };
      },
      staleTime: 300_000,
    },
    // One domain row's orders (`domain` its id), a page at a time.
    orders: {
      route: routes.orders,
      input: (p: OrdersParams) => ({ query: { limit: ORDERS_LIMIT, domain: p.domain, ...(p.cursor ? { cursor: p.cursor } : {}) } }),
      select: sel<OrderPage>(parseOrderPage, 'orders'),
    },
    order: { route: routes.order, input: (id: string) => ({ params: { id } }), select: sel<Order>(parseOrder, 'order') },
  },
  changes: {
    register: {
      route: routes.register,
      // The API's own budget for the call (x-request-timeout 45 s): past it the send is held and read back, never left busy.
      input: (v: BuyVars) => ({ body: registerBody(v), timeoutMs: REGISTER_TIMEOUT_MS }),
      select: (raw: unknown) => parseAccepted(dataOf(raw)),
      // The name's own read (nameRow, a missing name reads as none) proves it, and only it: a list, limits or contacts read
      // that fails can never stop that proof (the checkout reads those again itself once the order is made: buyReads).
      reads: ['nameRow'],
      lock: 'domains.buy',
      lockKey: (v: BuyVars) => ({ n: v.name, ...(v.resend ? { p: v.resend } : {}) }),
      identity: (v: BuyVars): BuyIdent => ({
        n: v.name, op: 'buy', key: v.key, y: v.years, max: v.maxCents, ar: v.autoRenew, c: v.owner.kind === 'saved' ? v.owner.id : 'new',
        u: v.owner.kind === 'saved' ? (v.owner.updatedAt ?? null) : null, before: v.before,
        ...(v.whoisPrivacy !== undefined ? { wp: v.whoisPrivacy } : {}), ...(v.acceptPublicWhois ? { pw: true } : {}),
      }),
      proves: buyProves,
    },
    renew: {
      route: routes.renew,
      input: (v: RenewVars) => ({ params: { domain: v.domain }, body: renewBody(v), timeoutMs: RENEW_TIMEOUT_MS }),
      select: (raw: unknown) => parseAccepted(dataOf(raw)),
      reads: ['domain', 'domains', 'orders'],
      lock: 'domains.renew',
      lockKey: (v: RenewVars) => ({ d: v.domain, ...(v.resend ? { p: v.resend } : {}) }),
      identity: (v: RenewVars): RenewIdent => ({ d: v.domain, op: 'renew', key: v.key, y: v.years, max: v.maxCents, exp: v.expected, ...rowOf(v) }),
      proves: renewProves,
    },
    autoRenew: {
      route: routes.autoRenew,
      input: (v: AutoRenewVars) => ({
        params: { domain: v.domain },
        body: { auto_renew: v.on, ...(v.leadDays !== undefined ? { renew_lead_days: v.leadDays } : {}), ...(v.expected !== undefined ? { expected_auto_renew: v.expected } : {}) },
      }),
      select: (raw: unknown) => parseAutoRenew(dataOf(raw)),
      reads: ['domain', 'domains'],
      lock: 'domains.renewal',
      lockKey: (v: AutoRenewVars) => ({ d: v.domain }),
      identity: (v: AutoRenewVars): AutoRenewIdent => ({ d: v.domain, op: 'autorenew', on: v.on, ...(v.leadDays !== undefined ? { lead: v.leadDays } : {}) }),
      proves: autoRenewProves,
    },
    verifySend: {
      route: routes.verifySend,
      input: (v: VerifySendVars) => ({ params: { domain: v.domain }, body: {} }),
      select: (raw: unknown) => parseVerification(dataOf(raw)),
      reads: ['domain'],
      lock: 'domains.verify',
      lockKey: (v: VerifySendVars) => ({ d: v.domain }),
      // A resend shows nowhere a read can see: its hold ends only by Stop tracking (an email the owner may find twice).
      identity: (v: VerifySendVars): VerifyIdent => ({ d: v.domain, op: 'verify', same: true }),
    },
    transferLock: {
      route: routes.transferLock,
      input: (v: LockVars) => ({ params: { domain: v.domain }, body: { transfer_lock: v.lock } }),
      select: (raw: unknown) => parseLockAnswer(dataOf(raw)),
      reads: ['domain', 'domains'],
      lock: 'domains.control',
      lockKey: (v: LockVars) => ({ d: v.domain }),
      identity: (v: LockVars): LockIdent => ({ d: v.domain, op: 'lock', lock: v.lock, ...rowOf(v) }),
      proves: lockProves,
    },
    whoisPrivacy: {
      route: routes.whoisPrivacy,
      input: (v: WhoisPrivacyVars) => ({ params: { domain: v.domain }, body: { whois_privacy: v.on } }),
      select: (raw: unknown) => parseWhoisPrivacyAnswer(dataOf(raw)),
      reads: ['domain', 'domains'],
      lock: 'domains.control',
      lockKey: (v: WhoisPrivacyVars) => ({ d: v.domain }),
      identity: (v: WhoisPrivacyVars): PrivacyIdent => ({ d: v.domain, op: 'privacy', on: v.on, ...rowOf(v) }),
      proves: privacyProves,
    },
    transferCodeRequest: {
      route: routes.transferCodeRequest,
      input: (v: TransferCodeRequestVars) => ({ params: { domain: v.domain }, body: v.password ? { current_password: v.password } : {} }),
      select: (raw: unknown) => parseTransferRequestAnswer(dataOf(raw)),
      reads: ['domain'],
      lock: 'domains.transferCode',
      lockKey: (v: TransferCodeRequestVars) => ({ d: v.domain }),
      identity: (v: TransferCodeRequestVars): CodeRequestIdent => ({ d: v.domain, op: 'codeRequest', prior: v.prior, ...rowOf(v) }),
      proves: codeRequestProves,
    },
    transferCodeCancel: {
      route: routes.transferCodeCancel,
      // The request it withdraws rides along: one made since in another window is refused, never cancelled.
      input: (v: TransferCodeCancelVars) => ({ params: { domain: v.domain }, query: { request_id: v.request } }),
      reads: ['domain'],
      lock: 'domains.transferCode',
      lockKey: (v: TransferCodeCancelVars) => ({ d: v.domain }),
      identity: (v: TransferCodeCancelVars): CodeRequestIdent => ({ d: v.domain, op: 'codeCancel', prior: v.request, ...rowOf(v) }),
      proves: codeRequestProves,
    },
    nameservers: {
      route: routes.nameservers,
      input: (v: NameserversVars) => ({ params: { domain: v.domain }, body: { mode: v.mode, ...(v.mode === 'custom' ? { hosts: [...v.hosts] } : {}) } }),
      select: (raw: unknown) => parseNameserversAnswer(dataOf(raw)),
      reads: ['domain', 'domains', 'records'],
      lock: 'domains.control',
      lockKey: (v: NameserversVars) => ({ d: v.domain }),
      identity: (v: NameserversVars): NsIdent => ({ d: v.domain, op: 'ns', mode: v.mode, k: nsKey(v.mode, v.mode === 'custom' ? v.hosts : []), ...(v.lockedBefore ? { lk: true } : {}) }),
      proves: nsProves,
    },
    registrantSet: {
      route: routes.registrantSet,
      input: (v: OwnerVars) => ({
        params: { domain: v.domain },
        body: v.kind === 'legal'
          ? { contact_id: v.contactId, accept_registration_agreement: true, opt_out_transfer_lock: v.optOutLock, ...(v.password ? { current_password: v.password } : {}) }
          : { contact: { ...v.changes } },
      }),
      select: (raw: unknown) => parseRegistrantAnswer(dataOf(raw)),
      reads: ['registrant', 'domain', 'domains'],
      lock: 'domains.owner',
      lockKey: (v: OwnerVars) => ({ d: v.domain }),
      identity: (v: OwnerVars): OwnerIdent => {
        if (v.kind === 'legal') return { d: v.domain, op: 'owner', c: v.contactId, same: true };
        const keys = Object.keys(v.changes).sort();
        return { d: v.domain, op: 'address', keys, k: digest(JSON.stringify(keys.map((k) => v.changes[k] ?? null))) };
      },
      proves: ownerProves,
    },
    recordAdd: {
      route: routes.recordAdd,
      input: (v: RecordAddVars) => ({ params: { domain: v.domain }, ifMatch: v.etag, body: recordBody(v.record) }),
      select: (raw: unknown) => parseDnsWrite(dataOf(raw)),
      reads: ['records', 'domain'],
      lock: 'domains.dns',
      lockKey: (v: RecordAddVars) => ({ d: v.domain }),
      identity: (v: RecordAddVars): RecordIdent => ({ d: v.domain, op: 'add', k: digest(recordKey(v.record)), before: v.before ?? [], line: heldLine(recordLine(canonicalRecord(v.record))), ...(v.record.ttl !== undefined ? { t: v.record.ttl } : {}) }),
      proves: recordProves,
    },
    recordSet: {
      route: routes.recordSet,
      input: (v: RecordSetVars) => ({ params: { domain: v.domain, recordId: v.id }, ifMatch: v.etag, body: recordBody(v.record) }),
      select: (raw: unknown) => parseDnsWrite(dataOf(raw)),
      reads: ['records', 'domain'],
      lock: 'domains.dns',
      lockKey: (v: RecordSetVars) => ({ d: v.domain }),
      identity: (v: RecordSetVars): RecordIdent => ({ d: v.domain, op: 'set', id: v.id, k: digest(recordKey(v.record)), line: heldLine(recordLine(canonicalRecord(v.record))), ...(v.record.ttl !== undefined ? { t: v.record.ttl } : {}) }),
      proves: recordProves,
    },
    recordRemove: {
      route: routes.recordRemove,
      input: (v: RecordRemoveVars) => ({ params: { domain: v.domain, recordId: v.id }, ifMatch: v.etag }),
      select: (raw: unknown) => parseDnsWrite(dataOf(raw)),
      reads: ['records', 'domain'],
      lock: 'domains.dns',
      lockKey: (v: RecordRemoveVars) => ({ d: v.domain }),
      identity: (v: RecordRemoveVars): RecordIdent => ({ d: v.domain, op: 'remove', id: v.id, ...(v.line ? { line: heldLine(v.line) } : {}) }),
      proves: recordProves,
    },
    recordsReplace: {
      route: routes.recordsReplace,
      input: (v: RecordsReplaceVars) => ({ params: { domain: v.domain }, ifMatch: v.etag, body: { records: v.records.map(recordBody) } }),
      select: (raw: unknown) => parseDnsWrite(dataOf(raw)),
      reads: ['records', 'domain'],
      lock: 'domains.dns',
      lockKey: (v: RecordsReplaceVars) => ({ d: v.domain }),
      identity: (v: RecordsReplaceVars): RecordIdent => ({
        d: v.domain, op: 'replace', k: setDigest(v.records),
        // sent with cache times: the read must name each one
        ...(v.records.some((r) => r.ttl !== undefined) ? { tt: true as const } : {}),
      }),
      proves: recordProves,
    },
    point: {
      route: routes.point,
      input: (v: PointVars) => ({
        params: { domain: v.domain },
        body: {
          computer_id: v.computerId, port: v.port, program: v.program ?? 'http', host: 'www', apex: v.apex,
          // Only the ids the page showed are ever replaced: the blanket flag is always off.
          replace_conflicts: false,
          ...(v.replaceIds && v.replaceIds.length > 0 ? { replace_record_ids: [...v.replaceIds], ...(v.recordsEtag ? { records_etag: v.recordsEtag } : {}) } : {}),
          ...(v.targetPath !== undefined ? { target_path: v.targetPath } : {}),
        },
      }),
      select: (raw: unknown) => parsePointAnswer(dataOf(raw)),
      reads: ['domain', 'records'],
      lock: 'domains.point',
      lockKey: (v: PointVars) => ({ d: v.domain }),
      identity: (v: PointVars): PointIdent => ({
        // The path always: a point sent without one is a point at the program's root (the API clears any path it had).
        d: v.domain, op: 'point', c: v.computerId, apex: v.apex, port: v.port, prog: v.program ?? 'http', path: v.targetPath ?? null,
        // The read shows no port: re-pointing to the same computer and redirect (a new port) looks the same before and after.
        same: !!v.prev && v.prev.port === null && v.prev.computerId === v.computerId && v.prev.apex === v.apex,
      }),
      proves: pointProves,
    },
    unpoint: {
      route: routes.unpoint,
      input: (v: UnpointVars) => ({ params: { domain: v.domain }, body: {} }),
      reads: ['domain', 'records'],
      lock: 'domains.point',
      lockKey: (v: UnpointVars) => ({ d: v.domain }),
      identity: (v: UnpointVars): PointIdent => ({ d: v.domain, op: 'unpoint' }),
      proves: pointProves,
    },
    contactAdd: {
      route: routes.contactAdd,
      input: (v: ContactAddVars) => ({ body: { ...contactBody(v.fields), is_default: v.isDefault }, idem: v.key }),
      reads: ['contacts', 'limits'],
      lock: 'domains.contact',
      lockKey: (v: ContactAddVars) => ({ c: 'new', p: v.press }),
      identity: (v: ContactAddVars): ContactIdent => ({ c: 'new', op: 'add', def: v.isDefault }),
      proves: contactProves,
    },
    contactSet: {
      route: routes.contactSet,
      input: (v: ContactSetVars) => ({ params: { id: v.id }, body: { ...v.changes } }),
      reads: ['contacts'],
      lock: 'domains.contact',
      lockKey: (v: ContactSetVars) => ({ c: v.id }),
      identity: (v: ContactSetVars): ContactIdent => {
        const keys = Object.keys(v.changes).sort();
        return { c: v.id, op: 'set', keys, k: digest(JSON.stringify(keys.map((k) => v.changes[k] ?? null))) };
      },
      proves: contactProves,
    },
    contactRemove: {
      route: routes.contactRemove,
      input: (v: ContactIdVars) => ({ params: { id: v.id } }),
      reads: ['contacts', 'limits'],
      lock: 'domains.contact',
      lockKey: (v: ContactIdVars) => ({ c: v.id }),
      identity: (v: ContactIdVars): ContactIdent => ({ c: v.id, op: 'remove' }),
      proves: contactProves,
    },
    contactDefault: {
      route: routes.contactDefault,
      input: (v: ContactIdVars) => ({ params: { id: v.id }, body: {} }),
      reads: ['contacts'],
      lock: 'domains.contact',
      lockKey: (v: ContactIdVars) => ({ c: v.id }),
      identity: (v: ContactIdVars): ContactIdent => ({ c: v.id, op: 'default' }),
      proves: contactProves,
    },
  },
} satisfies SourceTable;

export const source = coreSource('domains', table);

export type WriteKey = keyof typeof table.changes;
export type WriteResult<T = unknown> = Pick<SourceResult<T>, 'outcome' | 'data' | 'status' | 'retryAfter' | 'cancelled' | 'refusalData' | 'traceId' | 'hold'> & { readonly code?: string };

export interface Write<V, T = unknown> {
  /** One press: core sends it once, or refuses it unsent while an earlier one of the same change may have gone through. */
  run(vars: V): Promise<WriteResult<T>>;
  readonly running: boolean;
  /** This change's sends core holds now (any mount, reload or tab), oldest first. */
  readonly held: readonly HeldRow[];
  /** This change's sends that are out now (any mount or tab, also from before a reload): what each was sent with, and
   *  whether it left from this tab. */
  readonly sending: readonly { readonly identity: unknown; readonly here: boolean }[];
  /** Check again: re-reads what shows the change; a proof frees the hold, anything else keeps it. Only reads. */
  check(row?: HeldRow): Promise<boolean>;
  readonly checking: boolean;
  /** The person's warned Stop tracking of one shown hold. */
  stop(row: HeldRow): Promise<void>;
  /** The page's own proof that a shown hold applied (a retry with its key answered): frees exactly that send. */
  settle(row: HeldRow): Promise<boolean>;
}

/** One change of the page's source as a press with its held rows. */
export function useWrite<V, T = unknown>(key: WriteKey): Write<V, T> {
  const m = source.useMutation<T, V>(key);
  useChangesVersion();
  const mref = useRef(m);
  mref.current = m;
  const [running, setRunning] = useState(false);
  const [checking, setChecking] = useState(false);
  const run = useCallback(async (vars: V): Promise<WriteResult<T>> => {
    setRunning(true);
    try {
      const r = await mref.current.mutateAsync(vars);
      const code = errorInfo(r).code ?? undefined;
      return { ...r, ...(code !== undefined ? { code } : {}) };
    } catch {
      // Core answered no outcome: it may have gone through, never "failed".
      return { outcome: 'pending' };
    } finally {
      setRunning(false);
    }
  }, []);
  const check = useCallback(async (row?: HeldRow) => {
    setChecking(true);
    try {
      return await mref.current.readBack(row ? { hold: row.hold } : undefined);
    } finally {
      setChecking(false);
    }
  }, []);
  const stop = useCallback(async (row: HeldRow) => {
    await mref.current.dismissHeld(row);
  }, []);
  const settle = useCallback((row: HeldRow) => mref.current.settleHeld(row), []);
  const sending = sendingChanges(table.changes[key].lock).filter((s) => s.attributed);
  return { run, running, held: m.held(), sending, check, checking, stop, settle };
}

/** BuyVars.resend of the retry of this held send: the send itself (core's hold without its outcome part), the same in
 *  every tab. */
export const resendOf = (h: HeldRow): string => h.hold.split('~')[0]!;

/** An order that this panel did not press and that is out now: pressed in another tab (a held one repeated there too: its
 *  key may be one this panel sent first), or here before the panel was closed or the page loaded again. `onEnded`: it was
 *  answered while this panel looked on, and only a read can tell its result. `onLost`: its answer was lost, or its tab was
 *  closed or crashed (core holds it once its last sign of life is SENDING_STALE_MS, two minutes, old), so it is held: it is
 *  checked here once by itself, and its band with Check again stands until it is known. `mine`: a key this panel sent.
 *  Both are called before the page is drawn without it (a layout effect), so its button is never on in between. */
export function useSentElsewhere<I extends { readonly key: string }>(
  write: Pick<Write<never>, 'running' | 'held' | 'sending'>, match: (identity: unknown) => boolean, mine: (key: string) => boolean,
  on: { onEnded: (i: I) => void; onLost: (h: HeldRow) => void },
): I | null {
  const found = write.running ? undefined : write.sending.find((s) => match(s.identity) && !(s.here && mine((s.identity as I).key)));
  const out = (found?.identity as I | undefined) ?? null;
  const held = write.held.find((h) => match(h.identity));
  const was = useRef<I | null>(null);
  useLayoutEffect(() => {
    if (out) {
      was.current = out;
      return;
    }
    const left = was.current;
    was.current = null;
    if (left && held) on.onLost(held);
    else if (left) on.onEnded(left);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the send leaves
  }, [out, held === undefined]);
  return out;
}

/** The most list pages read in a row (LIST_LIMIT each): past it the list says it shows only the first ones. */
export const LIST_PAGES_MAX = 5;
/** Every page of the domain list, one cursor after the other (bounded by LIST_PAGES_MAX). */
export function useDomains() {
  const first = source.useQuery<DomainPage, string | null>('domains', null);
  const [cursors, setCursors] = useState<readonly string[]>([]);
  const more = source.useQueries<DomainPage, string>('domains', cursors);
  const pages = [first, ...more];
  const last = pages[pages.length - 1]!;
  const next = last.data?.nextCursor ?? null;
  const firstNext = first.data?.nextCursor ?? null;
  // The walk follows the pages as they read now: at the first page whose next page is not the one read after it (a page
  // that grew or shrank moves where every later page starts), the walk is cut there and goes on from its fresh next.
  const nexts = pages.map((q) => (q.data ? q.data.nextCursor : undefined));
  const nextsKey = nexts.map((n) => (n === undefined ? '?' : n ?? '-')).join('|');
  useEffect(() => {
    const i = walkBreak(cursors, nexts);
    if (i !== null) setCursors([...cursors.slice(0, i), ...(nexts[i] ? [nexts[i]!] : [])]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nextsKey stands for nexts (a new array every render)
  }, [nextsKey, cursors]);
  useEffect(() => {
    if (next && pages.length < LIST_PAGES_MAX && !cursors.includes(next) && (cursors.length === 0 ? next === firstNext : true)) setCursors([...cursors, next]);
  }, [next, pages.length, cursors, firstNext]);
  const error = first.error ?? more.find((q) => q.error)?.error ?? null;
  const loading = first.isPending || (more.some((q) => q.isPending) && !error);
  const all = loading || pages.some((q) => !q.data) ? undefined : uniqueById(pages.flatMap((q) => q.data!.items));
  return {
    data: all,
    error,
    isPending: loading,
    /** The bound was reached and the list goes on. */
    capped: next !== null && pages.length >= LIST_PAGES_MAX,
    // A fresh walk from the first page (the later pages' starts may all have moved).
    refetch: () => {
      setCursors([]);
      return source.invalidate(['domains']);
    },
  };
}
export { walkBreak };
/** Read these keys again now (all params). */
export const invalidate = (keys?: readonly string[]) => source.invalidate(keys);
/** What a purchase that was made (answered, or proved by a read) changes on the page: the account's domains, orders,
 *  limits and contacts, and every name's availability and price kept for a minute (the name is taken now, the wallet
 *  lower). Read again after it, never part of its proof. */
export const buyReads: readonly string[] = ['domain', 'domains', 'orders', 'limits', 'contacts', 'check', 'quote'];
/** What a renewal that was made changes besides its own reads: the prices and wallet answers kept for a minute. */
export const renewReads: readonly string[] = ['quote'];
/** How often a domain whose records are still being published is read again (its DNS and Point then say when they are
 *  served, without a reload). */
export const PUBLISH_POLL_MS = 10_000;
export const useDomain = (name: string, poll = false) =>
  source.useQuery<Domain, string>('domain', name, { enabled: name !== '', refetchInterval: poll ? PUBLISH_POLL_MS : false });
/** The account's row of this name, or null when it has none. */
export const useNameRow = (name: string) => source.useQuery<Domain | null, string>('nameRow', name, { enabled: name !== '' });
export const useLimits = () => source.useQuery<Limits>('limits');
export const useTlds = () => source.useQuery<Tld[]>('tlds');
export const usePrivacyDefault = (enabled = true) => source.useQuery<boolean | null>('privacyDefault', undefined, { enabled });
/** Where one batch of a search's checks stands: not asked yet (or to be asked again), held behind a pause (released one
 *  at a time), its request out, answered, answered with every name "couldn't check now" (the search pauses there), or
 *  refused (the search stops there; also an answer that did not give each name asked exactly one answer). */
export type BatchState = 'waiting' | 'held' | 'pending' | 'done' | 'down' | 'failed';
/** A search's checks as the runner keeps them (its own state: never the query cache, so nothing else refetches them). */
export interface CheckRun {
  /** The search these belong to (0: none). */
  readonly id: number;
  /** Every name the search can check, in order. */
  readonly queue: readonly string[];
  /** The batches asked or to ask, in order, and where each stands. */
  readonly batches: readonly (readonly string[])[];
  readonly states: readonly BatchState[];
  /** Each batch has been sent at least once (parallel to `batches`): its names keep their rows while it waits to be
   *  checked again, also after a refusal took its answers away. */
  readonly sent: readonly boolean[];
  /** Each name's answer so far (kept while it is checked again). */
  readonly answers: ReadonlyMap<string, CheckResult>;
  /** The refusal of the failed batch (null: none). */
  readonly error: unknown;
  /** A batch checked again by itself (a checkout's Check again of its name), kept apart from the search's own order:
   *  `states` never change for it. null: none. */
  readonly target: TargetCheck | null;
  /** Some batch of the search answered at least once (its rows have been shown with answers). */
  readonly answeredOnce: boolean;
}
/** A batch checked again by itself: waiting to be sent (it goes before the search's own next batch), out, or refused
 *  (its own refusal: Try again, or Check again of a name in it, sends that batch alone again). Its answers are the
 *  search's answers; it holds no batch behind it and releases none. */
export interface TargetCheck {
  readonly k: number;
  readonly state: 'waiting' | 'pending' | 'failed';
  readonly error: unknown;
}
const NO_RUN: CheckRun = { id: 0, queue: [], batches: [], states: [], sent: [], answers: new Map(), error: null, target: null, answeredOnce: false };
/** A request of the run is out (a batch of the search's order, or a batch checked again by itself). */
const outNow = (r: CheckRun): boolean => r.states.includes('pending') || r.target?.state === 'pending';
/** A batch none of whose answers says what the name is ("couldn't check now", "not checked yet", unreadable): the search
 *  pauses there rather than spend more checks. */
const wholeBatchDown = (items: readonly CheckResult[]): boolean => items.length > 0 && !items.some(isChecked);
/** The answers of a batch, one per name asked, or null when the answer does not give each name asked exactly one. */
function answersFor(names: readonly string[], items: readonly CheckResult[]): CheckResult[] | null {
  const out: CheckResult[] = [];
  for (const n of names) {
    const mine = items.filter((it) => it.name === n);
    if (mine.length !== 1) return null;
    out.push(mine[0]!);
  }
  return out;
}
/** Names of the queue already in a batch. */
export const runCursor = (r: Pick<CheckRun, 'batches'>): number => r.batches.reduce((n, b) => n + b.length, 0);

/**
 * A search's checks, sent by ONE runner: one request per batch of names, and never two at once (each check counts against
 * a per-minute limit). Batch k is sent only once every batch before it answered with success; a refused batch stops
 * the search (Try again sends it again), a batch that answered every name "couldn't check now" pauses it (Load more
 * carries on). Each request carries an abort signal and a run token: a new search, a re-read, a change of account,
 * realm or generation, or leaving the page aborts the request out and nothing more of the old run is sent.
 */
export function useCheckRun() {
  const core = useCore();
  const ctxKey = `${core.account ?? ''}|${core.realm}|${core.gen}`;
  const [run, setRun] = useState<CheckRun>(NO_RUN);
  const flight = useRef<{ token: number; ctrl: AbortController } | null>(null);
  const tokens = useRef(0);
  // Aborts the request out, if any; its answer (late or not) is then never taken.
  const abort = useCallback(() => {
    flight.current?.ctrl.abort();
    flight.current = null;
    tokens.current += 1;
  }, []);
  // Another account, realm or generation: the search shown belonged to the old one.
  const [shownCtx, setShownCtx] = useState(ctxKey);
  if (shownCtx !== ctxKey) {
    setShownCtx(ctxKey);
    setRun(NO_RUN);
  }
  useEffect(() => () => abort(), [abort, ctxKey]);
  // The one sender: when nothing is out, a batch checked again by itself that waits (`target`), else the first batch of
  // the search's order not answered with success, when it is waiting. Every batch before that one answered with
  // success (the order alone moves `states`), so the search's order never stalls.
  useEffect(() => {
    if (flight.current || run.id === 0) return;
    const targeted = run.target?.state === 'waiting';
    const k = targeted ? run.target!.k : run.states.findIndex((s) => s !== 'done');
    if (k < 0 || (!targeted && run.states[k] !== 'waiting')) return;
    const token = ++tokens.current;
    const ctrl = new AbortController();
    flight.current = { token, ctrl };
    const id = run.id;
    const names = run.batches[k]!;
    // A refused batch loses its earlier answers: nothing of it reads as current until it answers again (also after a
    // later re-check that stops before it).
    const refuse = (error: unknown) =>
      setRun((r) => {
        if (r.id !== id) return r;
        const answers = new Map(r.answers);
        for (const n of names) answers.delete(n);
        return targeted
          ? { ...r, answers, target: { k, state: 'failed', error } }
          : { ...r, error, answers, states: r.states.map((s, i) => (i === k ? 'failed' : s)) };
      });
    // Out now, and sent at least once: its rows show from here on.
    setRun((r) => {
      if (r.id !== id) return r;
      const sent = r.sent.map((s, i) => s || i === k);
      return targeted
        ? { ...r, sent, target: { k, state: 'pending', error: null } }
        : { ...r, sent, states: r.states.map((s, i) => (i === k ? 'pending' : s)) };
    });
    const settle = (): boolean => {
      if (flight.current?.token !== token) return false;
      flight.current = null;
      return true;
    };
    api(routes.check, { query: { names: names.join(',') }, ctx: capture(), signal: ctrl.signal, abortFetch: true }).then(
      (raw) => {
        if (!settle()) return;
        const parsed = parseCheck(dataOf(raw));
        const items = parsed ? answersFor(names, parsed) : null;
        if (!items) return refuse(new SourceError('server'));
        setRun((r) => {
          if (r.id !== id) return r;
          const answers = new Map(r.answers);
          for (const it of items) answers.set(it.name, it);
          // A batch checked again by itself gives its answers only: the search's order stays where it was.
          if (targeted) return { ...r, answers, target: null, answeredOnce: true };
          const down = wholeBatchDown(items);
          // A pause holds every batch behind it: Load more (or Carry on) releases them one at a time.
          return {
            ...r, answers, answeredOnce: true,
            states: r.states.map((s, i) => (i === k ? (down ? 'down' : 'done') : down && i > k && s === 'waiting' ? 'held' : s)),
          };
        });
      },
      (e: unknown) => {
        if (!settle()) return;
        refuse(e);
      },
    );
  }, [run]);
  return {
    run,
    /** The account, realm and generation the run belongs to (a waiting submission keeps it, and is dropped on a change). */
    ctx: ctxKey,
    /** A request is out now. */
    busy: outNow(run),
    /** Starts a search (the run shown, and its request, end at once). */
    start: (id: number, queue: readonly string[], first: readonly (readonly string[])[]) => {
      abort();
      setRun({ id, queue, batches: first, states: first.map(() => 'waiting'), sent: first.map(() => false), answers: new Map(), error: null, target: null, answeredOnce: false });
    },
    /** Ends the run shown (and its request) with nothing in its place. */
    stop: () => {
      abort();
      setRun(NO_RUN);
    },
    /** Load more (or Carry on past a pause): releases exactly ONE batch: the first one held behind a pause, else, with
     *  nothing left waiting, the next `size` names of the queue. */
    more: (size: number) =>
      setRun((r) => {
        // A batch already released (waiting or out, also one checked again by itself): nothing more, so two quick clicks
        // never release two.
        if (r.id === 0 || r.error !== null || r.states.includes('waiting') || outNow(r) || r.target?.state === 'waiting') return r;
        const states = r.states.map((s) => (s === 'down' ? 'done' : s));
        const held = states.indexOf('held');
        if (held >= 0) return { ...r, states: states.map((s, i) => (i === held ? 'waiting' : s)) };
        const from = runCursor(r);
        if (from >= r.queue.length) return { ...r, states };
        return { ...r, batches: [...r.batches, r.queue.slice(from, from + size)], states: [...states, 'waiting'], sent: [...r.sent, false] };
      }),
    /** Try again: a refused batch checked again by itself is sent again, alone; else the refused batch of the search's
     *  order is sent again (the ones after it follow). */
    retry: () =>
      setRun((r) => {
        // Out, or a batch checked again by itself already released: nothing more (two quick presses release one).
        if (outNow(r) || r.target?.state === 'waiting') return r;
        if (r.target?.state === 'failed') return { ...r, target: { k: r.target.k, state: 'waiting', error: null } };
        return r.error === null ? r : { ...r, error: null, states: r.states.map((s) => (s === 'failed' ? 'waiting' : s)) };
      }),
    /** Refresh, or the same names checked again: every batch asked so far is read again, one request after another,
     *  stopping at the first refusal or pause (the answers shown stay until their batch answers again). */
    rerun: () => {
      abort();
      setRun((r) => (r.id === 0 ? r : { ...r, error: null, target: null, states: r.states.map(() => 'waiting') }));
    },
    /** Checks the batch of `name` again (a checkout's Check again), never while a request is out or one is released:
     *  the first request it makes is that batch. Its batch refused in the search's order: Try again (the ones after it
     *  follow, as the search's own Try again does); its batch the first one held behind a pause: Carry on; else that
     *  batch alone, apart from the order (`target`). */
    recheck: (name: string) =>
      setRun((r) => {
        if (r.id === 0 || outNow(r) || r.target?.state === 'waiting') return r;
        const k = r.batches.findIndex((b) => b.includes(name));
        if (k < 0) return r;
        // A batch of the order already released (waiting to be sent, nothing refused): nothing more.
        if (r.error === null && r.states.includes('waiting')) return r;
        const failedAt = r.states.indexOf('failed');
        if (failedAt === k) return { ...r, error: null, target: null, states: r.states.map((s) => (s === 'failed' ? 'waiting' : s)) };
        if (failedAt < 0 && r.states.indexOf('held') === k) return { ...r, target: null, states: r.states.map((s, i) => (i === k ? 'waiting' : s === 'down' ? 'done' : s)) };
        return { ...r, target: { k, state: 'waiting', error: null } };
      }),
  };
}
export const useQuote = (p: QuoteParams | null) => source.useQuery<Quote, QuoteParams>('quote', p ?? { name: '', years: 1 }, { enabled: p !== null });
export const useRecords = (name: string, enabled = true) => source.useQuery<DomainRecords, string>('records', name, { enabled });
export const useContacts = () => source.useQuery<Contact[]>('contacts');
/** The owner on record, and (when the read gives them) the owner-detail rules of the registrar that holds the domain. */
export interface RegistrantRead {
  readonly domain: string; readonly registrant: RegistrantFull; readonly rules: EndingContactRules | null;
  /** The domain's latest owner-detail change and where it stands (an address change being confirmed ends with it). */
  readonly latestChange?: RegistrantChange | null;
  /** Where the registration agreement a new legal owner accepts can be read (null: the read names no address). */
  readonly agreementUrl?: string | null;
}
export const useRegistrant = (name: string, enabled = true) => source.useQuery<RegistrantRead, string>('registrant', name, { enabled: enabled && name !== '' });
export const useMe = () => source.useQuery<{ hasPassword: boolean | null }>('me');

/** What asking for the transfer code ended in: the code held for the screen that asked (shown once, by SecretField
 *  only), or why not. A lost answer may have released a code (it counts against the day's 3): asking again is safe. */
export interface AuthCodeResult {
  readonly outcome: 'done' | 'failed' | 'pending' | 'not_sent' | 'stale';
  readonly code?: string;
  readonly cancelled?: boolean;
  /** A refusal's status, its wait (Retry-After, in seconds) and its trace id: the band says the wait, Details the id. */
  readonly status?: number;
  readonly retryAfter?: number;
  readonly traceId?: string;
  readonly held: HeldSecret | null;
  readonly ctx: Ctx;
}
/** Asks for the transfer code of one domain with the account password (when it has one); core's prompt asks the
 *  two-factor code on OTP_REQUIRED. The answer is scrubbed at the boundary: nothing but the held secret keeps the code. */
export async function getAuthCode(domain: string, password: string): Promise<AuthCodeResult> {
  const ctx = capture();
  try {
    const m = await mintSecret(
      routes.authCode,
      { ctx, params: { domain }, body: password ? { current_password: password } : {} },
      (raw: unknown) => ((raw as { data?: { auth_code?: unknown } } | null)?.data?.auth_code),
    );
    return { outcome: m.held ? 'done' : 'pending', held: m.held, ctx };
  } catch (e) {
    const x = e as { code?: unknown; cancelled?: unknown; status?: unknown; retryAfter?: unknown; traceId?: unknown } | null;
    const code = x?.code;
    const cancelled = x?.cancelled === true;
    const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
    const status = num(x?.status);
    const retryAfter = num(x?.retryAfter);
    return {
      outcome: cancelled ? 'failed' : outcomeOf(e, true), ...(typeof code === 'string' && code ? { code } : {}), ...(cancelled ? { cancelled } : {}),
      ...(status !== undefined ? { status } : {}), ...(retryAfter !== undefined ? { retryAfter: Math.min(Math.ceil(retryAfter), 86400) } : {}),
      ...(typeof x?.traceId === 'string' && x.traceId ? { traceId: x.traceId } : {}),
      held: null, ctx,
    };
  }
}

/** One order, read again every few seconds while it is still on its way (never sent again). */
export const ORDER_POLL_MS = 4000;
export const useOrder = (id: string, poll: boolean) => source.useQuery<Order, string>('order', id, { enabled: id !== '', refetchInterval: poll ? ORDER_POLL_MS : false });
/** The most order pages read in a row (ORDERS_LIMIT each). */
export const ORDER_PAGES_MAX = 3;
/** One domain row's orders (its id), every page up to ORDER_PAGES_MAX. */
export function useOrders(domain: string, enabled = true) {
  const first = source.useQuery<OrderPage, OrdersParams>('orders', { domain, cursor: null }, { enabled: enabled && domain !== '' });
  const [cursors, setCursors] = useState<readonly string[]>([]);
  const more = source.useQueries<OrderPage, OrdersParams>('orders', cursors.map((cursor) => ({ domain, cursor })), { enabled: enabled && domain !== '' });
  const pages = [first, ...more];
  const last = pages[pages.length - 1]!;
  const next = last.data?.nextCursor ?? null;
  const firstNext = first.data?.nextCursor ?? null;
  // The walk follows the pages as they read now (as useDomains).
  const nexts = pages.map((q) => (q.data ? q.data.nextCursor : undefined));
  const nextsKey = nexts.map((n) => (n === undefined ? '?' : n ?? '-')).join('|');
  useEffect(() => {
    const i = walkBreak(cursors, nexts);
    if (i !== null) setCursors([...cursors.slice(0, i), ...(nexts[i] ? [nexts[i]!] : [])]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nextsKey stands for nexts (a new array every render)
  }, [nextsKey, cursors]);
  useEffect(() => {
    if (next && pages.length < ORDER_PAGES_MAX && !cursors.includes(next) && (cursors.length === 0 ? next === firstNext : true)) setCursors([...cursors, next]);
  }, [next, pages.length, cursors, firstNext]);
  const error = first.error ?? more.find((q) => q.error)?.error ?? null;
  const loading = first.isPending || (more.some((q) => q.isPending) && !error);
  const all = loading || pages.some((q) => !q.data) ? undefined : uniqueById(pages.flatMap((q) => q.data!.items));
  return { data: all, error, isPending: loading, isFetching: pages.some((q) => q.isFetching), capped: next !== null && pages.length >= ORDER_PAGES_MAX, refetch: () => source.invalidate(['orders']) };
}

/** Saves the domain's zone file (every record, the ones Point and Email keep included, each marked) as `<name>.zone`.
 *  Rejects with the read's error when it could not be read. */
/** `ref`: the name, or an ended row's id (logic rowRef); the file is named after the domain either way. */
export async function exportZone(ref: string, name: string = ref): Promise<string> {
  const file = await downloadApi(routes.export, { params: { domain: ref } });
  const saved = `${name}.zone`;
  const r = await file.save(saved);
  // A host that cannot save files (the terminal Hub) refuses the save: said as a refusal, never a quiet success.
  if (r && typeof r === 'object' && 'refused' in r) throw { kind: 'not_sent', code: String((r as { refused: unknown }).refused), status: null };
  return saved;
}

/** A point's answer (manual records on custom nameservers). */
export type { PointAnswer };

/** An idempotency key for one checkout (or one renewal): made once, kept while its choices stay (logic isBuyKey). */
export const buyKey = (): string => newKey();
