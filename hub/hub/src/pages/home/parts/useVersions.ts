// The computers a new version waits for, for Needs you: every running one of the shown realm, not only the one in use.
import { restartPressedAt, restartSentAt, restartView, routingNode, subscribeRestart, useCan, useComputersAll, useNewVersions, useVersionsHeard } from '@core';
import { useGoodEnds } from '@kit';
import type { Heard } from '@kit/states/heardWords';
import { useStrings } from '@kit/strings';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { inRealm, toRows } from '../data';
import type { NeedItem, NewVersion } from '../logic';
import strings from '../now/strings.en.json';
import { useLater } from './useLater';

/** A restart that was pressed keeps its line until it is done, also after Later: how far it is, and the way out when it waits, was
 *  refused or did not come back. */
const GOES_ON: ReadonlySet<string> = new Set(['working', 'slow', 'notSent', 'refused', 'ready']);

export interface Versions {
  readonly waits: readonly NewVersion[];
  /** Whether every computer has said its version: read late, so until then nobody knows that nothing waits. */
  readonly heard: Heard;
}

const goesOn = (id: string): boolean => GOES_ON.has(restartView(id).at);

/** Whether the line says how far a restart is, and not that one is needed. */
export const isRestarting = (item: NeedItem): boolean => item.versions?.length === 1 && goesOn(item.versions[0]!.id);

/** What of a line still asks for a restart: a computer that restarts says itself how far it is. Null when none does. */
export function stillAsked(item: NeedItem): NeedItem | null {
  const rest = item.versions?.filter((v) => !goesOn(v.id));
  if (!rest || rest.length === item.versions?.length) return item;
  return rest.length ? of(item, rest) : null;
}

const of = (item: NeedItem, versions: readonly NewVersion[]): NeedItem => ({ ...item, versions, count: versions.length, name: versions.length === 1 ? versions[0]!.name : undefined });

/** `several`: its restarts go through the window for several, which never takes two of one server at once. `next`: a restart that was
 *  pressed here is not sent yet and ends when this page is left, so the way to that window comes after it. */
export type VersionItem = NeedItem & { readonly several?: true; readonly next?: true };

/** A line by its computer: the restart that was pressed belongs to one of them. */
export const lineKey = (item: VersionItem): string => (item.versions?.length === 1 && !item.several ? `${item.key}:${item.versions[0]!.id}` : item.key);

/** The line of several computers, as the lines that are drawn: one computer has its own. A restart that was pressed in such a line stays
 *  there when another computer needs one too, because the line owns what still waits to be sent. The others share one meanwhile, also
 *  when it is only one: pressed on its own, it would go at the same time. */
export function useVersionItems(item: NeedItem | undefined): readonly VersionItem[] {
  const alone = useRef<ReadonlySet<string>>(new Set());
  const all = item?.versions ?? [];
  const going = (): string => all.filter((v) => goesOn(v.id)).map((v) => v.id).join();
  const on = useSyncExternalStore(subscribeRestart, going, going).split(',');
  const own = all.length === 1 ? all : all.filter((v) => on.includes(v.id) && alone.current.has(v.id));
  const rest = all.filter((v) => !own.includes(v));
  const holds = (): boolean => own.some((v) => restartPressedAt(v.id) !== null && restartSentAt(v.id) === null);
  const unsent = useSyncExternalStore(subscribeRestart, holds, holds);
  const key = own.map((v) => v.id).join();
  useEffect(() => { alone.current = new Set(key.split(',')); }, [key]);
  if (!item) return [];
  return [...own.map((v) => of(item, [v])), ...(rest.length ? [{ ...of(item, rest), several: true as const, ...(unsent ? { next: true as const } : {}) }] : [])];
}

/** Read after the first look, and what is known already is not asked for again (core/newVersion.ts). None without the right to restart:
 *  there is nothing such a person could do about it. The same answer as long as it says the same. */
export function useVersions(realm: string): Versions {
  const t = useStrings(strings);
  const may = useCan('computers.actions.restart');
  const on = useLater(true) && may;
  const all = useComputersAll({ enabled: on });
  // A list that is still being read would ask server after server twice.
  const whole = on && all.rows && (!all.more || all.paused) ? all.rows : undefined;
  // While it is read anew, the one before stays: the line of a restart that was pressed must not go, and the press with it.
  const before = useRef(whole);
  if (whole || !on || !all.rows) before.current = whole;
  const wire = before.current;
  const list = useMemo(() => {
    if (!wire) return undefined;
    const raw = new Map<unknown, { server_name?: unknown; server_expired?: unknown }>(wire.map((c) => [c.id, c]));
    return inRealm(toRows(wire), realm).map((r) => ({
      id: r.id, name: r.name, handle: r.handle, project_id: r.projectId, status: String(r.status ?? ''), server_expired: raw.get(r.id)?.server_expired === true,
      target: { project: { id: r.projectId }, container: { id: r.id, server_name: routingNode(raw.get(r.id)) } },
    }));
  }, [wire, realm]);
  const facts = useNewVersions(list, 'ready');
  const offered = useRef(new Map<string, NewVersion['fact']>());
  const settled = useRef(new Set<string>());
  const going = () => (list ?? []).filter((c) => offered.current.has(c.id) && GOES_ON.has(restartView(c.id).at)).map((c) => c.id).join();
  const goes = useSyncExternalStore(subscribeRestart, going, going).split(',');
  // That it is back is said for a moment, then the line goes, also where another version waits there by now: that one comes after it.
  const over = useGoodEnds((list ?? []).map((c) => c.id));
  const waits = (list ?? []).flatMap((c): NewVersion[] => {
    const fact = facts.get(c.id);
    const ready = fact?.programs?.ready === true;
    if (ready) { offered.current.set(c.id, fact); settled.current.delete(c.id); }
    // It is up to date: a later restart for another reason is not this one. Remembered while this one goes on, as the answer itself is
    // forgotten at its end.
    else if (fact?.programs?.ready === false) settled.current.add(c.id);
    // One that was not sent has nothing to try again then.
    const stays = goes.includes(c.id) && !(settled.current.has(c.id) && restartView(c.id).at === 'notSent');
    if (settled.current.has(c.id) && !stays) { offered.current.delete(c.id); settled.current.delete(c.id); }
    const shown = over.has(c.id) ? undefined : ready && !fact.later ? fact : stays ? offered.current.get(c.id) : undefined;
    return shown ? [{ id: c.id, name: c.name, handle: c.handle, target: c.target, fact: shown }] : [];
  });
  const read = useVersionsHeard(list, on);
  // The list was not read to its end (a page failed, the connection is gone, or it takes too long): the rest of it is not known, and the
  // rows that did come are still asked.
  const lost = on && (all.failed || (all.more && all.paused) || read.listLate);
  const heard: Heard = {
    reading: may && (list ? read.reading : !lost),
    unread: [...(lost ? [t('computers')] : []), ...(list ?? []).filter((c) => read.unread.includes(c.id)).map((c) => c.name)],
    // There are more than are ever read, or a version takes too long.
    unsure: on && (all.capped || read.late),
  };
  const now: Versions = { waits, heard };
  const same = useRef<{ key: string; now: Versions }>({ key: '', now });
  const key = JSON.stringify(now);
  if (same.current.key !== key) same.current = { key, now };
  return same.current.now;
}
