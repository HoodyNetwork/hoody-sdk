// What Home's stage knows, from reads the Hub sends anyway: the computer list, each running computer's programs and the
// account's links. Nothing here is guessed: what did not answer is named (`unread`), and a state no source gives is absent.
import { aliasListRows, aliasRoutes, aliasRowsOf, computersPage, defineQuery, programModel, reachOf, recordOrEmpty, runningTargets, stringOrEmpty, useBotsAwaitingDecision, useCan, useEach, type Target } from '@core';
import { useMemo } from 'react';
import { programsQuery } from '../away/routes';
import type { HomeComputer } from '../data';

/** A Bot that waits, and the request it waits with. */
export interface BotAskRef {
  readonly key: string;
  readonly gate: string;
}
/** The Bots whose own question can be answered on the page (not one of their tasks'). */
export function useBotAsks(): readonly BotAskRef[] {
  const { gates } = useBotsAwaitingDecision();
  return useMemo(() => [...gates].flatMap(([key, gate]) => (gate ? [{ key, gate }] : [])), [gates]);
}

/** How a computer stands. `lost`: it is turned on and could not be reached just now. */
export type Stand = 'running' | 'stopped' | 'paused' | 'starting' | 'failed' | 'lost' | 'look';

export interface StageComputer extends HomeComputer {
  readonly stand: Stand;
  /** Its programs can be opened: it runs and its address is known. */
  readonly target: Target | undefined;
  /** Made without the Hoody Kit: no program to open. */
  readonly bare: boolean;
}
export interface OwnProgram {
  readonly id: string;
  readonly name: string;
  readonly computer: string;
  readonly handle: string;
  readonly state: 'running' | 'attention' | 'stopped';
  readonly port: number | null;
}
export interface Site {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly createdAt: string;
  readonly port: number;
  /** Undefined: the list did not say. */
  readonly on: boolean | undefined;
  readonly computer: HomeComputer | undefined;
}

const standOf = (c: HomeComputer, lost: boolean): Stand => {
  switch (c.displayState) {
    case 'running': return lost ? 'lost' : 'running';
    case 'stopped': case 'paused': case 'starting': case 'failed': return c.displayState;
    default: return 'look';
  }
};

const STILL = 60_000;
interface RawSite extends Omit<Site, 'computer'> { readonly at: string }
/** The links that lead to a port: a website or an app. A link to one of Hoody's own programs is none. */
export function sitesOf(raw: unknown): RawSite[] {
  const more = new Map((aliasListRows(raw) ?? []).map((x) => { const r = recordOrEmpty(x); return [stringOrEmpty(r.id), r] as const; }));
  return aliasRowsOf(raw)
    .filter((a) => /^https?:\/\//.test(a.url) && (a.program === 'http' || a.program === 'https' || !a.program))
    .map((a) => {
      const r = more.get(a.id) ?? {};
      return { id: a.id, name: a.name, url: a.url, port: a.port, createdAt: a.createdAt, on: typeof r.enabled === 'boolean' ? r.enabled : undefined, at: stringOrEmpty(r.computer_id) };
    })
    .sort((a, b) => (a.createdAt === b.createdAt ? 0 : a.createdAt < b.createdAt ? 1 : -1));
}
const sitesQuery = defineQuery<unknown, RawSite[]>(aliasRoutes.list, { select: sitesOf, staleTime: STILL, keepFailed: true });

export interface StageRead {
  readonly computers: readonly StageComputer[];
  /** The programs that need a look now, on the computers that answered, counted as the Programs page counts them. */
  readonly look: number;
  /** The programs of every running computer were asked and have answered or failed. */
  readonly settled: boolean;
  readonly programs: readonly OwnProgram[];
  /** The computers whose programs could not be read. */
  readonly unread: readonly string[];
  readonly again: () => void;
}

/** The computers with what their programs say. Every part of Home that calls it shares the same answers. */
export function useStageComputers(computers: readonly HomeComputer[]): StageRead {
  const list = computersPage.use(undefined, { enabled: false });
  const rows = list.data?.rows;
  const targets = useMemo(() => {
    const shown = new Set(computers.filter((c) => c.running).map((c) => c.id));
    return runningTargets(rows).filter((t) => shown.has(t.container.id));
  }, [rows, computers]);
  const bare = useMemo(() => new Set((rows ?? []).map(recordOrEmpty).filter((r) => r.hoody_kit === false).map((r) => stringOrEmpty(r.id))), [rows]);
  const asked = useMemo(() => targets.filter((t) => !bare.has(t.container.id)), [targets, bare]);
  const answers = useEach(programsQuery, asked);

  const programs: OwnProgram[] = [];
  const unread: string[] = [];
  let look = 0;
  let settled = true;
  const lost = new Set<string>();
  asked.forEach((target, i) => {
    const c = computers.find((x) => x.id === target.container.id);
    const q = answers[i];
    if (!c || !q) return;
    if (q.isError) {
      unread.push(c.name);
      if (reachOf(q.error) === 'unreachable') lost.add(c.id);
      return;
    }
    if (q.data === undefined) { settled = false; return; }
    const model = programModel(q.data, Date.now());
    if (!model) { unread.push(c.name); return; }
    // The number the Programs page shows for this computer: Hoody's own programs count too.
    look += model.counts.attention;
    for (const r of model.rows) {
      if (r.scope !== 'yours') continue;
      programs.push({ id: r.id, name: r.name, computer: c.name, handle: c.handle, state: r.attention ? 'attention' : r.state === 'running' ? 'running' : 'stopped', port: r.port });
    }
  });
  const known = new Map(targets.map((t) => [t.container.id, t] as const));
  return {
    computers: computers.map((c) => ({ ...c, stand: standOf(c, lost.has(c.id)), target: known.get(c.id), bare: bare.has(c.id) })),
    look,
    settled,
    programs,
    unread,
    again: () => { for (const q of answers) if (q.isError) void q.refetch(); },
  };
}

export interface SitesRead {
  readonly state: 'loading' | 'failed' | 'denied' | 'ok';
  readonly sites: readonly Site[];
  readonly again: () => void;
}
/** The account's links to a port, the newest first. One of a computer Home does not show is left out when the whole list is known. */
export function useSites(computers: readonly HomeComputer[], whole: boolean): SitesRead {
  const may = useCan('resources.proxy_aliases');
  const q = sitesQuery.use(undefined, { enabled: may });
  const at = new Map(computers.map((c) => [c.id, c] as const));
  const sites = (q.data ?? []).flatMap(({ at: id, ...x }): Site[] => {
    const computer = at.get(id);
    return computer || !whole ? [{ ...x, computer }] : [];
  });
  return { state: !may ? 'denied' : q.data !== undefined ? 'ok' : q.isError ? 'failed' : 'loading', sites, again: () => void q.refetch() };
}
