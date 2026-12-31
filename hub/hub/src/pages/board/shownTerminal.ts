// What the terminal shown in the program view runs, and where: its shell and the folder it is in, as the computer's session list says
// it now. The folder follows every "cd", so the list is read again every five seconds while the view stands.
import { coreSource, defineRoute, onAuthPurge, subjectOf, targetOf, type SourceTable, type Subject } from '@core';
import type { BoardComputer } from './computers';
import { SESSIONS_PATH, sessionsOf, type TermSession } from './termSessions';

/** Exported for the sample data: a rule answers one route object. */
export const shownRoute = defineRoute({ method: 'GET', path: SESSIONS_PATH, scope: 'kit', kit: 'terminal', index: 1, timeoutMs: 15000, maxBytes: 4 << 20 });

const table: SourceTable = {
  reads: {
    sessions: {
      route: shownRoute,
      input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p) } : {}),
      select: (raw): { rows: TermSession[] } => ({ rows: sessionsOf(raw) }),
    },
  },
};
const source = coreSource('board-shown-terminal', table);

/** `computer` null: nothing is read. `session` null: not known, or not listed. */
export function useShownTerminal(computer: BoardComputer | null, n: number) {
  const subject = subjectOf(computer ?? { id: '', project_id: '' });
  const on = !!computer && !!subject.id && !!subject.project && !!subject.server;
  const q = source.useQuery<{ rows: TermSession[] }, Subject>('sessions', subject, { enabled: on, refetchInterval: 5000 });
  // One read that failed takes nothing out of the head: the last answer stands until the next one.
  const rows = on ? q.data?.rows ?? null : null;
  return { rows, session: rows?.find((x) => x.n === n) ?? null, again: () => void q.refetch() };
}

// The folder a new terminal opens in, from the press to the view of that terminal: another terminal is another view.
let start: { at: string; folder: string } | null = null;
onAuthPurge(() => { start = null; });
/** `at`: the view the folder is for. */
export const startIn = (at: string, folder: string): void => { start = { at, folder }; };
export const startOf = (at: string): string | null => (start?.at === at ? start.folder : null);
