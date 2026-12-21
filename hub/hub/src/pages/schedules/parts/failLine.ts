// Why the last run failed: the run Last result names, and the one line of its output shown there.
import type { HistoryRun } from '../data';
import { mask } from '../logic';

/** A run whose output History opens (and the failed-run line names): one that failed or was lost, and one that timed
 *  out with output kept (the kit keeps the timeout's error as its output; output of only blanks is none). One rule for
 *  both, so a run the line points at can always be opened. */
export function opensOutput(r: HistoryRun): boolean {
  return r.result === 'failed' || r.result === 'lost' || (r.result === 'timeout' && !!r.output?.trim());
}

/** The run whose output a failed result names: the newest run, when History can open its output (opensOutput). */
export function newestFailed(runs: readonly HistoryRun[] | undefined): HistoryRun | null {
  const r = runs?.[0];
  return r && opensOutput(r) ? r : null;
}

/** The first non-empty line of a run's output, masked as a whole first (a mask may span lines), cut to one line's length. */
export function firstOutputLine(output: string | undefined): string {
  const line = mask(output ?? '').split(/\r?\n/).find((l) => l.trim() !== '')?.trim() ?? '';
  return line.length > 160 ? `${line.slice(0, 159)}…` : line;
}
