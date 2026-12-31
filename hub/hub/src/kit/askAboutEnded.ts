// askAboutEnded: a thing told to the AI panel (askAbout) that is no more: deleted, or no longer shared with the Hub. A message that still
// waits with it (queued, signing in, a Retry) is held back, so nothing points the agent at what was taken away meanwhile. Kept in memory
// only. Time is a count of these endings, never a clock: what is told anew after one counts again.
// The last tab that showed it may only load again (aboutAway): until that is known a message neither leaves with it nor is given back.
import { useSyncExternalStore } from 'react';
import { aboutIds } from './askAbout.pure';

/** How long a tab may stay away before what it showed counts as taken back: three times the slowest of ten measured loads of a note. */
export const ABOUT_WAIT_MS = 21_000;

let count = 0;
const ended = new Map<string, number>();
const away = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const tell = (): void => { for (const l of [...listeners]) l(); };
const settled = (id: string): boolean => { clearTimeout(away.get(id)); return away.delete(id); };

/** The moment a message or a queue takes a thing along. */
export const aboutTime = (): number => count;

/** The thing with this id (AskAbout.id) is no more. */
export function aboutEnded(id: string): void {
  settled(id);
  ended.set(id, ++count);
  tell();
}

/** No tab shows it any more, and why is not known: it has ended when none does after ABOUT_WAIT_MS. Said again, the wait goes on. */
export function aboutAway(id: string): void {
  if (away.has(id)) return;
  away.set(id, setTimeout(() => aboutEnded(id), ABOUT_WAIT_MS));
  count += 1;
  tell();
}

/** A tab shows it again. */
export function aboutBack(id: string): void {
  if (!settled(id)) return;
  count += 1;
  tell();
}

/** Whether everything this message names still counts, taken along at `taken` (aboutTime). */
export const aboutHolds = (sent: string, taken: number): boolean => aboutIds(sent).every((id) => aboutHoldsId(id, taken));
export const aboutHoldsId = (id: string, taken: number): boolean => (ended.get(id) ?? 0) <= taken;

/** Whether it is still open if something this message names was taken back: it does not leave until then. */
export const aboutWaits = (sent: string, taken: number): boolean => aboutHolds(sent, taken) && aboutIds(sent).some((id) => away.has(id));

/** Answers once nothing this message names is waited for. */
export function aboutSettled(sent: string, taken: number): Promise<void> {
  return new Promise((resolve) => {
    const look = (): void => {
      if (aboutWaits(sent, taken)) return;
      listeners.delete(look);
      resolve();
    };
    listeners.add(look);
    look();
  });
}

/** Draws again when a thing ends, or a wait begins or is over. */
export function useAboutTime(): number { return useSyncExternalStore(subscribe, aboutTime, aboutTime); }
