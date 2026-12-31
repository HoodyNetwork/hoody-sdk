// What a conversation's words go through before they show (kit/agent/code.ts scrubSecrets) is made ready while the browser has nothing
// to do, a few ms at a time: the first conversation opened waited for all of it at once.
import { useEffect } from 'react';
import { readyScrub } from '@kit/agent/code';
import { browserIdle, type IdleScheduler } from './preload';

/** The page that is open has its start to itself first. */
export const WORDS_AFTER_MS = 1500;
/** A step takes less than this on most computers: a shorter rest of a moment is left alone. */
const ROOM_MS = 8;
/** Safari tells of no quiet moments: a step this often there. The shell's own stand-in waits 1.5 s before each, half a minute for all. */
export const STEP_EVERY_MS = 100;

function moments(): IdleScheduler | null {
  if (typeof window === 'undefined' || typeof window.requestIdleCallback === 'function') return browserIdle();
  return {
    request: (run) => window.setTimeout(() => run({ timeRemaining: () => 50 }), STEP_EVERY_MS),
    cancel: (id) => window.clearTimeout(id),
  };
}

export function readyWords(idle: IdleScheduler | null = moments()): () => void {
  if (!idle) return () => undefined;
  let asked: number | null = null;
  const next = () => {
    asked = idle.request((moment) => {
      asked = null;
      if (moment.timeRemaining() <= ROOM_MS || readyScrub()) next();
    });
  };
  const timer = window.setTimeout(next, WORDS_AFTER_MS);
  return () => {
    window.clearTimeout(timer);
    if (asked !== null) idle.cancel(asked);
  };
}

export function useReadyWords(): void {
  useEffect(() => (import.meta.env.MODE === 'test' ? undefined : readyWords()), []);
}
