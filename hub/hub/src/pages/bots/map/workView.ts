// How a Bot's tasks are shown: the map first, the list for who chose it. The address says it before anything else, so a link
// opens what it was copied from. Without a word there: the list on a phone, for the finished ones, for a search, and with fewer than two tasks (one box
// alone is no map); else what the person chose last, and the map for who chose nothing.
import { accountPref, type AccountPref } from '@core';
import { useSearchParam } from '@kit';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { WVIEW } from './MapSwitch';

export type WorkView = 'list' | 'map';
/** Below this many open tasks the list opens. */
export const MAP_FROM = 2;

/** Loads the map's code; also called ahead, so that the map stands as soon as the tasks are read. */
export const loadMap = () => import('./MapView');

/** What was stored; anything else is the map, which everybody begins with. */
export const parseWorkView = (raw: unknown): WorkView => (raw === 'list' ? 'list' : 'map');

/** `asked`: the address. `kept`: undefined while it is read. `tasks`: the open ones, undefined while nobody can say. `was`: what this Bot's tab
 *  shows already; it stays while tasks come and go, until none is left, and always under an `open` task: one that ends while it is read is
 *  looked for among the finished ones, which writes `finished` by itself. */
export function workViewOf(o: { asked: string | undefined; narrow: boolean; open: boolean; finished: boolean; searched: boolean; kept: WorkView | undefined; tasks: number | undefined; was: WorkView | undefined }): WorkView | undefined {
  if (o.asked === 'map' || o.asked === 'list') return o.asked;
  if (o.narrow) return 'list';
  if (o.was && (o.open || o.tasks !== 0)) return o.was;
  if (o.finished || o.searched || o.kept === 'list' || o.tasks === 0) return 'list';
  if (o.kept === undefined || o.tasks === undefined) return undefined;
  return o.tasks >= MAP_FROM ? 'map' : 'list';
}

let made: AccountPref<WorkView> | undefined;
/** null where the store refuses the key: a browser that still holds an older auth/shared.js, whose list does not name it, beside this Hub.
 *  Then nothing is remembered; a taste never keeps the tasks from opening. */
const pref = (): AccountPref<WorkView> | null => {
  try { return (made ??= accountPref('hub_bots_view_v1', parseWorkView, { keepAtSignOut: true })); } catch (e) {
    if ((e as { code?: unknown } | null)?.code !== 'STORE_UNREGISTERED') throw e;
    return null;
  }
};
const never = () => () => {};
const nothing = () => undefined;
/** What the person chose; undefined while it is read. Asked for before its status: the asking begins the reading. */
const keptNow = (): WorkView | undefined => {
  const p = pref();
  if (!p) return parseWorkView(null);
  const kept = p.get();
  return p.status() === 'loading' ? undefined : kept;
};

/** `on`: the tab is shown, on a web page; on another tab the choice is not read, or its answer would draw the whole Bot's page once more. `read`: the list of tasks was read; before that `tasks` is what the Bot says of itself. */
export function useWorkView({ on, narrow, bot, finished, searched = false, open = false, tasks, read }: { on: boolean; narrow: boolean; bot: string; finished: boolean; searched?: boolean; open?: boolean; tasks: number | undefined; read: boolean }): {
  view: WorkView | undefined; show: (view: WorkView, o?: { once?: boolean }) => void;
} {
  const [asked, setAsked] = useSearchParam(WVIEW);
  const kept = useSyncExternalStore((on && pref()?.subscribe) || never, on ? keptNow : nothing, nothing);
  const [held, setHeld] = useState<{ bot: string; view: WorkView } | null>(null);
  const was = held?.bot === bot ? held.view : undefined;
  const view = on ? workViewOf({ asked, narrow, open, finished, searched, kept, tasks, was }) : undefined;
  // Held from the first read on, and let go with the tab: coming back looks again.
  if (!on && held) setHeld(null);
  else if (on && read && view && !narrow && !asked && view !== was) setHeld({ bot, view });
  const ahead = on && !narrow && view !== 'list';
  useEffect(() => { if (ahead) void loadMap().catch(() => undefined); }, [ahead]);
  const show = useCallback((next: WorkView, o?: { once?: boolean }) => {
    setAsked(next, { replace: true });
    setHeld({ bot, view: next });
    if (!o?.once) pref()?.set(next);
  }, [setAsked, bot]);
  return { view, show };
}
