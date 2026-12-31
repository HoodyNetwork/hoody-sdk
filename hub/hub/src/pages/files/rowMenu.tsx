// The one menu of a file or folder: what it offers, why something is off, and the windows its entries open. The list's rows have
// it (view.tsx), and so has every other place that names a folder: the columns, the path line and the left menu (PathMenu.tsx).
import { openOutside, useStrings, type RowAction, type RowActionEntry } from '@kit';
import { boardPlace } from '@kit/path/links.pure';
import pathStrings from '@kit/path/path.strings.en.json';
import type { useBoardAddEntry } from '../board/links';
import { NameDialog } from './changes';
import type { FilesComputer, FilesComputers } from './data';
import { DeletePlanner } from './DeletePlanner';
import { useHome } from './homeFolder';
import { blockedPath, entryOk, joinPath, type Entry } from './logic';
import type { SayMade } from './made';
import { sideBlock, transferBlock, type DeleteItem, type MountRef, type TransferSide } from './plan';
import deskStrings from './places/desk.strings.en.json';
import { FolderAsk } from './places/FolderAsk';
import frameStrings from './places/frame.strings.en.json';
import { oddOf } from './places/odd';
import { useOutsideUrl } from './reach/reach';
import type { ReadActions } from './ReadActions';
import type { useShareEntry } from './shares/entry';
import { TransferDialog, type TransferKind } from './Transfer';
import transferStrings from './Transfer.strings.en.json';
import strings from './strings.en.json';

/** The windows of one row's menu. `at`: the folder it was opened in; it sends there only. */
export type RowWindow =
  | { kind: 'rename'; entry: Entry; at: string }
  | { kind: 'delete'; items: readonly DeleteItem[] }
  | { kind: 'transfer'; how: TransferKind; entry: Entry; dest: string; from?: string; at: string }
  | { kind: 'ask'; how: TransferKind; items: readonly DeleteItem[]; entry: Entry | null; at: string };

/** The computer as the Board's Put on Board takes it. */
export const boardComputer = (c: FilesComputer) => ({ id: c.id, project: c.project_id, server: c.server_name });

export interface RowMenuOf {
  c: FilesComputer;
  computers: FilesComputers;
  /** The folder the rows are in. */
  path: string;
  /** Beside the places list: Copy and Move ask for the folder where no other side is shown. */
  framed: boolean;
  /** The computer runs and has an address. */
  live: boolean;
  canChange: boolean;
  canCopy: boolean;
  canSeeShares: boolean;
  /** Why nothing changes here, while `canChange` is off. */
  offNow: string;
  side: TransferSide;
  /** The other side is not drawn. */
  alone: boolean;
  /** Why nothing goes to the other side, whatever it is. */
  sideOff: string | null;
  sideName: string;
  read: Pick<ReadActions, 'rowActions'>;
  terminalHere: (() => void) | null;
  boardAdd: ReturnType<typeof useBoardAddEntry>;
  shareEntry: ReturnType<typeof useShareEntry>;
  shareMounts: readonly MountRef[];
  onMove: (path: string) => void;
  open: (window: RowWindow) => void;
}

export function useRowMenu({ c, computers, path, framed, live, canChange, canCopy, canSeeShares, offNow, side, alone, sideOff, sideName, read, terminalHere, boardAdd, shareEntry, shareMounts, onMove, open }: RowMenuOf) {
  const t = useStrings(strings);
  const tt = useStrings(transferStrings);
  const tf = useStrings(frameStrings);
  const td = useStrings(deskStrings);
  const tPath = useStrings(pathStrings);
  const outsideUrl = useOutsideUrl();
  // A change is offered on an entry the Hub can name exactly and address; every delete goes to the planner.
  // The home folder is a place of the computer, wherever it is listed: it is copied like any folder, never moved, renamed or deleted.
  // Which one it is, the computer's agent is asked where something can change and nobody asked yet.
  const home = useHome(c, live && canChange);
  const isHome = (e: Entry) => e.dir && joinPath(path, e.name) === home;
  const changeable = (e: Entry) => canChange && entryOk(e) && !isHome(e) && !blockedPath(joinPath(path, e.name));
  const itemOf = (e: Entry): DeleteItem => ({ path: joinPath(path, e.name), name: e.name, dir: e.dir, size: e.size, modified: e.modified });
  const copyable = (e: Entry) => canCopy && entryOk(e) && !blockedPath(joinPath(path, e.name));
  const offWhy = (e: Entry) => (!canChange && !(canCopy && !copyable(e)) ? offNow : !entryOk(e) ? t('name.lossy') : isHome(e) ? t('home.fixed') : t(`blocked.${blockedPath(joinPath(path, e.name)) ?? 'name'}`));
  const deletable = (e: Entry) => changeable(e) && canSeeShares;
  const deleteWhy = (e: Entry) => (changeable(e) ? t('delete.needsShares') : offWhy(e));
  // The way out for a row that can't be opened here, as a button in it: it stands in the place of the item that is off.
  const oddWay = (e: Entry): RowAction | null => {
    const way = framed ? oddOf(path, e)?.way : null;
    if (way === 'rename' && terminalHere) return { id: 'rename', label: tf('odd.rename'), short: t('action.rename'), icon: 'terminal', inline: true, opens: true, onAction: terminalHere };
    const url = way === 'outside' && live ? outsideUrl(c, joinPath(path, e.name)) : '';
    return url ? { id: 'open', label: tf('odd.outside'), short: tf('odd.tab'), icon: 'external', inline: true, onAction: () => { openOutside(url); } } : null;
  };
  /** No other side to put something on: one pane, or a second one without a computer. */
  const noOther = sideBlock(c.id, path, side) === 'noOther';
  const actions = (e: Entry): readonly RowActionEntry[] => {
    const child = joinPath(path, e.name);
    const why = e.dir ? blockedPath(child) : null;
    // In one pane the other side is not shown: Copy and Move stay in the menu, off, saying how to show it. Beside the places
    // list they ask for the folder instead.
    const transferItems: readonly RowActionEntry[] = (['copy', 'move'] as const).map((how) => {
      // A folder copy walks the folder in its dialog first: the row offers it like a file's.
      const may = how === 'copy' ? copyable(e) : changeable(e);
      const block = !may ? null : transferBlock({ computer: c.id, path: child, dir: e.dir }, side);
      if (framed && noOther) return { id: how, label: tf(`to.${how}`), icon: how === 'copy' ? ('copy' as const) : ('arrow-right' as const), opens: true, isDisabled: !may, ...(may ? {} : { disabledReason: offWhy(e) }), onAction: () => open({ kind: 'ask', how, items: [itemOf(e)], entry: e, at: path }) };
      const off = !may ? offWhy(e) : sideOff !== null ? sideOff : block === 'noOther' && alone ? t('view.twoFirst') : block ? tt(`block.${block}`) : null;
      return { id: how, label: sideName && framed ? td(`side.${how}`, { name: sideName }) : tt(`action.${how}`), icon: how === 'copy' ? ('copy' as const) : ('arrow-right' as const), isDisabled: off !== null, ...(off ? { disabledReason: off } : {}), onAction: () => open({ kind: 'transfer', how, entry: e, dest: side.path ?? '/', at: path }) };
    });
    const out = oddWay(e);
    const place = boardPlace(child, e.dir);
    const items: readonly RowActionEntry[] = [
      ...(e.dir ? [{ id: 'open', label: t('action.open'), icon: 'arrow-right' as const, isDisabled: !!why, ...(why ? { disabledReason: t(`blocked.${why}`) } : {}), onAction: () => onMove(child) }] : []),
      ...read.rowActions(e, {
        // A folder tile, a text file in the editor tile, a picture, sound or video at its own address; a PDF goes by its folder
        // (boardPlace). Not for a name the listing could not read or a folder core cannot address; the Board hides it where it
        // cannot keep the path.
        board: entryOk(e) && !why
          ? boardAdd(boardComputer(c), { program: 'files', open: place.open }).map((x) => ({ ...x, label: tPath(place.instead ? 'board.folder' : 'board'), description: tPath(place.instead ? 'board.folder.is' : 'board.is') }))
          : [],
        path: [{ id: 'copy-path', label: tPath('path'), icon: 'copy' as const, inPlace: true,isDisabled: !entryOk(e), ...(entryOk(e) ? { copy: child } : { disabledReason: t('name.lossy') }), onAction: () => undefined }],
      }),
      ...(e.dir && entryOk(e) ? shareEntry(c, child, 'row', computers.rows ?? [], shareMounts) : []),
      '-' as const,
      ...transferItems,
      { id: 'rename', label: t('action.rename'), icon: 'pen' as const, key: 'F2', isDisabled: !changeable(e), ...(changeable(e) ? {} : { disabledReason: offWhy(e) }), onAction: () => open({ kind: 'rename', entry: e, at: path }) },
      '-' as const,
      { id: 'delete', label: t('action.delete'), icon: 'trash' as const, key: 'Delete', tone: 'danger' as const, opens: true, isDisabled: !deletable(e), ...(deletable(e) ? {} : { disabledReason: deleteWhy(e) }), onAction: () => open({ kind: 'delete', items: [itemOf(e)] }) },
    ];
    if (isHome(e)) return items.filter((x) => x === '-' || !['move', 'rename', 'delete'].includes(x.id));
    return out ? [out, ...items.filter((x) => x === '-' || x.id !== out.id)] : items;
  };
  return { actions, itemOf, changeable, copyable, deletable, offWhy, noOther, home };
}

/** The open window of a row's menu. One that asks where several items go (`entry` null) belongs to the list. `onLeft`: the item was
 *  renamed (to `now`), moved or deleted from here; a window closed without that never says so. */
export function RowWindows({ c, window: w, taken, sayMade, onWindow, onOpenStorage, onLeft, onClose }: { c: FilesComputer; window: RowWindow; taken: readonly string[]; sayMade: SayMade; onWindow: (window: RowWindow) => void; onOpenStorage: () => void; onLeft?: (now: string | null) => void; onClose: () => void }) {
  if (w.kind === 'rename') return <NameDialog c={c} parent={w.at} entry={w.entry} taken={taken} onDone={(name) => onLeft?.(name)} onClose={onClose} />;
  if (w.kind === 'delete') return <DeletePlanner c={c} items={w.items} onOpenStorage={onOpenStorage} onDone={() => onLeft?.(null)} onClose={onClose} />;
  if (w.kind === 'transfer') return <TransferDialog kind={w.how} c={c} folder={w.from ?? w.at} entry={w.entry} destFolder={w.dest} onMade={(how, name, op, dest) => { sayMade(how, [{ name, op }], dest); if (how === 'move') onLeft?.(null); }} onClose={onClose} />;
  const { entry } = w;
  return entry ? <FolderAsk how={w.how} c={c} folder={w.at} items={w.items} onPick={(dest) => onWindow({ kind: 'transfer', how: w.how, entry, dest, at: w.at })} onClose={onClose} /> : null;
}
