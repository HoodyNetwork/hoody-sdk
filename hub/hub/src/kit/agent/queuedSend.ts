// queuedSend.ts: the ONE message a chat's composer holds for the next turn (the AI page's chat and the Ask dock share the rule).
// A message with an image cannot join a running turn (a follow-up carries text only), so Send while a turn runs or an approval
// waits marks the draft as queued instead of refusing it. Nothing is copied: the queued message IS the draft and its chips, still
// editable and removable, and it goes out once, through the composer's own send, when the turn is over.
// The mark is bound to the chat it was made for (the host's own key: the attempts' target on the AI page, the engine and its
// conversation in the dock) and lives in memory only:
//   'on'    queued, waiting for the turn to end;
//   'left'  the person left the chat first: nothing was sent (its files went with the composer; its text is still the draft);
//   'gone'  the composer went away while the chat stayed (the chat could not be shown for a moment): nothing was sent either;
//   'stopped' the person pressed Stop while it waited: it stays in the box, and goes only on their own "Send now";
//   {no}    the turn ended and Send could not take it: nothing was sent, the draft and its chips stay, `no` says why.
// A mark other than 'on' is only a note the person closes. Nothing here sends: the composer does, once, after clearing the mark.
import { useCallback, useSyncExternalStore } from 'react';

export type QueuedSend = 'on' | 'left' | 'gone' | 'stopped' | { readonly no: string; /** Held back before the turn ended: `no` says it all. */ readonly early?: true };

const byTarget = new Map<string, QueuedSend>();
const subs = new Set<() => void>();

/** Read the queued send for a conversation. */
export function queuedOf(target: string): QueuedSend | null { return byTarget.get(target) ?? null; }

/** Update the queued send for a conversation. */
export function setQueued(target: string, q: QueuedSend | null): void {
  if ((byTarget.get(target) ?? null) === q) return;
  if (q === null) byTarget.delete(target); else byTarget.set(target, q);
  for (const fn of [...subs]) fn();
}

/** How long Stop waits for the agent to give the waiting messages back. A slow answer never holds Stop longer. */
const GIVE_BACK_MS = 1500;
/** Stop means everything stops: what waits for the end of the reply does not start by itself once it is stopped. Called at the press,
 *  before the Stop goes out. The message this box holds waits for the person; one the agent already has is asked back (`asks`, one call
 *  each, answering its text, '' when the agent keeps it) and returns to the box by `put`. Then `stop` runs, once. */
export function stopHolding(target: string, asks: readonly (() => Promise<string>)[], put: (text: string) => void, stop: () => void): void {
  if (queuedOf(target) === 'on') setQueued(target, 'stopped');
  if (!asks.length) { stop(); return; }
  const back = Promise.all(asks.map((ask) => ask().catch(() => ''))).then((texts) => {
    const text = texts.filter((x) => x.trim() !== '').join('\n\n');
    if (text) { put(text); setQueued(target, 'stopped'); }
  });
  let late: ReturnType<typeof setTimeout> | undefined;
  void Promise.race([back, new Promise<void>((go) => { late = setTimeout(go, GIVE_BACK_MS); })]).finally(() => { clearTimeout(late); stop(); });
}

const subscribe = (fn: () => void): (() => void) => { subs.add(fn); return () => { subs.delete(fn); }; };

/** Track the queued send and its available actions. */
export function useQueuedSend(target: string): QueuedSend | null {
  const read = useCallback(() => queuedOf(target), [target]);
  return useSyncExternalStore(subscribe, read, read);
}

/** A draft that is a command ("/clear", "/trim 3") is never sent by itself: a command is the person's press, with its own confirm. */
export function queuedIsCommand(plain: string): boolean { return plain.trimStart().startsWith('/'); }

/** Tests only. */
export function resetQueuedForTests(): void { byTarget.clear(); }
