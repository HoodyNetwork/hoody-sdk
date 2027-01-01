// The third way to show a folder, beside List and Icons: the folders on the way to the open one, each as a column of its own at its
// start side, so one sees where one is and is one press away from every folder beside it. What leads to the open folder is marked. A
// press on a folder opens it, a press on a file opens that file in its own folder. The open folder itself is the page's list
// (`children`), with its search, its other views and everything a row can do. Where no column fits, the list stands alone.
import { Icon, Link, PixelSign, RowNote, TextButton, compareNatural, useElementWidth, useStrings, type DropTarget } from '@kit';
import { useTableDrag } from '@kit/data/drag';
import { holds } from '@kit/tells';
import { ownMenu, ThingDots } from '@kit/thing';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { useFolders, type FilesComputer } from '../data';
import { displayKind } from '../kind';
import { blockedPath, displayName, entryOk, joinPath, partsOf, stillShown, type Entry } from '../logic';
import type { PathMenus } from '../pathAsk';
import { KindSign } from './KindSign';
import { WAY_MAX, columnWidths, needOf } from './columnWidths';
import strings from './columns.strings.en.json';
import s from './columns.module.css';

/** The open folder's box knows whether it shows a table: then only its rows make room (columns.module.css, folderTree.module.css). */
export const holdsTable = holds('data-with-table', 'table');

/** The rows one column draws; the rest of a bigger folder is one press away, in the folder itself. */
const ROWS = 400;

/** The folders from `top` down to the parent of `path`. */
export function wayTo(top: string, path: string): readonly string[] {
  const from = partsOf(top).length;
  const parts = partsOf(path);
  return Array.from({ length: Math.max(0, parts.length - from) }, (_, i) => (from + i === 0 ? '/' : `/${parts.slice(0, from + i).join('/')}`));
}

const inOrder = (rows: readonly Entry[]): readonly Entry[] => [...rows].sort((a, b) => (a.dir !== b.dir ? (a.dir ? -1 : 1) : compareNatural(a.name, b.name)));

export interface ColumnsProps {
  c: FilesComputer;
  path: string;
  /** The first folder a column may show: "/" on the computer's own disk, else the place's first folder (a storage, a shared folder). */
  top: string;
  /** What a folder is called here ("Home folder"); without an answer it has its own name. */
  nameOf?: (path: string) => string | undefined;
  hrefOf: (path: string) => string;
  /** A file of one of these folders: its folder, with the file shown. */
  fileHrefOf: (folder: string, name: string) => string;
  onMove: (path: string) => void;
  /** What dropping on this folder's column does: on one of its folders (`over`, its path), else into the folder itself. */
  drop?: (folder: string) => DropTarget<string>;
  /** The list's own menu for every row and head (PathMenu.tsx draws it): three dots at the end, a right click, or ".". */
  menu: PathMenus;
  /** The open folder's list. */
  children: ReactNode;
}

/** Where the rows of the list begin under its search, and how high the columns may be until the end of what scrolls. */
export function usePlaceBeside(box: { readonly current: HTMLDivElement | null }, on: boolean): { top: number; high: number } {
  const [at, setAt] = useState({ top: 0, high: 320 });
  // The list can change what it draws with every commit (its search in two lines, a folder without rows).
  useLayoutEffect(() => {
    const el = box.current;
    if (!on || !el) return undefined;
    let around = el.parentElement;
    while (around && !/auto|scroll/.test(getComputedStyle(around).overflowY)) around = around.parentElement;
    const put = () => {
      const start = el.getBoundingClientRect().top;
      const rows = el.querySelector('table')?.parentElement;
      const top = rows ? Math.round(rows.getBoundingClientRect().top - start) : 0;
      const room = around ? around.clientHeight - (start - around.getBoundingClientRect().top + around.scrollTop) : window.innerHeight - start;
      const high = Math.max(320, Math.round(room - top - 16));
      setAt((was) => (was.top === top && was.high === high ? was : { top, high }));
    };
    put();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(put);
    watch.observe(el);
    if (around) watch.observe(around);
    return () => watch.disconnect();
  });
  return at;
}

export function Columns({ c, path, top, nameOf, hrefOf, fileHrefOf, onMove, drop, menu, children }: ColumnsProps): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const room = useElementWidth(box, true);
  const all = useMemo(() => wayTo(top, path).filter((dir) => blockedPath(dir) === null).slice(-WAY_MAX), [top, path]);
  const reads = useFolders(c, all);
  // Until a folder is read its column has a middle width.
  const widths = columnWidths(room ?? 0, all.map((dir) => { const rows = stillShown(reads.get(dir), c.rules).entries; return rows ? needOf(rows.slice(0, ROWS).map((e) => e.name)) : 200; }));
  const way = widths.length ? all.slice(-widths.length) : [];
  const wide = widths.reduce((sum, w) => sum + w, 0);
  const at = usePlaceBeside(box, way.length > 0);
  return (
    <div ref={box} className={s.whole} style={{ '--way': `${wide}px`, '--from': `${at.top}px`, '--high': `${at.high}px` } as CSSProperties}>
      {way.length > 0 ? (
        <div className={s.way} data-columns="">
          {way.map((dir, i) => {
            const next = way[i + 1] ?? path;
            const { entries, failed } = stillShown(reads.get(dir), c.rules);
            return (
              <Column
                key={dir}
                dir={dir}
                width={widths[i]!}
                name={nameOf?.(dir) ?? (dir === '/' ? c.name : displayName(dir.slice(dir.lastIndexOf('/') + 1)))}
                rows={entries}
                failed={failed}
                next={next.slice(next.lastIndexOf('/') + 1)}
                hrefOf={hrefOf}
                fileHrefOf={fileHrefOf}
                onMove={onMove}
                drop={drop?.(dir)}
                menu={menu}
              />
            );
          })}
        </div>
      ) : null}
      <div ref={holdsTable} className={s.open} data-open-folder="">{children}</div>
    </div>
  );
}

/** Up and down inside a column, left and right to the next one: the arrow keys of a list of columns. */
function onArrows(e: KeyboardEvent<HTMLElement>): void {
  const row = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-way-column] li a') : null;
  if (!row || e.altKey || e.ctrlKey || e.metaKey) return;
  const column = row.closest<HTMLElement>('[data-way-column]')!;
  const rows = [...column.querySelectorAll<HTMLElement>('li a')];
  const at = rows.indexOf(row);
  const beside = (x: Element | null) => x?.querySelector<HTMLElement>('li [data-way] a, li a[aria-current]') ?? x?.querySelector<HTMLElement>('li a, [data-row-id][tabindex="0"], [data-row-id]');
  const to = e.key === 'ArrowDown' ? rows[at + 1] : e.key === 'ArrowUp' ? rows[at - 1]
    : e.key === 'ArrowLeft' ? beside(column.previousElementSibling) : e.key === 'ArrowRight' ? beside(column.nextElementSibling ?? column.parentElement!.nextElementSibling) : undefined;
  if (!to) return;
  e.preventDefault();
  e.stopPropagation();
  to.focus();
}

function Column({ dir, width, name, rows, failed, next, hrefOf, fileHrefOf, onMove, drop, menu }: { dir: string; width: number; name: string; rows: readonly Entry[] | undefined; failed: boolean; next: string; drop: DropTarget<string> | undefined } & Pick<ColumnsProps, 'hrefOf' | 'fileHrefOf' | 'onMove' | 'menu'>) {
  const t = useStrings(strings);
  const box = useRef<HTMLUListElement>(null);
  // A folder's row is known by its path; a file's row is the column itself.
  const drag = useTableDrag<string>(undefined, drop, (id) => id, () => []);
  const all = useMemo(() => (rows ? inOrder(rows) : undefined), [rows]);
  // The folder that leads on is always among the rows, also in a very big folder.
  const shown = useMemo(() => {
    if (!all || all.length <= ROWS) return all;
    const first = all.slice(0, ROWS);
    const on = all.find((e) => e.name === next);
    return on && !first.includes(on) ? [on, ...first] : first;
  }, [all, next]);
  const known = shown !== undefined;
  useEffect(() => {
    const list = box.current;
    const on = list?.querySelector<HTMLElement>('[data-way]');
    if (!known || !list || !on) return;
    const low = on.offsetTop + on.offsetHeight;
    if (low > list.scrollTop + list.clientHeight) list.scrollTop = low - list.clientHeight / 2;
    else if (on.offsetTop < list.scrollTop) list.scrollTop = on.offsetTop;
  }, [known, next]);
  const inside = shown ? (
    <ul ref={box} className={s.rows}>
      {shown.map((e) => {
        const path = joinPath(dir, e.name);
        const kind = displayKind(e);
        const words = (
          <>
            {kind === 'folder' ? <span className={s.sign} aria-hidden="true"><PixelSign name="folder" size={16} /></span> : <span className={s.sign} aria-hidden="true"><KindSign kind={kind} label="" size={16} /></span>}
            <span data-literal="" title={displayName(e.name)}>{displayName(e.name)}</span>
            {e.dir ? <span className={s.leads} data-yields=""><Icon name="chevron-right" size="sm" tone="muted" /></span> : null}
          </>
        );
        const open = (at: Element) => menu.open({ at, path, entry: e });
        return (
          // The link and the dots inside have the focus; the item hears a right click and "." on them.
          <li key={e.name} {...(e.dir && entryOk(e) ? { 'data-row-id': path, ...drag.rowProps(path, path) } : {})} {...ownMenu(open)} data-asked={menu.asked === path || undefined}>
            {!entryOk(e) || blockedPath(path) !== null
              ? <span className={s.row} data-off="">{words}</span>
              : <Link variant="plain" className={s.row!} href={e.dir ? hrefOf(path) : fileHrefOf(dir, e.name)} {...(e.name === next ? { 'data-way': '', 'aria-current': 'true' as const } : {})}>{words}</Link>}
            <ThingDots name={displayName(e.name)} onMenu={open} />
          </li>
        );
      })}
      {all!.length > ROWS ? <li className={s.note}><TextButton onPress={() => onMove(dir)}>{t('all', { count: all!.length })}</TextButton></li> : null}
    </ul>
  ) : <div className={s.note} aria-busy={!failed}><RowNote>{t(failed ? 'failed' : 'reading')}</RowNote></div>;
  const openHead = (at: Element) => menu.open({ at, path: dir, name });
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrow keys move between the links inside
    <section className={s.column} style={{ inlineSize: width }} aria-label={name} data-way-column="" onKeyDown={onArrows} {...drag.frameProps}>
      {/* As on a row: a right click and "." on the link inside. */}
      <div className={s.head} data-thing-row="" {...ownMenu(openHead)} data-asked={menu.asked === dir || undefined}>
        <h2 title={name}><Link variant="plain" href={hrefOf(dir)} data-literal="">{name}</Link></h2>
        <ThingDots name={name} onMenu={openHead} />
      </div>
      {inside}
      {drag.hint}
    </section>
  );
}
