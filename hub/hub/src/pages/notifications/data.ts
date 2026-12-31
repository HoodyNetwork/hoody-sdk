// The notifications page's data: its routes, queries and mutations, declared in one place, on core
// (defineQuery / defineMutation): live in the Hub, core's fixture transport in dev, shots and tests.
// Routes (base scope): GET /notifications?unread_only|read_only&limit&page (core's notificationListRoute; the
// newest 100 of a box are read for the table), PUT /notifications/{id}/read, PUT /notifications/read-all.
// A done acknowledgement re-reads both boxes and tells the bell (noteNotificationsRead); a pending one may have
// gone through: it is never sent again before it was read back (core refuses READ_BACK_FIRST).
import {
  defineMutation,
  defineQuery,
  defineRoute,
  heldChanges,
  noteAllNotificationsRead,
  noteNotificationsRead,
  notificationListRoute,
  notificationRow,
  notificationSummary,
  onNotificationSummary,
  useChangesVersion,
  useCore,
  type NoticeSeverity,
  type NoticeType as CoreNoticeType,
  type BrowserEnv,
  type NotificationRow, pageFixtures } from '@core';
import type { OutcomeKind } from '@kit';
import type { RunOutcome } from '@core';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { markAllProves, markReadProves } from './logic';

export type Severity = NoticeSeverity;
export type NoticeType = CoreNoticeType;
/** Where a notice came from when a program on one of the person's computers sent it (computerNotices.ts), not the account. */
export interface FromComputer {
  readonly id: string;
  readonly name: string;
  readonly app: string;
  readonly display: string;
  readonly number: number;
  readonly urgent: boolean;
}
export type Notice = NotificationRow & { readonly from?: FromComputer };

export type Box = 'unread' | 'archive';

export interface NoticePage {
  /** The box the read asked for (a list answer does not name it: each box's read stamps its own). */
  box: Box;
  rows: Notice[];
  /** All the account holds in this box. */
  total: number;
}

export interface Change {
  outcome: OutcomeKind;
  /** A refusal's code: READ_BACK_FIRST means an earlier press may have gone through. */
  code?: string;
  /** The API's limit of changes a minute refused it (429). */
  limited?: true;
}

/** How many notices of a box the table reads (newest first). */
const LIST_LIMIT = 100;

export const routes = {
  list: notificationListRoute,
  markRead: defineRoute({
    method: 'PUT',
    path: '/notifications/:id/read',
    scope: 'base',
  }),
  markAllRead: defineRoute({
    method: 'PUT',
    path: '/notifications/read-all',
    scope: 'base',
  }),
} as const;

type ListWire = { data?: unknown[]; pagination?: { total?: unknown } };

/** One read per box, each of its one fixed input: its select stamps the box on the page (the answer does not name
 *  it), and its read-back (`readBack: 'own'`) re-reads and judges only that box, so a proof knows which box an answer
 *  is. Same route, same keys as one read with the box as its input. */
function boxRead(box: Box) {
  return defineQuery<ListWire, NoticePage>(routes.list, {
    input: () => ({
      query: {
        [box === 'unread' ? 'unread_only' : 'read_only']: 'true',
        limit: LIST_LIMIT,
        page: 1,
      },
    }),
    select: (r) => {
      const page = parseNoticeList(r, box);
      // A 200 without its list, a row without its id or with a read flag the box cannot hold, a repeated id or a count below the rows is not an
      // empty or complete box: the read fails, so absence from it never proves a mark-read (markReadProves, markAllProves).
      if (!page) throw new Error('notifications list: unreadable');
      return page;
    },
    readBack: 'own',
  });
}
const listQ = { unread: boxRead('unread'), archive: boxRead('archive') } as const;

/** One list answer of `box`: `data` an array of rows that each name their id (once) and a read state that fits the
 *  box (unread rows in Unread, read rows in Archive), and `pagination.total` a whole count no smaller than the rows.
 *  Null for anything else. */
export function parseNoticeList(r: unknown, box: Box): NoticePage | null {
  const w = (r && typeof r === 'object' ? r : null) as ListWire | null;
  const total = w?.pagination?.total;
  if (!w || !Array.isArray(w.data) || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) return null;
  const read = box === 'archive';
  const ok = w.data.every((x) => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string' && (x as { id: string }).id !== '' && (x as { is_read?: unknown }).is_read === read);
  if (!ok) return null;
  const rows = w.data.map((x) => notificationRow(x));
  // Contradictions: one notice twice, a row the box cannot hold (its read state), or more rows than the box holds.
  if (new Set(rows.map((n) => n.id)).size !== rows.length || total < rows.length) return null;
  return { box, rows, total };
}

/** The newest notice the bell's summary names: undefined until it has answered, null when there is none. */
const bellLatest = (): string | null | undefined => {
  const s = notificationSummary();
  return s ? s.latest_id : undefined;
};
/** How many unread notices the bell counts: undefined until it has answered, null when it only says "at least". */
const bellCount = (): number | null | undefined => {
  const s = notificationSummary();
  return s ? (s.is_capped ? null : s.unread_count) : undefined;
};
const onBell = (l: () => void) => onNotificationSummary(() => l());
/** What the bell said when the unread list last answered. Shared by every part that shows the list: one new notice, one read. */
const heard: { at: number; latest: string | null | undefined; count: number | null | undefined } = { at: 0, latest: undefined, count: undefined };
/** A read pressed here lowers the bell's count and reads the lists again by itself: a count is only followed when the list
 *  still says another one after this long. */
const COUNT_SETTLES_MS = 400;
/** The bell says something new that the unread list on screen does not: it names a notice the list does not hold, or its count
 *  moved to another one than the list's (a notice read in another window or on another device). The list is then read again,
 *  once, and the read one with it where it is open, so such a notice moves there and never leaves both. */
function useFollowBell(rows: readonly Notice[] | undefined, total: number | undefined, at: number): void {
  const latest = useSyncExternalStore(onBell, bellLatest);
  const count = useSyncExternalStore(onBell, bellCount);
  useEffect(() => {
    if (!rows || latest === undefined) return;
    const same = heard.at === at;
    const was = same ? heard.latest : undefined;
    const counted = same ? heard.count : undefined;
    heard.at = at;
    heard.latest = latest;
    heard.count = count;
    const again = () => {
      void listQ.unread.refresh();
      void listQ.archive.refresh();
    };
    if (was !== undefined && was !== latest && latest !== null && !rows.some((n) => n.id === latest)) return again();
    // The same count with another newest notice moved too: one came in and one was read elsewhere.
    if (counted === undefined || (counted === count && was === latest) || typeof count !== 'number' || count === total) return;
    // Not cleared with this part: another part may show the same list, and this one alone has heard of it.
    setTimeout(() => {
      if (heard.at === at && bellCount() === count) again();
    }, COUNT_SETTLES_MS);
  }, [rows, total, at, latest, count]);
}

/** One box of the inbox, newest first. `data` is undefined while loading. */
export function useNotices(box: Box) {
  const q = listQ[box].use();
  const shown = box === 'unread' ? q.data : undefined;
  useFollowBell(shown?.rows, shown?.total, q.dataUpdatedAt);
  return q;
}

/** How many notices are unread now (the Inbox tab's count). */
export function useUnreadCount(): number | undefined {
  return useNotices('unread').data?.total;
}

/** The lock of a mark-read: core holds one per notice while its outcome is unknown, across mounts, tabs of the
 * page and realm switches, until a fresh list proves it (markReadProves) or the person dismisses it. */
export const READ_LOCK = 'notifications.read';
const markReadM = defineMutation<{ id: string }>(routes.markRead, {
  input: (v) => ({ params: { id: v.id } }),
  reads: [listQ.unread, listQ.archive],
  lock: READ_LOCK,
  lockKey: (v) => ({ id: v.id }),
  // The unread box (answers[0]) and the archive (answers[1]): markReadProves reads each as its own box.
  proves: markReadProves,
});

/** The notices whose mark-read may have gone through (this account), oldest first. */
export function usePendingReads(): readonly string[] {
  useChangesVersion();
  return heldChanges(READ_LOCK)
    .map((h) => (h.identity as { id?: unknown } | undefined)?.id)
    .filter((id): id is string => typeof id === 'string');
}
/** The hold of each notice whose mark-read may have gone through, as shown now (core's incarnation token, never
 * displayed): a Forget it passes the one shown, so it frees exactly that send. A notice whose hold carries no token
 * is left out: it is shown as held but offers no Forget (nothing to name it by). */
export function useReadHolds(): ReadonlyMap<string, string> {
  useChangesVersion();
  const out = new Map<string, string>();
  for (const h of heldChanges(READ_LOCK)) {
    const id = (h.identity as { id?: unknown } | undefined)?.id;
    if (typeof id === 'string' && h.hold) out.set(id, h.hold);
  }
  return out;
}
/** Mark all read's lock: one hold while its outcome is unknown, until a fresh list proves it (markAllProves)
 * or the person forgets it. Its identity is the unread ids the page held at the press (ids, never a secret). */
export const READ_ALL_LOCK = 'notifications.readAll';
const markAllM = defineMutation<{ ids: readonly string[] | null }>(routes.markAllRead, {
  input: () => ({}),
  // The unread box only (answers[0]): markAllProves.
  reads: [listQ.unread],
  lock: READ_ALL_LOCK,
  lockKey: () => ({}),
  identity: (v) => ({ ids: v.ids }),
  proves: markAllProves,
});

/** True while a Mark all read of this account may have gone through (across mounts). */
export function usePendingReadAll(): boolean {
  useChangesVersion();
  return heldChanges(READ_ALL_LOCK).length > 0;
}

/** The holds of a Mark all read that may have gone through, as shown now (see useReadHolds): none, no Forget. */
export function useReadAllHolds(): readonly string[] {
  useChangesVersion();
  return heldChanges(READ_ALL_LOCK).flatMap((h) => (h.hold ? [h.hold] : []));
}

const kindOf = (o: string): OutcomeKind => (o === 'done' || o === 'pending' || o === 'failed' || o === 'not_sent' || o === 'stale' ? o : 'failed');

export interface ChangeHook<A extends unknown[]> {
  run: (...args: A) => Promise<Change>;
  running: boolean;
  /** core's outcome of the last run ('idle' | 'running' | 'read' | a kind). */
  outcome: RunOutcome;
  /** After a pending outcome: re-read the shown boxes. True only when a fresh list proved the change (logic.ts). */
  readBack: () => Promise<boolean>;
}

/** Mark one notice read (one request per press, never resent). */
export function useMarkRead(): ChangeHook<[id: string]> & { forget: (shown: { id: string; hold: string }) => Promise<boolean> } {
  const m = markReadM.use();
  const run = useCallback(
    async (id: string): Promise<Change> => {
      const r = await m.run({ id });
      if (r.outcome === 'done') noteNotificationsRead(1);
      return {
        outcome: kindOf(r.outcome),
        ...(r.error?.code && { code: r.error.code }),
        ...(r.error?.status === 429 && { limited: true }),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- m.run is stable per mutation
    [m.run],
  );
  return {
    run,
    running: m.running,
    outcome: m.outcome,
    readBack: () => markReadM.readBack(),
    // The hold that was shown frees exactly that send; false when it no longer holds the lock (freed, sent again).
    forget: (shown) => markReadM.dismiss({ id: shown.id }, shown.hold),
  };
}

/** Mark every notice read. The unread ids shown at the press go with the hold, so a read can prove it. */
export function useMarkAllRead(): ChangeHook<[]> & { forget: (holds: readonly string[]) => Promise<boolean> } {
  const m = markAllM.use();
  const unread = useNotices('unread').data;
  const idsRef = useRef<readonly string[] | null>(null);
  // Only a whole, non-empty box names what the press covers; otherwise no list (markAllProves).
  idsRef.current = unread && unread.rows.length > 0 && unread.rows.length >= unread.total ? unread.rows.map((n) => n.id) : null;
  const run = useCallback(
    async (): Promise<Change> => {
      const r = await m.run({ ids: idsRef.current });
      if (r.outcome === 'done') noteAllNotificationsRead();
      return {
        outcome: kindOf(r.outcome),
        ...(r.error?.code && { code: r.error.code }),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- m.run is stable per mutation
    [m.run],
  );
  return {
    run,
    running: m.running,
    outcome: m.outcome,
    // Unread alone is the proof; once it proves the change, the archive is read again too (the notices moved there),
    // so a mounted Archive never shows the old, empty box beside an empty Unread.
    readBack: async () => {
      const ok = await markAllM.readBack();
      if (ok) await listQ.archive.refresh();
      return ok;
    },
    // Each hold that was shown; true when any of them freed its send.
    forget: async (holds) => {
      let any = false;
      for (const hold of holds) any = (await markAllM.dismiss({ ids: null }, hold)) || any;
      return any;
    },
  };
}

/** The shown account's id: the key of this browser's per-account choices. */
export function useAccountId(): { data: { id: string } | undefined } {
  const account = useCore().account;
  return { data: account ? { id: account } : undefined };
}

// BRIDGE (fixtures only, by nature): a browser the fixtures pretend to run in, for hub:dev and shots. The real
// page reads the real browser; this key is answered from the same fixture states (see fixtures.ts).
// Fixture build only: the ship build (__HUB_FIXTURES__ false) holds no fixture module. The hooks below call it only
// in a fixture build (a build constant, so the hook order never changes within one build); live, its answer was
// never used (fixture queries fail at once there: no fixture loaders).
const source = __HUB_FIXTURES__ ? pageFixtures('notifications')! : null;

/** A browser the fixtures pretend to run in (hub:dev and shots only; the real page reads the real one). */
export interface BrowserOverride {
  env: BrowserEnv;
  alerts: 'on' | 'off' | null;
  broken: boolean;
}

export function useBrowserOverride(): {
  loading: boolean;
  override: BrowserOverride | null;
} {
  // Live there is no override (the fixture read failed at once there): not loading, none.
  if (!__HUB_FIXTURES__) return { loading: false, override: null };
  const q = source!.useQuery<BrowserOverride>('browser');
  return { loading: q.isPending && !q.isError, override: q.data ?? null };
}
