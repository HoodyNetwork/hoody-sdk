// What "While you were away" reads, and when. The rules are rows.ts (what a line may say) and visit.ts (since when).
//
// Contract, in plain words:
//   - The account's events: one read. The names of the links: one more, only when an event is about a link.
//   - Each RUNNING computer: one read of its own for this list, its schedules. Its programs and its Bots are reads the Hub
//     sends anyway (the page's own state, the side bar's badge) and are shared by key, never sent twice.
//   - A Bot's log: only when its last activity is newer than the last visit, and the newest LOGS of them.
//   - A computer that is off is never asked.
//   - Nothing on the page waits for any of it. The lines come at once when every source answered, or after PATIENCE with what
//     is there by then, so they do not push each other about.
//   - What did not answer is named, and the mark of the last visit stays where it was (visit.ts).
import { computersPage, queryClient, runningTargets, useBotActivity, useCan, useCore, useEach, usePatience, usePrefUpdate, useVisible, type QueryDef, type Target } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parsePrefs } from '../logic';
import { entriesQuery, eventsQuery, linksQuery, logQuery, programsQuery, type LogOf } from './routes';
import { awayOf, botRows, cutIn, eventRows, namesLinks, programRows, scheduleRows, type Away, type Part } from './rows';
import { seenAfter, visitOf, type Visit } from './visit';

/** The most Bots whose log is read when Home opens. */
export const LOGS = 12;
export const PATIENCE = 2500;
/** An answer may miss what happened while it was on its way. */
const MARGIN = 30_000;

export interface AwayComputer {
  readonly id: string;
  readonly name: string;
  readonly running: boolean;
}
export interface AwayRead {
  /** The clock the list was read at. */
  readonly now: number;
  readonly away: Away;
  /** The programs that need a look now, on the computers that answered, counted as the Programs page counts them. */
  readonly look: number;
  /** Asks again what did not answer. */
  readonly again: () => void;
}

type Answer = ReturnType<QueryDef<void, unknown>['use']>;
/** One answer as its rows. An answer that failed is a failure even while an older one is still kept. */
const partOf = (q: Answer | undefined, rows: (raw: unknown) => Part | null): Part => (!q || q.isError ? 'failed' : q.data === undefined ? 'loading' : rows(q.data) ?? 'failed');

/** Since when this visit's list runs: decided once, when the stored mark can be read, and kept while Home stays open. */
function useVisit(account: string | null): { visit: Visit; now: number; shown: (upTo: number) => void } | null {
  const { value: prefs, update, status } = usePrefUpdate('hub_home_v1', parsePrefs);
  const held = useRef<{ account: string; now: number; visit: Visit } | null>(null);
  if (held.current && held.current.account !== account) held.current = null;
  if (!held.current && account !== null && status !== 'loading') {
    const now = Date.now();
    held.current = { account, now, visit: visitOf(prefs.seen, now) };
  }
  const own = held.current;
  // A stored value that does not open here is not written over.
  const locked = status === 'locked';
  const shown = useCallback((upTo: number) => {
    if (!own || locked) return;
    update((p) => (p.seen && p.seen.at >= upTo ? p : { ...p, seen: seenAfter(own.visit, upTo) }));
  }, [own, locked, update]);
  return useMemo(() => (own ? { visit: own.visit, now: own.now, shown } : null), [own, shown]);
}

/** `computers`: the ones Home shows, undefined while they are read. `whole`: that is all of them. */
export function useAway(computers: readonly AwayComputer[] | undefined, whole: boolean): AwayRead {
  const core = useCore();
  const account = core.account ?? null;
  const visit = useVisit(account);
  const from = visit?.visit.from ?? 0;
  const list = computersPage.use(undefined, { enabled: false });
  const fresh = computers !== undefined && whole && computers.length === 0;
  const on = visit !== null && computers !== undefined && !fresh;

  const running = useMemo(() => (computers ?? []).filter((c) => c.running), [computers]);
  const targets = useMemo(() => {
    const at = new Map(runningTargets(list.data?.rows).map((t) => [t.container.id, t] as const));
    return running.flatMap((c): Target[] => { const t = at.get(c.id); return t ? [t] : []; });
  }, [list.data, running]);

  const canEvents = useCan('resources.events');
  const canLinks = useCan('resources.proxy_aliases');
  const events = eventsQuery.use(from, { enabled: on && canEvents });
  const asksLinks = canLinks && namesLinks(events.data);
  const links = linksQuery.use(undefined, { enabled: on && asksLinks });
  const entries: readonly Answer[] = useEach(entriesQuery, targets, { enabled: on });
  const programs: readonly Answer[] = useEach(programsQuery, targets, { enabled: on });

  // The Bots that did something since: only their logs are read.
  const activity = useBotActivity();
  const active = useMemo(() => {
    const all = targets.flatMap((target) => (activity?.find((a) => a.computer === target.container.id)?.bots ?? [])
      .flatMap((b) => (b.at !== undefined && b.at !== null && b.at > from ? [{ ...b, at: b.at, target }] : [])));
    return all.sort((a, b) => b.at - a.at);
  }, [activity, targets, from]);
  const read = on ? active.slice(0, LOGS) : [];
  const logs: readonly Answer[] = useEach(logQuery, read.map((b): LogOf => ({ target: b.target, id: b.id, realm: b.realm })));

  let look = 0;
  let cut = cutIn(events.data) || active.length > LOGS;
  const parts = running.map((c): { name: string; parts: readonly Part[] } => {
    const i = targets.findIndex((t) => t.container.id === c.id);
    // It runs and has no address to ask: not known, never "nothing happened".
    if (i < 0) return { name: c.name, parts: ['failed'] };
    const bots = activity?.find((a) => a.computer === c.id);
    cut ||= cutIn(entries[i]?.data) || bots?.more === true;
    return {
      name: c.name,
      parts: [
        partOf(entries[i], (raw) => scheduleRows(raw, c.name, from)),
        partOf(programs[i], (raw) => {
          const p = programRows(raw, c.name, from, visit?.now ?? 0);
          look += p?.look ?? 0;
          return p?.rows ?? null;
        }),
        bots === undefined || bots.state === 'loading' ? 'loading' : bots.state === 'failed' ? 'failed' : [],
        ...read.flatMap((b, n) => (b.target.container.id === c.id ? [partOf(logs[n], (raw) => botRows(raw, { id: b.key, name: b.name, computer: c.name }, from))] : [])),
      ],
    };
  });

  // A computer that hangs is named like one that failed, or the list would show its grey lines for as long as it is silent.
  const over = usePatience(on ? running.flatMap((c, i) => (parts[i]?.parts.includes('loading') ? [c.id] : [])) : []);
  const heard = parts.map((p, i) => (over(running[i]?.id ?? '') ? { ...p, parts: p.parts.map((x) => (x === 'loading' ? 'failed' : x)) } : p));

  const names = {
    computers: new Map((computers ?? []).map((c) => [c.id, c.name] as const)),
    links: new Map((links.data ?? []).map((l) => [l.id, l.name] as const)),
  };
  // A token that may not read events has no such lines: nothing failed, and nothing is said of them.
  const ofAccount: Part = !canEvents ? 'denied' : asksLinks && links.data === undefined && !links.isError ? 'loading' : partOf(events, (raw) => eventRows(raw, names, from));

  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    const id = setTimeout(() => setLate(true), PATIENCE);
    return () => clearTimeout(id);
  }, [on]);

  const away = awayOf({
    last: visit?.visit.last ?? null,
    from,
    fresh,
    account: visit === null || computers === undefined ? 'loading' : ofAccount,
    computers: heard,
    waiting: new Set((activity ?? []).flatMap((a) => a.bots.filter((b) => b.waits).map((b) => `said:${b.key}`))),
    hold: !late,
    cut,
  });

  // Shown whole: the next visit begins here. Not while the page is hidden, where nobody saw it.
  const settled = on && !away.reading && away.missing.length === 0 && !away.noAccount;
  const asked = [...(canEvents ? [events] : []), ...entries, ...programs, ...logs].map((q) => q.dataUpdatedAt);
  const upTo = settled ? Math.min(visit?.now ?? 0, ...asked) - MARGIN : 0;
  const shown = visit?.shown;
  const visible = useVisible();
  useEffect(() => { if (upTo > 0 && visible) shown?.(upTo); }, [upTo, visible, shown]);

  const again = () => {
    for (const q of [events, links, ...entries, ...programs, ...logs]) if (q.isError) void q.refetch();
    // A read that hangs is given up first: asking again would only join it.
    const anew = (q: Answer | undefined, queryKey: readonly unknown[]) => { if (q?.isPending) void queryClient.cancelQueries({ queryKey, exact: true }).then(() => q.refetch()); };
    targets.forEach((x, i) => { if (over(x.container.id)) { anew(entries[i], entriesQuery.key(x)); anew(programs[i], programsQuery.key(x)); } });
    read.forEach((b, i) => { if (over(b.target.container.id)) anew(logs[i], logQuery.key({ target: b.target, id: b.id, realm: b.realm })); });
    for (const a of activity ?? []) if (a.state === 'failed') a.again();
  };
  return { now: visit?.now ?? 0, away, look, again };
}
