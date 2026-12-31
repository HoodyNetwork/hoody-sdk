// The Email page's data: every read and write, declared once over core (coreSource). Each read turns the API's answer
// into the page's shape through its one parser (logic.ts); an answer that does not parse is a failed read, never a
// guess. Each write is one press: core sends it once (creates and sends carry an Idempotency-Key core mints), and an
// answer that never came is held until a fresh read proves it (proves) or the person stops tracking it.
//
// Proofs of a lost answer (Check again, proofOf below, read with the held send's own key and identity):
//   - send, reply, forward: the send-by-key lookup in the send's mailbox: found, it went; not found, it did not, and
//     Send again (the same key) can never send twice;
//   - creates (mailbox, alias, throwaway, domain, hook, destination, rule, export): the receipt read by the create's
//     key: found, it was made; not found, it was not;
//   - burn: the burned addresses list showing that address; its absence proves nothing;
//   - message edits (read, folder, trash, restore): the message read showing the asked state;
//   - mailbox delete, subdomain change: the list or account read showing it;
//   - other edits: no read can tell, so Check again keeps them unknown and Stop tracking is the way out.
import { api, apiOrigin, capture, coreSource, defineWholeList, errorInfo, hostEnv, mailSummaryRoute, refreshFresh, useChangesVersion, type Ctx, type HeldRow, type SourceResult, type SourceTable } from '@core';
import { hash53 } from '@core/pure';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  dataOf, parseAccount, parseAddress, parseAddressCheck, parseAiFilter, parseAutoReply, parseDestination, parseDomain, parseExport, parseFromCheck,
  parseFwdRule, parseHook, parseHookDelivery, parseMailbox, parseMessage, parseMessageDetail, parsePaged, parsePgpKey, parsePlatformDomains,
  parseReceipt, parseSend, parseSendAnswer, parseSenderRule, parseOptOut, parseThread, parseUsage, parseViewLink, secretOf,
  BATCH_MAX, parseBatchResult, parseSendFound, sendUnknown, type BatchAction, type BatchItemResult, type MessageDetail, type MessageRow, type SendState,
  hookDecides, isoOrNull, parseAiTest, type AiFilter, type AutoReply, type Destination, type FwdMode, type Hook, type HookKind, type HookOnTimeout, type PgpKey,
  type Address, type Domain, type MailAccount, type Mailbox, type Paged,
  parseMembers, parseProjects, type Project,
  hookFields, patchCanon, type FwdRule, type SenderRule,
} from './logic';
import { routes } from './routes';

/** The parsed answer, or a thrown read error when it does not parse (the read shows its error state). */
function must<T>(v: T | null, what: string): T {
  if (v === null) throw new Error('mail: malformed ' + what);
  return v;
}
const sel = <T>(parse: (d: unknown) => T | null, what: string) => (raw: unknown): T => must(parse(dataOf(raw)), what);
const paged = <T>(row: (r: unknown) => T | null, what: string) => (raw: unknown): Paged<T> => must(parsePaged(dataOf(raw), row), what);
/** A query object without the keys whose value is undefined, empty or false (never sent as "undefined"). */
function q(o: Record<string, string | number | boolean | undefined | null>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '' && v !== false) out[k] = String(v);
  return out;
}

/** What a proof read says about a held change (core's verdict). */
type ReadVerdict = 'applied' | 'not_applied' | undefined;

export interface ListParams {
  readonly mailbox?: string;
  readonly folder: string;
  readonly q?: string;
  readonly tag?: string;
  readonly unread?: boolean;
  readonly att?: boolean;
  readonly status?: string;
  /** A part of the sender's name, address or domain. */
  readonly from?: string;
  /** At or after, and before: Unix seconds. */
  readonly since?: number;
  readonly before?: number;
  readonly cursor?: string;
}
export interface MsgRef {
  readonly mb: string;
  readonly mid: string;
}

/** A create's receipt is read by its route's table id and key. */
export type ReceiptRoute = 'MBX-2' | 'MBX-8' | 'DOM-2' | 'HK-2' | 'FWD-2' | 'FWD-7' | 'MSG-15';

const created = (raw: unknown): unknown => dataOf(raw);
/** The message a held message edit names, wherever a fresh read shows it: a list row (answers[0], [1]), the open
 *  message (answers[2]) or a row of its open conversation (answers[3]). A list filtered by folder may no longer hold
 *  it: absence proves nothing. */
function messageSeen(identity: unknown, answers: readonly (readonly unknown[])[]): readonly MessageRow[] {
  const { mb, mid } = (identity ?? {}) as { mb?: string; mid?: string };
  const rows: MessageRow[] = [];
  for (const a of answers[0] ?? []) for (const r of ((a as Paged<MessageRow> | null)?.items ?? [])) rows.push(r);
  for (const d of answers[2] ?? []) if (d && typeof d === 'object') rows.push(d as MessageDetail);
  rows.push(...rowsOf<MessageRow>(answers[3]));
  return rows.filter((r) => r.mailboxId === mb && r.messageId === mid);
}
/** Read, flag or move: the message shows every value that was asked for. */
const messageSetProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = (identity ?? {}) as { read?: boolean | null; flagged?: boolean | null; folder?: string | null };
  return messageSeen(identity, answers).some(
    (m) => (want.read == null || m.unread === !want.read) && (want.flagged == null || m.flagged === want.flagged) && (want.folder == null || m.folder === want.folder),
  ) ? 'applied' : undefined;
};
/** A report: the message shows in the folder the report moves it to, unless it was there already (then no read can
 *  tell whether the report itself arrived). */
const reportProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = (identity ?? {}) as { folder?: string; from?: string | null };
  return id.from != null && id.from === id.folder ? undefined : messageSetProves(identity, answers);
};
/** To Trash: the message shows in Trash. Deleted for good: no read can tell (the message is gone either way it is asked). */
const messageTrashProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict =>
  (identity as { permanent?: boolean } | null)?.permanent ? undefined : messageSeen(identity, answers).some((m) => m.folder === 'trash') ? 'applied' : undefined;
/** Restore: the message shows out of Trash. */
const messageRestoreProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict =>
  messageSeen(identity, answers).some((m) => m.folder !== 'trash') ? 'applied' : undefined;
/** A held create is proved only by the receipt of its own key, which Check again reads (proofOf): a list read-back
 *  never names the key, so on its own it proves nothing. */
const receiptProves = (_identity: unknown, _answers: readonly (readonly unknown[])[]): ReadVerdict => undefined;
/** A held send is proved only by the send-by-key lookup of its own key in its own mailbox (proofOf), never by a list. */
const sendProves = (_identity: unknown, _answers: readonly (readonly unknown[])[]): ReadVerdict => undefined;
/** The rows of every page a list read answered. */
const rowsOf = <T>(answers: readonly unknown[] | undefined): T[] => ((answers ?? []) as Paged<T>[]).flatMap((p) => (p && Array.isArray(p.items) ? p.items : []));
/** The most projects and members one read asks for (the API's page cap). */
export const MEMBERS_MAX = 100;
/** Every project of the account, for Sharing's choice and for the name of the project a mailbox is shared with: `first` is the
 *  `projects` read's answer, which shows at once; the later pages are read only while `enabled`. */
const projectsWhole = defineWholeList<Project>({
  name: 'mail.projects',
  route: routes.projects,
  input: (page) => ({ query: { page: String(page), limit: String(MEMBERS_MAX) } }),
  rows: sel(parseProjects, 'projects'),
});
export const useAllProjects = (first: readonly Project[] | undefined, enabled: boolean) => projectsWhole.use({ first, enabled });
export interface ShareVars {
  readonly id: string;
  /** The project to share with, or null to stop sharing. */
  readonly project: string | null;
}
/** Share or stop: the mailbox (its read or its list row) shows the asked project. */
const shareProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const { id, project } = identity as { id?: string; project?: string | null };
  const seen = [...((answers[0] ?? []) as (Mailbox | null)[]), ...rowsOf<Mailbox>(answers[1])].filter((m) => m?.id === id);
  // Only a read that carries the mailbox's project proves anything: one that leaves it out says nothing either way.
  return seen.some((m) => m?.projectId !== undefined && m.projectId === (project ?? null)) ? 'applied' : undefined;
};
/** Pause, resume or a new label: the address shows the state, or the label, that was asked for. */
const addressSetProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = identity as { id?: string; state?: string; note?: string | null };
  return rowsOf<Address>(answers[0]).some((a) => a.id === want.id && ('note' in want ? a.note === want.note : a.state === want.state)) ? 'applied' : undefined;
};
/** Restore: the mailbox shows active again. */
const restoreProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = (identity as { id?: string }).id;
  return rowsOf<Mailbox>(answers[0]).some((m) => m.id === id && m.state === 'active') ? 'applied' : undefined;
};
/** An account setting: the account read shows every value that was asked for. */
const accountProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = identity as { catchAll?: boolean | null; defaultMailbox?: string | null };
  return ((answers[0] ?? []) as (MailAccount | null)[]).some(
    (a) => !!a && (want.catchAll == null || a.catchAll === want.catchAll) && (want.defaultMailbox == null || a.defaultMailboxId === want.defaultMailbox),
  ) ? 'applied' : undefined;
};
/** Claim or rename the subdomain: the account shows that label on that offered domain. */
const subdomainProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = identity as { label?: string; pd?: string | null };
  return ((answers[0] ?? []) as (MailAccount | null)[]).some(
    (a) => !!a?.subdomain && a.subdomain.label === want.label && (!want.pd || a.subdomain.platformDomainId === want.pd),
  ) ? 'applied' : undefined;
};
/** Activate: the account shows active (and the asked label, when one was asked). */
const activateProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = identity as { label?: string | null };
  return ((answers[0] ?? []) as (MailAccount | null)[]).some((a) => !!a?.active && (!want.label || a.subdomain?.label === want.label)) ? 'applied' : undefined;
};
/** Remove the subdomain: the account shows none. */
const subdomainGoneProves = (_identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict =>
  ((answers[0] ?? []) as (MailAccount | null)[]).some((a) => !!a?.active && a.subdomain === null) ? 'applied' : undefined;
/** Check now: the domain shows a check newer than the one before the press. */
const domainCheckProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const { id, before } = identity as { id?: string; before?: number | null };
  return ((answers[0] ?? []) as (Domain | null)[]).some((d) => d != null && d.id === id && d.lastCheckAt != null && d.lastCheckAt > (before ?? 0)) ? 'applied' : undefined;
};
/** Catch-all on a custom domain: the domain shows the asked switch and target. */
const domainSetProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = identity as { id?: string; catchAll?: boolean | null; target?: string | null };
  return ((answers[0] ?? []) as (Domain | null)[]).some(
    (d) => d != null && d.id === want.id && (want.catchAll == null || d.catchAll === want.catchAll) && (want.target == null || d.catchAllMailboxId === want.target),
  ) ? 'applied' : undefined;
};
/** Delete: the mailbox shows deleting. */
const deleteProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = (identity as { id?: string }).id;
  const pages = (answers[0] ?? []) as Paged<Mailbox>[];
  return pages.some((p) => p.items.some((m) => m.id === id && m.state === 'deleting')) ? 'applied' : undefined;
};

/** A short opaque mark of a text for a lock identity, so no URL or address is stored with a held change. */
export const mark = (s: string): string => hash53(s, 0x6d61696c).toString(36);
/** Gone: a whole-list read (hooks, destinations, rules, keys, exports) no longer has the row. */
const goneProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const id = (identity as { id?: string }).id;
  const pages = (answers[0] ?? []) as Paged<{ id: string }>[];
  if (pages.length === 0 || pages.some((p) => !p || !Array.isArray(p.items) || p.next !== null)) return undefined;
  return rowsOf<{ id: string }>(answers[0]).some((r) => r.id === id) ? undefined : 'applied';
};
/** A row's state: the list read shows the row in the asked state (identity `{id, state}`). */
const stateProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const { id, state } = identity as { id?: string; state?: string };
  return rowsOf<{ id: string; state: string }>(answers[0]).some((r) => r.id === id && r.state === state) ? 'applied' : undefined;
};
/** Rotate: the hook's secret now ends in other characters than before; the same ending proves it did not run. */
const rotateProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const { id, last4 } = identity as { id?: string; last4?: string | null };
  const h = rowsOf<Hook>(answers[0]).find((x) => x.id === id);
  if (!h || last4 == null || h.secretLast4 == null) return undefined;
  return h.secretLast4 !== last4 ? 'applied' : 'not_applied';
};
/** Resend a confirmation: the destination shows a later confirmation than before. */
const resendProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const { id, last } = identity as { id?: string; last?: number | null };
  const d = rowsOf<Destination>(answers[0]).find((x) => x.id === id);
  return d && d.lastConfirmAt !== null && (last == null || d.lastConfirmAt > last) ? 'applied' : undefined;
};
/** A key's publication: the key list shows the asked value. */
const wkdProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const { id, wkd } = identity as { id?: string; wkd?: boolean };
  return rowsOf<PgpKey>(answers[0]).some((k) => k.id === id && k.wkd === wkd) ? 'applied' : undefined;
};
/** One mark of everything an auto-reply save sets: words, schedule (to the second, as the API keeps it) and the repeat
 *  window, so a save that only moves the dates is proved by the dates too. */
export const autoReplyMark = (subject: string, body: string, startsAt: number | null, endsAt: number | null, onceDays: number): string =>
  mark([subject, body, startsAt === null ? '' : String(Math.floor(startsAt / 1000)), endsAt === null ? '' : String(Math.floor(endsAt / 1000)), String(onceDays)].join('\u0000'));
/** The auto-reply read shows what was saved (on/off, words, schedule and repeat window). */
const autoReplyProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = identity as { mb?: string; enabled?: boolean; digest?: string | null };
  return ((answers[0] ?? []) as ((AutoReply & Of) | null)[]).some(
    (a) => !!a && a.of === want.mb && a.enabled === want.enabled && (want.digest == null || autoReplyMark(a.subject, a.body, a.startsAt, a.endsAt, a.onceDays) === want.digest),
  ) ? 'applied' : undefined;
};
/** Turn off outgoing filter: the AI filter read of that mailbox shows the outgoing filter off (whatever its other fields). */
const aiFilterOutOffProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = identity as { mb?: string };
  return ((answers[0] ?? []) as ((AiFilter & Of) | null)[]).some((a) => !!a && a.of === want.mb && a.enabledOut === false) ? 'applied' : undefined;
};
/** A per-mailbox read's answer carries the mailbox it was read for, so a proof judges that mailbox's answer only. */
type Of = { readonly of?: unknown };
const ofMb = <T extends object>(f: (raw: unknown) => T) => (raw: unknown, mb: string): T & Of => ({ ...f(raw), of: mb });
/** Gone from one mailbox's list: the fresh pages read for that mailbox (`of`) are whole and lack the row. */
const goneFromProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const { id, mb } = identity as { id?: string; mb?: string | null };
  const ofIt = (p: unknown): boolean => {
    const of = (p as Of | null)?.of;
    return of === mb || (typeof of === 'object' && of !== null && ((of as { mailbox?: string }).mailbox ?? null) === (mb ?? null));
  };
  return goneProves({ id }, [(answers[0] ?? []).filter(ofIt)]);
};
/** A sender rule added: that mailbox's (or the account's) rules show it (the value is held only as a mark). */
const senderRuleProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const want = identity as { mb?: string | null; list?: string; match?: string; value?: string };
  return rowsOf<SenderRule>(answers[0]).some((r) => (r.mailboxId ?? null) === (want.mb ?? null) && r.list === want.list && r.match === want.match && mark(r.value.toLowerCase()) === want.value)
    ? 'applied' : undefined;
};
/** An edit's field proof: the read shows every field the patch set (both sides as a mark, so no value is held). */
const fieldsProve = <R extends { id: string }>(fields: (r: R, keys: readonly string[]) => Record<string, unknown>, rows: (answers: readonly (readonly unknown[])[]) => readonly R[]) =>
  (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
    const { id, keys, digest } = identity as { id?: string; keys?: readonly string[]; digest?: string };
    if (!keys || !digest) return undefined;
    return rows(answers).some((r) => r.id === id && mark(patchCanon(fields(r, keys))) === digest) ? 'applied' : undefined;
  };
const patchIdentity = (v: { id: string; patch: Record<string, unknown> }) => ({ id: v.id, keys: Object.keys(v.patch).sort(), digest: mark(patchCanon(v.patch)) });
/** Undefined: the read does not carry the field. */
const MAILBOX_FIELDS: Readonly<Record<string, (m: Mailbox) => unknown>> = {
  display_name: (m) => m.displayName, signature_text: (m) => m.signature, plus_addressing: (m) => m.plus, retention_days: (m) => m.retentionDays,
  trash_days: (m) => m.trashDays, realm_ids: (m) => m.realmIds,
};
/** A cleared field reads null, which proves a clear; only a field the read leaves out is unknown, and proves nothing. */
const mailboxFields = (m: Mailbox, keys: readonly string[]): Record<string, unknown> => Object.fromEntries(keys.map((k) => {
  const v = MAILBOX_FIELDS[k]?.(m);
  return [k, v === undefined ? '\u0000unknown' : v];
}));
const mailboxSetProves = fieldsProve<Mailbox>(mailboxFields, (a) => [...((a[0] ?? []) as (Mailbox | null)[]).filter((m): m is Mailbox => !!m), ...rowsOf<Mailbox>(a[1])]);
const hookEditProves = fieldsProve<Hook>(hookFields, (a) => rowsOf<Hook>(a[0]));
const ruleFields = (r: FwdRule, keys: readonly string[]): Record<string, unknown> => {
  const all: Record<string, unknown> = { mode: r.mode, filter: r.filter, destination_ids: [...r.destinationIds].sort() };
  return Object.fromEntries(keys.map((k) => [k, all[k]]));
};
const fwdRuleEditProves = fieldsProve<FwdRule>(ruleFields, (a) => rowsOf<FwdRule>(a[0]));
/** The mailbox settings saved together as its name and signature card. */
const IDENTITY_FIELDS: readonly string[] = ['display_name', 'signature_text', 'plus_addressing'];
/** Whether a mailbox save, by its fields, is one of that card. */
export const identitySave = (keys: readonly string[] | undefined): boolean => keys?.some((k) => IDENTITY_FIELDS.includes(k)) === true;
const aiFilterMark = (a: AiFilter): string => mark([a.enabledIn, a.enabledOut, a.model ?? '', a.rulesIn, a.rulesOut, a.strict].join('\u0000'));
const aiFilterFieldsProve = fieldsProve<AiFilter & { id: string }>(
  (f, keys) => Object.fromEntries(keys.map((k) => [k, f[k as keyof AiFilterPatch]])),
  (a) => ((a[0] ?? []) as ((AiFilter & Of) | null)[]).flatMap((f) => (f && typeof f.of === 'string' ? [{ ...f, id: f.of }] : [])),
);
/** The AI filter read of that mailbox shows every setting the save sent. */
const aiFilterProves = (identity: unknown, answers: readonly (readonly unknown[])[]): ReadVerdict => {
  const { mb, digest, keys } = identity as { mb?: string; digest?: string; keys?: readonly string[] };
  if (keys) return aiFilterFieldsProve(identity, answers);
  // A save an earlier build held names its mailbox `mb` and marks the whole filter, which it always sent.
  return ((answers[0] ?? []) as ((AiFilter & Of) | null)[]).some((a) => !!a && a.of === mb && aiFilterMark(a) === digest) ? 'applied' : undefined;
};

export const mailTable: SourceTable = {
  reads: {
    account: { route: routes.account, select: sel(parseAccount, 'account') },
    usage: { route: routes.usage, select: sel(parseUsage, 'usage') },
    // keepFailed: the page shows this read's failure with its own Try again (common.tsx DomainsFailed), and its loading
    // is the page's: a mount while it has failed must not send it again (loading, failed, loading without end).
    platformDomains: { route: routes.platformDomains, select: sel(parsePlatformDomains, 'platform domains'), keepFailed: true },
    mailboxes: { route: routes.mailboxes, input: (p: { cursor?: string; sort?: string } | undefined) => ({ query: q({ cursor: p?.cursor, sort: p?.sort, limit: 200 }) }), select: paged(parseMailbox, 'mailboxes') },
    mailbox: { route: routes.mailbox, input: (id: string) => ({ params: { id } }), select: sel(parseMailbox, 'mailbox') },
    addresses: {
      route: routes.addresses,
      input: (p: { mailbox?: string; kind?: string; state?: string; cursor?: string } | undefined) => ({ query: q({ mailbox_id: p?.mailbox, kind: p?.kind, state: p?.state, cursor: p?.cursor }) }),
      select: paged(parseAddress, 'addresses'),
    },
    addressCheck: {
      route: routes.addressCheck,
      input: (p: { local: string; domain: string; pd?: string; did?: string }) => ({ query: q({ local_part: p.local, domain: p.domain, platform_domain_id: p.pd, domain_id: p.did }) }),
      select: sel(parseAddressCheck, 'address check'),
    },
    subdomainCheck: {
      route: routes.subdomainCheck,
      input: (p: { label: string; pd?: string }) => ({ query: q({ label: p.label, platform_domain_id: p.pd }) }),
      select: sel(parseAddressCheck, 'subdomain check'),
    },
    tags: { route: routes.tags, input: (mb: string | undefined) => ({ query: q({ mailbox_id: mb }) }), select: (raw: unknown) => tagsOf(dataOf(raw)) },
    fromCheck: {
      route: routes.fromCheck,
      input: (p: { mb: string; local: string; domain: 'subdomain' | 'custom'; did?: string }) => ({ params: { id: p.mb }, query: q({ local_part: p.local, domain: p.domain, domain_id: p.did }) }),
      select: sel(parseFromCheck, 'from check'),
    },
    receipt: { route: routes.receipt, input: (p: { route: ReceiptRoute; key: string }) => ({ query: { route: p.route, key: p.key } }), select: sel(parseReceipt, 'receipt') },
    messages: {
      route: routes.messages,
      input: (p: ListParams) => ({ query: q({ mailbox_id: p.mailbox, folder: p.folder, q: p.q, tag: p.tag, unread: p.unread, has_attachments: p.att, status: p.status, from: p.from, since: p.since, before: p.before, cursor: p.cursor }) }),
      select: paged(parseMessage, 'messages'),
    },
    threads: {
      route: routes.threads,
      input: (p: ListParams) => ({ query: q({ mailbox_id: p.mailbox, folder: p.folder, q: p.q, tag: p.tag, unread: p.unread, has_attachments: p.att, status: p.status, from: p.from, since: p.since, before: p.before, cursor: p.cursor }) }),
      select: paged(parseThread, 'threads'),
    },
    // One page of a conversation (oldest first); `next_cursor` asks for the rest. Read whole with useThread.
    thread: {
      route: routes.thread,
      input: (p: { mb: string; tid: string; cursor?: string }) => ({ params: { id: p.mb, tid: p.tid }, query: q({ cursor: p.cursor }) }),
      select: threadPage,
    },
    message: {
      route: routes.message,
      input: (p: MsgRef & { headers?: boolean }) => ({ params: { id: p.mb, mid: p.mid }, query: q({ include: p.headers ? 'headers' : undefined }) }),
      select: sel(parseMessageDetail, 'message'),
    },
    // The API's largest page (100; 50 when not asked): Sent's Delivery column reads as few pages as it can.
    sends: { route: routes.sends, input: (p: { mailbox?: string; state?: string; cursor?: string }) => ({ query: q({ mailbox_id: p.mailbox, state: p.state, cursor: p.cursor, limit: 100 }) }), select: paged(parseSend, 'sends') },
    sendOne: { route: routes.sendOne, input: (id: string) => ({ params: { id } }), select: sel(parseSend, 'send') },
    sendByKey: { route: routes.sendByKey, input: (p: { mb: string; key: string }) => ({ params: { id: p.mb }, query: { key: p.key } }), select: sel(parseSendFound, 'send') },
    domains: { route: routes.domains, input: (p: { state?: string; sort?: string; cursor?: string } | undefined) => ({ query: q({ state: p?.state, sort: p?.sort, cursor: p?.cursor }) }), select: paged(parseDomain, 'domains') },
    /** Every domain of the account, from any realm's view (a mailbox's Mail rules). */
    domainsAccount: { route: routes.domainsAccount, input: (p: { cursor?: string } | undefined) => ({ query: q({ cursor: p?.cursor }) }), select: paged(parseDomain, 'domains') },
    domain: { route: routes.domain, input: (id: string) => ({ params: { id } }), select: sel(parseDomain, 'domain') },
    hooks: { route: routes.hooks, select: paged(parseHook, 'hooks') },
    hook: { route: routes.hook, input: (id: string) => ({ params: { id } }), select: sel(parseHook, 'hook') },
    hookDeliveries: {
      route: routes.hookDeliveries,
      input: (p: { id: string; result?: string; delivery?: string; cursor?: string }) => ({ params: { id: p.id }, query: q({ result: p.result, delivery_id: p.delivery, cursor: p.cursor }) }),
      select: paged(parseHookDelivery, 'hook deliveries'),
    },
    senderRules: {
      route: routes.senderRules,
      input: (p: { mailbox?: string; list?: string; cursor?: string }) => ({ query: q({ mailbox_id: p.mailbox, list: p.list, cursor: p.cursor }) }),
      // Each page says which mailbox it was read for (`of`): a rule's proof judges only that mailbox's pages.
      select: (raw: unknown, p: { mailbox?: string }) => ({ ...paged(parseSenderRule, 'sender rules')(raw), of: { mailbox: p.mailbox ?? null } }),
    },
    senderRulesAccount: {
      route: routes.senderRulesAccount,
      input: (p: { list?: string; cursor?: string } | undefined) => ({ query: q({ list: p?.list, cursor: p?.cursor }) }),
      select: (raw: unknown) => ({ ...paged(parseSenderRule, 'sender rules')(raw), of: { mailbox: null } }),
    },
    optouts: {
      route: routes.optouts, input: (p: { mb: string; cursor?: string }) => ({ params: { id: p.mb }, query: q({ cursor: p.cursor }) }),
      select: (raw: unknown, p: { mb: string }) => ofMb(paged(parseOptOut, 'opt-outs'))(raw, p.mb),
    },
    aiFilter: { route: routes.aiFilter, input: (mb: string) => ({ params: { id: mb } }), select: ofMb(sel(parseAiFilter, 'AI filter')) },
    autoReply: { route: routes.autoReply, input: (mb: string) => ({ params: { id: mb } }), select: ofMb(sel(parseAutoReply, 'auto-reply')) },
    pgpKeys: { route: routes.pgpKeys, input: (mb: string) => ({ query: { mailbox_id: mb } }), select: ofMb(paged(parsePgpKey, 'PGP keys')) },
    destinations: { route: routes.destinations, select: paged(parseDestination, 'destinations') },
    fwdRules: { route: routes.fwdRules, select: paged(parseFwdRule, 'forwarding rules') },
    exports: { route: routes.exports, input: (mb: string) => ({ params: { id: mb } }), select: ofMb(paged(parseExport, 'exports')) },
    // Sharing: the first MEMBERS_MAX of each (the screen says when a project has more people than shown).
    projects: { route: routes.projects, input: () => ({ query: { page: '1', limit: String(MEMBERS_MAX) } }), select: sel(parseProjects, 'projects') },
    members: { route: routes.members, input: (pid: string) => ({ params: { pid }, query: { page: '1', limit: String(MEMBERS_MAX) } }), select: sel(parseMembers, 'members') },
  },
  changes: {
    activate: {
      route: routes.activate, input: (v: { label?: string; pd?: string }) => ({ body: bodyOf({ subdomain_label: v.label, platform_domain_id: v.pd }) }), reads: ['account', 'mailboxes'],
      lock: 'mail-account-activate', lockKey: (v: { label?: string; pd?: string }) => ({ label: v.label ?? null, pd: v.pd ?? null }), proves: activateProves,
    },
    // The subdomain is one per account: one claim, rename or removal at a time, whatever the name.
    subdomainSet: {
      route: routes.subdomainSet,
      // The mailboxes the person confirmed go along (mailbox_ids): the API refuses when the name's mailboxes are others now.
      input: (v: { label: string; pd?: string; withMailboxes?: boolean; mailboxIds?: readonly string[] }) => ({ query: q({ with_mailboxes: v.withMailboxes, mailbox_ids: v.mailboxIds && v.mailboxIds.length > 0 ? v.mailboxIds.join(',') : undefined }), body: bodyOf({ label: v.label, platform_domain_id: v.pd }) }),
      reads: ['account', 'mailboxes', 'addresses', 'usage'],
      lock: 'mail-subdomain', lockKey: () => ({ subdomain: true }), identity: (v: { label: string; pd?: string }) => ({ label: v.label, pd: v.pd ?? null }), proves: subdomainProves,
    },
    subdomainRemove: {
      route: routes.subdomainRemove, input: (v: { withMailboxes?: boolean; mailboxIds?: readonly string[] }) => ({ query: q({ with_mailboxes: v.withMailboxes, mailbox_ids: v.mailboxIds && v.mailboxIds.length > 0 ? v.mailboxIds.join(',') : undefined }) }), reads: ['account', 'mailboxes', 'addresses', 'usage'],
      lock: 'mail-subdomain', lockKey: () => ({ subdomain: true }), proves: subdomainGoneProves,
    },
    accountSet: {
      route: routes.accountSet, input: (v: { defaultMailbox?: string; catchAll?: boolean }) => ({ body: bodyOf({ default_mailbox_id: v.defaultMailbox, subdomain_catch_all: v.catchAll }) }), reads: ['account'],
      lock: 'mail-account-set', lockKey: (v: { defaultMailbox?: string; catchAll?: boolean }) => ({ defaultMailbox: v.defaultMailbox ?? null, catchAll: v.catchAll ?? null }), proves: accountProves,
    },
    domainAdd: {
      // `realms`: the realm a domain made in one realm's view joins, so it shows in that view.
      route: routes.domainAdd, input: (v: { name: string; realms?: readonly string[] }) => ({ body: { name: v.name, ...(v.realms ? { realm_ids: v.realms } : {}) } }), select: created, reads: ['receipt', 'domains', 'domainsAccount', 'usage'],
      lock: 'mail-domain-add', lockKey: receiptKey((v: { name: string }) => ({ name: v.name })), proves: receiptProves,
    },
    domainCheck: {
      route: routes.domainCheck, input: (v: { id: string; before: number | null }) => ({ params: { id: v.id }, body: {} }), reads: ['domain', 'domains', 'domainsAccount'],
      lock: 'mail-domain-check', lockKey: (v: { id: string; before: number | null }) => ({ id: v.id }), identity: (v: { id: string; before: number | null }) => ({ id: v.id, before: v.before }), proves: domainCheckProves,
    },
    domainSet: {
      route: routes.domainSet,
      input: (v: { id: string; catchAll?: boolean; target?: string | null }) => ({ params: { id: v.id }, body: bodyOf({ catch_all_enabled: v.catchAll, catch_all_mailbox_id: v.target }) }),
      reads: ['domain', 'domains', 'domainsAccount'],
      lock: 'mail-domain-set', lockKey: (v: { id: string }) => ({ id: v.id }),
      identity: (v: { id: string; catchAll?: boolean; target?: string | null }) => ({ id: v.id, catchAll: v.catchAll ?? null, target: v.target ?? null }), proves: domainSetProves,
    },
    // No read can prove a removal (a removed domain is simply not answered): a lost answer stays held until dismissed.
    domainRemove: {
      route: routes.domainRemove, input: (v: { id: string; withMailboxes?: boolean; mailboxIds?: readonly string[] }) => ({ params: { id: v.id }, query: q({ with_mailboxes: v.withMailboxes, mailbox_ids: v.mailboxIds && v.mailboxIds.length > 0 ? v.mailboxIds.join(',') : undefined }) }), reads: ['domains', 'domainsAccount', 'mailboxes', 'addresses', 'usage'],
      lock: 'mail-domain-remove', lockKey: (v: { id: string }) => ({ id: v.id }),
    },
    mailboxAdd: {
      route: routes.mailboxAdd,
      input: (v: { local: string; domain: 'base' | 'subdomain' | 'custom'; pd?: string; did?: string; name?: string }) => ({
        body: bodyOf({ local_part: v.local, domain: v.domain, platform_domain_id: v.pd, domain_id: v.did, display_name: v.name }),
      }),
      select: created, reads: ['receipt', 'mailboxes', 'usage'],
      lock: 'mail-mailbox-add', lockKey: receiptKey((v: { local: string; domain: string; pd?: string; did?: string }) => ({ local: v.local, domain: v.domain, pd: v.pd ?? null, did: v.did ?? null })), proves: receiptProves,
    },
    mailboxSet: {
      route: routes.mailboxSet,
      // `shown`: the mailbox's revision the choice was made on; the API then refuses the change when it is not the current one.
      input: (v: MailboxSetVars) => ({ params: { id: v.id }, body: { ...v.patch, ...(v.shown === undefined ? {} : { if_revision: v.shown }) } as never }),
      select: (raw: unknown) => parseMailbox(dataOf(raw)), reads: ['mailbox', 'mailboxes'],
      // Proved field by field: the mailbox read shows every value the patch set (held only as a mark).
      // The name, signature and plus addressing of a mailbox are one lock whichever of them a save sends, so one that may
      // have gone through is never sent again beside another field. Its key is the one an earlier build's saves are held under.
      lock: 'mail-mailbox-set', lockKey: (v: { id: string; patch: Record<string, unknown> }) => {
        const keys = Object.keys(v.patch).sort();
        return { id: v.id, keys: identitySave(keys) ? 'display_name,signature_text' : keys.join(',') };
      },
      identity: patchIdentity, proves: mailboxSetProves,
    },
    // Share with a project, or stop: one change per mailbox at a time; the mailbox read showing the asked project proves it.
    mailboxShare: {
      route: routes.mailboxSet,
      input: (v: ShareVars) => ({ params: { id: v.id }, body: { project_id: v.project } }),
      select: (raw: unknown) => parseMailbox(dataOf(raw)), reads: ['mailbox', 'mailboxes'],
      lock: 'mail-mailbox-share', lockKey: (v: ShareVars) => ({ id: v.id }), identity: (v: ShareVars) => ({ id: v.id, project: v.project }), proves: shareProves,
    },
    mailboxRemove: { route: routes.mailboxRemove, input: (v: { id: string }) => ({ params: { id: v.id } }), reads: ['mailboxes', 'mailbox', 'usage'], lock: 'mail-mailbox-remove', lockKey: (v: { id: string }) => ({ id: v.id }), proves: deleteProves },
    mailboxRestore: {
      route: routes.mailboxRestore, input: (v: { id: string }) => ({ params: { id: v.id }, body: {} }), reads: ['mailboxes', 'mailbox', 'usage'],
      lock: 'mail-mailbox-restore', lockKey: (v: { id: string }) => ({ id: v.id }), proves: restoreProves,
    },
    addressAdd: {
      route: routes.addressAdd,
      input: (v: { mailbox: string; kind: 'alias' | 'throwaway'; local?: string; domain?: string; pd?: string; did?: string; note?: string; expires?: number }) => ({
        body: bodyOf({ mailbox_id: v.mailbox, kind: v.kind, local_part: v.local, domain: v.domain, platform_domain_id: v.pd, domain_id: v.did, note: v.note, expires_at: v.expires }),
      }),
      select: created, reads: ['receipt', 'addresses', 'usage'],
      lock: 'mail-address-add', lockKey: receiptKey((v: { mailbox: string; kind: string; local?: string }) => ({ mailbox: v.mailbox, kind: v.kind, local: v.local ?? null })), proves: receiptProves,
    },
    addressSet: {
      // One thing at a time: the state, or the label (`note`; null clears it).
      route: routes.addressSet, input: (v: { id: string; state?: 'active' | 'paused'; note?: string | null }) => ({ params: { id: v.id }, body: bodyOf({ state: v.state, note: v.note }) }), reads: ['addresses'],
      lock: 'mail-address-set', lockKey: (v: { id: string }) => ({ id: v.id }), proves: addressSetProves,
      identity: (v: { id: string; state?: string; note?: string | null }) => (v.note === undefined ? { id: v.id, state: v.state ?? null } : { id: v.id, note: v.note }),
    },
    addressBurn: {
      // Proved by the mailbox's retired addresses, read by proofOf with this identity; the live list never proves it.
      route: routes.addressBurn, input: (v: { id: string; mailbox: string }) => ({ params: { id: v.id } }), reads: ['addresses', 'usage'],
      lock: 'mail-address-burn', lockKey: (v: { id: string }) => ({ id: v.id }), identity: (v: { id: string; mailbox: string }) => ({ id: v.id, mailbox: v.mailbox }),
    },
    // Message edits: one of each kind per message at a time; the message read (answers[2]) proves the asked state.
    messageSet: {
      route: routes.messageSet, input: (v: MsgSet) => ({ params: { id: v.mb, mid: v.mid }, body: bodyOf({ read: v.read, flagged: v.flagged, folder: v.folder }) }), reads: ['messages', 'threads', 'message', 'thread'],
      lock: 'mail-message-set', lockKey: (v: MsgSet) => ({ mb: v.mb, mid: v.mid, read: v.read ?? null, flagged: v.flagged ?? null, folder: v.folder ?? null }), proves: messageSetProves,
    },
    batch: {
      route: routes.batch, input: (v: { items: readonly MsgRef[]; action: BatchAction }) => ({ body: { items: v.items.map((i) => ({ mailbox_id: i.mb, message_id: i.mid })), action: v.action } }),
      select: (raw: unknown): readonly BatchItemResult[] => must(parseBatchResult(dataOf(raw)), 'batch answer'), reads: ['messages', 'threads', 'message', 'thread'],
    },
    messageTrash: {
      route: routes.messageTrash, input: (v: MsgRef & { permanent?: boolean }) => ({ params: { id: v.mb, mid: v.mid }, query: q({ permanent: v.permanent }) }), reads: ['messages', 'threads', 'message', 'thread'],
      lock: 'mail-message-trash', lockKey: (v: MsgRef & { permanent?: boolean }) => ({ mb: v.mb, mid: v.mid, permanent: v.permanent === true }), proves: messageTrashProves,
    },
    messageRestore: {
      route: routes.messageRestore, input: (v: MsgRef) => ({ params: { id: v.mb, mid: v.mid }, body: {} }), reads: ['messages', 'threads', 'message', 'thread'],
      lock: 'mail-message-restore', lockKey: (v: MsgRef) => ({ mb: v.mb, mid: v.mid }), proves: messageRestoreProves,
    },
    /** No read tells an emptied trash from one that filled again: its hold is dismissed, never proved. */
    trashEmpty: { route: routes.trashEmpty, input: (mb: string) => ({ params: { id: mb }, body: {} }), reads: ['messages', 'threads', 'message', 'thread', 'mailbox', 'mailboxes', 'usage'], lock: 'mail-trash-empty', lockKey: (mb: string) => ({ mb }) },
    // A report moves the message (to Spam, or back to the inbox for not_spam): the message read shows where it is.
    report: {
      route: routes.report, input: (v: ReportVars) => ({ params: { id: v.mb, mid: v.mid }, body: bodyOf({ kind: v.kind, note: v.note }) }), reads: ['messages', 'threads', 'message', 'thread'],
      lock: 'mail-message-report', lockKey: (v: ReportVars) => ({ mb: v.mb, mid: v.mid, folder: v.kind === 'not_spam' ? 'inbox' : 'spam', from: v.from ?? null }), proves: reportProves,
    },
    exportStart: {
      route: routes.exportStart, input: (v: { mb: string; folder?: string; since?: number; before?: number }) => ({ params: { id: v.mb }, body: bodyOf({ folder: v.folder, since: v.since, before: v.before }) }), select: created, reads: ['receipt', 'exports'],
      lock: 'mail-export', lockKey: receiptKey((v: { mb: string }) => ({ mb: v.mb })), proves: receiptProves,
    },
    /** Proved only by that mailbox's own export list (another mailbox's list never holds it). */
    exportRemove: {
      route: routes.exportRemove, input: (v: { id: string; mb: string }) => ({ params: { id: v.id } }), reads: ['exports'],
      lock: 'mail-export-remove', lockKey: (v: { id: string; mb: string }) => ({ id: v.id, mb: v.mb }), proves: goneFromProves,
    },
    uploadRemove: { route: routes.uploadRemove, input: (v: { mb: string; upload: string }) => ({ params: { id: v.mb, upload_id: v.upload } }) },
    send: {
      route: routes.send,
      input: (v: SendVars) => ({
        params: { id: v.mb },
        body: bodyOf({
          from_address_id: v.fromAddress, from_local_part: v.fromLocal, from_domain_id: v.fromDomain, to: v.to, cc: v.cc, bcc: v.bcc, subject: v.subject, text: v.text,
          upload_ids: v.uploads, include_signature: v.signature, list_unsubscribe: v.unsubscribe,
        }),
      }),
      select: (raw: unknown) => parseSendAnswer(dataOf(raw)), reads: ['sends', 'messages', 'usage'],
      lock: 'mail-send', lockKey: receiptKey((v: SendVars) => ({ mb: v.mb, draft: v.draft })), proves: sendProves,
    },
    reply: {
      route: routes.reply,
      input: (v: ReplyVars) => ({ params: { id: v.mb, mid: v.mid }, body: bodyOf({ reply_all: v.all, text: v.text, upload_ids: v.uploads, include_signature: v.signature, from_address_id: v.fromAddress, expect_from: v.expectFrom, expect_to: v.expectTo, expect_cc: v.expectCc }) }),
      // The reply is filed in its conversation: the open conversation and the list's conversations are read again, so
      // it shows as the conversation's last email.
      select: (raw: unknown) => parseSendAnswer(dataOf(raw)), reads: ['sends', 'messages', 'usage', 'thread', 'threads'],
      lock: 'mail-send', lockKey: receiptKey((v: ReplyVars) => ({ mb: v.mb, draft: v.draft })), proves: sendProves,
    },
    forward: {
      route: routes.forward,
      input: (v: ForwardVars) => ({ params: { id: v.mb, mid: v.mid }, body: bodyOf({ to: v.to, cc: v.cc, bcc: v.bcc, text: v.text, from_address_id: v.fromAddress }) }),
      select: (raw: unknown) => parseSendAnswer(dataOf(raw)), reads: ['sends', 'messages', 'usage', 'thread', 'threads'],
      lock: 'mail-send', lockKey: receiptKey((v: ForwardVars) => ({ mb: v.mb, draft: v.draft })), proves: sendProves,
    },
    sendCancel: { route: routes.sendCancel, input: (id: string) => ({ params: { id }, body: {} }), reads: ['sendOne', 'sends'] },
    senderRuleAdd: {
      route: routes.senderRuleAdd,
      input: (v: { mailbox?: string; list: 'block' | 'allow'; match: 'address' | 'domain'; value: string; note?: string }) => ({ body: bodyOf({ mailbox_id: v.mailbox, list: v.list, match: v.match, value: v.value, note: v.note }) }),
      reads: ['senderRules'],
      // The address or domain is kept out of the held change: only a mark of it.
      lock: 'mail-sender-rule', lockKey: (v: { mailbox?: string; list: string; match: string; value: string }) => ({ mb: v.mailbox ?? null, list: v.list, match: v.match, value: mark(v.value.toLowerCase()) }),
      proves: senderRuleProves,
    },
    /** An account-wide rule (no mailbox): the base host only, never a realm host. */
    senderRuleAddAccount: {
      route: routes.senderRuleAddAccount,
      input: (v: { list: 'block' | 'allow'; match: 'address' | 'domain'; value: string; note?: string }) => ({ body: bodyOf({ list: v.list, match: v.match, value: v.value, note: v.note }) }),
      reads: ['senderRulesAccount'],
      lock: 'mail-sender-rule', lockKey: (v: { list: string; match: string; value: string }) => ({ mb: null, list: v.list, match: v.match, value: mark(v.value.toLowerCase()) }),
      proves: senderRuleProves,
    },
    /** Proved only by the pages of the rule's own mailbox (`mb`; null: the account's own list). */
    senderRuleRemove: {
      route: routes.senderRuleRemove, input: (v: { id: string; mb: string | null }) => ({ params: { id: v.id } }), reads: ['senderRules'],
      lock: 'mail-sender-rule-remove', lockKey: (v: { id: string; mb: string | null }) => ({ id: v.id, mb: v.mb }), proves: goneFromProves,
    },
    senderRuleRemoveAccount: {
      route: routes.senderRuleRemoveAccount, input: (id: string) => ({ params: { id } }), reads: ['senderRulesAccount'],
      lock: 'mail-sender-rule-remove', lockKey: (id: string) => ({ id, mb: null }), proves: goneFromProves,
    },
    /** The list shows opt-outs masked: an added one cannot be told apart, so its hold is dismissed, never proved. */
    optoutAdd: {
      route: routes.optoutAdd, input: (v: { mb: string; address: string }) => ({ params: { id: v.mb }, body: { address: v.address } }), reads: ['optouts'],
      lock: 'mail-optout-add', lockKey: (v: { mb: string; address: string }) => ({ mb: v.mb, address: mark(v.address.toLowerCase()) }),
    },
    optoutRemove: {
      route: routes.optoutRemove, input: (v: { mb: string; id: string }) => ({ params: { id: v.mb, oid: v.id } }), reads: ['optouts'],
      lock: 'mail-optout-remove', lockKey: (v: { mb: string; id: string }) => ({ id: v.id, mb: v.mb }), proves: goneFromProves,
    },
    hookAdd: {
      route: routes.hookAdd,
      input: (v: HookVars) => ({
        body: bodyOf({
          kind: v.kind, target_kind: v.target, url: v.url, computer_id: v.computer, port: v.port, path: v.path, mailbox_ids: v.mailboxes,
          // Only the deciding kinds wait for an answer: the others take no timeout settings.
          timeout_ms: hookDecides(v.kind) ? v.timeoutMs : undefined, on_timeout: hookDecides(v.kind) ? v.onTimeout : undefined,
        }),
      }),
      select: (raw: unknown) => ({ hook: parseHook(dataOf(raw)), secret: secretOf(dataOf(raw)) }), reads: ['receipt', 'hooks', 'usage'],
      // The URL is kept out of the held change: only a mark of it.
      lock: 'mail-hook-add', lockKey: receiptKey((v: HookVars) => ({ kind: v.kind, target: mark(v.url ?? (v.computer ?? '') + ':' + String(v.port ?? '') + (v.path ?? '')) })), proves: receiptProves,
    },
    /** Pause or resume (identity `{id, state}`): proved by the list showing that state. Other edits send `state` too. */
    hookSet: {
      route: routes.hookSet, input: (v: { id: string; state?: 'active' | 'paused'; patch?: Record<string, unknown> }) => ({ params: { id: v.id }, body: bodyOf({ ...(v.patch ?? {}), state: v.state }) }), reads: ['hooks', 'hook'],
      lock: 'mail-hook-set', lockKey: (v: { id: string; state?: string }) => ({ id: v.id, state: v.state ?? null }), proves: stateProves,
    },
    /** An edit of where a hook sends, its mailboxes or its timeout (only the changed fields, logic.hookPatch): proved
     *  when the list shows every field it set. The target is kept out of the held change: only a mark of the patch. */
    hookEdit: {
      route: routes.hookSet, input: (v: { id: string; patch: Record<string, unknown> }) => ({ params: { id: v.id }, body: bodyOf(v.patch) }), reads: ['hooks', 'hook'],
      lock: 'mail-hook-edit', lockKey: (v: { id: string }) => ({ id: v.id }), identity: patchIdentity, proves: hookEditProves,
    },
    hookRemove: { route: routes.hookRemove, input: (id: string) => ({ params: { id } }), reads: ['hooks', 'hook', 'usage'], lock: 'mail-hook-remove', lockKey: (id: string) => ({ id }), proves: goneProves },
    hookRotate: {
      route: routes.hookRotate, input: (v: { id: string; last4: string | null }) => ({ params: { id: v.id }, body: {} }), select: (raw: unknown) => secretOf(dataOf(raw)), reads: ['hooks', 'hook'],
      lock: 'mail-hook-rotate', lockKey: (v: { id: string; last4: string | null }) => ({ id: v.id, last4: v.last4 }), proves: rotateProves,
    },
    hookTest: { route: routes.hookTest, input: (id: string) => ({ params: { id }, body: {} }), select: (raw: unknown) => deliveryIdOf(dataOf(raw)), reads: ['hookDeliveries', 'usage'] },
    aiFilterSet: {
      route: routes.aiFilterSet,
      // Only the settings that were changed go: the API keeps every field left out.
      input: ({ mb, patch: p }: AiFilterSetVars) => ({
        params: { id: mb }, body: bodyOf({ enabled_in: p.enabledIn, enabled_out: p.enabledOut, model: p.model, rules_in: p.rulesIn, rules_out: p.rulesOut, strict_mode: p.strict }),
      }),
      reads: ['aiFilter'],
      lock: 'mail-ai-filter', lockKey: (v: AiFilterSetVars) => ({ mb: v.mb }),
      identity: (v: AiFilterSetVars) => patchIdentity({ id: v.mb, patch: v.patch }), proves: aiFilterProves,
    },
    /** Turn off outgoing filter (Compose, after a send stopped by the allowance): only that switch goes, so whatever else
     *  was changed elsewhere is kept (the API keeps every field left out). Proved by that mailbox's read showing the
     *  outgoing filter off; one lock with a save of the same mailbox's filter. */
    aiFilterOutOff: {
      route: routes.aiFilterSet, input: (v: { mb: string }) => ({ params: { id: v.mb }, body: { enabled_out: false } }),
      reads: ['aiFilter'],
      lock: 'mail-ai-filter', lockKey: (v: { mb: string }) => ({ mb: v.mb }),
      identity: (v: { mb: string }) => ({ mb: v.mb, enabledOut: false }),
      proves: aiFilterOutOffProves,
    },
    aiFilterTest: { route: routes.aiFilterTest, input: (v: MsgRef) => ({ params: { id: v.mb }, body: { message_id: v.mid } }), select: (raw: unknown) => parseAiTest(dataOf(raw)) },
    autoReplySet: {
      route: routes.autoReplySet,
      // The API takes ISO date-times for the schedule (null: no bound).
      input: (v: AutoReplyVars) => ({
        params: { id: v.mb }, body: { enabled: v.enabled, subject: v.subject, body_text: v.body, starts_at: isoOrNull(v.startsAt), ends_at: isoOrNull(v.endsAt), once_per_sender_days: v.onceDays },
      }),
      reads: ['autoReply'],
      lock: 'mail-auto-reply', lockKey: (v: AutoReplyVars) => ({ mb: v.mb }),
      identity: (v: AutoReplyVars) => ({ mb: v.mb, enabled: v.enabled, digest: autoReplyMark(v.subject, v.body, v.startsAt ?? null, v.endsAt ?? null, v.onceDays) }), proves: autoReplyProves,
    },
    /** Turning it off is always allowed (no plan or sending check). */
    autoReplyOff: {
      route: routes.autoReplyOff, input: (mb: string) => ({ params: { id: mb } }), reads: ['autoReply'],
      lock: 'mail-auto-reply', lockKey: (mb: string) => ({ mb }), identity: (mb: string) => ({ mb, enabled: false, digest: null }), proves: autoReplyProves,
    },
    /** The page cannot read a key's fingerprint from the block, so no list proves an added key: its hold is dismissed. */
    pgpAdd: {
      route: routes.pgpAdd, input: (v: { address: string; armored: string }) => ({ body: { address_id: v.address, armored: v.armored } }), reads: ['pgpKeys'],
      lock: 'mail-pgp-add', lockKey: (v: { address: string; armored: string }) => ({ address: v.address, key: mark(v.armored.trim()) }),
    },
    pgpSet: {
      route: routes.pgpSet, input: (v: { id: string; wkd: boolean }) => ({ params: { id: v.id }, body: { wkd_published: v.wkd } }), reads: ['pgpKeys'],
      lock: 'mail-pgp-set', lockKey: (v: { id: string; wkd: boolean }) => ({ id: v.id, wkd: v.wkd }), proves: wkdProves,
    },
    /** Proved only by that mailbox's own key list. */
    pgpRemove: {
      route: routes.pgpRemove, input: (v: { id: string; mb: string }) => ({ params: { id: v.id } }), reads: ['pgpKeys'],
      lock: 'mail-pgp-remove', lockKey: (v: { id: string; mb: string }) => ({ id: v.id, mb: v.mb }), proves: goneFromProves,
    },
    destinationAdd: {
      route: routes.destinationAdd, input: (v: { address: string }) => ({ body: { address: v.address } }), select: created, reads: ['receipt', 'destinations', 'usage'],
      // The address is kept out of the held change: only a mark of it.
      lock: 'mail-fwd-dest', lockKey: receiptKey((v: { address: string }) => ({ address: mark(v.address.toLowerCase()) })), proves: receiptProves,
    },
    destinationRemove: { route: routes.destinationRemove, input: (id: string) => ({ params: { id } }), reads: ['destinations', 'fwdRules', 'usage'], lock: 'mail-fwd-dest-remove', lockKey: (id: string) => ({ id }), proves: goneProves },
    destinationResend: {
      route: routes.destinationResend, input: (v: { id: string; last: number | null }) => ({ params: { id: v.id }, body: {} }), reads: ['destinations'],
      lock: 'mail-fwd-dest-resend', lockKey: (v: { id: string; last: number | null }) => ({ id: v.id, last: v.last }), proves: resendProves,
    },
    /** Resume: after a bounce the address forwards again (`confirmed`); after a complaint it waits for a new click (`pending`). */
    destinationResume: {
      // The rules too: a rule paused by its address reads active again once the address resumes.
      route: routes.destinationResume, input: (v: { id: string; state: 'confirmed' | 'pending' }) => ({ params: { id: v.id }, body: {} }), reads: ['destinations', 'fwdRules'],
      lock: 'mail-fwd-dest-resume', lockKey: (v: { id: string; state: 'confirmed' | 'pending' }) => ({ id: v.id, state: v.state }), proves: stateProves,
    },
    fwdRuleAdd: {
      route: routes.fwdRuleAdd,
      input: (v: RuleVars) => ({ body: bodyOf({ source_kind: v.sourceKind, source_id: v.sourceId, tag: v.tag, destination_ids: v.destinations, mode: v.mode, filter: v.filter }) }),
      select: created, reads: ['receipt', 'fwdRules'],
      lock: 'mail-fwd-rule', lockKey: receiptKey((v: RuleVars) => ({ source: v.sourceKind + ':' + v.sourceId + ':' + (v.tag ?? '') })), proves: receiptProves,
    },
    /** Pause or resume a rule (identity `{id, state}`): proved by the list showing that state. */
    fwdRuleSet: {
      route: routes.fwdRuleSet, input: (v: { id: string; state?: 'active' | 'paused'; patch?: Record<string, unknown> }) => ({ params: { id: v.id }, body: bodyOf({ ...(v.patch ?? {}), state: v.state }) }), reads: ['fwdRules'],
      lock: 'mail-fwd-rule-set', lockKey: (v: { id: string; state?: string }) => ({ id: v.id, state: v.state ?? null }), proves: stateProves,
    },
    /** An edit of a rule's destinations, mode or filter (only the changed fields): proved when the list shows them. */
    fwdRuleEdit: {
      route: routes.fwdRuleSet, input: (v: { id: string; patch: Record<string, unknown> }) => ({ params: { id: v.id }, body: bodyOf(v.patch) }), reads: ['fwdRules'],
      lock: 'mail-fwd-rule-edit', lockKey: (v: { id: string }) => ({ id: v.id }), identity: patchIdentity, proves: fwdRuleEditProves,
    },
    fwdRuleRemove: { route: routes.fwdRuleRemove, input: (id: string) => ({ params: { id } }), reads: ['fwdRules'], lock: 'mail-fwd-rule-remove', lockKey: (id: string) => ({ id }), proves: goneProves },
  },
};

/** The body without the keys whose value is undefined (an absent key means "no change"). */
function bodyOf(o: Record<string, unknown>): never {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as never;
}
function tagsOf(d: unknown): readonly { tag: string; count: number }[] {
  const items = (d as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error('mail: malformed tags');
  return items.map((r) => {
    const o = r as { tag?: unknown; count?: unknown };
    if (typeof o.tag !== 'string' || typeof o.count !== 'number') throw new Error('mail: malformed tag');
    return { tag: o.tag, count: o.count };
  });
}
function deliveryIdOf(d: unknown): string | null {
  const id = (d as { delivery_id?: unknown } | null)?.delivery_id;
  return typeof id === 'string' ? id : null;
}

export interface SendVars {
  readonly mb: string;
  /** This draft's own id (the lock identity: one send of one draft at a time). */
  readonly draft: string;
  readonly fromAddress?: string;
  readonly fromLocal?: string;
  readonly fromDomain?: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly subject: string;
  readonly text: string;
  readonly uploads: readonly string[];
  readonly signature: boolean;
  readonly unsubscribe?: boolean;
}
export interface ReplyVars {
  readonly mb: string;
  readonly mid: string;
  readonly draft: string;
  readonly all: boolean;
  readonly text: string;
  readonly uploads: readonly string[];
  readonly signature: boolean;
  readonly fromAddress?: string;
  /** The From the reply showed (the server's own pick, unpicked): a different one at send time is refused, never swapped in. */
  readonly expectFrom?: string;
  /** The To and Cc a reply to all showed: a different audience at send time is refused (with the real one), never sent. */
  readonly expectTo?: readonly string[];
  readonly expectCc?: readonly string[];
}
export interface ForwardVars {
  readonly mb: string;
  readonly mid: string;
  readonly draft: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly text: string;
  /** An alias of the source mailbox to send as (absent: the mailbox's own address). */
  readonly fromAddress?: string;
}
/** A message edit: any of read, flagged, folder (inbox, archive, spam). */
export interface MsgSet extends MsgRef {
  readonly read?: boolean;
  readonly flagged?: boolean;
  readonly folder?: string;
}
export interface ReportVars extends MsgRef {
  readonly kind: string;
  readonly note?: string;
  /** The folder the message was in when reported: a report that would leave it where it was proves nothing. */
  readonly from?: string;
}
export interface HookVars {
  readonly kind: HookKind;
  readonly target: 'external' | 'computer';
  readonly url?: string;
  readonly computer?: string;
  readonly port?: number;
  readonly path?: string;
  readonly mailboxes: readonly string[];
  readonly timeoutMs: number;
  readonly onTimeout: HookOnTimeout;
}
export interface RuleVars {
  readonly sourceKind: 'mailbox' | 'address' | 'tag' | 'domain';
  readonly sourceId: string;
  readonly tag?: string;
  readonly destinations: readonly string[];
  readonly mode: FwdMode;
  readonly filter: 'passed_checks' | 'allowlist_only';
}
export interface MailboxSetVars {
  readonly id: string;
  /** Only the fields to change (the API's names). */
  readonly patch: Record<string, unknown>;
  /** The revision of the mailbox the choice was made on, for a change judged against what was shown. */
  readonly shown?: number;
}
export type AiFilterPatch = Partial<Omit<AiFilter, 'available'>>;
export interface AiFilterSetVars {
  readonly mb: string;
  /** Only the settings to change. */
  readonly patch: AiFilterPatch;
}
export interface AutoReplyVars {
  readonly mb: string;
  readonly enabled: boolean;
  readonly subject: string;
  readonly body: string;
  /** Unix ms, or null for no bound. */
  readonly startsAt?: number | null;
  readonly endsAt?: number | null;
  readonly onceDays: number;
}

export const source = coreSource('mail', mailTable);
export { mailSummaryRoute };

/** What a write answered, as the page reads it. */
export type WriteResult<T = unknown> = Pick<SourceResult<T>, 'outcome' | 'data' | 'status' | 'retryAfter' | 'traceId' | 'route' | 'idem' | 'cancelled' | 'refusalData'> & {
  readonly code?: string;
  /** The account and realm of the press: a message about it has a button only there. 'any': a change of the whole account
   *  (its domains, webhooks, forwarding), which can be checked in every realm. */
  readonly from?: Ctx | 'any';
};

export interface Write<V, T = unknown> {
  /** One press: core sends it once, or refuses it unsent while an earlier one of the same change may have gone through. */
  run(vars: V): Promise<WriteResult<T>>;
  readonly running: boolean;
  /** This change's sends core holds now (any mount, reload or tab), oldest first. */
  readonly held: readonly HeldRow[];
  /** Check again: reads the held send back by its own key (proofOf), else re-reads the change's reads; a proof frees
   *  the hold, anything else keeps it. Only reads. True when it proved the change went through. */
  check(row?: HeldRow): Promise<boolean>;
  readonly checking: boolean;
  /** What the last Check again proved by the key, or null. Cleared by run() and clearCheck(). */
  readonly lastCheck: LastCheck | null;
  /** Forgets lastCheck (a drawer that used it, or one that opens, so an old verdict never acts twice). */
  clearCheck(): void;
  /** The id a create's receipt named when the last Check again proved it made, or null. Cleared by run(). */
  readonly lastResource: string | null;
  /** The person's warned Stop tracking of one shown hold. */
  stop(row: HeldRow): Promise<void>;
}

/** One Check again that proved something by the key:
 *  - verdict 'applied' (it went through) or 'not_applied' (it did not: the hold is freed and the same press sends again
 *    with the same key, which can never apply twice);
 *  - hold: the held change it was about; draft: the draft that change was locked under (sends), else null;
 *  - state: for a send found by its key, the state it is in now (queued, held, sent, failed, …), else null;
 *  - id: for a send found by its key, its send id (its own read says why a blocked one was stopped), else null;
 *  - key: the held change's own key (a send found still submitting is read again by it), else null;
 *  - seq: new for every verdict, so the same words are said once per check. */
export interface LastCheck {
  readonly verdict: 'applied' | 'not_applied';
  readonly hold: string;
  readonly draft: string | null;
  readonly state: SendState | null;
  readonly id: string | null;
  readonly key: string | null;
  readonly seq: number;
}
/** The send states that never went out: a proof that finds one gives the draft back (a new key sends it). */
export const SEND_FAILED: ReadonlySet<SendState> = new Set<SendState>(['blocked', 'failed', 'canceled']);
let checkSeq = 0;

/** A 404 answer (a read that found nothing). */
const notFound =(e: unknown): boolean => (e as { status?: unknown } | null)?.status === 404;
/** The receipt route id each create records its key under (the API's own ids). */
const RECEIPT_OF: Readonly<Record<string, ReceiptRoute>> = {
  mailboxAdd: 'MBX-2', addressAdd: 'MBX-8', domainAdd: 'DOM-2', hookAdd: 'HK-2', destinationAdd: 'FWD-2', fwdRuleAdd: 'FWD-7', exportStart: 'MSG-15',
};
/** The creates the API keeps account-wide: their receipts are read on the base host from any view. */
const BASE_RECEIPTS: ReadonlySet<ReceiptRoute> = new Set<ReceiptRoute>(['DOM-2', 'HK-2', 'FWD-2', 'FWD-7']);
/** How many pages of burned addresses Check again reads before it calls a burn unknown. */
const BURNED_PAGES = 10;
const SENDS = new Set(['send', 'reply', 'forward']);
/** The resource id each proved create's receipt named, by its key (read by useWrite once the proof frees the key). */
const receiptIds = new Map<string, string>();
const keptReceipt = (k: string) => (d: unknown): boolean => {
  const rc = parseReceipt(d);
  if (rc) receiptIds.set(k, rc.resourceId);
  return rc !== null;
};

/**
 * The read that proves one held change by what it alone carries (its key, its identity), or null when none can:
 *   - a send: the send-by-key lookup in the send's mailbox (identity.mb): found, applied; 404, not applied; found
 *     failed unconfirmed (the relay may have delivered it), unknown: its hold and its key stay;
 *   - a create: its receipt by route and key: found, applied; 404, not applied;
 *   - a burn: the mailbox's burned addresses showing it: applied; else unknown (a list never proves absence).
 * Any other answer (a refusal, no answer, a malformed one) leaves it unknown.
 */
export function proofOf(key: string, row: Pick<HeldRow, 'key' | 'identity'>, seen?: { state?: SendState; id?: string }): (() => Promise<ReadVerdict>) | null {
  const ident = (row.identity ?? {}) as { mb?: unknown; id?: unknown; mailbox?: unknown };
  const k = typeof row.key === 'string' && row.key ? row.key : null;
  const settled = async (read: () => Promise<unknown>, found: (d: unknown) => boolean, missing: ReadVerdict): Promise<ReadVerdict> => {
    try {
      return found(dataOf(await read())) ? 'applied' : undefined;
    } catch (e) {
      return notFound(e) ? missing : undefined;
    }
  };
  if (SENDS.has(key)) {
    if (!k || typeof ident.mb !== 'string') return null;
    const mb = ident.mb;
    // What it found says in which state the send is now and which send it is (`seen`), so recovery never calls a failed
    // send sent, and a blocked one's own read can say why.
    const found = (d: unknown) => {
      const f = parseSendFound(d);
      if (f && sendUnknown(f)) return false;
      if (f && seen) {
        seen.state = f.state;
        seen.id = f.sendId;
      }
      return f !== null;
    };
    return () => settled(() => api(routes.sendByKey, { params: { id: mb }, query: { key: k }, recovers: true }), found, 'not_applied');
  }
  const route = RECEIPT_OF[key];
  if (route) {
    if (!k) return null;
    // Account-wide creates keep their receipt on the base host. A realm create's receipt is read through the realm
    // shown; a 404 there only says this realm has no receipt of it, never that the create did not happen.
    if (BASE_RECEIPTS.has(route)) return () => settled(() => api(routes.receiptBase, { query: { route, key: k }, recovers: true }), keptReceipt(k), 'not_applied');
    const missing: ReadVerdict = capture().realm === 'all' ? 'not_applied' : undefined;
    return () => settled(() => api(routes.receipt, { query: { route, key: k }, recovers: true }), keptReceipt(k), missing);
  }
  if (key === 'addressBurn' && typeof ident.id === 'string') {
    const id = ident.id;
    const mailbox = typeof ident.mailbox === 'string' ? ident.mailbox : undefined;
    return () => burnedFound(id, mailbox);
  }
  return null;
}

/** The burned addresses of a mailbox read page by page (at most BURNED_PAGES pages) until `id` shows burned:
 *  applied once it does; any other end (not there, a failed read, the page bound) leaves it unknown. */
async function burnedFound(id: string, mailbox: string | undefined): Promise<ReadVerdict> {
  let cursor: string | undefined;
  for (let i = 0; i < BURNED_PAGES; i++) {
    let page: Paged<Address> | null;
    try {
      page = parsePaged(dataOf(await api(routes.addresses, { query: q({ state: 'burned', mailbox_id: mailbox, cursor }), recovers: true })), parseAddress);
    } catch {
      return undefined;
    }
    if (!page) return undefined;
    if (page.items.some((a) => a.id === id && a.state === 'burned')) return 'applied';
    if (!page.next) return undefined;
    cursor = page.next;
  }
  return undefined;
}

/** Stands in for a held create's variables when it is completed: its lockKey answers the identity it was held under
 *  (receiptKey), so core finds that held change and drops its key with it. */
export class HeldIdentity {
  constructor(readonly value: unknown) {}
}
/** A create's lockKey that also answers a HeldIdentity with the identity it carries. */
function receiptKey<V>(f: (v: V) => unknown): (v: V) => unknown {
  return (v: V) => (v instanceof HeldIdentity ? v.value : f(v));
}

/** An answer arrived, but it was not a usable same-origin link. Keep the URL out of the error. */
export class InvalidMailViewLink extends Error {}

/** A fresh single-load link to a message's formatted view. Asked outside the held-change machinery: each link is good
 *  for one load and asking again is always safe, so an answer that never came is just a failed try. */
export async function viewLink(ref: MsgRef, pictures: boolean): Promise<string> {
  const raw = await api(routes.view, { params: { id: ref.mb, mid: ref.mid }, body: { images: pictures ? 'proxy' : 'none' } as never, recovers: true });
  const url = parseViewLink(dataOf(raw), apiOrigin() || hostEnv().pageAddress?.origin);
  if (url === null) throw new InvalidMailViewLink('mail: malformed view link');
  return url;
}

/**
 * The messages a bulk action acts on. A message row is itself; a conversation row is its messages in the folder shown,
 * read from the conversation, every page of it (the list row names the conversation, never a message). A
 * conversation that is gone gives nothing; any other failed read throws (nothing is sent), and so does a conversation
 * that could not be read to its end (ThreadIncomplete): acting on part of it would leave the rest behind.
 */
export async function messagesOf(rows: readonly MessageRow[], folder: string, threads: boolean): Promise<MsgRef[]> {
  return (await messagesBySource(rows, folder, threads)).map((x) => x.ref);
}

/** As messagesOf, each message with the list row it came from: a failure is named by the row the person selected. */
export async function messagesBySource(rows: readonly MessageRow[], folder: string, threads: boolean): Promise<{ ref: MsgRef; row: MessageRow }[]> {
  // Only emails of the folder the action is for: a row of another folder is never sent with it.
  if (!threads) return rows.filter((r) => r.folder === folder).map((r) => ({ ref: { mb: r.mailboxId, mid: r.messageId }, row: r }));
  const one = async (r: MessageRow): Promise<{ ref: MsgRef; row: MessageRow }[]> => {
    const out: { ref: MsgRef; row: MessageRow }[] = [];
    let cursor: string | undefined;
    for (let n = 0; ; n++) {
      // Past the page bound the rest of the conversation is unknown: nothing is sent.
      if (n >= THREAD_PAGES_MAX) throw new ThreadIncomplete(r, 'long');
      let raw: unknown;
      try {
        raw = await api(routes.thread, { params: { id: r.mailboxId, tid: r.threadId }, ...(cursor === undefined ? {} : { query: { cursor } }) });
      } catch (e) {
        if (n === 0) {
          if (notFound(e)) return [];
          throw e;
        }
        // A later page failed: the part already read is not the conversation.
        throw new ThreadIncomplete(r, 'page', e);
      }
      const page = threadPage(raw);
      for (const m of page.items) if (m.folder === folder) out.push({ ref: { mb: m.mailboxId, mid: m.messageId }, row: r });
      // An older server's answer that may have been cut at its limit: the rest of the conversation is unknown.
      if (page.next === null && page.cut) throw new ThreadIncomplete(r, 'long');
      if (page.next === null) return out;
      cursor = page.next;
    }
  };
  // At most THREAD_READS conversations are read at once; the answer keeps the selection's order.
  const found: { ref: MsgRef; row: MessageRow }[][] = new Array(rows.length);
  let next = 0;
  const worker = async () => {
    while (next < rows.length) {
      const i = next++;
      const r = rows[i];
      found[i] = r ? await one(r) : [];
    }
  };
  await Promise.all(Array.from({ length: Math.min(THREAD_READS, rows.length) }, worker));
  return found.flat();
}
/** How many conversation reads a bulk action runs at once. */
const THREAD_READS = 4;

/** The most emails an older server answers for one conversation (a bare list, or `items` with no `next_cursor`). */
export const OLD_THREAD_MAX = 1000;

/** One answer of a conversation read. `cut`: an older server's answer that holds OLD_THREAD_MAX emails or more, so the
 *  server may have left the rest of the conversation out. */
export interface ThreadPage extends Paged<MessageRow> {
  readonly cut: boolean;
}

/** One answer of a conversation read: its emails (oldest first) and the cursor of the rest (null: none left). An
 *  answer with no cursor at all (a bare list, or `items` with no `next_cursor`: an older server) is the whole
 *  conversation, unless it holds as many emails as that server answers at most (`cut`). */
export function threadPage(raw: unknown): ThreadPage {
  const d = dataOf(raw);
  if (Array.isArray(d)) {
    const items = d.map((r) => must(parseMessage(r), 'thread row'));
    return { items, next: null, cut: items.length >= OLD_THREAD_MAX };
  }
  const page = must(parsePaged(d, parseMessage), 'thread');
  const old = (d as { next_cursor?: unknown }).next_cursor === undefined;
  return { ...page, cut: old && page.items.length >= OLD_THREAD_MAX };
}

/** The most pages one conversation is read in (each holds up to 10,000 emails); past it the conversation is
 *  incomplete. */
export const THREAD_PAGES_MAX = 20;

/** A conversation a bulk action could not read to its end: a later page failed (`page`), or it is longer than the
 *  pages read or than an older server answers (`long`). The action is not run on part of it. */
export class ThreadIncomplete extends Error {
  constructor(readonly row: MessageRow, readonly reason: 'page' | 'long', readonly failure?: unknown) {
    super('mail: conversation not read to its end');
  }
}

/** `items` cut into batches the API takes (at most BATCH_MAX each). */
export function batchesOf<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += BATCH_MAX) out.push(items.slice(i, i + BATCH_MAX));
  return out;
}

/** One change of the page's source as a press with its held rows. */
export function useWrite<V, T = unknown>(key: string): Write<V, T> {
  const m = source.useMutation<T, V>(key);
  useChangesVersion();
  const mref = useRef(m);
  mref.current = m;
  const [running, setRunning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastCheck, setLastCheck] = useState<LastCheck | null>(null);
  const clearCheck = useCallback(() => setLastCheck(null), []);
  const [lastResource, setLastResource] = useState<string | null>(null);
  // An answer that lands after the press's screen is gone (a closed reader, a test that ended) changes no state.
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const run = useCallback(async (vars: V): Promise<WriteResult<T>> => {
    setRunning(true);
    setLastCheck(null);
    setLastResource(null);
    const from = mailTable.changes?.[key]?.route.baseOnly ? 'any' as const : capture();
    try {
      const r = await mref.current.mutateAsync(vars);
      const code = errorInfo(r).code ?? undefined;
      return { ...r, ...(code !== undefined ? { code } : {}), from };
    } catch {
      // Core answered no outcome: it may have gone through, never "failed".
      return { outcome: 'pending', from };
    } finally {
      if (live.current) setRunning(false);
    }
  }, []);
  const check = useCallback(async (row?: HeldRow) => {
    setChecking(true);
    try {
      // The held send's own key decides first; a row is the one shown (none given: the oldest held).
      const r = row ?? mref.current.held()[0];
      const seen: { state?: SendState; id?: string } = {};
      const prove = r ? proofOf(key, r, seen) : null;
      if (r && prove) {
        const verdict = await prove();
        // A create proved made is completed: its key goes with it, so the next same create is a new one (a settle
        // keeps the key, and the next press would replay the old create's answer). A send found blocked, failed or
        // canceled is completed too: the draft comes back, and its next Send is a new send.
        const spent = RECEIPT_OF[key] !== undefined || (seen.state !== undefined && SEND_FAILED.has(seen.state));
        const freed = verdict === 'applied' && spent
          ? (await mref.current.complete(new HeldIdentity(r.identity) as unknown as V, r.hold)) || (await mref.current.settleHeld(r))
          : verdict !== undefined && (await mref.current.settleHeld(r));
        if (verdict !== undefined && freed) {
          const made = typeof r.key === 'string' ? receiptIds.get(r.key) : undefined;
          if (typeof r.key === 'string') receiptIds.delete(r.key);
          setLastResource(verdict === 'applied' ? (made ?? null) : null);
          const draft = (r.identity as { draft?: unknown } | null | undefined)?.draft;
          setLastCheck({ verdict, hold: r.hold, draft: typeof draft === 'string' ? draft : null, state: seen.state ?? null, id: seen.id ?? null, key: typeof r.key === 'string' && r.key ? r.key : null, seq: ++checkSeq });
          void source.invalidate(mailTable.changes?.[key]?.reads ?? []);
          return verdict === 'applied';
        }
      }
      return await mref.current.readBack(row ? { hold: row.hold } : undefined);
    } finally {
      setChecking(false);
    }
  }, [key]);
  const stop = useCallback(async (row: HeldRow) => {
    await mref.current.dismissHeld(row);
  }, []);
  return { run, running, held: m.held(), check, checking, lastCheck, clearCheck, lastResource, stop };
}

export const invalidate = (keys?: readonly string[]) => source.invalidate(keys);

/** One mailbox's own read (`key`: a read that takes its id) from a request sent now; undefined when that request brought no
 *  answer: it failed, or its screen was left meanwhile (which cancels it and hands the cached answer back). */
export async function freshRead<T>(key: 'mailbox' | 'aiFilter' | 'autoReply', mb: string): Promise<T | undefined> {
  const ours = source.readTarget(key);
  const f = await refreshFresh((k) => ours(k) && k[7] === mb, { own: true });
  return f.state === 'fresh' ? (f.answers[0]?.data as T | undefined) : undefined;
}

const dataIds = new WeakMap<object, number>();
let dataSeq = 0;
/** A key that changes only when one of the answers changes: the query results array is new on every render. */
function answersKey(datas: readonly unknown[]): string {
  return datas.map((d) => {
    if (typeof d !== 'object' || d === null) return '-';
    let n = dataIds.get(d);
    if (n === undefined) { n = ++dataSeq; dataIds.set(d, n); }
    return String(n);
  }).join(',');
}

/** The items of every page joined, the same array while no page's answer changed; undefined until all are read. */
export function useJoinedPages<T>(qs: readonly { data?: Paged<T> | undefined }[]): readonly T[] | undefined {
  const datas = qs.map((q) => q.data);
  const key = answersKey(datas);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key names the answers exactly; datas is a new array each render
  return useMemo(() => (datas.every(Boolean) ? datas.flatMap((d) => d!.items) : undefined), [key]);
}

/**
 * Every page of a bounded cursor list (addresses, domains, rules: a few hundred at most), read one cursor after the
 * other; started again when the params change. Undefined until all are read; the first error stops it.
 */
/** At most this many pages are read for one whole list; past it the list says it shows only the first ones (`capped`). */
export const ALL_PAGES_MAX = 20;

/**
 * A whole conversation, every page of it (oldest first), for the reader. `complete` is false while the read is not
 * done, or when the read holds only part of the conversation (`partial`): it stopped at the page bound (`capped`),
 * or an older server's answer may have been cut at its limit. Then the conversation has emails the read left out.
 */
export function useThread(mb: string, tid: string, opts?: { enabled?: boolean }): { data: readonly MessageRow[] | undefined; error: unknown; capped: boolean; partial: boolean; complete: boolean; refetch: () => Promise<unknown> } {
  const all = useAllPages<MessageRow, { mb: string; tid: string }>('thread', { mb, tid }, opts);
  const partial = all.data !== undefined && (all.capped || (all.last as ThreadPage | undefined)?.cut === true);
  return { data: all.data, error: all.error, capped: all.capped, partial, complete: all.data !== undefined && !partial, refetch: all.refetch };
}
export function useAllPages<T, P extends object | undefined>(key: string, params: P, opts?: { enabled?: boolean }): { data: readonly T[] | undefined; error: unknown; isPending: boolean; capped: boolean; last: Paged<T> | undefined; refetch: () => Promise<unknown> } {
  const base = JSON.stringify(params ?? null);
  const [st, setSt] = useState<{ base: string; cursors: (string | undefined)[] }>({ base, cursors: [undefined] });
  const cursors = st.base === base ? st.cursors : [undefined];
  // `enabled: false` reads nothing (a list that has nothing to load yet).
  const qs = source.useQueries<Paged<T>, P & { cursor?: string }>(key, cursors.map((c) => ({ ...(params ?? {}), cursor: c }) as P & { cursor?: string }), opts?.enabled === false ? { enabled: false } : undefined);
  const last = qs[qs.length - 1]?.data;
  const next = last?.next ?? null;
  const capped = next !== null && cursors.length >= ALL_PAGES_MAX;
  useEffect(() => {
    if (st.base !== base) setSt({ base, cursors: [undefined] });
    else if (next && !capped && !st.cursors.includes(next)) setSt({ base, cursors: [...st.cursors, next] });
  }, [base, next, capped, st]);
  const error = qs.find((q) => q.error)?.error ?? null;
  const done = (!next || capped) && qs.every((q) => q.data);
  const joined = useJoinedPages<T>(qs);
  const data = done ? joined : undefined;
  return { data, error, isPending: !done && !error, capped, last, refetch: () => Promise.all(qs.map((q) => q.refetch())) };
}
