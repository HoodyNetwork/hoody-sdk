// Terminals of a computer for a place outside the Board that shows several of them (the panel beside a chat): a free number for a new one, by
// the Board's own rule (addNew.ts: past every terminal on a Board of the realm and every one that runs), and the list of those that run now.
// Loaded on demand (links.ts terminalsAt): a page that shows one terminal does not carry the Board's store.
import { fixtureModeActive, type Target } from '@core';
import { newTerminalNumber, readLiveFor } from './addNew';
import type { BoardComputer } from './computers';
import { boardsNow } from './data';
import { afterEnd, endSession, replaced } from './parts/shellChange';
import { nextFree, readSessions, readSessionsChecked, type TermSession } from './termSessions';

/** A computer that answers here, as the Board's reads take it. */
const computerAt = (t: Target): BoardComputer => ({ id: t.container.id, name: '', project_id: t.project.id, server_name: t.container.server_name ?? '', status: 'running' });
const WAIT_MS = 4000;

const session = (n: number, shell: string, cwd: string): TermSession => ({ n, offered: true, shell, cwd, ssh: null, sshTo: null, viewers: 0, lastActivity: null, running: true, incarnation: null });
const SAMPLE: readonly TermSession[] = [session(1, 'bash', '~'), session(2, 'zsh', '~/projects/relay-cli'), session(5, 'bash', '/var/log')];
const sample = (): boolean => __HUB_FIXTURES__ && fixtureModeActive();

/** The number of a new terminal, never one of `taken`; null when every number is held. */
export async function freshTerminal(target: Target, realm: string, taken: readonly number[]): Promise<number | null> {
  if (sample()) return nextFree([...taken, ...SAMPLE.map((x) => x.n)]);
  const live = await readLiveFor(computerAt(target), new AbortController().signal, WAIT_MS);
  const boards = boardsNow(realm);
  return boards ? newTerminalNumber(boards, target.container.id, live, taken) : nextFree([1, ...taken, ...(live ?? []).map((x) => x.n)]);
}

/** Ends a terminal with all that runs in it: only the shell that runs there at the press (shellChange endSession). Rejects while it may still
 *  run; an answer that got lost is settled by reading the list again. */
export async function endTerminal(target: Target, n: number): Promise<void> {
  if (sample()) return;
  // "Not listed" says "ended" here, so only a whole list counts.
  const at = computerAt(target), read = async () => (await readSessionsChecked(at, new AbortController().signal)).rows;
  const before = (await read()).find((x) => x.n === n);
  if (!before?.running) return;
  if (!before.incarnation) throw new Error('NO_SHELL_NAMED');
  try { await endSession(at, n, before.incarnation); } catch (e) {
    if (replaced(e) || afterEnd(n, before, await read()) !== 'gone') throw e;
  }
}

/** The terminals that run on the computer now, without those a program holds and those kept for agents: the way to 4501-5000 is refused. */
export async function runningTerminals(target: Target, signal: AbortSignal): Promise<readonly TermSession[]> {
  return (sample() ? SAMPLE : await readSessions(computerAt(target), signal)).filter((x) => x.offered && x.running && (x.n <= 4500 || x.n > 5000));
}
