// What a Bot's page already knows about its tasks, handed to the live status (kit useLiveStatus). Nothing is read for it: the task
// list, the finished tasks and the log are the ones the page holds anyway, and what it does not hold is simply not known.
import { useMemo } from 'react';
import { useLiveStatus, type LiveInput, type LiveStatus, type PastTask } from '@kit';
import { computerTarget, type Delegate, type LogRow } from './data';
import { doneStepsOf, panelOrderOf } from './task.logic';

export interface BotLiveFacts {
  /** The Bot's identity (its uid). */
  bot: string;
  /** Its open tasks as the page reads them; undefined before the first answer. */
  tasks: readonly Delegate[] | undefined;
  /** Its finished tasks and its log, where this page has them already. */
  finished?: readonly Delegate[];
  log?: readonly LogRow[];
  /** The line is drawn and in sight. */
  onScreen: boolean;
}

/** The task a single line speaks of: the first one at work, in the panel's order. */
export const liveTaskOf = (tasks: readonly Delegate[] | undefined): Delegate | null => panelOrderOf(tasks ?? []).find((d) => d.state === 'working') ?? null;

const MINUTE = 60_000;
const at = (s: string): number | null => {
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
};

/** How long the Bot's earlier tasks took, newest first. A list row names no end, so it is taken from the task's first report in the
 *  log, else from when an idle task went idle. A task with neither is left out. */
export function pastTasksOf(f: Pick<BotLiveFacts, 'tasks' | 'finished' | 'log'>, now: string): PastTask[] {
  const reported = new Map<string, number>();
  for (const r of f.log ?? []) {
    const ms = at(r.at);
    if (r.kind !== 'report' || !r.sessionId || ms === null) continue;
    reported.set(r.sessionId, Math.min(reported.get(r.sessionId) ?? Infinity, ms));
  }
  const seen = new Set([now]);
  const out: (PastTask & { ended: number })[] = [];
  for (const d of [...(f.tasks ?? []), ...(f.finished ?? [])]) {
    if (seen.has(d.sessionId) || d.state === 'working' || d.state === 'waiting' || d.state === 'stopping') continue;
    seen.add(d.sessionId);
    const start = at(d.startedAt);
    const ended = reported.get(d.sessionId) ?? (d.now?.kind === 'idle' ? at(d.now.since) : null);
    if (start === null || ended === null || ended <= start) continue;
    out.push({ id: d.sessionId, title: d.title, minutes: (ended - start) / MINUTE, ended });
  }
  return out.sort((a, b) => b.ended - a.ended).map(({ id, title, minutes }) => ({ id, title, minutes }));
}

/** The facts of one task for the live status; null without a task. */
export function liveInputOf(f: BotLiveFacts, task: Delegate | null): LiveInput | null {
  if (!task) return null;
  const step = task.now;
  const since = step ? at(step.since) : null;
  const steps = doneStepsOf(task);
  return {
    bot: f.bot, task: task.sessionId, title: task.title, startedAt: at(task.startedAt),
    step: step && since !== null ? { kind: step.kind, tool: step.tool, since } : null,
    steps: steps && since !== null ? { ...steps, since } : null,
    past: pastTasksOf(f, task.sessionId),
    onScreen: f.onScreen,
  };
}

/** The live status of the Bot's task at work; null while none is. Its questions go to the agent of the computer the task runs on. */
export function useBotLiveStatus(f: BotLiveFacts): { task: Delegate; live: LiveStatus } | null {
  const task = liveTaskOf(f.tasks);
  const computerId = task?.computerId;
  const target = useMemo(() => (computerId ? computerTarget(computerId) : undefined), [computerId]);
  const live = useLiveStatus(liveInputOf(f, task), target ? { target } : {});
  return task && live ? { task, live } : null;
}
