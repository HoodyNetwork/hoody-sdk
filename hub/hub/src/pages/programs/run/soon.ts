// What the list does not say yet: a program just added that the computer has not listed, or one that is starting or stopping.
// The list is read again every moment until it does, for a minute at most; a missing answer never looks like "nothing
// happened", and a new program is never called gone.
import { useEffect, useRef, useState } from 'react';

const EVERY_MS = 1500;
const TIMES = 40;
/** From here on a new program is "not listed yet", with a button to look again. */
export const LATE_MS = 20_000;

const added = new Map<string, number>();
const idOf = (part: string, key: string): string => `${part}|${key}`;

/** The computer said yes to a new program: `part` the computer it is on, `key` its row. */
export function noteAdded(part: string, key: string): void {
  if (key) added.set(idOf(part, key), Date.now());
}

/** The opened program is one that was just added and is not in the list yet: 'adding', then 'late'. */
export function useAwaited(part: string, key: string | undefined, listed: boolean): 'adding' | 'late' | null {
  const id = key === undefined ? '' : idOf(part, key);
  const since = listed ? undefined : added.get(id);
  const [, tick] = useState(0);
  useEffect(() => {
    if (listed) added.delete(id);
  }, [listed, id]);
  useEffect(() => {
    if (since === undefined) return;
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, since + LATE_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [since]);
  return since === undefined ? null : Date.now() - since < LATE_MS ? 'adding' : 'late';
}

/** Reads again and again while `on`. */
export function useSoon(on: boolean, read: () => void): void {
  const now = useRef(read);
  now.current = read;
  useEffect(() => {
    if (!on) return;
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      if (n >= TIMES) clearInterval(timer);
      now.current();
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [on]);
}
