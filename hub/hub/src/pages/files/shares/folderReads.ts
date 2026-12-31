// The folder reads behind Share a folder's folder field: the kit PathField asks for one folder of the source
// computer at a time, and this answers from the Files folder read (reads only). The field's root is the computer's top
// folder, so its value is the path without the leading "/". A computer that is stopped or cannot be read lists
// nothing; the typed path is still the value, and the server judges it.
import type { Target } from '@core';
import type { PathReads } from '@kit';
import { useCallback, useMemo, useState } from 'react';
import { useFolder, type FilesComputer } from '../data';

/** The Files computer a page's target names: only what the folder read uses (its status and rules are not known here). */
const filesComputerOfTarget = (target: Target): FilesComputer => {
  const id = target.container.id;
  return { id, name: id.slice(-4), project_id: target.project.id, server_name: target.container.server_name ?? '', status: '', rules: 'unknown' };
};

/** The same reads for another page's computer (its core Target), or null without one: the host of a kit PathField's
 *  `browseComputer` (an absolute path typed or browsed from the top folder, its value written with its leading "/"). */
export function useTargetFolderReads(target: Target | null): PathReads | null {
  const c = useMemo(() => (target ? filesComputerOfTarget(target) : undefined), [target]);
  const reads = useFolderReads(c);
  return c ? reads : null;
}

/** The absolute path of a folder the field names ('' is the top folder, "a/b/" a folder below it). */
export const absOf = (dir: string): string => '/' + dir.replace(/\/+$/, '');

export function useFolderReads(c: FilesComputer | undefined): PathReads {
  const [dir, setDir] = useState<string | null>(null);
  const want = useCallback((d: string | null) => setDir(d), []);
  const path = absOf(dir ?? '');
  const q = useFolder(c, path, dir !== null);
  // Only the listing of the folder asked for now: an older folder's entries are never offered for another.
  const listed = dir !== null && q.data && q.data.path === path ? q.data : null;
  const failed = dir !== null && !listed && (q.isError || !c);
  const { refetch } = q;
  const retry = useCallback(() => void refetch(), [refetch]);
  // Only a read that is on: one held back (no computer, not placed on a server yet, a path that is never read) must not be sent by a press.
  const canRetry = dir !== null && !!c && (q.isError || q.isFetching);
  return useMemo(
    () => ({
      entries: listed ? listed.entries.filter((e) => !e.lossy).map((e) => ({ name: e.name, dir: e.dir })) : [],
      dir: listed ? dir : null,
      reading: dir !== null && !listed && !failed,
      failed,
      ...(canRetry ? { retry } : {}),
      want,
    }),
    [listed, dir, failed, canRetry, retry, want],
  );
}
