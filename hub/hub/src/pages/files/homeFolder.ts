// Which folder a pane opens in when nothing named one (`ap=~`, logic.ts HOME_PATH): the one the person last opened on that
// computer (lastFolder.ts), else the computer's home folder. A folder is opened once the files program listed it, so a pane
// never opens on one it can't show, and goes straight there: the pane waits, it never shows another folder first.
//
// The home folder is the one the computer's agent names (core agentHome: the folder it starts a new chat in, or its user's
// home). That is a hint, not a promise: it may be missing, or closed to the files program. Then the nearest folder above it
// opens, after that STANDARD_HOME, and the pane says why (HomeNote.tsx). An agent that names none, or can't be asked, leaves
// STANDARD_HOME, and without that the top folder. One that takes long is waited for HOME_WAIT_MS; the pane says it did not
// answer. Its answer is kept while it runs, so a named folder that is gone makes the pane ask once more.
//
// nextStep decides, from what is known, the one thing to do next. Each folder is read once in one opening, however many ways
// lead to it. Only an answer about the folder itself (not there, refused) leads on to another one; any other failure
// (no answer, a sign-in, the computer's access rules, a broken list) would be the same there, and is shown where it is.
// How long a read takes changes nothing about where it leads.
import { agentHome, useCore } from '@core';
import { useEffect, useMemo, useState } from 'react';
import type { Why } from './chosen';
import { hasAddress, stateOf, useFolders, type FilesComputer } from './data';
import { lastFolder } from './lastFolder';
import { blockedPath, parentOf, problemOf, type PaneKey } from './logic';

/** How long the agent is waited for before the pane goes on without its answer; and how long an opening runs before the pane
 *  names the folder it is waiting for. */
export const HOME_WAIT_MS = 3000;
/** The home folder of the user (`user`) every Hoody computer comes with. */
export const STANDARD_HOME = '/home/user';

/** The realm the agent is asked in: the shown one when the computer is in it, else (All realms) one it is in. */
const realmOf = (c: FilesComputer | undefined, shown: string): string | null =>
  !c?.realm_ids?.length ? null : c.realm_ids.includes(shown) ? shown : c.realm_ids[0]!;

function useHomeRead(c: FilesComputer | undefined, enabled: boolean) {
  const realm = realmOf(c, useCore().realm);
  const can = !!c && !!realm && !!c.project_id && !!c.server_name;
  const read = agentHome.use(
    { target: { project: { id: c?.project_id ?? '' }, container: { id: c?.id ?? '', server_name: c?.server_name ?? '' } }, realm: realm ?? '' },
    { enabled: enabled && can },
  );
  return { can, read };
}

/** The agent's answer as a home folder. The top folder is none: an agent with no folder of its own runs there. */
export const homeNamed = (answer: string | null | undefined): string | null =>
  answer && answer !== '/' && !blockedPath(answer) ? answer : null;

/** The home folder this computer's agent named; null when it named none, or was not asked. Asks only while `ask`. */
export function useNamedHome(c: FilesComputer, ask = false): string | null {
  return homeNamed(useHomeRead(c, ask).read.data);
}

/** The computer's home folder, its agent asked while `on` (the list of places names it). */
export function useHome(c: FilesComputer, on: boolean): string {
  return useNamedHome(c, on) ?? STANDARD_HOME;
}

/** Whether `ms` went by since the wait named `key` began (null: none is on). */
function usePassed(key: string | null, ms: number): boolean {
  const [passed, setPassed] = useState<string | null>(null);
  useEffect(() => {
    if (key === null) return;
    const timer = setTimeout(() => setPassed(key), ms);
    return () => { clearTimeout(timer); setPassed(null); };
  }, [key, ms]);
  return key !== null && passed === key;
}

/** The home folder for a chooser: null while the computer's agent is asked for it, HOME_WAIT_MS at most. */
export function useHomeOrWait(c: FilesComputer | undefined, on: boolean): string | null {
  const { can, read } = useHomeRead(c, on);
  const asked = on && !!c && can && read.isPending;
  const late = usePassed(asked ? c.id : null, HOME_WAIT_MS);
  if (!on || !c) return null;
  return homeNamed(read.data) ?? (asked && !late ? null : STANDARD_HOME);
}

/** What a read of a folder said. `down`: something that says nothing about this folder, so no other one would do better. */
export type Listed = 'wait' | 'yes' | 'gone' | 'refused' | 'down';
/** Where a pane goes (chosen.ts Chosen, without its computer). */
export interface Opening { readonly path: string; readonly why: Why | null; readonly own: boolean; readonly failed: 'down' | 'none' | null }
/** What is known in one opening. `told`: the agent answered, or can't be asked; `named`: the home folder it named, if any.
 *  `old`: that answer is from before this opening; `again`: the agent is being asked once more (`on`), or was (`done`).
 *  `late`: HOME_WAIT_MS went by. `at`: what a folder's read said, undefined when it was not read. */
export interface Known {
  readonly last: string | null;
  readonly named: string | null;
  readonly told: boolean;
  readonly old: boolean;
  readonly again: 'no' | 'on' | 'done';
  readonly late: boolean;
  readonly at: (path: string) => Listed | undefined;
}
/** Read one more folder, ask the agent once more, go to a folder, or wait: for this folder, or (null) for the agent. */
export type Step = { readonly read: string } | { readonly ask: true } | { readonly go: Opening } | { readonly wait: string | null };

/** The folders to try for a home folder, in order: it, those above it, STANDARD_HOME, the top folder. */
export function waysFrom(named: string | null): readonly string[] {
  if (named === null) return [STANDARD_HOME, '/'];
  const out = [named];
  for (let path = parentOf(named); path !== '/'; path = parentOf(path)) out.push(path);
  return [...new Set([...out, STANDARD_HOME, '/'])];
}

export function nextStep({ last, named, told, old, again, late, at }: Known): Step {
  let lost: Why | null = null;
  if (last !== null) {
    const l = at(last);
    if (l === undefined) return { read: last };
    if (l === 'wait') return { wait: last };
    if (l === 'yes' || l === 'down') return { go: { path: last, why: null, own: true, failed: l === 'down' ? 'down' : null } };
    lost = { kind: l === 'gone' ? 'lastGone' : 'lastRefused', folder: last };
  }
  if (!told && !late) return at(STANDARD_HOME) === undefined ? { read: STANDARD_HOME } : { wait: null };
  // With no home folder named there is none to miss: only what the person was in, or the agent's silence, is said.
  const plain: Why | null = lost ?? (told ? null : { kind: 'silent' });
  let missed: Why | null = null;
  for (const path of waysFrom(named)) {
    const l = at(path);
    if (l === undefined) return { read: path };
    if (l === 'wait') return { wait: path };
    if (l === 'yes') return { go: { path, why: missed ?? plain, own: false, failed: null } };
    if (path === named) {
      // The agent may have been started anew somewhere else since it was asked.
      if (l === 'gone' && old && again !== 'done') return again === 'on' ? { wait: null } : { ask: true };
      if (l !== 'down') missed = { kind: l, folder: named };
    }
    if (l === 'down') return { go: { path: named !== null && missed ? named : path, why: null, own: false, failed: missed ? 'none' : 'down' } };
  }
  return { go: { path: named ?? '/', why: null, own: false, failed: 'none' } };
}

/** One opening: the folders it asked for, in order (they stay asked for until it ends, so none is asked twice), when it began,
 *  and whether it asked the agent once more. */
interface Run { readonly key: string | null; readonly begun: number; readonly paths: readonly string[]; readonly again: Known['again'] }
const NONE: readonly string[] = [];
const IDLE: Run = { key: null, begun: Infinity, paths: NONE, again: 'no' };

/** Where a pane that names no folder yet goes (`ask`: PaneUrl.home; `itself`: to the home folder, wherever the person was
 *  last): the step it is at, null while there is none to take.
 *  `slow`: it runs for HOME_WAIT_MS already. `hold`: the folder it ended on without a list; its read stays this opening's, so
 *  that whatever refreshes the folders of this computer sends it again, and nothing else does. */
export function useOpeningFolder(c: FilesComputer | undefined, ask: true | 'itself' | null, pane: PaneKey, hold: string | null): { step: Step | null; slow: boolean } {
  const { account } = useCore();
  const on = ask !== null && !!c && stateOf(c) === 'running' && hasAddress(c);
  const id = on ? c.id : null;
  const key = id === null ? null : `${account ?? ''}|${id}|${String(ask)}`;
  // Read once per opening: what this opening remembers meanwhile is not where it began.
  const last = useMemo(() => (key !== null && id !== null && ask === true ? lastFolder(id, pane) : null), [key, id, ask, pane]);
  const [kept, setRun] = useState<Run>(IDLE);
  const run = kept.key === key ? kept : IDLE;
  const holds = useMemo(() => (hold === null ? NONE : [hold]), [hold]);
  const reads = useFolders(on || hold !== null ? c : undefined, on ? run.paths : holds);
  const at = (path: string): Listed | undefined => {
    const q = reads.get(path);
    if (!q) return undefined;
    // A list kept from before is being read again: only that answer counts, for the pane to be there when it fails.
    if (q.isPending || q.isFetching) return 'wait';
    if (!q.isError) return 'yes';
    const why = problemOf(q.error, c?.rules ?? 'unknown');
    return why === 'gone' ? 'gone' : why === 'refused' || why === 'denied' ? 'refused' : 'down';
  };
  const lastSays = last === null ? null : at(last);
  const homeward = on && (lastSays === null || lastSays === 'gone' || lastSays === 'refused');
  const { can, read } = useHomeRead(c, homeward);
  const wait = homeward ? key : null;
  const late = usePassed(wait, HOME_WAIT_MS);
  const slow = usePassed(key, HOME_WAIT_MS);
  const lateAgain = usePassed(run.again === 'on' ? key : null, HOME_WAIT_MS);
  const step = !on ? null : nextStep({
    last, named: homeNamed(read.data), told: !can || read.isError || read.data !== undefined,
    old: read.data !== undefined && read.dataUpdatedAt < run.begun, again: run.again === 'on' && lateAgain ? 'done' : run.again, late, at,
  });
  const more = step !== null && 'read' in step ? step.read : null;
  useEffect(() => {
    setRun((was) => {
      const now = was.key === key ? was : { key, begun: key === null ? Infinity : Date.now(), paths: NONE, again: 'no' as const };
      return more !== null && !now.paths.includes(more) ? { ...now, paths: [...now.paths, more] } : now;
    });
  }, [key, more]);
  const askAgain = step !== null && 'ask' in step;
  const { refetch } = read;
  useEffect(() => {
    if (!askAgain) return;
    const say = (again: Run['again']) => setRun((was) => (was.key === key ? { ...was, again } : was));
    say('on');
    void refetch().then(() => say('done'), () => say('done'));
  }, [askAgain, key, refetch]);
  return { step, slow };
}
