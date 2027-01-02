// What the Overview reads besides the page's own reads (data.ts): what is open on a computer, its chats and what runs next.
import { chatListReads, chatListRealm, chatPlace, coreSource, stringOrEmpty as str, subjectOf, targetOf, timerFileRoute, timerRoute, useShownRealm, type ChatListIn, type ChatSession, type ChatSessionPage, type Subject, type Target } from '@core';
import { useNow } from '@kit';
import { lineHolds, timerConfOf, timerFileAsk, timerSaysOf, unsureTimer } from '@kit/pure';
import { useEffect, useMemo, useState } from 'react';
import { displaysOf, listsDisplays } from '../../../../../kit/agent/displayShot';
import { DESKTOP_OFFSET, isDesktopNumber } from '../../../desktop';
import { routes } from '../../../routes';
import type { Computer } from '../../../types';

type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** `timer`: an agent's timer whose line can name more times than it has: `at` is then no more than the earliest it can be (kit/repeatTimer.ts). */
export interface NextRun { id: string; name: string; at: number; timer?: { id: string; dir: string; line: string } }
/** A schedule as it is listed: its next runs, soonest first. */
type Listed = Omit<NextRun, 'at'> & { runs: number[] };
/** Such timers are asked about a few at a time, until the one next run shown is sure, and never more than MOST. */
const ASKED = 4, MOST = 20;
/** What the agent told of one: its next run, null when it has none to come. null: not an answer about it. */
type Told = { at: number | null } | null;

const source = coreSource('computers', {
  reads: {
    // The page's own read, declared the same way (data.ts): both share one answer.
    runtime: {
      route: routes.runtime,
      input: (p: { id: string }) => ({ params: { id: p.id }, query: { runtime: true } }),
      select: (raw, p: { id: string }) => ({ [p.id]: obj(obj(obj(raw)?.data)?.runtime_info) ?? {} }),
    },
    // The next run of each schedule that is on: its name and when, never what it runs.
    cronNext: {
      route: routes.cronEntries,
      input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p), query: { page: 1, limit: 50 } } : {}),
      select: (raw, p: { id: string }) => {
        const x = obj(raw);
        return { [p.id]: arr(x?.entries ?? obj(x?.data)?.entries).flatMap((e): Listed[] => {
          const r = obj(e);
          const timer = r ? unsureTimer(r) : null;
          const runs = arr(r?.next_runs).map((v) => Date.parse(str(v))).filter(Number.isFinite);
          return r && r.enabled !== false && r.expired !== true ? [{ id: `${str(r.user)}/${str(r.id)}`, name: str(r.name), runs, ...(timer ? { timer: { ...timer, line: str(r.schedule) } } : {}) }] : [];
        }) };
      },
      // The listed runs pass while the page stays open.
      refetchMs: 60_000,
    },
    timerNext: {
      route: timerRoute,
      input: (p: { on: Subject; timer: string }) => ({ target: targetOf(p.on), params: { timer: p.timer } }),
      select: (raw, p: { timer: string }): Told => { const says = timerSaysOf(raw, p.timer); return says && { at: says.next }; },
      refetchMs: 60_000,
    },
    // Without the agent's answer: whether its line names its own times alone, by its own file (the rule of the Schedules page).
    timerRight: {
      route: timerFileRoute,
      input: (p: { on: Subject; dir: string }) => ({ target: targetOf(p.on), ...timerFileAsk(p.dir) }),
      select: (raw, p: { line: string }) => { const says = timerConfOf(raw); return says !== null && lineHolds(says, p.line); },
      refetchMs: 300_000,
    },
  },
});
const chats = coreSource('ai', { reads: chatListReads });

/** The schedules that will run next, soonest first. undefined: not known (never "none"). */
export function useNextRuns(c: Computer, on: boolean): NextRun[] | undefined {
  const subject = subjectOf(c);
  const q = source.useQuery<Record<string, Listed[]>, Subject>('cronNext', subject, { enabled: on && !!subject.id && !!subject.project && !!subject.server });
  const listed = on && !q.isError ? q.data?.[subject.id] : undefined;
  const now = useNow(!!listed?.length, 60_000, true);
  // The first listed run that has not passed. A timer without one is still asked about, first of all (0), and counts only with a run told of.
  const rows = listed?.flatMap(({ runs, ...r }): NextRun[] => {
    const at = runs.find((x) => x >= now) ?? (r.timer ? 0 : null);
    return at === null ? [] : [{ ...r, at }];
  }).sort((m, n) => m.at - n.at);
  // Only those before the first run that is sure can be the next one. One nobody tells of is left out: its line may name a run that never comes.
  const sure = rows?.findIndex((r) => r.timer === undefined) ?? -1;
  const [room, setRoom] = useState({ id: subject.id, most: ASKED });
  const most = room.id === subject.id ? room.most : ASKED;
  const unsure = (rows ?? []).slice(0, sure < 0 ? undefined : sure).slice(0, MOST).flatMap((r) => (r.timer ? [{ ...r, timer: r.timer }] : []));
  const asked = unsure.slice(0, most);
  const says = source.useQueries<Told, { on: Subject; timer: string }>('timerNext', asked.map((r) => ({ on: subject, timer: r.timer.id })), { enabled: on });
  const untold = asked.filter((_, i) => says[i]?.isError || says[i]?.data === null);
  const right = source.useQueries<boolean, { on: Subject; dir: string; line: string }>('timerRight', untold.map((r) => ({ on: subject, dir: r.timer.dir, line: r.timer.line })), { enabled: on });
  const next = rows && [
    ...rows.filter((r) => r.timer === undefined),
    ...asked.flatMap((r, i): NextRun[] => {
      const file = untold.indexOf(r);
      const at = file < 0 ? says[i]?.data?.at ?? null : !right[file]?.isError && right[file]?.data ? r.at : null;
      // A run that has passed is no next run; the next answer names the one after it.
      return at === null || at < now ? [] : [{ ...r, at }];
    }),
  ].sort((m, n) => m.at - n.at);
  // One not asked about yet can run no earlier than its line says: the next ones are asked only while that could come first.
  const open = unsure[asked.length];
  const answered = right.every((x) => x.isError || x.data !== undefined) && asked.every((_, i) => says[i]?.isError || says[i]?.data !== undefined);
  const more = open !== undefined && answered && !(next?.[0] && next[0].at <= open.at);
  useEffect(() => { if (more) setRoom({ id: subject.id, most: most + ASKED }); }, [more, subject.id, most]);
  return next;
}

/** The chats of a computer, the last used first: the AI page's own list read, so both share one answer. */
export function useChatsOn(c: Computer, on: boolean): readonly ChatSession[] | undefined {
  const { id, project, server } = subjectOf(c);
  const target = useMemo(() => (on && id && project && server ? targetOf({ id, project, server }) : null), [on, id, project, server]);
  const shown = useShownRealm();
  const { realm, here } = chatListRealm(target ? chatPlace(target, shown) : '', shown);
  const q = chats.useQuery<ChatSessionPage, ChatListIn>(here ? 'chats.sessionsHere' : 'chats.sessions', { target: target as Target, realm, page: 1 }, { enabled: target !== null, refetchInterval: false });
  return target && !q.isError ? q.data?.sessions : undefined;
}

/** A display is a desktop only under a desktop's number (desktop.ts): the display of a terminal or of one app is none. */
const isDesktop = (display: number): boolean => isDesktopNumber(display - DESKTOP_OFFSET);

/** Each desktop that runs, by its number: the windows open on it, and how many people look at it. undefined: not known. */
export function useDesktopsSeen(id: string, on: boolean): ReadonlyMap<number, { windows: string[]; viewers: number }> | undefined {
  const q = source.useQuery<Record<string, Record<string, unknown>>, { id: string }>('runtime', { id }, { enabled: on && !!id });
  return useMemo(() => {
    const info = on && !q.isError ? q.data?.[id] : undefined;
    const answer = { data: { runtime_info: info } };
    if (!listsDisplays(answer)) return undefined;
    const viewers = new Map(arr(info?.displays).map(obj).map((d) => [num(d?.display), num(d?.connected_clients) ?? 0]));
    return new Map(displaysOf(answer).filter((d) => isDesktop(d.n)).map((d) => [d.n - DESKTOP_OFFSET, { windows: d.titles, viewers: viewers.get(d.n) ?? 0 }]));
  }, [on, q.isError, q.data, id]);
}

/** The first answer about what is open on it is still on its way: not yet "not known". */
export function useDesktopsWait(id: string, on: boolean): boolean {
  return source.useQuery<Record<string, Record<string, unknown>>, { id: string }>('runtime', { id }, { enabled: on && !!id }).isPending && on && !!id;
}

/** The lowest number from 1 on that is not taken. */
export function firstFree(taken: ReadonlySet<number>): number {
  let n = 1;
  while (taken.has(n)) n += 1;
  return n;
}

/** The windows of the desktops that run, how many people look at them, and the terminals. */
export interface OpenedHere { windows: string[]; viewers: number; terminals: number; typedAt: number | null; /** The lowest number no terminal has. */ nextTerminal: number }
export function useOpenedHere(id: string, on: boolean): OpenedHere | undefined {
  const q = source.useQuery<Record<string, Record<string, unknown>>, { id: string }>('runtime', { id }, { enabled: on && !!id });
  return useMemo(() => {
    const raw = on && !q.isError ? q.data?.[id] : undefined;
    if (!raw) return undefined;
    const live = arr(raw.displays).map(obj).filter((d) => d?.state === 'live');
    const terminals = arr(raw.terminals).map(obj);
    // Seconds on the wire; a value that can only be milliseconds is taken as such.
    const typed = terminals.map((x) => num(x?.last_activity) ?? 0).map((v) => (v > 1e11 ? v : v * 1000));
    return {
      windows: live.flatMap((d) => arr(d?.windows).map((w) => str(obj(w)?.title).trim()).filter(Boolean)),
      viewers: live.reduce((n, d) => n + (num(d?.connected_clients) ?? 0), 0),
      terminals: terminals.length,
      nextTerminal: firstFree(new Set(terminals.map((x) => Number(str(x?.id) || str(x?.terminal_id))))),
      typedAt: Math.max(0, ...typed) || null,
    };
  }, [on, q.isError, q.data, id]);
}
