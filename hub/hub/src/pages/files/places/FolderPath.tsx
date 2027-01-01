// The path field over a folder: the kit's PathBar on the page's own reads, with the places of its computer, and the pinned and last
// folders of every computer.
import { useGo, useSearch, useStrings, type PixelSignName } from '@kit';
import { useMemo, useState, type ReactNode } from 'react';
import { StorageMark } from '@kit/data/StorageMark';
import { PathBar, type PathPlace, type PathReads } from '../../../kit/pick/PathBar';
import { useFolder, type FilesComputer, type FilesComputers } from '../data';
import { blockedPath, displayName, entryOk, paneGiven, paneHref, problemOf, type PaneKey } from '../logic';
import type { PathMenus } from '../pathAsk';
import { rootOf, useRootsOn, type PlaceRoot } from './frame';
import { useJumps, type Jump } from './jumps';
import strings from './strings.en.json';

const NOTHING: PathReads['entries'] = [];

/** One folder at a time, as the field asks for it. */
function useReads(c: FilesComputer): PathReads {
  const [dir, want] = useState<string | null>(null);
  const shut = dir !== null && blockedPath(dir) !== null;
  const q = useFolder(c, dir ?? '/', dir !== null && !shut);
  const data = dir !== null && !shut && !q.isError ? q.data : undefined;
  const failed = shut ? 'other' as const : dir !== null && q.isError ? (problemOf(q.error, c.rules) === 'gone' ? 'gone' as const : 'other' as const) : null;
  return useMemo(() => ({
    dir, entries: data ? data.entries.filter(entryOk).map((e) => ({ name: e.name, dir: e.dir })) : NOTHING, reading: dir !== null && !data && !failed, failed, want,
  }), [dir, data, failed]);
}

export const signOf = (r: PlaceRoot): PixelSignName => (r.path === '/' ? 'disk' : /^\/(home\/[^/]+|root)$/.test(r.path) ? 'homefolder' : r.path.startsWith('/hoody/mounts/') ? 'drive' : 'folder');
/** A place's sign in a list, as the Hub's menu shows it: a storage service's own mark, else the pixel sign of its kind. */
export const placeFace = (r: PlaceRoot): { sign: PixelSignName; mark?: ReactNode } => ({ sign: signOf(r), ...(r.service ? { mark: <StorageMark kind={r.service} size={16} /> } : {}) });

export function FolderPath({ c, computers, pane, path, picker, active, menu, onMove, hrefOf, onFile }: { menu?: PathMenus; hrefOf: (path: string) => string; c: FilesComputer; computers: FilesComputers; pane: PaneKey; path: string; picker: ReactNode; active: boolean; onMove: (path: string) => void; onFile: (folder: string, name: string) => void }) {
  const go = useGo();
  const t = useStrings(strings);
  // The path itself says "/"; in the lists the whole disk is called what the menu calls it.
  const called = (r: PlaceRoot) => (r.path === '/' ? t('disk', { name: c.name }) : r.name);
  const search = useSearch();
  const reads = useReads(c);
  const roots = useRootsOn(c.id);
  const jumps = useJumps();
  const rows = computers.rows ?? [];
  // A computer that is not in the list any more has nothing to jump to.
  const placeOf = (j: Jump): PathPlace[] => {
    const on = rows.find((x) => x.id === j.id);
    if (!on) return [];
    const at = on.id === c.id ? rootOf(roots, c.id, j.path) : undefined;
    const own = at?.path === j.path ? at : undefined;
    return [{ id: `${j.id}|${j.path}`, path: j.path, name: own ? called(own) : displayName(j.path.slice(j.path.lastIndexOf('/') + 1)) || '/', ...(own ? placeFace(own) : {}), ...(on.id === c.id ? {} : { computer: on.name }) }];
  };
  const places = roots.map((r) => ({ id: `${c.id}|${r.path}`, path: r.path, name: called(r), ...placeFace(r) }));
  return (
    <PathBar
      path={path} computerName={c.name} computer={picker} reads={reads} active={active} show={displayName}
      onGo={onMove} hrefOf={hrefOf} onFile={onFile} places={places} pinned={jumps.pinned.flatMap(placeOf)}
      recent={jumps.recent.filter((j) => j.id !== c.id || j.path !== path).flatMap(placeOf)}
      {...(menu ? { menu: { asked: menu.asked, open: (at: Element, to: string) => menu.open({ at, path: to }) } } : {})}
      onPin={(on) => jumps.pin({ id: c.id, path }, on)}
      onPlace={(x) => {
        const on = rows.find((y) => y.id === x.id.slice(0, x.id.indexOf('|')));
        if (!on || on.id === c.id) onMove(x.path);
        else go(paneHref(search, pane, paneGiven(computers, on, x.path)));
      }}
    />
  );
}
