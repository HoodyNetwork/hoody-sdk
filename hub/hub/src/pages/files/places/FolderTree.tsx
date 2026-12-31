// The folders of this computer as a tree at the start side of the list, in List and Icons: one sees where one is, opens the tree step
// by step, and drops files on any folder of it. A press on a folder opens it in the list; its arrow only opens it in the tree. Hidden
// until the person shows it (the button beside List and Icons), and where the files area has no room for both. A folder is read when it
// is opened here, never before. In Columns the columns do this.
import { Icon, IconButton, Link, PaneSeparator, PixelSign, RowNote, useContainerNarrow, useElementWidth, useStrings, type DropTarget, type ToolbarAction } from '@kit';
import { useTableDrag } from '@kit/data/drag';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { useFolders, type FilesComputer } from '../data';
import { parentOf } from '../logic';
import type { PathMenus } from '../pathAsk';
import { holdsTable, usePlaceBeside } from './Columns';
import columnStrings from './columns.strings.en.json';
import strings from './folderTree.strings.en.json';
import { TREE_ROOM, drawnOpen, treeKey, treeRows, useTreeShown, useTreeWidth, wayIn, wayStops, type FolderRow, type NoteRow } from './treeRows';
import s from './folderTree.module.css';

/** `may`: this view can have the panel (one folder, not in Columns). `box`: the files area. */
export function useFolderTree(may: boolean, box: RefObject<HTMLElement | null>): { shown: boolean; hide: () => void; actions: readonly ToolbarAction[] } {
  const t = useStrings(strings);
  const [on, set] = useTreeShown();
  const tight = useContainerNarrow(TREE_ROOM, box);
  const can = may && !tight;
  return {
    shown: can && on,
    hide: () => set(false),
    actions: can ? [{ id: 'folders', label: t(on ? 'hide' : 'show'), icon: 'sidebar-left', iconOnly: true, onPress: () => set(!on) }] : [],
  };
}

interface TreeProps {
  c: FilesComputer;
  path: string;
  /** The tree's first folder: "/" on the computer's own disk, else the place's own (a storage, a shared folder). */
  top: string;
  topName: string;
  hrefOf: (path: string) => string;
  onMove: (path: string) => void;
  /** What dropping on a folder does, as for a column's (view.tsx dropBeside). */
  drop?: (folder: string) => DropTarget<string>;
  /** The list's own menu for a folder: a right click, or ".". */
  menu?: PathMenus;
  /** Given where the list has no line of controls (an empty folder, one that can't be read): the panel is hidden here then. */
  onHide: (() => void) | undefined;
}

/** The list (`children`) and, while `shown`, the tree beside it. The list stays the same one when the panel comes and goes. */
export function BesideTree({ shown, children, ...tree }: TreeProps & { shown: boolean; children: ReactNode }): ReactNode {
  const t = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  const { width, range, setWidth } = useTreeWidth(useElementWidth(box, shown));
  const at = usePlaceBeside(box, shown);
  const hide = tree.onHide && (() => {
    tree.onHide?.();
    // Its button is gone with it: the focus goes on to what the folder offers, else to the nearest control around it.
    requestAnimationFrame(() => {
      const free = ':is(button:not(:disabled, [aria-hidden="true"]), a[href])';
      let around: HTMLElement | null = box.current;
      let to = around?.querySelector<HTMLElement>(`[data-open-folder] ${free}`);
      while (!to && around) {
        around = around.parentElement;
        to = around?.querySelector<HTMLElement>(free);
      }
      to?.focus();
    });
  });
  return (
    <div ref={box} className={shown ? s.whole : s.alone} style={shown ? { '--tree': `${width}px`, '--from': `${at.top}px`, '--high': `${at.high}px` } as CSSProperties : undefined}>
      {shown ? (
        <section className={s.panel} aria-label={t('title')} data-folder-tree="">
          <div className={s.head}>
            <h2>{t('title')}</h2>
            {hide ? <IconButton icon="sidebar-left" size="toolbar" label={t('hide')} onPress={hide} /> : null}
          </div>
          <Tree key={`${tree.c.id}|${tree.top}`} {...tree} />
          <PaneSeparator className={s.edge!} dir={1} value={width} range={range} onChange={setWidth} label={t('resize')} />
        </section>
      ) : null}
      <div ref={holdsTable} className={s.open} data-open-folder="">{children}</div>
    </div>
  );
}

const isRtl = () => document.documentElement.dir === 'rtl';
/** How long a dragged file rests on a closed folder before it opens. */
const REST_MS = 700;

function Tree({ c, path, top, topName, hrefOf, onMove, drop, menu }: TreeProps): ReactNode {
  const t = useStrings(strings);
  const tc = useStrings(columnStrings);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(wayIn(top, path)));
  const [was, setWas] = useState(path);
  const fold = (dir: string, on: boolean) => setOpen((x) => { const next = new Set(x); if (on) next.add(dir); else next.delete(dir); return next; });
  const drawn = useMemo(() => drawnOpen(top, open), [top, open]);
  const reads = useFolders(c, drawn);
  const refused = (dir: string) => { const q = reads.get(dir); return q?.isError === true && !q.data; };
  const readOf = (dir: string) => ({ entries: reads.get(dir)?.data?.entries, failed: refused(dir) });
  const rows = treeRows({ top, topName, path, open, read: readOf });
  const folders = rows.filter((r): r is FolderRow => r.kind === 'folder');
  // A folder its parent does not list any more (deleted, renamed, never there) is not open: it would be read, and refused, again and again.
  const gone = drawn.filter((dir) => {
    const over = dir === top ? undefined : reads.get(parentOf(dir));
    return over?.data !== undefined && !over.isError && !over.isFetching && !folders.some((r) => r.path === dir);
  });
  if (was !== path) {
    // Going to a folder opens the way to it. What is open stays open, but for one that could not be read (opening it asks again) and one
    // without folders: it has no arrow to close it, and every change would read it again.
    setWas(path);
    setOpen(new Set([...[...open].filter((dir) => !refused(dir) && readOf(dir).entries?.some((e) => e.dir) !== false), ...wayIn(top, path)]));
  } else if (gone.length > 0) setOpen(new Set([...open].filter((dir) => !gone.includes(dir))));
  // The way can lead through a folder read before the next one was there, or refused then: it is asked again, once for each going.
  // Closed by the person meanwhile, it stays closed.
  const going = useRef(path);
  useEffect(() => {
    going.current = path;
    const stops = wayStops(top, path, readOf);
    const read = stops === undefined ? undefined : reads.get(stops);
    if (stops !== undefined && read && !read.isFetching) void read.refetch().then(() => { if (going.current === path) setOpen((x) => (wayIn(top, stops).every((dir) => x.has(dir)) ? new Set([...x, ...wayIn(top, path)]) : x)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each folder gone to, with the reads of that moment
  }, [top, path]);
  // One Tab stop: the row used last or the nearest one above it that is still there, else the open folder.
  const [used, setUsed] = useState<string | null>(null);
  const stop = [...(used === null ? [] : [...wayIn(top, used)].reverse()), path].find((x) => folders.some((r) => r.path === x)) ?? top;
  // A row or a "Try again" that goes while it has the focus gives it to that stop.
  const inside = useRef(false);
  useLayoutEffect(() => {
    if (inside.current && document.activeElement === document.body) list.current?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]')?.focus();
  });
  // The rows judge a drop; the free room under them is the open folder's, as around the list.
  const drag = useTableDrag<string>(undefined, drop && { ...drop(path), bodyByArea: true }, (id) => id, () => []);
  const rest = useRef(0);
  useEffect(() => () => window.clearTimeout(rest.current), []);

  const known = folders.some((r) => r.path === path);
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!known || !box || !row) return;
    if (row.offsetTop < box.scrollTop || row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 3);
  }, [known, path]);

  const focusRow = (to: string) => {
    setUsed(to);
    [...(list.current?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])].find((x) => x.dataset.rowId === to)?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const id = e.target instanceof Element ? e.target.closest<HTMLElement>('[role="treeitem"]')?.dataset.rowId : undefined;
    const at = folders.findIndex((r) => r.path === id);
    const row = folders[at];
    if (!row || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    const step = ({ ArrowUp: 'up', ArrowDown: 'down', Home: 'home', End: 'end', ArrowLeft: isRtl() ? 'on' : 'back', ArrowRight: isRtl() ? 'back' : 'on' } as const)[e.key as 'Home'];
    if (step) {
      done();
      const way = treeKey(folders, at, step);
      if (way && 'to' in way) focusRow(folders[way.to]!.path);
      else if (way) fold(row.path, way.open);
    } else if (e.key === 'Enter' || e.key === ' ') {
      done();
      if (!row.off) onMove(row.path);
    } else if (e.key === '.' && menu && !row.off) {
      done();
      menu.open({ at: e.target as Element, path: row.path, entry: row.entry, name: row.name });
    } else if (e.key.length === 1 && /[\p{L}\p{N}]/u.test(e.key)) {
      // A letter goes to the next folder that begins with it.
      done();
      const next = [...folders.slice(at + 1), ...folders.slice(0, at)].find((r) => r.name.toLocaleLowerCase().startsWith(e.key.toLocaleLowerCase()));
      if (next) focusRow(next.path);
    }
  };

  return (
    <div className={s.scroll} {...drag.frameProps}>
      {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- its rows have the focus, one of them the Tab stop */}
      <ul ref={list} role="tree" aria-label={t('title')} className={s.rows} onKeyDown={onKeyDown} onFocus={() => { inside.current = true; }} onBlur={() => { inside.current = false; }}>
        {rows.map((r) => (r.kind === 'folder' ? (
          <li
            key={r.path} role="treeitem" className={s.row} style={{ '--level': r.level - 1 } as CSSProperties} title={r.name}
            aria-label={r.name} aria-level={r.level} aria-posinset={r.at} aria-setsize={r.of} aria-selected={r.path === path} aria-expanded={r.open} aria-disabled={r.off || undefined}
            tabIndex={r.path === stop ? 0 : -1} onFocus={() => setUsed(r.path)} data-asked={menu?.asked === r.path || undefined} data-row-id={r.path}
            {...(r.off ? {} : drag.rowProps(r.path, r.path))}
            onDragEnter={(e) => {
              if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
              window.clearTimeout(rest.current);
              const on = e.currentTarget;
              // Opened only while a drop there would be taken.
              if (r.open === false) rest.current = window.setTimeout(() => { if (on.hasAttribute('data-drop-over')) fold(r.path, true); }, REST_MS);
            }}
            onContextMenu={menu && !r.off ? (e) => { if (e.shiftKey) return; e.preventDefault(); menu.open({ at: e.currentTarget, path: r.path, entry: r.entry, name: r.name }); } : undefined}
          >
            {r.open === undefined ? <span /> : (
              // The row has the focus, never its arrow, which can be gone after the press.
              <button type="button" className={s.arrow} tabIndex={-1} aria-hidden="true" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.currentTarget.closest<HTMLElement>('[role="treeitem"]')?.focus({ preventScroll: true }); fold(r.path, !r.open); }}>
                <Icon name={r.open ? 'chevron-down' : 'chevron-right'} size="sm" />
              </button>
            )}
            {r.off ? <span className={s.name}><Name row={r} /></span> :<Link variant="plain" excludeFromTabOrder className={s.name!} href={hrefOf(r.path)}><Name row={r} /></Link>}
          </li>
        ) : <Note key={`${r.kind}|${r.path}`} row={r} words={r.kind === 'more' ? tc('all', { count: r.count }) : r.kind === 'failed' ? t('failed') : tc('reading')} onPress={r.kind === 'more' ? () => onMove(r.path) : () => { setUsed(r.path); void reads.get(r.path)?.refetch(); }} />))}
      </ul>
      {drag.hint}
    </div>
  );
}

const Name = ({ row }: { row: FolderRow }) => (
  <>
    <PixelSign name={row.path === '/' ? 'disk' : 'folder'} size={18} />
    <span data-literal="">{row.name}</span>
  </>
);

/** What a folder says in place of its folders: it is being read, it could not be (a press tries again), or it has more. */
function Note({ row, words, onPress }: { row: NoteRow; words: string; onPress: () => void }): ReactNode {
  return (
    <li role="none" className={s.note} style={{ '--level': row.level - 1 } as CSSProperties} aria-busy={row.kind === 'reading' || undefined}>
      {row.kind === 'reading' ? <RowNote>{words}</RowNote> : <button type="button" onClick={onPress}>{words}</button>}
    </li>
  );
}
