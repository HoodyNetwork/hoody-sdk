// The sender rules of several mailboxes as one list. The server answers one mailbox per request (and the account's own
// rules in a request of their own), so each mailbox is read by itself, every page of it, a few at a time. One that cannot
// be read is named in `failed`: a list that left a mailbox out in silence would say a blocked sender is not blocked.
import { useEffect, useState } from 'react';
import { ALL_PAGES_MAX, source, useJoinedPages } from '../data';
import type { Paged, SenderRule } from '../logic';

type Ask = { mailbox: string; list: string; cursor?: string | undefined };
/** Reads that are out at the same time: an account can have a hundred mailboxes. */
const AT_ONCE = 4;
const NONE: readonly Ask[] = [];

export interface MailboxRules {
  /** The rules of every mailbox that could be read; undefined until each has answered or failed, or when none could be read. */
  data: readonly SenderRule[] | undefined;
  /** The mailboxes whose rules are not (all) in `data`. */
  failed: readonly string[];
  /** Why, of the first of them. */
  why: unknown;
  /** No mailbox could be read. */
  error: unknown;
  isPending: boolean;
  capped: boolean;
  refetch: () => Promise<unknown>;
  /** Reads only the failed ones again. */
  retry: () => Promise<unknown>;
}

/** Runs the reads again, a few at a time. */
async function again(qs: readonly { refetch: () => Promise<unknown> }[]): Promise<void> {
  for (let i = 0; i < qs.length; i += AT_ONCE) await Promise.all(qs.slice(i, i + AT_ONCE).map((q) => q.refetch()));
}

export function useMailboxRules(mailboxes: readonly string[], list: string): MailboxRules {
  const base = JSON.stringify([mailboxes, list]);
  const [st, setSt] = useState<{ base: string; later: readonly Ask[]; room: number }>({ base, later: NONE, room: AT_ONCE });
  const { later, room } = st.base === base ? st : { later: NONE, room: AT_ONCE };
  // Every mailbox's first page, then the later pages in the order they were found.
  const asks: Ask[] = [...mailboxes.map((mailbox) => ({ mailbox, list, cursor: undefined })), ...later];
  const qs = source.useQueries<Paged<SenderRule>, Ask>('senderRules', asks.slice(0, room));
  // Where the last page read of a mailbox says there is one more.
  const more = mailboxes.flatMap((mailbox) => {
    const own = asks.filter((a) => a.mailbox === mailbox);
    const next = qs[asks.findLastIndex((a) => a.mailbox === mailbox)]?.data?.next ?? null;
    return next === null || own.some((a) => a.cursor === next) ? [] : [{ ask: { mailbox, list, cursor: next }, full: own.length >= ALL_PAGES_MAX }];
  });
  const due = more.filter((m) => !m.full).map((m) => m.ask);
  const dueKey = JSON.stringify(due);
  // A read that has ended makes room for one more; the room never shrinks, so a list read again stays whole.
  const ended = qs.filter((q) => !q.isFetching && (q.data !== undefined || Boolean(q.error))).length;
  const wide = Math.max(room, ended + AT_ONCE);
  useEffect(() => {
    if (due.length === 0 && (wide === room || room >= asks.length)) return;
    setSt({ base, later: [...later, ...due], room: wide });
  }, [base, dueKey, wide, room, asks.length]); // eslint-disable-line react-hooks/exhaustive-deps -- dueKey names the pages still to read
  const bad = qs.flatMap((q, i) => (q.error ? [{ q, mailbox: asks[i]!.mailbox }] : []));
  const read = qs.filter((q) => q.data !== undefined);
  const joined = useJoinedPages<SenderRule>(read);
  const done = due.length === 0 && qs.length === asks.length && qs.every((q) => q.data !== undefined || q.error);
  const why = bad[0]?.q.error ?? null;
  const none = done && bad.length > 0 && read.length === 0;
  return {
    data: done && !none ? joined : undefined,
    failed: done ? [...new Set(bad.map((b) => b.mailbox))] : [],
    why,
    error: none ? why : null,
    isPending: !done,
    capped: more.some((m) => m.full),
    refetch: () => again(qs),
    retry: () => again(bad.map((b) => b.q)),
  };
}
