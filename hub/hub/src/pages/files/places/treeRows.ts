// The folder panel beside the list (FolderTree.tsx), without its look: whether it is shown, how wide it is, and which rows its tree has.
import { localSetting, useLocalSetting, type LocalSetting } from '@core';
import { compareNatural, usePaneWidth, type PaneRange } from '@kit';
import { blockedPath, displayName, entryOk, joinPath, partsOf, type Entry } from '../logic';

/** Remembered on this browser, as the choice of List or Icons is. */
export const TREE_KEY = 'hub.v3.pane.files.tree';
let setting: LocalSetting | null | undefined;
function treeSetting(): LocalSetting | null {
  if (setting === undefined) {
    try {
      setting = localSetting(TREE_KEY);
    } catch {
      setting = null;
    }
  }
  return setting;
}
const NONE: LocalSetting = Object.freeze({ key: TREE_KEY, get: () => null, set: () => false, subscribe: () => () => undefined });

/** Shown or hidden: hidden until the person shows it, so the page reads no folder it does not need. */
export function useTreeShown(): [boolean, (on: boolean) => void] {
  const [raw, set] = useLocalSetting(treeSetting() ?? NONE);
  return [raw === 'shown', (on) => { set(on ? 'shown' : 'hidden'); }];
}

const WIDTH: PaneRange = { min: 180, def: 248, max: 520 };
/** What the list beside it keeps, px. */
const LIST_MIN = 420;
/** The files area has room for both from this width (the panel as narrow as it gets); narrower, the list stands alone. */
export const TREE_ROOM = LIST_MIN + WIDTH.min;

export function useTreeWidth(room: number | undefined): { width: number; range: PaneRange; setWidth: (w: number) => void } {
  const [kept, setWidth] = usePaneWidth('files', 'folders', WIDTH);
  const range = { ...WIDTH, max: room ? Math.max(WIDTH.min, Math.min(WIDTH.max, room - LIST_MIN)) : WIDTH.max };
  return { width: Math.min(kept, range.max), range, setWidth };
}

/** The rows one folder has; the rest of a bigger one is in the folder itself. */
const ROWS = 400;

export interface FolderRow {
  readonly kind: 'folder';
  readonly path: string;
  readonly name: string;
  readonly level: number;
  /** undefined: it is read and has no folders in it, so there is nothing to open. */
  readonly open: boolean | undefined;
  /** It can't be opened here (its name, or where it is). */
  readonly off: boolean;
  readonly entry?: Entry;
  readonly at: number;
  readonly of: number;
}
/** What a folder says in place of its folders: `path` is that folder. */
export interface NoteRow { readonly kind: 'reading' | 'failed' | 'more'; readonly path: string; readonly level: number; readonly count: number }
export type TreeRow = FolderRow | NoteRow;
export interface FolderRead { readonly entries: readonly Entry[] | undefined; readonly failed: boolean }

/** The folders above `path` from `top` down, and `path` itself. */
export function wayIn(top: string, path: string): readonly string[] {
  const from = partsOf(top).length;
  const parts = partsOf(path);
  return Array.from({ length: Math.max(0, parts.length - from) + 1 }, (_, i) => (from + i === 0 ? '/' : `/${parts.slice(0, from + i).join('/')}`));
}

/** The folder on the way to `path` that does not lead on: it was refused, or as it was read the next one is not in it. Those under it are not drawn. */
export function wayStops(top: string, path: string, read: (dir: string) => FolderRead): string | undefined {
  const way = wayIn(top, path);
  return way.find((dir, i) => {
    const next = way[i + 1];
    const { entries, failed } = read(dir);
    return next !== undefined && (failed || (entries !== undefined && !entries.some((e) => e.dir && joinPath(dir, e.name) === next)));
  });
}

/** The folders whose folders are drawn: open, and every folder above them too. Only these are read. */
export function drawnOpen(top: string, open: ReadonlySet<string>): readonly string[] {
  return [...open].filter((dir) => (dir === top || dir.startsWith(top === '/' ? '/' : `${top}/`)) && blockedPath(dir) === null && wayIn(top, dir).every((x) => open.has(x)));
}

/** The tree's rows from the top down. `path`: the open folder; the way to it is among the rows of a very big folder too. */
export function treeRows({ top, topName, path, open, read }: { top: string; topName: string; path: string; open: ReadonlySet<string>; read: (dir: string) => FolderRead }): readonly TreeRow[] {
  const out: TreeRow[] = [];
  const way = new Set(wayIn(top, path));
  const add = (dir: string, name: string, level: number, at: number, of: number, entry?: Entry): void => {
    const off = blockedPath(dir) !== null || (entry !== undefined && !entryOk(entry));
    const { entries, failed } = off ? { entries: undefined, failed: false } : read(dir);
    const inside = entries?.filter((e) => e.dir).sort((a, b) => compareNatural(a.name, b.name));
    const isOpen = !off && open.has(dir);
    out.push({ kind: 'folder', path: dir, name, level, open: off || inside?.length === 0 ? undefined : isOpen, off, at, of, ...(entry ? { entry } : {}) });
    if (!isOpen) return;
    if (!inside) {
      out.push({ kind: failed ? 'failed' : 'reading', path: dir, level: level + 1, count: 0 });
      return;
    }
    const shown = inside.length <= ROWS ? inside : inside.filter((e, i) => i < ROWS || way.has(joinPath(dir, e.name)));
    shown.forEach((e, i) => add(joinPath(dir, e.name), displayName(e.name), level + 1, i + 1, shown.length, e));
    if (shown.length < inside.length) out.push({ kind: 'more', path: dir, level: level + 1, count: inside.length });
  };
  add(top, topName, 1, 1, 1);
  return out;
}

/** Where a key of a tree goes from the row `at`: to another row, or opening or closing this one. `back`/`on`: towards the parent, towards
 *  what is inside. */
export function treeKey(rows: readonly FolderRow[], at: number, key: 'up' | 'down' | 'home' | 'end' | 'back' | 'on'): { to: number } | { open: boolean } | null {
  const row = rows[at];
  if (!row) return null;
  const go = (to: number) => (to !== at && rows[to] ? { to } : null);
  if (key === 'up') return go(at - 1);
  if (key === 'down') return go(at + 1);
  if (key === 'home') return go(0);
  if (key === 'end') return go(rows.length - 1);
  if (key === 'on') return row.open === false ? { open: true } : row.open && (rows[at + 1]?.level ?? 0) > row.level ? { to: at + 1 } : null;
  if (row.open) return { open: false };
  for (let i = at - 1; i >= 0; i -= 1) if (rows[i]!.level < row.level) return { to: i };
  return null;
}
