// A line of the notice row (notices.tsx) that comes once the page stands: it shows as a note, the kit's toast over the page, and moves
// nothing. A line known at the row's first drawing takes its place there.
// - takesRow / openingOver: which of the two. A line that came late takes its row the next time the page is loaded, when it is known
//   from the start.
// - useLateNotes: shows the notes of one source one after the other, each once a visit. It waits while the tab is hidden; a note whose
//   line is gone (closed in another tab, answered, over) goes with it. A note that only tells leaves after NOTE_MS; one with a button
//   stays until it is pressed or closed (the toast's `stays`).
// - The time stops while the pointer is over the toasts or focus is in them (the kit's), and while the tab is hidden (WCAG 2.2.1).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { closeToast } from '@kit/states/Toast';
import { toastQueue, whenToastCloses } from '@kit/states/Toast.store';

/** How long a note that only tells stays while nobody holds it. */
export const NOTE_MS = 8000;

// ---- which lines take their row ----
let opened = false;
const inRow = new Set<string>();
/** The notes said in this visit, by their key. */
const said = new Set<string>();

/** Whether this line has its place in the row: it was there at the row's first drawing (or took the place of one that was). */
export function takesRow(key: string): boolean {
  if (!opened) inRow.add(key);
  return inRow.has(key);
}
/** The line takes the place of one that stands in the row (a new wording of it). */
export function keepRow(key: string): void {
  inRow.add(key);
}
/** The lines whose keys start so are answered, but for `but`: should one of them come up again, it is a new line, said again. */
export function forgetLines(start: string, but: string): void {
  for (const keys of [inRow, said]) for (const k of [...keys]) if (k.startsWith(start) && k !== but) keys.delete(k);
}
/** The row's first drawing stands: a line that comes after it is late. */
export function openingOver(): void {
  opened = true;
}
/** Tests: a page just loaded. */
export function resetLateNotesForTests(): void {
  opened = false;
  inRow.clear();
  said.clear();
}

// ---- the tab and the time ----
const watchTab = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};
/** The tab is in sight (not hidden behind another tab or minimised). */
const tabInSight = () => document.visibilityState !== 'hidden';
export const useTabInSight = (): boolean => useSyncExternalStore(watchTab, tabInSight, () => true);

/** The kit holds the toasts' time itself: focus or a mouse is on them, or a phone's tray leaves them no room. It starts the
 *  time again when that ends. A finger leaves :hover behind and holds nothing. */
const held = () => {
  const region = document.querySelector('[data-hub-toasts]');
  if (!region) return false;
  const mouse = window.matchMedia?.('(hover: hover)').matches === true && region.matches(':hover');
  return mouse || region.contains(document.activeElement) || region.getAttribute('data-tray') === 'queued';
};

/** Behind another tab nobody reads a toast: while this one is up its time goes on when the tab is back. */
export function useTimeInSight(up: boolean): void {
  const inSight = useTabInSight();
  useEffect(() => {
    if (!up || inSight) return undefined;
    toastQueue().pauseAll();
    return () => {
      if (!held()) toastQueue().resumeAll();
    };
  }, [up, inSight]);
}

// ---- the notes ----
export interface LateNote {
  /** What it says, once a visit. */
  key: string;
  /** Shows the toast; returns its key. */
  show: () => string;
}

/** Shows these one after the other, each once; draws nothing. */
export function useLateNotes(notes: readonly LateNote[]): void {
  const inSight = useTabInSight();
  const [up, setUp] = useState<{ key: string; toast: string } | null>(null);
  const note = notes.find((n) => n.key === up?.key) ?? notes.find((n) => !said.has(n.key));
  const latest = useRef(note);
  latest.current = note;
  const key = note?.key;

  useEffect(() => {
    const now = latest.current;
    if (!now || up || !inSight || said.has(now.key)) return;
    said.add(now.key);
    const toast = now.show();
    setUp({ key: now.key, toast });
    whenToastCloses(toast, () => setUp((was) => (was?.toast === toast ? null : was)));
  }, [key, up, inSight]);

  // Its line is gone, or the row itself: the note goes too. Should the line come back in this visit, it is said again.
  const gone = up !== null && up.key !== key;
  useEffect(() => {
    if (!up || !gone) return;
    said.delete(up.key);
    closeToast(up.toast);
  }, [up, gone]);
  const last = useRef(up);
  last.current = up;
  useEffect(() => () => {
    if (!last.current) return;
    said.delete(last.current.key);
    closeToast(last.current.toast);
  }, []);

  useTimeInSight(up !== null);
}
