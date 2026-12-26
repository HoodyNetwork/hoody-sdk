// The top bar follows a computer that is stopped or started from somewhere else. The shell's list of computers is not read
// again while a computer runs, but the pages keep calling the computer, and each answer says how it stands (core
// computer-word.ts). When that word and the list disagree, the list is read again: what the API says then is shown, never the
// word itself. So one failed call never makes a computer "Stopped", and nothing is asked while they agree.
// - The list is read WORD_WAIT_MS after the word, and only if they still disagree then: many answers at once are one read.
// - A page that has the list read by itself (after its own Stop or Start, the AI page) leads: once the list answered to
//   somebody else since the two disagree, the watch reads only when the list has not answered for PAGE_READS_MS.
// - For one computer the list is read at most once in AGAIN_MS[0], and more and more rarely (the next steps, the last of them
//   for ever after) while the list keeps saying the same and the computer something else. A word that comes sooner waits for
//   its turn. The steps start over once the list says something else, or after the longest of them without a read.
// - Nothing is asked in a hidden tab, nor while a dialog, drawer or menu is open: a page may give way to "is stopped", and
//   what the person fills in would go with it. The next answer after that counts.
// - A computer that is starting is startingWatch.ts's; one that expired, failed or is gone is not changed by a word.
import { useEffect, useRef } from 'react';
import { computerStanding, type ComputerStanding } from '@core';
import { onComputerWord, useVisible, type ComputerWord } from '@core/shell';
import { useLayerOpen } from './personBusy';

/** How long a word waits before the list is read for it. */
export const WORD_WAIT_MS = 1_000;
/** The shortest time between two reads for one computer, step by step while the two keep disagreeing. */
export const AGAIN_MS: readonly number[] = Object.freeze([10_000, 30_000, 60_000, 300_000]);
/** How long the watch leaves the list to a page that reads it by itself (the AI page: every 30 s at the latest). */
export const PAGE_READS_MS = 60_000;

interface Row { readonly id: string; readonly status?: unknown; readonly server_expired?: unknown }

export interface StandingWatchInput {
  /** What the rows belong to (account, realm, generation): another one starts over. */
  scope: string;
  /** The computers listed, undefined until the list answered. */
  rows: readonly Row[] | undefined;
  /** When the list last answered (ms since the epoch, 0: never). */
  answeredAt: number;
  /** Reads the list again. */
  read: () => Promise<unknown>;
}

/** Whether the word shows that the list is the older of the two. */
export function disagrees(standing: ComputerStanding, word: ComputerWord): boolean {
  if (standing === 'running') return word !== 'answered';
  if (standing === 'stopped' || standing === 'paused') return word === 'answered' || word === 'starting' || word === 'settingUp';
  return false;
}

/** Has the shell's list read again when a computer's own answers say that it is out of date. */
export function useStandingWatch(o: StandingWatchInput): void {
  const visible = useVisible();
  const layerOpen = useLayerOpen();
  const latest = useRef({ ...o, visible, layerOpen });
  latest.current = { ...o, visible, layerOpen };
  const { scope } = o;
  useEffect(() => {
    // The newest word of each computer that disagreed, until the list is read for it.
    const waiting = new Map<string, { word: ComputerWord; at: number; timer: ReturnType<typeof setTimeout> }>();
    const asked = new Map<string, { times: number; at: number; standing: ComputerStanding }>();
    // Since when the computer and the list disagree, and when they last did. One call that gets through in between ends nothing.
    const since = new Map<string, { at: number; last: number; standing: ComputerStanding }>();
    // The watch's own read: when it ended, Infinity while it is out.
    let ownEnd = 0;
    const standingOf = (id: string): ComputerStanding | null => {
      const row = latest.current.rows?.find((c) => c.id === id);
      return row === undefined ? null : computerStanding(row);
    };
    /** The earliest time of the next read for this computer. */
    const due = (id: string): number => {
      const was = asked.get(id), { answeredAt } = latest.current;
      const step = was ? was.at + (AGAIN_MS[Math.min(was.times, AGAIN_MS.length) - 1] ?? 0) : 0;
      const byAPage = answeredAt > Math.max(since.get(id)?.at ?? Infinity, ownEnd);
      return byAPage ? Math.max(step, answeredAt + PAGE_READS_MS) : step;
    };
    const check = (id: string): void => {
      const w = waiting.get(id);
      if (!w) return;
      const left = due(id) - Date.now();
      if (left > 0) { w.timer = setTimeout(() => check(id), left); return; }
      waiting.delete(id);
      const { answeredAt, visible: shown, layerOpen: open, read } = latest.current;
      const standing = standingOf(id);
      if (w.at < answeredAt || standing === null || !disagrees(standing, w.word) || !shown || open()) return;
      asked.set(id, { times: (asked.get(id)?.times ?? 0) + 1, at: Date.now(), standing });
      ownEnd = Infinity;
      // (Its error stands beside the list.)
      const ended = (): void => { ownEnd = Date.now(); };
      read().then(ended, ended);
    };
    const off = onComputerWord((id, word) => {
      const now = Date.now(), standing = standingOf(id), w = waiting.get(id), was = asked.get(id);
      if (was && (was.standing !== standing || now - was.at > (AGAIN_MS.at(-1) ?? 0))) {
        // The shortest pause still holds, so a computer that goes back and forth is not read at every turn.
        if (now - was.at > (AGAIN_MS[0] ?? 0)) asked.delete(id); else was.times = 1;
      }
      if (standing === null || !disagrees(standing, word)) {
        if (w) { clearTimeout(w.timer); waiting.delete(id); }
        return;
      }
      const from = since.get(id);
      if (from?.standing === standing && now - from.last < PAGE_READS_MS) from.last = now; else since.set(id, { at: now, last: now, standing });
      if (w) { w.word = word; w.at = now; return; }
      waiting.set(id, { word, at: now, timer: setTimeout(() => check(id), Math.max(WORD_WAIT_MS, due(id) - now)) });
    });
    return () => { off(); for (const w of waiting.values()) clearTimeout(w.timer); };
  }, [scope]);
}
