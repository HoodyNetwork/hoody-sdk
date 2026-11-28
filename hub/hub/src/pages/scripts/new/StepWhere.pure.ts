// The schedule checks of New script's Where step (split out of StepWhere.tsx so the terminal build shares them;
// StepWhere.tsx re-exports both).
import { normSchedule, presetOf, scheduleOk } from '../logic';

/** Five cron fields of the usual characters, as typed (spaces are normalised: the flow sends normSchedule's form), by the
 *  same rule the prompt and the header use. Exec decides the rest when the code is checked. */
export const cronOk = (c: string): boolean => scheduleOk(normSchedule(c));

/** The local time of a preset's UTC hour, "10:00", or null for one that has no single time (hourly, custom). */
export function localOf(cron: string, at: Date = new Date()): string | null {
  const p = presetOf(cron);
  if (p !== 'daily' && p !== 'weekly') return null;
  const d = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate(), 8, 0));
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
