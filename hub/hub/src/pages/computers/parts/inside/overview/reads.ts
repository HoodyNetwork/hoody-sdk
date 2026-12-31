// What the Overview reads besides the page's own reads (data.ts): what is open on a computer, its chats and what runs next.
import { chatListReads, chatListRealm, chatPlace, coreSource, stringOrEmpty as str, subjectOf, targetOf, useShownRealm, type ChatListIn, type ChatSession, type ChatSessionPage, type Subject, type Target } from '@core';
import { useMemo } from 'react';
import { displaysOf, listsDisplays } from '../../../../../kit/agent/displayShot';
import { DESKTOP_OFFSET, isDesktopNumber } from '../../../desktop';
import { routes } from '../../../routes';
import type { Computer } from '../../../types';

type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export interface NextRun { id: string; name: string; at: number }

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
        const rows = arr(x?.entries ?? obj(x?.data)?.entries).flatMap((e): NextRun[] => {
          const r = obj(e);
          const at = Date.parse(str(arr(r?.next_runs)[0]));
          return r && r.enabled !== false && r.expired !== true && Number.isFinite(at) ? [{ id: `${str(r.user)}/${str(r.id)}`, name: str(r.name), at }] : [];
        });
        return { [p.id]: rows.sort((m, n) => m.at - n.at) };
      },
    },
  },
});
const chats = coreSource('ai', { reads: chatListReads });

/** The schedules that will run next, soonest first. undefined: not known (never "none"). */
export function useNextRuns(c: Computer, on: boolean): NextRun[] | undefined {
  const subject = subjectOf(c);
  const q = source.useQuery<Record<string, NextRun[]>, Subject>('cronNext', subject, { enabled: on && !!subject.id && !!subject.project && !!subject.server });
  return on && !q.isError ? q.data?.[subject.id] : undefined;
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
