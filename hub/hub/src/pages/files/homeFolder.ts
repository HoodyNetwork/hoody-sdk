// The folder a pane opens in when nothing named one (`ap=~`, logic.ts HOME_PATH): the computer's home folder, as its
// agent says it (core agentHome, one read per computer and realm, kept). The home is used only once the files program
// listed it, so a pane never opens on a folder it can't show. No answer, a refusal, or HOME_WAIT_MS gone by: the top
// folder, as for a computer whose home is not known.
import { agentHome, useCore } from '@core';
import { useEffect, useState } from 'react';
import { hasAddress, stateOf, useFolder, type FilesComputer } from './data';
import { blockedPath } from './logic';

/** How long a pane waits for the home folder before it opens the top one. */
export const HOME_WAIT_MS = 3000;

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

/** The computer's home folder when it was read already; null otherwise. Sends nothing. */
export function useKnownHome(c: FilesComputer): string | null {
  return useHomeRead(c, false).read.data ?? null;
}

/** Where a pane that waits for the home folder (`ask`) goes: null while it is being read, else the home folder or '/'. */
export function useOpeningFolder(c: FilesComputer | undefined, ask: boolean): string | null {
  const on = ask && !!c && stateOf(c) === 'running' && hasAddress(c);
  const { can, read } = useHomeRead(c, on);
  const home = read.data && read.data !== '/' && !blockedPath(read.data) ? read.data : null;
  const folder = useFolder(c, home ?? '/', on && home !== null);
  // The wait is one computer's: another computer in the pane starts its own.
  const key = on ? c.id : null;
  const [late, setLate] = useState<string | null>(null);
  useEffect(() => {
    if (key === null) return;
    const timer = setTimeout(() => setLate(key), HOME_WAIT_MS);
    return () => { clearTimeout(timer); setLate(null); };
  }, [key]);
  if (!on) return null;
  if (!can || late === key || read.isError || (read.data !== undefined && home === null)) return '/';
  if (home === null) return null;
  return folder.isError ? '/' : folder.data ? home : null;
}
