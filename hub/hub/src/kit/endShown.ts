// Whether the end of a conversation is on the screen. A conversation that is drawn answers for itself (its words are here, and the reader
// is at their end); whoever keeps what is new (shell/news.ts, pages/bots/data.ts) asks, and takes nothing for read before that.
import { useEffect, useRef } from 'react';

/** `turn`: the turn that has to be among what is shown, where the one who asks knows it. */
type Shown = (turn?: string) => boolean;
const drawn = new Map<string, Set<Shown>>();

/** An agent's chat (its computer by its handle, as its address has it) and a Bot's, by the names both sides know. */
export const chatEnd = (c: { computer: string; realm: string; sid: string }): string => `chat|${c.computer}|${c.realm}/${c.sid}`;
export const botEnd = (key: string): string => `bot|${key}`;

/** What is drawn holds this turn: the last one this tab saw end, or the last one of the saved record (it ran on another device). With
 *  none of its own to compare, the record as it was read is all there is. */
export const holdsTurn = (snap: { endedTurnId?: string; savedTurnId?: string }, turn: string | undefined): boolean =>
  !turn || !snap.endedTurnId || snap.endedTurnId === turn || snap.savedTurnId === turn;

/** True while a drawer, another window or a panel in its place keeps this part of the page from the person. */
export const isCovered = (el: Element): boolean => el.closest('[inert], [aria-hidden="true"], [hidden]') !== null || el.checkVisibility?.() === false;

/** A drawn conversation answers under this name (null: it has none now). */
export function useEndHeld(name: string | null, shown: Shown): void {
  const now = useRef(shown);
  useEffect(() => { now.current = shown; });
  useEffect(() => {
    if (name === null) return undefined;
    const ask: Shown = (turn) => now.current(turn);
    const all = drawn.get(name) ?? new Set<Shown>();
    drawn.set(name, all.add(ask));
    return () => { all.delete(ask); if (!all.size && drawn.get(name) === all) drawn.delete(name); };
  }, [name]);
}

export const endShown = (name: string, turn?: string): boolean => [...(drawn.get(name) ?? [])].some((ask) => ask(turn));

/** So long the end has to be on the screen before it counts as seen: going past it on the way to another one does not. */
export const LOOK_MS = 1000;
const STEP_MS = LOOK_MS / 4;

/** Calls `seen` once the end of this conversation has been on the screen for LOOK_MS; again when `what` changes. */
export function useEndLook(name: string | null, what: string, seen: () => void, turn?: string): void {
  const now = useRef(seen);
  useEffect(() => { now.current = seen; });
  useEffect(() => {
    if (name === null) return undefined;
    // How many looks in a row found it there, the first of them at the start: LOOK_MS lies between the first and the last.
    let looks = Number(endShown(name, turn));
    // No clock and no read: where the end stands on the screen is looked at, and it ends with the first long look.
    const timer = setInterval(() => {
      looks = endShown(name, turn) ? looks + 1 : 0;
      if ((looks - 1) * STEP_MS < LOOK_MS) return;
      clearInterval(timer);
      now.current();
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [name, what, turn]);
}
