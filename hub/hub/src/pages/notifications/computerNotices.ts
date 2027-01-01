// What the programs on the person's running computers reported there (hoody-notifications on each computer), as rows of the
// Inbox's one list. A computer that refuses the call or has no such program is left out without a word, and the account's own
// notices never wait for any of them. One that has not answered is told in `heard`: until then nobody can say that there are none. These notices have no read state; a dismissed one is gone from every list.
import { computersPage, defineMutation, defineQuery, defineRoute, edgeSays, recordOrEmpty, runningTargets, stringOrEmpty, useEach, usePatience, type HubError, type Target } from '@core';
import type { Heard } from '@kit/states/heardWords';
import { useCallback, useMemo, useState } from 'react';
import type { Notice } from './data';

/** The newest notices one computer brings into the list. */
export const PER_COMPUTER = 30;

export const computerNoticeRoutes = {
  list: defineRoute({ method: 'GET', path: '/api/v1/notifications/all', scope: 'kit', kit: 'notifications', index: 1, query: ['limit'], framed: false, maxBytes: 1048576 }),
  dismiss: defineRoute({ method: 'POST', path: '/api/v1/notifications/dismiss', scope: 'kit', kit: 'notifications', index: 1, body: ['notificationIds', 'displayId'] }),
} as const;

/** One notice as a computer's program answers it. Its id is numbered per screen and starts again when the computer restarts. */
export interface Reported {
  readonly id: number;
  readonly display: string;
  readonly app: string;
  readonly title: string;
  readonly text: string;
  /** Milliseconds, or null when the answer has no readable time. */
  readonly at: number | null;
  readonly urgent: boolean;
}

/** Desktop programs may send simple markup in their text (<b>, <i>, <u>, <a>): the words stay, the tags go. */
const plain = (s: string): string => s.replace(/<\/?(?:b|i|u|a)(?:\s[^<>]*)?>/gi, '').trim();

/** The notices of one answer, each with a usable number and screen; anything else in it is left out. */
export function reportedOf(raw: unknown): readonly Reported[] {
  const top = recordOrEmpty(raw);
  const list = recordOrEmpty(top.data).notifications ?? top.notifications;
  if (!Array.isArray(list)) return [];
  return list.map(recordOrEmpty).flatMap((r) => {
    const display = String(r.display_id ?? '').replace(/^:/, '');
    if (!Number.isSafeInteger(r.id) || !/^\d{1,5}$/.test(display)) return [];
    const title = plain(stringOrEmpty(r.summary));
    const text = plain(stringOrEmpty(r.body) || stringOrEmpty(r.message));
    const at = typeof r.timestamp === 'number' && Number.isFinite(new Date(r.timestamp).getTime()) ? r.timestamp : null;
    return [{ id: r.id as number, display, app: stringOrEmpty(r.appname), title, text: text === title ? '' : text, at, urgent: r.urgency === 'CRITICAL' }];
  });
}

const listQ = defineQuery<unknown, readonly Reported[], Target>(computerNoticeRoutes.list, {
  input: (target) => ({ target, query: { limit: PER_COMPUTER } }),
  select: reportedOf,
  staleTime: 60_000,
  keepFailed: true,
});

interface Dismissal {
  target: Target;
  display: string;
  ids: readonly number[];
}
/** Gone from a fresh list: it went through. Still there: it did not (sending it twice does no harm). */
export function dismissProves(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | 'not_applied' | undefined {
  const { display, ids } = recordOrEmpty(identity);
  const last = answers[0]?.at(-1) as readonly Reported[] | undefined;
  if (!last || !Array.isArray(ids)) return undefined;
  return last.some((r) => r.display === display && ids.includes(r.id)) ? 'not_applied' : 'applied';
}
const dismissM = defineMutation<Dismissal>(computerNoticeRoutes.dismiss, {
  input: (v) => ({ target: v.target, body: { notificationIds: [...v.ids], displayId: v.display } }),
  reads: [listQ],
  lock: 'notifications.computer.dismiss',
  lockKey: (v) => ({ computer: v.target.container.id, display: v.display, ids: [...v.ids] }),
  proves: dismissProves,
});

/** A computer's notice as a row of the feed. */
export function rowOf(computer: { id: string; name: string }, r: Reported): Notice {
  return {
    id: ['pc', computer.id, r.display, r.id, r.at ?? 0].join('.'),
    title: r.title || r.app,
    message: r.text,
    severity: 'INFO',
    at: r.at === null ? null : new Date(r.at).toISOString(),
    read: true,
    from: { id: computer.id, name: computer.name, app: r.app, display: r.display, number: r.id, urgent: r.urgent },
  };
}

export interface ComputerNotices {
  readonly rows: readonly Notice[];
  /** Which computers have not answered. */
  readonly heard: Heard;
  /** Reads every computer again. */
  readonly again: () => void;
  /** Dismisses these notices, one request per computer and screen; false when one of them did not surely go through. */
  readonly dismiss: (list: readonly Notice[]) => Promise<boolean>;
  readonly busy: boolean;
}

/** The read failed without a word from the computer: no connection, or it took too long. A refusal is an answer. */
const noAnswer = (e: HubError | null | undefined): boolean => !!e && !e.stale && (!e.status || edgeSays(e.code) === 'slow');

/** What the shown realm's running computers reported, for the Inbox's list. `on`: false reads nothing. */
export function useComputerNotices(on: boolean): ComputerNotices {
  const list = computersPage.use(undefined, { enabled: false });
  const computers = list.data?.rows;
  const known = useMemo(() => new Map((computers ?? []).map(recordOrEmpty).map((r) => [stringOrEmpty(r.id), r] as const)), [computers]);
  const targets = useMemo(() => (on ? runningTargets(computers).filter((t) => known.get(t.container.id)?.hoody_kit !== false) : []), [on, computers, known]);
  const answers = useEach(listQ, targets);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const m = dismissM.use();
  const stamp = answers.map((a) => a.dataUpdatedAt).join(' ');
  const rows = useMemo(
    () => targets.flatMap((t, i) => (answers[i]?.data ?? []).map((r) => rowOf({ id: t.container.id, name: stringOrEmpty(known.get(t.container.id)?.name) }, r))).filter((n) => !gone.has(n.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the answers are a new array each draw; `stamp` changes with what they hold
    [targets, known, stamp, gone],
  );
  // An empty id stands for the list of computers itself, which the shell reads: while it is on its way, or failed, nobody knows whom to ask.
  const waits = !on ? [] : computers ? targets.flatMap((t, i) => (answers[i]?.isPending ? [t.container.id] : [])) : list.isFetching || list.isError ? [''] : [];
  const over = usePatience(waits);
  // A read ends by itself after a while: from a computer that gave no answer until then still nobody knows anything.
  const mute = targets.flatMap((t, i) => (answers[i]?.data === undefined && noAnswer(answers[i]?.error) ? [t.container.id] : []));
  const heard: Heard = {
    reading: waits.some((id) => !over(id)),
    unread: [...waits.filter((id) => id && over(id)), ...mute].map((id) => stringOrEmpty(known.get(id)?.name)),
    unsure: waits.includes('') && over(''),
  };
  const again = () => answers.forEach((a) => void a.refetch());
  const dismiss = useCallback(
    async (list: readonly Notice[]) => {
      const parts = new Map<string, Notice[]>();
      for (const n of list) {
        if (!n.from) continue;
        const key = `${n.from.id} ${n.from.display}`;
        parts.set(key, [...(parts.get(key) ?? []), n]);
      }
      let all = true;
      for (const part of parts.values()) {
        const from = part[0]?.from;
        const target = targets.find((t) => t.container.id === from?.id);
        const r = target && from ? await m.run({ target, display: from.display, ids: part.flatMap((n) => (n.from ? [n.from.number] : [])) }) : undefined;
        if (r?.outcome === 'done') setGone((g) => new Set([...g, ...part.map((n) => n.id)]));
        else all = false;
      }
      return all;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- m.run is stable per mutation
    [targets, m.run],
  );
  return { rows, heard, again, dismiss, busy: m.running };
}
