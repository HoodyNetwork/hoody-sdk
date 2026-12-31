// Open in full keeps the reading place: the panel notes which turn stands at the top of its thread and how far it is scrolled in, and
// the same chat on the page is put there once its turns are drawn. A reader at the end stays at the end (nothing is noted: the thread
// follows by itself). The note is used once and only for the same chat, within a few seconds.
import { useEffect, type RefObject } from 'react';

const GOOD_FOR = 8000;
let kept: { sid: string; turn: number; in: number; at: number } | null = null;

const turnsOf = (log: HTMLElement): HTMLElement[] => Array.from(log.querySelectorAll<HTMLElement>('[data-turn]'));

/** Called as the panel hands its chat to the page. */
export function keepPlaceOf(sid: string, root: ParentNode | null): void {
  kept = null;
  const log = root?.querySelector<HTMLElement>('[role="log"]');
  if (!log || log.scrollHeight - log.clientHeight - log.scrollTop < 80) return;
  const top = log.getBoundingClientRect().top;
  const turns = turnsOf(log);
  const turn = turns.findIndex((x) => x.getBoundingClientRect().bottom > top + 1);
  const el = turns[turn];
  if (!el) return;
  const box = el.getBoundingClientRect();
  // As a share of the turn's height: the page is wider, so the same turn is shorter there.
  kept = { sid, turn, in: box.height > 0 ? Math.max(0, top - box.top) / box.height : 0, at: Date.now() };
}

/** The page's side: `ref` holds the chat. */
export function useKeptPlace(sid: string, ref: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const k = kept;
    if (!on || !k || k.sid !== sid || Date.now() - k.at > GOOD_FOR) return;
    let frame = 0;
    const look = () => {
      if (Date.now() - k.at > GOOD_FOR) { if (kept === k) kept = null; return; }
      const log = ref.current?.querySelector<HTMLElement>('[role="log"]');
      const el = log ? turnsOf(log)[k.turn] : undefined;
      if (!log || !el) { frame = requestAnimationFrame(look); return; }
      kept = null;
      const box = el.getBoundingClientRect();
      log.scrollTop += box.top - log.getBoundingClientRect().top + k.in * box.height;
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [sid, ref, on]);
}
