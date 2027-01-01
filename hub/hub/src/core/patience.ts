// How long an answer is waited for before a page says that it did not come. Each one has its own wait, counted from the moment it is
// asked for and only while the page is seen: nothing is asked behind another window. An answer that comes later still counts.
import { useEffect, useRef, useState } from 'react';
import { useVisible } from './chat-attention.web';

export const PATIENCE = 10_000;

/** Waits that end so close to each other end together: with a hundred computers one drawing, not a hundred. */
const TOGETHER_MS = 250;

/** `waiting`: what has not answered yet, by name. Says of each whether its wait is over. `tells`: whether the end of these waits changes
 *  anything on the screen, for a caller that hears of answers without drawing; nothing is drawn where it does not. */
export function usePatience(waiting: readonly string[], tells: (ended: readonly string[]) => boolean = () => true): (id: string) => boolean {
  const visible = useVisible();
  const since = useRef<ReadonlyMap<string, number>>(new Map());
  const [, look] = useState(0);
  const ids = JSON.stringify([...new Set(waiting)].sort());
  useEffect(() => {
    const now = Date.now(), next = new Map<string, number>();
    for (const id of JSON.parse(ids) as string[]) {
      const at = since.current.get(id);
      if (at !== undefined && (visible || now - at >= PATIENCE)) next.set(id, at);
      else if (visible) next.set(id, now);
    }
    since.current = next;
  }, [ids, visible]);
  // Each draw looks for the next waits that end, and the draw at that end finds those after them. `seen`: the waits that ended up to
  // there are in this drawing, or told. One that ended while a timer was late, or while the page was kept behind another one, is still told.
  const seen = { at: 0 };
  useEffect(() => {
    if (!visible) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const next = (after: number) => {
      seen.at = after;
      const open = [...since.current].map(([id, at]) => ({ id, end: at + PATIENCE })).filter((w) => w.end > after);
      if (open.length === 0) return;
      const first = Math.min(...open.map((w) => w.end));
      const ended = open.filter((w) => w.end <= first + TOGETHER_MS), last = Math.max(...ended.map((w) => w.end));
      timer = setTimeout(() => { if (tells(ended.map((w) => w.id))) look((n) => n + 1); else next(last); }, Math.max(0, last - Date.now()) + 10);
    };
    next(seen.at || Date.now());
    return () => clearTimeout(timer);
  });
  return (id) => {
    const at = since.current.get(id), now = Date.now();
    // From the first look on: what ends between this drawing and its effects is not in it.
    seen.at ||= now;
    return at !== undefined && now - at >= PATIENCE;
  };
}
