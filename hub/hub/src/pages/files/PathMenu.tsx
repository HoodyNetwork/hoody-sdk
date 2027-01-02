// The list's own menu for a folder or file that stands somewhere else: in a column, in the path line, in the left menu. The entries,
// the reasons and the windows are the list's (rowMenu.tsx, ReadActions.tsx), told which folder the thing is in.
import { ActionMenu, useGo, useStrings, type RowActionEntry } from '@kit';
import { computerHandle } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBoardAddEntry } from '../board/links';
import { hasAddress, isPaused, stateOf, useCanChange, useCanSeeShares, useFolder, useKnownMounts, useListHold, type FilesComputer, type FilesComputers } from './data';
import { links } from './hrefs';
import { blockedPath, displayName, joinPath, parentOf, type Entry } from './logic';
import { useSayMade } from './made';
import type { PathAsk } from './pathAsk';
import columnStrings from './places/columns.strings.en.json';
import { InFrame, PreviewSlot, useReadOnly } from './places/frame';
import placeStrings from './places/strings.en.json';
import { useReadActions } from './ReadActions';
import { boardComputer, RowWindows, useRowMenu, type RowWindow } from './rowMenu';
import { useShareEntry } from './shares/entry';
import strings from './strings.en.json';

export interface PathMenuProps {
  c: FilesComputer;
  computers: FilesComputers;
  ask: PathAsk | null;
  /** The folder that is open: its menu does not offer to open it. */
  here?: string | undefined;
  /** The folders on screen: a finished copy into another one is said. */
  onScreen: readonly string[];
  onClose: () => void;
  onMove: (path: string) => void;
  /** Opens a file in its folder. */
  onFile?: (folder: string, name: string) => void;
  /** A folder this menu renamed (`now`), moved or deleted (null) is no longer at `was`. */
  onGone?: (was: string, now: string | null) => void;
  /** A window of it is open. */
  onBusy?: (on: boolean) => void;
}

const NO_SIDE = { computer: undefined, running: false, path: null, listed: false };
const NOTHING: readonly Entry[] = [];

export function PathMenu(p: PathMenuProps) {
  return p.ask ? <InFrame value><PreviewSlot value={null}><One key={`${p.c.id}|${p.ask.n}`} {...p} ask={p.ask} /></PreviewSlot></InFrame> : null;
}

function One({ c, computers, ask, here, onScreen, onClose, onMove, onFile, onGone, onBusy }: PathMenuProps & { ask: PathAsk }) {
  const t = useStrings(strings);
  const tp = useStrings(placeStrings);
  const tc = useStrings(columnStrings);
  const go = useGo();
  const whole = ask.path;
  const top = whole === '/';
  const folder = parentOf(whole);
  const leaf = whole.slice(whole.lastIndexOf('/') + 1);
  const state = stateOf(c);
  const live = state === 'running' && hasAddress(c);
  const blocked = blockedPath(folder);
  // Of "/" too: "Find in this folder" there offers the folders in it, and reads them from here.
  const read = useFolder(c, folder, live && !blocked);
  // The menu acts on what it was opened on.
  useListHold(c.id, folder, () => ask.isOpen);
  const listed = read.isError ? undefined : read.data?.entries;
  const taken = useMemo(() => (listed ?? NOTHING).map((e) => e.name), [listed]);
  const found = top ? undefined : listed?.find((e) => e.name === leaf) ?? ask.entry;
  // Not listed yet: what only reads works by its path alone, what changes it waits for the folder's answer.
  const entry: Entry = found ?? { name: leaf, dir: true, size: null, modified: null, lossy: false };

  const mayChange = useCanChange();
  const readOnly = useReadOnly()(c.id, folder);
  const canCopy = mayChange && live && !!found;
  const canChange = canCopy && !readOnly;
  const offNow = !mayChange ? t('changes.off')
    : !live ? (state === 'running' ? t('st.noAddress') : t(state === 'stopped' ? (isPaused(c) ? 'st.paused' : 'st.stopped') : state === 'starting' ? 'st.starting' : 'st.attention', { name: c.name }))
      : blocked ? t(`blocked.${blocked}`)
        // Read only holds back a change, not a copy: with the item known, a copy is on and only the others say this.
        : found ? t('changes.folderReadOnly')
          : read.isPending ? tc('reading') : read.isError ? tc('failed') : t('pr.gone');
  const [open, setOpen] = useState<RowWindow | null>(null);
  // A window of this menu took the thing away (renamed: `now`): followed once the folder's own list shows it.
  const [left, setLeft] = useState<{ now: string | null } | null>(null);
  useEffect(() => {
    if (!left || !listed || listed.some((e) => e.name === leaf)) return;
    setLeft(null);
    onGone?.(whole, left.now !== null && listed.some((e) => e.name === left.now) ? joinPath(folder, left.now) : null);
  }, [left, listed, leaf, folder, whole, onGone]);
  const busy = open !== null;
  useEffect(() => {
    if (!busy) return undefined;
    onBusy?.(true);
    return () => onBusy?.(false);
  }, [busy, onBusy]);

  // The top folder is in no other one: its own entries are those of an open folder.
  const reads = useReadActions({ c, path: top ? whole : folder, canChange, onMove, taken });
  const boardAdd = useBoardAddEntry();
  const shareEntry = useShareEntry();
  const shareMounts = useKnownMounts(c, false);
  const sayMade = useSayMade(c, onScreen);
  const { actions } = useRowMenu({
    c, computers, path: folder, framed: true, live, canChange, canCopy, canSeeShares: useCanSeeShares(), offNow, side: NO_SIDE, alone: true, sideOff: null, sideName: '',
    read: reads, terminalHere: canChange ? reads.terminalHere : null, boardAdd, shareEntry, shareMounts, onMove, open: setOpen,
  });
  const ofTop = (): readonly RowActionEntry[] => [
    { id: 'open', label: t('action.open'), icon: 'arrow-right', onAction: () => onMove(whole) },
    ...boardAdd(boardComputer(c), { program: 'files', open: { view: 'folder', path: whole } }),
    { id: 'copy-path', label: t('path.copy'), icon: 'copy', copy: whole, onAction: () => undefined },
    '-',
    { id: 'find-in', label: t('action.findBelow'), icon: 'search', opens: true, onAction: () => reads.findBelow('') },
    ...reads.runHereItems(),
  ];
  const fixed = ask.place;
  const items = (top ? ofTop() : actions(entry))
    .filter((x) => x === '-' || !((x.id === 'open' && whole === here) || (fixed && ['move', 'rename', 'delete'].includes(x.id))))
    // A file opens where a press on it does: in its own folder.
    .map((x) => (x !== '-' && x.id === 'preview' && onFile ? { ...x, onAction: () => onFile(folder, leaf) } : x));
  const manage = fixed?.manage;
  const name = ask.name ?? (top ? tp('disk', { name: c.name }) : displayName(leaf));
  const at = useRef(ask.at);
  return (
    <>
      <ActionMenu
        trigger={null} anchor={at} isOpen={ask.isOpen} onOpenChange={(on) => { if (!on) onClose(); }} label={tp('more', { name })} about={{ name, ...(entry.dir ? { sign: top ? 'disk' as const : 'folder' as const } : {}) }}
        items={items} {...(manage ? { footer: [{ id: 'manage', label: tp('manage'), icon: 'settings' as const, onAction: () => go(manage) }] as const } : {})}
      />
      {open ? <RowWindows c={c} window={open} taken={taken} sayMade={sayMade} onWindow={setOpen} onOpenStorage={() => { setOpen(null); go(links.storage(computerHandle(c), c.id)); }} onLeft={(now) => setLeft({ now })} onClose={() => setOpen(null)} /> : null}
      {reads.overlay}
    </>
  );
}
