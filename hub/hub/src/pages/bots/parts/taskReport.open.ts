// Which task reports the person has opened, and how a log keeps their place while one opens. An opened report stays open while
// new messages come, when the list is read again, when task updates are hidden and shown, and on the way back from its task:
// so it is kept beside the page, not in the card. It is this page life's memory, never stored, and holds no text.
import { createContext, useCallback, useEffect, useSyncExternalStore } from 'react';

const opened = new Set<string>();
/** The long reports on screen, for the terminal's one key: the newest of them has it. */
const long = new Map<string, number>();
const listeners = new Set<() => void>();
const tell = () => { for (const l of [...listeners]) l(); };
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

/** Whether the report `id` is open, and the way to open or fold it. */
export function useReportOpen(id: string): [boolean, (open: boolean) => void] {
  const is = () => opened.has(id);
  const open = useSyncExternalStore(subscribe, is, is);
  const set = useCallback((next: boolean) => {
    if (next === opened.has(id)) return;
    if (next) opened.add(id);
    else opened.delete(id);
    tell();
  }, [id]);
  return [open, set];
}

/** Whether `id` is the newest of the long reports on screen (`at`: its place in the log). */
export function useNewestReport(id: string, at: number, isLong: boolean): boolean {
  useEffect(() => {
    if (!isLong) return undefined;
    long.set(id, at);
    tell();
    return () => {
      long.delete(id);
      tell();
    };
  }, [id, at, isLong]);
  const newest = () => isLong && long.has(id) && ![...long.values()].some((other) => other > at);
  return useSyncExternalStore(subscribe, newest, newest);
}

/** Runs a change of a report's height with the reader's place kept. `foot`: on folding, the row of buttons that was pressed. */
export type KeepPlace = (change: () => void, foot?: HTMLElement | null) => void;
/** The log's own way to do that (ActivityTab.tsx ActivityLog); outside a log that follows its end nothing has to be kept. */
export const ReportPlace = createContext<KeepPlace>((change) => change());
