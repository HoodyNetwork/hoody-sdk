// What waits for the person at one Bot: the Bot's own approval or question and those of its open tasks, one after the other. Messages
// shows one of them as its card ("1 of 3"), the tab Messages counts them, and the other tabs name the one in turn in one line. Nothing
// here decides anything: a card decides, through the Bot's own gate or the task's own conversation.
import type { GateEntry, GateView } from '@kit';
import type { Delegate, Gate, TaskAsk } from './data';
import { gateViewOf } from './model-adapters';

export type WaitItem = { k: 'own'; key: string } | { k: 'task'; key: string; task: Delegate; ask: TaskAsk };

/** The Bot's own request first (`ownKey`, '' for none), then each task's, in the order the agent lists them. A finished task waits for
 *  nothing, whatever its row still names. */
export function waitItems(ownKey: string, tasks: readonly Delegate[]): WaitItem[] {
  return [
    ...(ownKey ? [{ k: 'own' as const, key: ownKey }] : []),
    ...tasks.flatMap((task) => (task.state === 'closed' ? [] : (task.asks ?? []).map((ask) => ({ k: 'task' as const, key: taskWaitKey(task.sessionId, ask.id), task, ask })))),
  ];
}

/** A task's request as an item's key. */
export const taskWaitKey = (sessionId: string, id: string): string => `task:${sessionId}:${id}`;

/** The one on screen: the last one shown for as long as it waits, so a request that arrives never takes the place of the card a person
 *  is reading; else the request that card had gone on to (`now`: its conversation was ahead of the list); else the first. '' when
 *  nothing waits. */
export function shownWait(items: readonly WaitItem[], was: string, now = ''): string {
  return [was, now].find((key) => items.some((x) => x.key === key)) ?? (items[0]?.key ?? '');
}

/** The requests whose own conversation no longer names them, and when each was left out. */
export type LeftOut = ReadonlyMap<string, number>;

/** The requests still to show: not one that was left out since the list was read (`readAt`). */
export const notLeft = (items: readonly WaitItem[], left: LeftOut, readAt: number): WaitItem[] =>
  items.filter((x) => { const at = left.get(x.key); return at === undefined || readAt > at; });

/** `left` with `key` left out at `now`; null when that was done less than `again` ms ago (a list that still names it is not asked for
 *  in a loop). The others stay left out: two of them gone at once never bring each other back. */
export function leaveOut(left: LeftOut, key: string, now: number, again: number): LeftOut | null {
  const at = left.get(key);
  if (at !== undefined && now - at < again) return null;
  return new Map(left).set(key, now);
}

/** Is a request still waiting, by the key its unsent words are kept under (`<item key>:<generation>`, or a Bot's own request's key)? */
export const stillWaits = (items: readonly WaitItem[], now: string, draft: string): boolean =>
  [...items.map((x) => x.key), ...(now ? [now] : [])].some((key) => draft === key || draft.startsWith(`${key}:`));

/** The key beside `key` in the list, around its ends. */
export function besideWait(items: readonly WaitItem[], key: string, step: 1 | -1): string {
  const at = items.findIndex((x) => x.key === key);
  return items[(at + step + items.length) % items.length]?.key ?? '';
}

/** A task's request as its row names it, for the card while the task's conversation opens and for the line on the other tabs. */
export function askGate(ask: TaskAsk): Gate {
  return { id: ask.id, generation: 0, type: ask.kind === 'question' ? 'question' : 'confirm', summary: ask.summary, tool: null, advanced: null, cut: true };
}

/** The request of a task's conversation that `ask` stands for: the one of its number; else one the task's row does not name yet (the
 *  conversation is read live, the row a moment later: it has gone on to its next request). The card shows and answers what the
 *  conversation says, never what the row said. */
export function gateFor(gates: readonly GateEntry[], ask: TaskAsk, task: Pick<Delegate, 'asks'>): GateEntry | undefined {
  return gates.find((g) => g.ref.id === ask.id) ?? gates.find((g) => !(task.asks ?? []).some((a) => a.id === g.ref.id));
}

/** What a request asks for, in one line: the command or path of an approval (a row's one line names the tool before it: "bash: npm
 *  test"), the question of a question. Untrusted text: the line that draws it cleans it. */
export function waitWhat(view: GateView): string {
  if (view.kind === 'question') return view.question ?? '';
  const p = view.params;
  for (const k of ['command', 'path', 'file_path'] as const) if (typeof p?.[k] === 'string' && p[k] !== '') return p[k];
  return view.text ?? (view.detail ?? '').replace(/^bash: /, '');
}

/** The same for a gate read as one line. */
export const gateWhat = (gate: Gate): string => waitWhat(gateViewOf(gate));
