// A task's words, pure: what its row's second line says, which "waiting" it is, how long its step has run, and its address.
// Shared by the web and terminal task cells and the task view (parts/TaskView), so a row and its open task never disagree.
import type { RunView } from '@ask/io';
import type { ConvSnapshot } from '@kit';
import type { BotRow, Delegate, TaskAsk } from './data';

/** Which waiting a task is in: only approvals, only questions, or both or a kind this Hub does not know. */
export type WaitKind = 'approval' | 'question' | 'mixed';

/** What a waiting task waits on, from its requests (`asks`); a waiting task without them (an older agent) is `mixed`. */
export function waitKindOf(asks: readonly TaskAsk[] | undefined): WaitKind {
  if (!asks || asks.length === 0) return 'mixed';
  if (asks.every((a) => a.kind === 'approval')) return 'approval';
  if (asks.every((a) => a.kind === 'question')) return 'question';
  return 'mixed';
}

/** The state word's key: the five states, a waiting task by what it waits on. */
export type StateWord = 'working' | 'waiting' | 'question' | 'needsYou' | 'idle' | 'stopping' | 'closed';
export function stateWordOf(d: Pick<Delegate, 'state' | 'asks'>): StateWord {
  if (d.state !== 'waiting') return d.state;
  const k = waitKindOf(d.asks);
  return k === 'approval' ? 'waiting' : k === 'question' ? 'question' : 'needsYou';
}

/** What a running tool is called in words: a command, reading or changing files, the web, else a step (a tool's own name is
 *  never shown: MCP and helper tools have names that mean nothing to a person). */
export type StepWord = 'command' | 'read' | 'write' | 'web' | 'workflow' | 'other' | 'model';
const TOOL_WORDS: Readonly<Record<string, Exclude<StepWord, 'model' | 'other'>>> = {
  bash: 'command',
  read_file: 'read', read_minified_file: 'read', grep: 'read', glob: 'read', list_dir: 'read',
  write_file: 'write', write_minified_file: 'write', edit_file: 'write', edit_minified_file: 'write', delete_file: 'write',
  web_fetch: 'web', web_search: 'web',
  run_workflow: 'workflow',
};
export function stepWordOf(tool: string): Exclude<StepWord, 'model'> {
  return Object.hasOwn(TOOL_WORDS, tool) ? TOOL_WORDS[tool]! : 'other';
}

/**
 * The row's second line, in this order: what it waits on (the first request, and how many more), what it is doing now (a tool or
 * the model, with since when; a workflow by its name and step when the agent says them), its last report (idle or finished), or the
 * last workflow it ran when it reported nothing. A stopping task, and a task whose activity was not reported, say nothing more: no
 * line is ever made up.
 */
export type TaskLine =
  | { kind: 'asks'; summary: string; more: number }
  | { kind: 'step'; word: StepWord; since: string; run?: RunView }
  | { kind: 'report'; report: string }
  | { kind: 'run'; run: RunView };
export function taskLineOf(d: Delegate): TaskLine | null {
  if (d.state === 'waiting') {
    const first = d.asks?.find((a) => a.summary !== '')?.summary ?? d.waitingOn ?? '';
    return first ? { kind: 'asks', summary: first, more: Math.max(0, (d.asks?.length ?? 1) - 1) } : null;
  }
  if (d.state === 'working') {
    if (d.now?.kind === 'tool') return { kind: 'step', word: stepWordOf(d.now.tool), since: d.now.since, ...(d.now.run ? { run: d.now.run } : {}) };
    if (d.now?.kind === 'model') return { kind: 'step', word: 'model', since: d.now.since };
    return null;
  }
  if (d.state === 'idle' || d.state === 'closed') return d.lastReport ? { kind: 'report', report: d.lastReport } : d.lastRun ? { kind: 'run', run: d.lastRun } : null;
  return null;
}

/** How far a task is, by the workflow it runs now: the steps before the one it is on. null when it names none, and for a step that
 *  came again or several side by side, whose place says nothing about how far the run is. */
export function doneStepsOf(d: Pick<Delegate, 'now'>): { done: number; total: number } | null {
  const run = d.now?.run;
  return run && !run.again && run.open.length <= 1 && run.idx >= 1 && run.total >= run.idx ? { done: run.idx - 1, total: run.total } : null;
}

/**
 * The Bot's tasks at work in the background (the dock's background line, the header): how many
 * work and how many wait on the person, each task once whatever it asks, and what the waiting ones wait on (`wait`: all
 * approvals, all questions, else mixed; null when none waits). Idle (its work done, still open), stopping and finished tasks
 * count in neither.
 */
export interface Background {
  working: number;
  waiting: number;
  wait: WaitKind | null;
}
export function backgroundOf(tasks: readonly Delegate[]): Background {
  const waiting = tasks.filter((d) => d.state === 'waiting');
  const kinds = new Set(waiting.map((d) => waitKindOf(d.asks)));
  const wait = waiting.length === 0 ? null : kinds.size === 1 ? ([...kinds][0] as WaitKind) : 'mixed';
  return { working: tasks.filter((d) => d.state === 'working').length, waiting: waiting.length, wait };
}

/** What the background line says: the tasks' own breakdown (`tasks`), or, while the open list is unread, the Bot's own count of
 *  tasks at work (`active`: the agent's working_delegates, which cannot tell working from waiting). null: nothing at work, or
 *  not known (no list read and no count): the line is then not drawn. */
export type BackgroundWords = { kind: 'tasks'; bg: Background } | { kind: 'active'; count: number };
export function backgroundWordsOf(tasks: readonly Delegate[] | undefined, busyCount: number | undefined): BackgroundWords | null {
  if (!tasks) return busyCount !== undefined && busyCount > 0 ? { kind: 'active', count: busyCount } : null;
  const bg = backgroundOf(tasks);
  return bg.working + bg.waiting > 0 ? { kind: 'tasks', bg } : null;
}

/** A list row's tasks at work while the Bot itself is idle and none of them is known to wait on the person (such a row's status
 *  is `waiting`, data.ts rowOf; an agent that does not count the waiting ones cannot tell them from working, so the row says
 *  "2 active tasks", never "needs approval"); 0 when the Bot works, waits, is queued, paused or locked (its own state says
 *  more and keeps its actions), or when the agent does not report the count. */
export function rowActiveTasks(r: Pick<BotRow, 'status' | 'locked' | 'tasksBusy'>): number {
  return !r.locked && r.status === 'idle' && r.tasksBusy ? r.tasksBusy : 0;
}

/** The panel's order of the open tasks: waiting on an approval (alone or among other requests), other waiting, working,
 *  stopping, idle; the waiting ones oldest wait first (their step's start, when it reads), the rest in the agent's order. */
export function panelOrderOf(tasks: readonly Delegate[]): Delegate[] {
  const rank = (d: Delegate): number => {
    if (d.state === 'waiting') return (d.asks ?? []).some((a) => a.kind === 'approval') || !d.asks?.length ? 0 : 1;
    return d.state === 'working' ? 2 : d.state === 'stopping' ? 3 : d.state === 'idle' ? 4 : 5;
  };
  const since = (d: Delegate): number => {
    const at = d.state === 'waiting' && d.now ? Date.parse(d.now.since) : Number.NaN;
    return Number.isFinite(at) ? at : Number.POSITIVE_INFINITY;
  };
  return tasks
    .filter((d) => d.state !== 'closed')
    .map((d, i) => ({ d, i }))
    .sort((a, b) => rank(a.d) - rank(b.d) || (rank(a.d) <= 1 ? since(a.d) - since(b.d) : 0) || a.i - b.i)
    .map((x) => x.d);
}

/** How long a step has run, in whole minutes, hours or days (never seconds: the line is not a clock); null for a time that does
 *  not read or lies ahead by more than a minute (a skewed clock says nothing rather than a wrong time). */
export type Elapsed = { unit: 'lessMinute' } | { unit: 'minutes' | 'hours' | 'days'; count: number };
export function elapsedOf(since: string, now: number): Elapsed | null {
  const at = Date.parse(since);
  if (!Number.isFinite(at) || !Number.isFinite(now)) return null;
  const ms = now - at;
  if (ms < -60_000) return null;
  const min = Math.floor(Math.max(0, ms) / 60_000);
  if (min < 1) return { unit: 'lessMinute' };
  if (min < 60) return { unit: 'minutes', count: min };
  const h = Math.floor(min / 60);
  if (h < 24) return { unit: 'hours', count: h };
  return { unit: 'days', count: Math.floor(h / 24) };
}

/** The conversation cannot be read now: its computer does not answer or refuses, it is gone, or its stream is lost. Not one that is
 *  loading or on its way back. */
export const cannotRead = (s: Pick<ConvSnapshot, 'facts' | 'activity'>): boolean =>
  s.facts.reach !== 'ok' || s.facts.state === 'gone' || s.activity?.phase === 'lost';

/** The task's open conversation says its state with authority, newer than the list (the task view then stops repeating the
 *  list's state and step): read from its computer and readable (not loading, gone, out of reach or refused), not this browser's
 *  saved copy, not catching up, reconnecting or lost, and its turn facts agree with the agent's own state (read since it
 *  opened). A stored record alone does not prove a turn ended; until then the list's state is said beside it (a repeat, never
 *  a contradiction left unsaid). */
export function conversationSaysState(s: Pick<ConvSnapshot, 'facts' | 'saved' | 'activity' | 'turnConfirmed'>): boolean {
  if (s.facts.reach !== 'ok' || s.facts.state === 'loading' || s.facts.state === 'gone' || s.saved) return false;
  const phase = s.activity?.phase;
  if (phase === 'catching_up' || phase === 'reconnecting' || phase === 'lost') return false;
  return s.turnConfirmed === true;
}
