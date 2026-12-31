// stopMarks.ts: the Stops a person confirmed, one per Bot, each for the turn it names. While a mark stands and the Bot's view
// still shows that turn running, the page says "Stopping…" and the turn's approval takes no answer. The marks live here and not
// in the pane, so a page that is left and opened again during a Stop still knows of it. No mark stands for longer than
// STOPPING_MS from its last news (the confirm, or the Bot's answer that it took the Stop): a turn that runs on all the same can
// be answered and stopped again.
import { fixtureModeActive, keepsChanges, onBump } from '@core';
import { useSyncExternalStore } from 'react';
import { sampleStops } from './ready/sampleSeam';

/** `taken`: the Bot answered that it took the Stop; false while the answer is out. */
interface StopMark { readonly turn: string; readonly taken: boolean }

/** How long "Stopping…" stands after the last news of a Stop while the Bot's view still shows the turn running. */
const STOPPING_MS = 90_000;

const marks = new Map<string, StopMark>();
const told = new Set<() => void>();
const tell = (): void => { for (const f of [...told]) f(); };
const subscribe = (f: () => void): (() => void) => { told.add(f); return () => { told.delete(f); }; };

/** Removes this very mark; one that took its place meanwhile stays. */
function drop(botKey: string, mark: StopMark): void {
  if (marks.get(botKey) !== mark) return;
  marks.delete(botKey);
  tell();
}
function put(botKey: string, mark: StopMark): StopMark {
  marks.set(botKey, mark);
  setTimeout(() => drop(botKey, mark), STOPPING_MS);
  tell();
  return mark;
}

// Core's own rule: another account or a sign-out drops what was under way, whether or not the page is open.
onBump((reason) => {
  if (keepsChanges(reason) || marks.size === 0) return;
  marks.clear();
  tell();
});

/** The turn a confirmed Stop of this Bot is for, while its mark stands. */
export function useStoppedTurn(botKey: string): string | undefined {
  const turn = (): string | undefined => marks.get(botKey)?.turn;
  return useSyncExternalStore(subscribe, turn, turn);
}

/** Marks the turn at the confirm. The returned function takes the Stop's end: `true` when the Bot took it (its time starts
 *  again, also after a second Stop of the same turn), `false` when it failed, is not known, or did not match. A mark the Bot
 *  took already stays, whatever a second Stop of that turn answers. */
export function markStop(botKey: string, turn: string): (took: boolean) => void {
  const before = marks.get(botKey);
  const mine = put(botKey, { turn, taken: before?.turn === turn && before.taken });
  return (took) => {
    const now = marks.get(botKey);
    if (took) {
      if (__HUB_FIXTURES__ && fixtureModeActive()) sampleStops(botKey);
      if (!now || now.turn === turn) put(botKey, { turn, taken: true });
    } else if (!mine.taken) drop(botKey, mine);
  };
}
