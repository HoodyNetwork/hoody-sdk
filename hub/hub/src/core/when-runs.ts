// when-runs.ts: what is still to be said about a computer once it runs. A page that made one may not call it ready before that, so
// it leaves its word here (whenRuns). The shell, which reads the list again while a computer is starting
// (shell/startingWatch.ts), looks with every answer whether one of them runs (nowRunning), has the pages' own lists read, and
// only then says it: the word and the computer's card change together.
//   - Only a row the API lists as running counts. A computer that ended in another state (failed, stopped, gone) has its word
//     dropped: it never became ready, and a start much later is not its first one.
//   - Each word is given out once. It is bound to the account it was left for, and lives in this tab only.
//   - A list that lacks the computer (another realm, a later page) proves nothing: the word stays.
import { computerStanding } from './computer';

interface Row { readonly id: string; readonly status?: unknown; readonly server_expired?: unknown }

/** A computer that runs now, and the word left for it. */
export interface RunsNow { readonly id: string; readonly say: () => void }

const words = new Map<string, (row: Row) => void>();
const keyOf = (account: string | null, id: string) => `${account ?? ''}\u0000${id}`;

/** Leaves what to say once this computer runs; `say` gets its row as the list has it then. */
export function whenRuns<R extends Row>(account: string | null, id: string, say: (row: R) => void): void {
  words.set(keyOf(account, id), say as (row: Row) => void);
}

/** The computers among the list's newest rows that run now and have a word left for them. */
export function nowRunning(account: string | null, rows: readonly Row[]): RunsNow[] {
  if (words.size === 0) return [];
  const due: RunsNow[] = [];
  for (const row of rows) {
    const key = keyOf(account, row.id);
    const say = words.get(key);
    if (!say) continue;
    const standing = computerStanding(row);
    if (standing === 'starting') continue;
    words.delete(key);
    if (standing === 'running') due.push({ id: row.id, say: () => say(row) });
  }
  return due;
}

/** Words dropped (tests). */
export function resetWhenRuns(): void { words.clear(); }
