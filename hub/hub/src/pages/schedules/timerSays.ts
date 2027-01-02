// The row of an agent's timer whose cron line can name more times than it has (kit/repeatTimer.ts): told by the agent, or by the timer's file.
import { lineHolds, ownRun, ruleOf, type TimerSays } from '@kit/pure';
import type { SchedRow } from './logic';

/** What was said last of each such timer (null: nobody told), when (epoch ms), and for which state of its entry. `file`: by its own file, as
 *  the agent gave no answer. */
export type TimerKnown = Map<string, { sig: string; at: number; says: TimerSays | null; file?: true }>;

const HALF_DAY = 12 * 3_600_000;

/** `says` null or absent: nobody told. Its line is then all that is known, and both the times and the next run it names may never come: neither
 *  is said. */
export function withTimerSays(r: SchedRow, says: TimerSays | null | undefined, offset: number | null, now: number): SchedRow {
  const timed = 'at' in r.next;
  if (!says) {
    const untold = { ...r, sched: { ...r.sched, unsure: true as const } };
    return timed || ('k' in r.next && r.next.k === 'none') ? { ...untold, next: { k: 'unknown' }, upcoming: [] } : untold;
  }
  // A run its entry reports can be a look at a wrong hour, which rang nobody: the timer's own last run counts.
  const last = r.last.k !== 'chat' || says.last === undefined ? r.last : says.last === null ? { k: 'not_yet' } : { k: 'chat', at: says.last };
  const holds = lineHolds(says, r.sched.expr ?? '');
  // Where the computer's clock is not known, its one time is kept on UTC, from which the words move it to the reader's clock.
  const rule = holds ? null : ruleOf(says, offset ?? 0, now);
  const sched = {
    ...r.sched, ...(rule !== null ? { rule, ...(offset === null ? { zone: 'utc' as const } : {}) } : {}),
    ...(holds ? {} : says.every !== undefined ? { every: says.every * 1000 } : rule === null ? { unsure: true as const } : {}),
  };
  const row = { ...r, sched, last };
  // Switched off, expired or a line that can't run: that stands. A line without listed runs does not hide the agent's.
  if (!timed && !('k' in r.next && ['none', 'needs'].includes(r.next.k))) return row;
  if (says.over) return { ...row, next: { k: 'over' }, upcoming: [] };
  const next = says.next;
  if (next !== null && next >= now) {
    const later = r.upcoming.filter((at) => at > next && ownRun(says, at));
    // The hour that comes twice in autumn: the timer rings at one of the two, and which one only the agent knows.
    const sure = says.daily ? later.filter((at) => ![next, ...later].some((x) => x !== at && Math.abs(x - at) < HALF_DAY)) : later;
    return { ...row, next: { at: next }, upcoming: [next, ...sure].slice(0, 5) };
  }
  const byFile = says.last === undefined;
  if (!timed && !(byFile && 'k' in r.next && r.next.k === 'none')) return row;
  // The line may speak for it only when it names its own times alone, and never for an agent that names no run to come.
  return timed && holds && byFile ? row :{ ...row, next: { k: 'unknown' }, upcoming: [] };
}
