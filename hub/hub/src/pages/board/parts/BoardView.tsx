// The Board view: the strip, the tile grid (or one tile at a time with chips), focus
// mode, the picker, arranging by mouse, touch and keyboard, and the notice band.
//
// Contract, in plain words:
//   - Only the active Board's live tiles have frames; switching Boards or realms unmounts the old frames (the page
//     remounts per core generation). Maximise and one-at-a-time keep the other frames mounted but hidden and inert.
//   - Width never changes the saved layout. A Board pages when its layout does not give every tile 240 x 160 here, and a
//     Fit Board past 4 tiles always: pages of the reading order, as many tiles a page as fit at 240 x 160 (4, 2 or 1,
//     model/geom.ts boardPages), the page following the active slot. At 1 a page, and on a phone, that is one tile at a
//     time (chips). Tiles off the page stay mounted, hidden and inert. A new tile on a Board that pages goes last.
//   - An approval is never out of reach: a Bot tile whose approval waits (core useBotsAwaitingDecision) while it is out of
//     sight (off the page, behind the one tile shown, behind a maximised tile: paging.ts offScreen, the same rule that hides
//     it) is named by the Waiting control in the chips row (BoardWaiting; the row comes with a maximised tile too). Show
//     brings it on screen and into view; it never moves focus. Nothing decides on the Board: a waiting Bot tile says what
//     waits and opens the Bot in Bots, where its card decides. No page flips by itself. Its chip carries the Needs you
//     mark, and one polite line says when one goes out of sight.
//   - Keys are declared once with usePageShortcuts (listed in ? and the palette). A parent-key message is accepted
//     only from a tile's own frame window AND its address's origin; anything else is ignored silently.
//   - While a divider or a tile is dragged, a shield covers every frame, and another tab's write waits (hold).
//   - Copy link and ↗ use the share address (no Board options, no token); Export writes the Board only.
import { botKeyOf, capture, computerState, errorInfo, maskAddress, save, useBotsAwaitingDecision, useCurrentComputer, useRealms, realmLabel, type WatchedBot } from '@core';
import {
  Band, Button, ConfirmDialog, Dialog, Skeleton, TextField, showToast, useChromeHidden, openShortcutsSheet, useGateArm, useIsPhone, useMedia, usePageLink, useServedPageLink, usePageShortcuts,
  useWindow, useSearchParam, ActionMenu, IconButton, MenuThumb, PRESS_HOLD_MS, Splitter, cx, followPageLink, hubLanguage, useGo, type MenuAction, type MenuEntry, type MenuList, type PageShortcut, type TabsEditHandle, lazyPanel,
  closeAskDockKeepingStart, Faq, EmptyState, useInPageBox, useLocationEntry, tilePageAt, usePageTiles,
} from '@kit';
import type { PageHold } from './HubPageTile';
import { pageFaq } from '../faq';
import { ADD_WAIT_MS, useAddLinks, type AddLinks } from './addLinks';
import { useAppLink, type AppLink, type AppRequest } from './appLink';
import { AppOpening } from './AppOpening';
import { holdPresses } from './pressHold';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { computersAt, computersDomain, handleOf, useBoardComputers, useExpiredComputers, type BoardComputer } from '../computers';
import { useBoards, type BoardsApi, type LockedRefusal, type UPDATING } from '../data';
import {
  activeBoard, addTile, applyPreset, boardSlots, closeSlot, copyName, createBoard, duplicateBoard, equaliseBoard, filledCount,
  focusSlot, focusToward, importBoard, isRefusal, MAX_BOARDS, MAX_SLOTS, moveSlot, nextSession, onActive, pushRecent, renameBoard, reorderBoard,
  resizeActive, setActiveBoard, setBoardRatio, setKeepLoaded, setTile, splitAt, stepBoard, boardByNumber, swapSlots, swapToward, toggleMax, splitEnd, splitSideFor, PAGE_MAX,
  isPortTile, isProgramTile, isRetiredTile, findTileSlot, tileComputer, clearRecents, dropRecent, restoreRecents, type Board, type RealmBoards, type Refusal, type Tile as TileKind, type TileRef,
  boardFor, keyedAddTile, type KeyedAdd, moveTileToBoard, NAME_MAX, type MoveTarget, isBotTile, isUrlTile, showSlot,
} from '../model/boards';
import { changedPick, pickEdit, sameTile } from './changePick';
import { boardPages, dividers, dropZone, fits, PAD, pageCapacity, pageHeir, ratioLabel, readingOrder, tileBoxes, type Box, type Divider as Split } from '../model/geom';
import { navLayoutAt, nextWaiting, offScreen, overflowsAt, pagedAt } from '../paging';
import { useTargetWindow } from './useTargetWindow';
import { BoardWaiting } from './BoardWaiting';
import { DockWatch } from './layoutWatch';
import { dockOver, measuredIn, revealInSeen, shownEnough, useOutOfView } from './outOfView';
import { parseRealmBoards, toStored } from '../model/persist';
import { boardHeight, layoutFits, presetFitsIn, scrollStyles, useFollowActive, useScrollEntry, setBoardMode } from '../scroll';
import { dragRatio, equalise, isSlot, nodeAt, PRESETS, PRESET_CELLS, PRESET_SLOTS, setRatio, slots, type Path, type Preset, type Side, type SplitNode } from '../model/tree';
import { useBoardPower } from './lifecycle';
import { hiddenSenderHold, useComputerLinks, useHeldFromLinks } from './computerLinks';
import { useT, type T } from './text';
import s from './board.module.css';
import { Chips, chipDropAt } from './Chips';
import { watchBodyPress } from './bodyPress';
import { arrange as applyArrangement, blank, layoutLink, layouts, readyFor, type Layout } from './arrange';
import { PageLead } from '@kit/look';
import { ReadyLayouts, type ReadyProps } from './ReadyLayouts';
import start from './ready.module.css';
import { boardTarget } from '../termSessions';
import { EmptySlot, type QuickTerminal } from './EmptySlot';
import type { FirstStep } from './FirstTile';
import type { FrameHandle, FrameState } from './Frame';
import { Picker, type PickerStep } from './Picker';
import type { SshPrefill } from './SshForm';
import { idTail } from '../../ai/links';
import { boardAddPath, convTile, convTileUrl, fileTile, hubOrigin, isNewTerminal, links, newConvTile, openTile, parseConnectSsh, pressCounts, programViewPath, tileConv, type BoardKey } from '../links';
import { hubPageOf, hubPageTile } from '../hubPage.pure';
import { newTerminalNumber, readLiveFor } from '../addNew';
import { CATALOG, startView } from '../embed/catalog';
import { NEW_BOARD_DROP, Strip, stripDropAt } from './Strip';
import { Broadcast } from '../broadcast/Broadcast';
import { recentScope } from './recentUndo';
import { useSampleBoard } from './Sample';
import { BoardTile, steadyInfos, type TileActs } from './BoardTile';
import { putDivider, putPlace } from './livePlaces';
import { fileAddresses, FileOpensReads, useFileOpens } from './fileOpens';
import { useHubScheme } from './scheme';
import { boardHtml, htmlFileName, htmlTile, type HtmlText } from '../boardHtml';
import { boardDefaults, boardInfo, browserTarget, browserViewMenu, shellShown, shellTarget, terminalMenu, tileName, wantsRest, type TileInfo } from './tileInfo';
import { sessionName } from './tileInfo.pure';
import { RestartDialog } from './RestartDialog';
import { ShellDialog } from './ShellDialog';
import { DevToolsDialog, type DevToolsTarget } from './DevToolsDialog';
import { MoveTileDialog, type MoveCapture } from './MoveTileDialog';
import { ClosedBoardsDialog, closeText, restoreText, useOneAtATime } from './ClosedBoardsDialog';
import { useClosedBoards, type ClosedRefusal } from '../closed';
import { tilesShowing, type ShellAt, type ShellTarget } from './shellChange';
import { useCatalog } from './useCatalog';
import { refusedParams } from '../embed/options';
import { changedCount, type Saved } from '../options/draft';
// The program Options drawer (rows, preview, themes) arrives the first time it opens; the Board never waits for it.
const OptionsPanel = lazyPanel(() => import('../options/Panel'), 'OptionsPanel');

const DRAG_PX = 4;
// The kit's hold time: its hold bar on the header fills over exactly this wait (kit/controls/pressFeedback.ts).
const TOUCH_HOLD_MS = PRESS_HOLD_MS;
const KEYBOARD_RATIO = 0.7;
const NARROW_TILE = 480;
const SIDES: readonly Side[] = ['left', 'right', 'up', 'down'];
const ARROW: Record<Side, string> = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };
const VIM: Record<Side, string> = { left: 'h', right: 'l', up: 'k', down: 'j' };
const SIDE_KEY: Record<Side, { swap: string; resize: string }> = {
  left: { swap: 'key.swapLeft', resize: 'key.resizeLeft' },
  right: { swap: 'key.swapRight', resize: 'key.resizeRight' },
  up: { swap: 'key.swapUp', resize: 'key.resizeUp' },
  down: { swap: 'key.swapDown', resize: 'key.resizeDown' },
};

const rand = () => Math.random();
/** The DOM id of a Board slot's element (focus and aria targets). */
const domId = (board: string, slot: string) => `board-${board}-${slot}`;
/** By tile id: the page a link in it opened in the Hub last, and the places "Open in this tile" left behind. Outside the view,
 *  which goes when that link leaves the Board; until the next load of the Hub. */
const pageWent = new Map<string, string>();
const pageCame = new Map<string, readonly { readonly path: string; readonly name: string }[]>();
const dividerKey = (d: Split) => d.path.join('') || 'root';
/** Frames to wait for a fresh tile's iframe (or native body) before the keys fall back to the Board. */
const ENTER_TRIES = 30;
/** And at least this long: on a busy machine thirty frames pass before the new tile has mounted its frame. */
const ENTER_WAIT_MS = 3000;
const realmText = (id: string, t: T): string => {
  const n = realmLabel(id);
  return n.kind === 'alias' || n.kind === 'short' ? n.text : n.kind === 'all' ? t('view.allRealms') : t('realm.global');
};

export { ADD_WAIT_MS, TAKEN_KEEP, useAddLinks } from './addLinks';


/** `plainKeys` false: the Board stands inside another page (Home), where a letter meant for that page must not close or add a
 *  tile. Then only Escape and the Ctrl+Alt keys work, and no other key is shown. Every action keeps its button or menu row.
 *  `behind`: something else stands in front of it, so it has no key at all. */
export function BoardView({ behind = false, ...props }: { plainKeys?: boolean; behind?: boolean } = {}) {
  const t = useT();
  // Home may hold the Board, and Home may stand in a tile: there the Board is a word, never a Board in a Board.
  return useInPageBox() ? <EmptyState size="sm" icon="board" title={t('board.inTile')} /> : <Behind value={behind}><WholeBoard {...props} /></Behind>;
}
const Behind = createContext(false);

function WholeBoard({ plainKeys = true }: { plainKeys?: boolean }) {
  const t = useT();
  const api = useBoards();
  const adds = useAddLinks();
  const appLink = useAppLink();
  // A Rename dialog open when the value stopped opening goes with the remount, and its draft with it (the draft and the
  // Board's name are that value): the person is told the name they typed was not kept, naming neither.
  // BoardReady reports only its own opens and closes, never a remount.
  const renameOpen = useRef(false);
  const shownGen = useRef(api.lockGen);
  useEffect(() => {
    if (shownGen.current === api.lockGen) return;
    shownGen.current = api.lockGen;
    if (!renameOpen.current) return;
    renameOpen.current = false;
    showToast({ title: t('rename.lost'), tone: 'info' });
  }, [api.lockGen, t]);
  // A close from a BoardReady the lock has already replaced (its rename ending as it unmounts) is not a close the person
  // made: the lock reads the rename as open and says it was not kept. Only the BoardReady of the current lockGen closes it.
  const liveGen = useRef(api.lockGen);
  liveGen.current = api.lockGen;
  const onRenaming = useCallback((open: boolean, gen?: number) => {
    if (!open && gen !== undefined && gen !== liveGen.current) return;
    renameOpen.current = open;
  }, []);
  if (!api.ready) return <Skeleton variant="card" />;
  return <BoardReady key={api.lockGen} api={api} adds={adds} appLink={appLink} onRenaming={onRenaming} plainKeys={plainKeys} />; // a value that stops opening drops every dialog and drag (lockGen)
}

/**
 * `strip`: the strip place under the pointer (a Board tab, NEW_BOARD_DROP, or null), taking over from `target`.
 * `chip`: the tile chip under the pointer (another slot's chip, a swap), taking over from `target` too.
 */
interface DragTile { from: string; on: boolean; target: string | null; zone: ReturnType<typeof dropZone>; strip: string | null; chip: string | null }
/** The tile chips row's height: the shell lifts its focus-mode restore button above it. */
const CHIPS_ROW = 44;
// Show waits for what waits in the tile it brings on screen (its Bot read, its line drawn) to bring that into view, up to
// SHOW_WAIT_MS; the tile itself is in view already.
const SHOW_WAIT_MS = 10_000;
/** So soon after the first press, another on the same app is the same wish (a double click): its tile is shown, nothing else. */
const SAME_PRESS_MS = 3000;
/** So long after a press the other tiles of the Board may still be loading, and one of them take the focus by itself. */
const JUST_OPENED_MS = 8000;
let openingSeq = 0;

/** The divider held now. Where it stands while it moves is written straight onto the tiles (livePlaces.ts), not kept here. */
interface DragDivider { div: Split }

function BoardReady({ api, adds, appLink, onRenaming, plainKeys }: { api: BoardsApi; adds: AddLinks; appLink: AppLink; onRenaming: (open: boolean, gen?: number) => void; plainKeys: boolean }) {
  const t = useT();
  const behind = useContext(Behind);
  /** A menu row's key, shown only where that key works. */
  const cap = (key: string) => (plainKeys ? { shortcut: key } : {});
  const { state, apply } = api;
  // Never the bare name `closed`: in a browser it is window.closed when out of scope.
  const closedBoards = useClosedBoards(api);
  const closedOne = useOneAtATime(); // one change of Closed Boards at a time: the dialog's and Close's Undo share it
  const board = activeBoard(state);
  // An app's link (links.ts app), and the step "Add a tile" opens on for it.
  const { waiting: appAsked, openings, setOpenings } = appLink;
  // The slots an app opens in (AppOpening): empty in the saved Board, but taken.
  const openingSlots = useMemo(() => new Set(openings.filter((o) => o.board === board.id).map((o) => o.slot)), [openings, board.id]);
  const [appStart, setAppStart] = useState<FirstStep | null>(null);
  const [appRound, setAppRound] = useState(0);
  const appOn = appAsked?.computer ?? appStart?.computer;
  const inPlace = useRef(false);
  // A ready Board's list of computers was opened: a computer of a further page can be chosen there, so those stay read.
  const [allAsked, setAllAsked] = useState(false);
  // More than one page of computers: the further pages are read once for the whole Board, only while a tile, a waiting Add link, an app's link or an opened list needs them.
  const comps = useBoardComputers((rows) => allAsked || Object.values(board.tiles).some((x) => wantsRest(x, rows)) || adds.queue.some((r) => !rows.some((c) => c.id === r.ref.cid)) || (appOn !== undefined && !rows.some((c) => c.id === appOn)));
  // The computer the top bar shows: the welcome's Open a terminal opens a new terminal there.
  const current = useCurrentComputer();
  // A tile whose computer the whole list lacks: the API leaves a computer whose server's rental ended out of that list,
  // so one read that includes those decides between the subscription card and "deleted or moved" (tileInfo). Read
  // only while such a tile is on the shown Board, never on a timer, and again whenever the computers asked about
  // change (`missing`: their ids): a rental that ends while the Board is open is never judged by an older answer.
  const missing = comps.rows !== null && !comps.failed && comps.complete
    ? [...new Set(Object.values(board.tiles).flatMap((x) => {
        const on = x ? tileComputer(x) : null;
        return on && !comps.rows!.some((c) => c.id === on.computer) ? [on.computer] : [];
      }))].sort().join(',')
    : '';
  const listLacks = missing !== '';
  const ended = useExpiredComputers(missing);
  const retryComputers = () => { comps.retry(); ended.retry(); };
  const scheme = useHubScheme();
  const power = useBoardPower(comps.rows, comps.retry);
  const billingLink = usePageLink('billing');
  const cat = useCatalog();
  const realms = useRealms();
  const phone = useIsPhone();
  const coarse = useMedia('(pointer: coarse)');
  const computersLink = usePageLink('computers');
  const computersServed = useServedPageLink('computers');
  const go = useGo();
  const computerLinks = useComputerLinks(t);
  const heldFromLink = useHeldFromLinks(t);
  const [bParam, setBParam] = useSearchParam('b');
  // A Connect over SSH link (links.ts boardConnectSshLink): its values fill the picker's form once.
  const [connectParam] = useSearchParam('connect');
  const [cComputer] = useSearchParam('computer');
  const [cHost] = useSearchParam('host');
  const [cUser] = useSearchParam('user');
  const [cPort] = useSearchParam('port');
  // Add links taken by useAddLinks: each tile goes on the active Board once.
  const { queue: addQueue, settle: addSettle, done: addDone, told: addTold, dest: addDest } = adds;
  // A first list read that stays unanswered ADD_WAIT_MS while links wait (an app's link too).
  const addWaiting = ((addQueue.length > 0 || appAsked !== null) && comps.rows === null && !comps.failed) || (appAsked !== null && comps.rest === 'reading');
  const [addSlow, setAddSlow] = useState(false);
  // The tile an Add link put on the Board, to enter after the change is drawn (held above the readiness gate).
  const { enter: addEnter, setEnter: setAddEnter } = adds;
  const [sshPrefill, setSshPrefill] = useState<SshPrefill | null>(null);

  // ---- size of the Board area (frames follow the frame, never the viewport) ----
  const areaRef = useRef<HTMLDivElement | null>(null);

  // ---- the Broadcast: one node for the Board's lifetime, so hiding the strip never ends a broadcast ----
  // Broadcast renders into this node (a portal); the node moves into the strip's end slot while the strip is drawn
  // and into a hidden holder when it is not (phones, focus mode). Its Broadcaster lives as long as the Board view.
  const castNode = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const el = document.createElement('span');
    el.className = s.portalNode ?? '';
    return el;
  }, []);
  const castHolder = useRef<HTMLSpanElement | null>(null);
  const castSlot = useCallback((el: HTMLSpanElement | null) => {
    if (!castNode) return;
    const to = el ?? castHolder.current;
    if (to && castNode.parentNode !== to) to.appendChild(castNode);
  }, [castNode]);
  const holdCast = useCallback((el: HTMLSpanElement | null) => {
    castHolder.current = el;
    if (el && castNode && !castNode.isConnected) el.appendChild(castNode);
  }, [castNode]);
  // The view holds the area: its size is the room the Board has (Scroll mode grows the area past it).
  const viewRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const measure = () => setSize((p) => (p && p.w === el.clientWidth && p.h === el.clientHeight ? p : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---- phone keyboard open: the chips hide so the frame keeps the room ----
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const on = () => setKeyboardOpen(vv.height < window.innerHeight * KEYBOARD_RATIO);
    vv.addEventListener('resize', on);
    return () => vv.removeEventListener('resize', on);
  }, []);

  // ---- /board?b=<id>: select that Board, then drop the parameter (an unknown id leaves the active Board) ----
  // With `slot` that tile comes on screen too, on a Board shown already as well: its page, and a maximise moves to it.
  const [slotParam] = useSearchParam('slot');
  useEffect(() => {
    if (!bParam || (slotParam !== undefined && (api.refreshing || api.isRefreshing()))) return;
    const to =state.boards.find((b) => b.id === bParam), slot = String(slotParam);
    if (to?.tiles[slot]) {
      holdPresses();
      const show = () => {
        const refused = apply((st) => {
          const on = activeBoard(st).id === bParam ? st : setActiveBoard(st, bParam);
          return isRefusal(on) ? on : onActive(on, (b) => showSlot(b, slot));
        });
        if (!refused) setAddEnter(slot);
      };
      if (to.id === board.id) show(); else unlessHeld(boardSlots(board), show);
      go(links.board, { replace: true });
      return;
    }
    if (bParam !== board.id && state.boards.some((b) => b.id === bParam)) unlessHeld(boardSlots(board), () => { apply((st) => setActiveBoard(st, bParam)); });
    setBParam(undefined, { replace: true });
    // Only a new link counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bParam, slotParam, apply, setBParam, api.refreshing]);

  // ---- focus mode ----
  const [focus, setFocus] = useState(false);

  // ---- frames: state, reloads, windows (parent keys), focus inside ----
  const [frameStates, setFrameStates] = useState<Record<string, FrameState>>({});
  const [reloads, setReloads] = useState<Record<string, number>>({});
  const frames = useRef(new Map<string, FrameHandle | null>());
  const wins = useRef(new Map<string, { win: Window; origin: string }>());
  const [inside, setInside] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  /** The slot whose open menu shows all it has ("More" was pressed); every menu opens short again. */
  const [menuAll, setMenuAll] = useState<string | null>(null);
  useEffect(() => setMenuAll(null), [menuFor]);
  const [boardMenu, setBoardMenu] = useState(false);
  // The Board shown now, for callbacks that answer later.
  const boardNow = useRef(board);
  boardNow.current = board;
  // A form in the Change dialog was filled in: closing it asks first (as EmptySlot's picker does).
  const [changeFilled, setChangeFilled] = useState(false);
  const [nestedShell, setNestedShell] = useState<ShellTarget | null>(null);
  const broadcastWindow = useWindow('board-broadcast');
  const [closedOpen, setClosedOpen] = useWindow('board-closed');
  // Its address names the realm: gone back to in another one, it does not ask about that realm's Boards.
  const [toClear, askClear] = useTargetWindow<readonly string[]>('board-closed-clear', ([of]) =>
    of === realms.selected && closedBoards.entries.length && !closedOne.busy ? closedBoards.entries.map((entry) => entry.cid) : null);
  const [said, setSaid] = useState({ m: '', n: 0 });
  const surface = useRef<HTMLDivElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [warned, setWarned] = useState(false);

  const realmId = realms.selected;
  const realmName = realmText(realmId, t);
  // Which realm shows: the tile stripe is the computer's own colour; in All realms each tile names its realm.
  const realmCtx = useMemo(() => ({ selected: realmId, rows: realms.rows }), [realmId, realms.rows]);

  const infosWere = useRef(new Map<string, TileInfo>());
  const saved = useMemo(
    () => steadyInfos(infosWere.current, boardInfo(board, { computers: comps.rows, failed: comps.failed, complete: comps.complete, rest: comps.rest, ...(listLacks ? { expired: ended } : {}), cat, domain: computersDomain(), origin: typeof window !== 'undefined' ? window.location.origin : '', scheme, t }, realmCtx)),
    [board, comps.rows, comps.failed, comps.complete, comps.rest, listLacks, ended, cat, scheme, t, realmCtx],
  );
  // A slot an app opens in is called that app, in its chip too, never "Empty".
  const infos = useMemo(() => (openingSlots.size === 0 ? saved : saved.map((i) => {
    const of = i.tile ? undefined : openings.find((o) => o.board === board.id && o.slot === i.slot);
    const label = of?.name ? `${of.name} · ${of.computer.name}` : '';
    return of && label ? { ...i, name: of.name, computerName: of.computer.name, label, title: label } : i;
  })), [saved, openings, openingSlots, board.id]);
  const infoOf = (slot: string) => infos.find((i) => i.slot === slot) ?? null;
  const { items: questions } = useMemo(() => pageFaq(t), [t]);
  // Every tile runs on the computer the top bar names: the heads do not say it again.
  const placeKnown = !!current && infos.every((i) => !i.tile || i.computer?.id === current.container.id);
  // Tiles of one realm: its name on every head would tell none of them apart.
  const realmKnown = new Set(infos.flatMap((i) => (i.realm ? [`${i.realm.name} ${i.realm.tint ?? ''}`] : []))).size < 2;
  const labelOf = (b: Board) => b.name || t('board.main');
  // Only local keys travel in the address. A missing tile never falls back to another tile.
  const addressOf = (slot: string) => [board.id, slot, board.tiles[slot]?.tid ?? 'empty'];
  const selected = (keys: readonly string[]) => {
    if (!keys.length) return infoOf(board.active);
    const [id, slot, tid] = keys;
    if (id !== board.id || !slot || (board.tiles[slot]?.tid ?? 'empty') !== tid) return null;
    return infoOf(slot);
  };
  const [modelFor, modelWindow] = useTargetWindow<string>('board-model', (keys) => {
    const i = selected(keys);
    return i?.newConv ? i.slot : null;
  });
  const [optionsFor, optionsWindow] = useTargetWindow<string>('board-options', (keys) => {
    const i = selected(keys);
    return i && isProgramTile(i.tile) ? i.slot : null;
  });
  if (!optionsFor && nestedShell) setNestedShell(null);
  const setOptionsFor = (slot: string | null) => optionsWindow(slot, ...(slot ? addressOf(slot) : []));
  const [changeFor, setChangeForRaw] = useTargetWindow<{
    slot: string; step: PickerStep; board: string; tile: TileKind | null | undefined;
  }>('board-change', (keys) => {
    const session = keys.length === 1 && keys[0] === 'session';
    const i = selected(session ? [] : keys);
    const step = session ? 'session' : keys[3] ?? 'program';
    if (!i?.tile || !(step === 'program' || step === 'computer' || (step === 'session' && isProgramTile(i.tile)))) return null;
    return { slot: i.slot, step, board: board.id, tile: i.tile };
  });
  const setChangeFor = (v: { slot: string; step: PickerStep } | null) => {
    if (!v) return setChangeForRaw(null);
    setChangeForRaw({ ...v, board: boardNow.current.id, tile: boardNow.current.tiles[v.slot] }, ...addressOf(v.slot), v.step);
  };
  const [shellFor, setShellFor] = useTargetWindow<{ slot: string; target: ShellTarget }>('board-shell', (keys) => {
    const i = selected(keys);
    const target = i && shellTarget(i);
    return i && target ? { slot: i.slot, target } : null;
  });
  const [restartFor, setRestartFor] = useTargetWindow<ShellTarget>('board-restart', (keys) => {
    const i = selected(keys);
    return i && shellTarget(i);
  });
  const [devtoolsFor, setDevtoolsFor] = useTargetWindow<DevToolsTarget>('board-devtools', (keys) => {
    const i = selected(keys);
    return i && browserTarget(i);
  });
  const [moving, setMoving] = useTargetWindow<MoveCapture>('board-move', (keys) => {
    const i = selected(keys);
    return i?.tile?.tid ? { tid: i.tile.tid, fromBoardId: board.id, name: i.name } : null;
  });
  const [htmlFor, setHtmlFor] = useTargetWindow<string>('board-html', ([id]) =>
    (!id || id === board.id) && filledCount(board) > 0 ? board.id : null);
  // What either file gives away. The page holds every tile's address, the exported Board only the web addresses in it. Export
  // asks only when somebody could get in by them; where the rules take long to read, it asks with what is sure.
  // One that isn't in the list (another account's) goes by its shortened id: "this computer" would point at the wrong one.
  const computerName = (id: string) => comps.rows?.find((c) => c.id === id)?.name ?? maskAddress(id);
  const htmlOpens = useFileOpens(fileAddresses(infos.map((i) => i.shareUrl)), htmlFor === board.id, computerName, t);
  // An exported Board holds a web tile's address and a program's options word for word.
  const jsonAddresses = fileAddresses(Object.values(board.tiles).flatMap((x) => (isUrlTile(x) ? [x.url] : isProgramTile(x) ? Object.values(x.params ?? {}) : [])));
  const [exporting, setExporting] = useState<{ id: string; asks: boolean } | null>(null);
  const jsonOpens = useFileOpens(jsonAddresses, exporting?.id === board.id, computerName, t);
  const saveExport = () => {
    setExporting(null);
    const doc = { kind: 'hoody-board', v: 1, board: toStored({ v: 1, active: board.id, boards: [board], recents: [] }).boards[0] };
    save(`board-${labelOf(board)}.json`, [JSON.stringify(doc, null, 2)], { maxBytes: 65536 }); // reason: the bytes of the downloaded Board file
  };
  const exportReady = exporting?.id === board.id && !exporting.asks && jsonOpens.settled;
  useEffect(() => {
    if (!exporting) return undefined;
    // Another Board: the press is over.
    if (exporting.id !== board.id) { setExporting(null); return undefined; }
    if (exporting.asks) return undefined;
    const ask = () => setExporting({ id: exporting.id, asks: true });
    if (exportReady) { if (jsonOpens.lines.length) ask(); else saveExport(); return undefined; }
    const late = setTimeout(ask, 1500);
    return () => clearTimeout(late);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one press, answered once: by the read, or by the time it may take
  }, [exporting, exportReady, board.id]);
  // Another page: the press is over too. A Board that stays loaded runs no effect while it is hidden, only this cleanup.
  useEffect(() => () => setExporting(null), []);
  const [renaming, renameWindow] = useTargetWindow<{ id: string; draft: string }>('board-rename', ([id]) =>
    !id || id === board.id ? { id: board.id, draft: labelOf(board) } : null);
  const setRenaming = (next: typeof renaming) => renameWindow(next, board.id);
  const wasRenaming = useRef(false);
  useEffect(() => {
    if (!wasRenaming.current && renaming) onRenaming(true);
    if (wasRenaming.current && !renaming) { onRenaming(false); api.hold(false); }
    wasRenaming.current = !!renaming;
  }, [renaming, onRenaming, api]);
  const [chosen, choose] = useState<string>();
  const currentRow = comps.rows?.find((c) => c.id === (chosen ?? current?.container.id));
  const [readyWindow, setReadyWindow] = useTargetWindow<Layout>('board-layout', ([id]) =>
    id === undefined ? 'site' : layouts.find((layout) => layout === id) ?? null);
  const recipe = useMemo(() => readyFor(board), [board]);
  useSampleBoard({ api, board, rows: comps.rows, rand, openOptions: setOptionsFor });
  const portable = recipe ? layoutLink(recipe) : '';
  const [pickerTarget, pickerWindow] = useTargetWindow<{ slot: string; apps: boolean }>('board-add', (keys) => {
    const apps = keys.at(-1) === 'apps';
    const i = keys.length > (apps ? 1 : 0) ? selected(keys) : infos.find((item) => !item.tile && !openingSlots.has(item.slot));
    if (!i || i.tile || (apps && !currentRow && !comps.rows && !comps.failed)) return null;
    return { slot: i.slot, apps };
  });
  const pickerFor = pickerTarget?.slot ?? null;
  const connect = parseConnectSsh({ connect: connectParam, computer: cComputer, host: cHost, user: cUser, port: cPort });
  const setPickerFor = (slot: string | null) => {
    // A Connect link removes its prefill in one navigation below; an app's link opens the window in its own history entry.
    if (slot && (connect || inPlace.current)) return;
    pickerWindow(slot ? { slot, apps: false } : null, ...(slot ? [board.id, slot, 'empty'] : []));
  };
  const lastPicker = useRef(pickerFor);
  useEffect(() => {
    if (lastPicker.current && !pickerFor) { setSshPrefill(null); setAppStart(null); }
    lastPicker.current = pickerFor;
  }, [pickerFor]);

  // Frames belong to the active Board only: a Board switch forgets the old ones' states. Only a switch: a kept Board
  // shown again runs this effect too, and its frames' load states and an open picker (a Connect still unanswered)
  // are what it had.
  const boardShown = useRef(board.id);
  useEffect(() => {
    if (boardShown.current === board.id) return;
    boardShown.current = board.id;
    setFrameStates({}); setInside(null); setMenuFor(null); setPickerFor(null); setChangeForRaw(null);
  }, [board.id]);

  const full = boardSlots(board).length >= MAX_SLOTS;
  const boardsFull = state.boards.length >= MAX_BOARDS;
  const fullRealmText = realmId === 'all' ? t('board.fullAll') : t('board.fullRealm', { realm: realmName });

  // ---- layout geometry ----
  const [divDrag, setDivDrag] = useState<DragDivider | null>(null);
  const [drag, setDrag] = useState<DragTile | null>(null);
  // The header a pointer holds now: shown at once at the press, before the drag threshold; null otherwise.
  const [pressed, setPressed] = useState<{ slot: string; phase: 'hold' | 'press' } | null>(null);
  const layout = board.layout;
  // The Board pages (past 4 tiles in Fit, or a layout that does not fit here): pages of the reading order, the page
  // following the active slot. Maximised, a Board with room for more than one tile a page shows that tile instead.
  const overflows = phone || (size !== null && overflowsAt({ mode: board.mode, layout }, size.w, size.h));
  const capacity = phone || !size ? 1 : pageCapacity(size.w, size.h);
  const single = overflows && capacity === 1;
  const paging = overflows && size && !single && !board.max ? boardPages(layout, board.active, capacity, size.w, size.h) : null;
  const pager = paging && paging.pages.length > 1 ? paging : null;
  // In Scroll the height grows but the width does not: tiles added one by one can end up too narrow, and even shares may fit.
  const evenFixes = !!paging && !!size && board.mode === 'scroll' && layoutFits(board.mode, equalise(board.layout), size.w, size.h);
  const pageKey = paging ? paging.index + '/' + paging.pages.length + '/' + capacity : '';
  const shown = single ? board.active : board.max;
  // The tiles out of sight: behind the one shown (one at a time, maximised) or off the page on screen. Drawn hidden (inert),
  // and the Waiting control names the waiting ones among them (one rule: paging.ts offScreen).
  const order = readingOrder(layout);
  const off = offScreen(order, shown ?? null, paging ? paging.slots : null);
  // Bot tiles whose approval waits for the person (core's Bot lists, the badge's own reads; a tile's Bot the lists do not
  // show is read on its own): out of sight, the Waiting control names them; their chips carry the Needs you mark either way.
  const watched = useMemo(
    () => infos.flatMap((i): WatchedBot[] => (i.state === 'live' && i.tile && isBotTile(i.tile) ? [{ computer: i.tile.computer, realm: i.tile.realm, bot: i.tile.bot }] : [])),
    [infos],
  );
  const awaiting = useBotsAwaitingDecision(watched);
  // The gates waiting now, for Show's wait (a later frame): the gate id and generation of the Bot a tile shows, '' when none.
  const gatesNow = useRef(awaiting.gates);
  gatesNow.current = awaiting.gates;
  const gateInTile = (tile: TileKind | null | undefined): string => (tile && isBotTile(tile) ? gatesNow.current.get(botKeyOf(tile.computer, tile.realm, tile.bot)) ?? '' : '');
  const waitingSlots = useMemo(
    () => new Set(infos.filter((i) => i.state === 'live' && !!i.tile && isBotTile(i.tile) && awaiting.keys.has(botKeyOf(i.tile.computer, i.tile.realm, i.tile.bot))).map((i) => i.slot)),
    [infos, awaiting],
  );
  // Drawn but still out of view (outOfView.ts): below the fold of a Board in Scroll mode, what waits in a Bot tile scrolled
  // out of its own view, or under the Ask dock. Named as well; Show brings it into view.
  const drawnWaiting = order.filter((x) => waitingSlots.has(x) && !off.has(x));
  const { unseen, poke: pokeUnseen } = useOutOfView(drawnWaiting.map((x) => domId(board.id, x)));
  // A change of the Ask dock (DockWatch, drawn below) measures again; the Board itself is never drawn again for it.
  const onDock = useCallback(() => pokeUnseen(), [pokeUnseen]);
  const outOfSight = new Set([...off, ...drawnWaiting.filter((x) => unseen.has(domId(board.id, x)))]);
  const waitingOff = order.filter((x) => waitingSlots.has(x) && outOfSight.has(x));
  // A Board without chips (a maximised tile, every tile on the page, Scroll mode): while a waiting tile is out of sight
  // (behind the maximised tile, its card below the fold or scrolled away inside its tile), the chips row comes with the
  // control. Stable: the row only takes room, which can hide more but never shows a waiting card out of sight; once
  // every waiting card is in view the row goes and the room it gives back hides none. A Board that scrolls (Scroll mode)
  // keeps the row while any waiting tile is drawn: its tiles grow with the view, so the row going as the person scrolls a
  // card into view would move the tiles (and follow the active tile back), and the row would come again.
  const scrolls = board.mode === 'scroll' && !single && !paging && !board.max;
  // An empty Board on a phone has nothing to switch between: its Boards menu stands in the head instead (phoneBoards).
  const hasChips = (single && !(phone && blank(board))) || !!pager || waitingOff.length > 0 || (scrolls && drawnWaiting.length > 0);
  // The shell's restore button sits above the chips row (44) whenever the chips show.
  useChromeHidden(focus, () => setFocus(false), { lift: hasChips ? CHIPS_ROW : 0 });
  // The area's height: the view's in Fit, one tile at a time or maximised; grown in Scroll from the saved layout, so a
  // divider drag keeps the area still under the pointer.
  const areaH = size ? (single || paging || board.max ? size.h : boardHeight(board.mode, board.layout, size.h)) : 0;
  const boxes: Record<string, Box> = paging ? { ...paging.boxes } : size ? tileBoxes(layout, size.w, areaH) : {};
  const fullBox: Box | null = size ? { left: PAD, top: PAD, width: size.w - 2 * PAD, height: size.h - 2 * PAD } : null;
  const divs = size && !single && !paging && !board.max ? dividers(layout, size.w, areaH) : [];
  // Asked of the Board a change is made on, at the view's size when it is made: another tab's write may have moved the
  // Board since this render (data.ts replays), and a read that was out may answer after a resize.
  const viewNow = useRef({ size, phone });
  viewNow.current = { size, phone };
  const overflowing = (b: Board) => { const v = viewNow.current; return v.phone || (v.size !== null && overflowsAt(b, v.size.w, v.size.h)); };
  // The tile that takes over a closed one: its page's, on a Board that pages.
  const heirOf = (b: Board, slot: string) => { const v = viewNow.current; return !v.phone && v.size !== null && pagedAt(b, v.size.w, v.size.h) ? pageHeir(b.layout, slot, pageCapacity(v.size.w, v.size.h)) : undefined; };
  // What the arrows and swaps move over: the page on screen, otherwise the saved layout.
  const drawn = (b: Board) => { const v = viewNow.current; return !v.phone && v.size !== null ? navLayoutAt(b, v.size.w, v.size.h) : b.layout; };
  useFollowActive(viewRef, { key: board.id + ':' + board.active, box: single || paging || board.max ? undefined : boxes[board.active], viewH: size?.h ?? 0, mode: board.mode, paused: !!drag?.on || !!divDrag });

  // ---- changes (one place for refusals, undo labels and live messages) ----
  // say: the polite line shows these words (the same words again change nothing). sayAgain: a new announcement even in
  // the same words (the line is drawn as a new node: the live region below keys it by `n`).
  const say = (m: string) => setSaid((w) => (w.m === m ? w : { m, n: w.n }));
  const sayAgain = (m: string) => setSaid((w) => ({ m, n: w.n + 1 }));
  // UPDATING has no text of its own: the 'updating' notice band says it (data.ts).
  const refusalText = (r: Refusal | typeof UPDATING): string => (r.refused === 'BOARD_FULL' ? t('board.full') : r.refused === 'BOARDS_FULL' ? fullRealmText : r.refused === 'SESSIONS_FULL' ? t('board.sessionsFull') : r.refused === 'NAME_INVALID' ? t('board.nameInvalid') : '');
  const change = (op: (s: RealmBoards, held: ReadonlySet<string>) => RealmBoards | Refusal, record?: string): boolean => {
    const r = apply(op, record !== undefined ? { record } : {});
    if (r) {
      const text = refusalText(r);
      // A capacity refusal is said once (the Board stays full); a name that cannot be one is said each time it is tried.
      if (text && (!warned || r.refused === 'NAME_INVALID')) { showToast({ title: text, tone: 'info' }); if (r.refused !== 'NAME_INVALID') setWarned(true); }
      return false;
    }
    return true;
  };
  const onBoardOp = (f: (b: Board, taken: Set<string>) => Board | Refusal, record?: string): boolean => {
    const op = (st: RealmBoards, held: ReadonlySet<string>) => onActive(st, f, held);
    // A swap, a move or a layout can draw a tile anew somewhere else: asked first while it holds typed words.
    if (record !== undefined && !sure.current && boardSlots(board).some(holdsWords)) {
      const next = op(state, new Set());
      const gone = isRefusal(next) ? [] : anew(activeBoard(next));
      if (gone.some(holdsWords)) { unlessHeld(gone, () => { onBoardOp(f, record); }); return false; }
    }
    return change(op, record);
  };
  // A tile that becomes another in place (a new conversation once its chat is made, a retired Agent app's Start a
  // conversation): found by its tile id, so a tile moved meanwhile is still the one changed; gone, nothing changes (false).
  // Not an undo step: undoing it would bring back a composer for a chat that exists.
  const replaceTile = (tid: string | undefined, next: TileKind | null): boolean => {
    if (!tid || !next) return false;
    let found = false;
    const ok = onBoardOp((b, taken) => {
      const slot = findTileSlot(b, tid);
      if (!slot) return b;
      found = true;
      return setTile(b, slot, next, rand, { taken, keepTid: true });
    });
    return ok && found;
  };
  // A chat reference names one realm: the Board's, or Global in All realms (as the picker's Agent step).
  const chatRealm = realms.selected === 'all' ? 'global' : realms.selected;

  const focusSurface = useCallback(() => surface.current?.focus({ preventScroll: true }), []);
  // One pending entry at a time: entering, leaving, opening the picker, switching Boards or unmounting cancels it,
  // and it acts only while focus has not gone somewhere of the person's own choosing (another tile, a dialog, a field).
  const entryGen = useRef(0);
  const enterTile = (slot: string) => {
    entryGen.current++;
    const f = frames.current.get(slot);
    if (f) { f.focus(); setInside(slot); } else if (!infoOf(slot)?.tile && !openingSlots.has(slot)) openPicker(slot);
  };
  // Enter a tile whose frame may not be mounted yet (a fresh pick, a tile that just became another): wait up to `tries` frames
  // and, when it waits at all, at least ENTER_WAIT_MS, then fall back to the Board surface (a stopped computer's card has
  // no frame). The request is taken when it is
  // made (`later`: its first try waits one frame), never at its first try: its generation, the focus it began from and
  // its Board. Each try first checks that the request is still the newest, on the same Board, and that focus is
  // unclaimed: where it was when the request was made, on the page body, the page's title, the Board surface, or this
  // tile. The title is where the kit returns focus when the control that opened a picker is gone (the empty slot's Add
  // became the tile): a slow machine runs that return during this wait, and it is never the person's own choice. Focus
  // the person moved elsewhere (another tile, a dialog, a field) wins.
  const enterSoon = (slot: string, tries: number, later = false) => {
    const gen = ++entryGen.current, from = document.activeElement, boardId = boardIdRef.current;
    const until = tries > 0 ? performance.now() + ENTER_WAIT_MS : 0;
    const step = (left: number) => {
      if (gen !== entryGen.current || boardIdRef.current !== boardId) return;
      const a = document.activeElement;
      const title = a instanceof HTMLElement && a.matches('h1[data-hub-title]');
      const unclaimed = !a || a === from || a === document.body || title || a === surface.current || !!document.getElementById(domId(boardId, slot))?.contains(a);
      if (!unclaimed) return;
      const f = frames.current.get(slot);
      if (f?.element()) { f.focus(); setInside(slot); return; }
      if (left > 0 || performance.now() < until) requestAnimationFrame(() => step(left - 1));
      else focusSurface();
    };
    if (later) requestAnimationFrame(() => step(tries));
    else step(tries);
  };
  const leaveTile = (slot: string) => { entryGen.current++; activate(slot); setInside(null); focusSurface(); };
  // The Board menu closed with focus back on its button (Escape, or an item that opened nothing): the keys go to the
  // Board surface, so the Board keys work at once (`s` splits). Focus an item moved elsewhere (a
  // dialog, a field, a press outside, another menu's button) stays there. Checked after the menu's own focus restore,
  // which lands on the menu's button (a press does not focus it first, so the focus at open says nothing). The button
  // is this menu's own: the one open menu's trigger, taken at the close, before the page draws it closed.
  // A Rename chosen in that menu starts the kit's rename in place in those same frames: the field takes focus then, so
  // that close leaves focus alone (it would end the rename before it began).
  const renameChosen = useRef(false);
  const onBoardMenu = (open: boolean) => {
    setBoardMenu(open);
    if (open) return;
    const own = document.querySelector('[aria-haspopup="true"][aria-expanded="true"]');
    const renaming = renameChosen.current;
    renameChosen.current = false;
    // Two frames: the menu's restore runs in a frame of its own, asked for after this close.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const a = document.activeElement;
      if (!renaming && own && a === own && a.getAttribute('aria-expanded') !== 'true' && !a.closest('[role="dialog"]')) focusSurface();
    }));
  };
  // A press on a live tile outside its header and its controls enters the program on its release (bodyPress.ts):
  // one gesture at a time. Only a press that qualifies replaces the current one (a second finger leaves the first
  // finger's press alone; the same pointer pressing again already ended it). The gesture belongs to the Board it
  // started on: a switch ends it, and a release after one enters nothing, even on a duplicated Board whose tile (same
  // slot) React kept. A tile unmounted before the release enters nothing. A touch or pen press that qualifies cancels
  // its compatibility mouse events (the click stays): their mousedown, after the release, would take the focus back to
  // the Board. The entry waits one frame (enterSoon later), with enterSoon's own guards.
  const bodyPress = useRef<(() => void) | null>(null);
  const startBodyEnter = (slot: string) => (e: ReactPointerEvent) => {
    const boardId = boardIdRef.current;
    const next = watchBodyPress(e, e.currentTarget as HTMLElement, !!frames.current.get(slot)?.element(), DRAG_PX, () => {
      bodyPress.current = null;
      if (boardIdRef.current === boardId) enterSoon(slot, 0, true);
    });
    if (!next) return;
    bodyPress.current?.();
    bodyPress.current = next;
    if (e.pointerType !== 'mouse') e.preventDefault();
  };
  useEffect(() => () => { bodyPress.current?.(); bodyPress.current = null; }, [board.id]);
  // true: refused (another tab's value opens), not active.
  const activate = (slot: string): boolean => {
    if (slot === board.active) return false;
    if (apply((st) => onActive(st, (b) => focusSlot(b, slot)))) return true;
    const i = infoOf(slot);
    if (i) say(t('live.active', { label: i.label }));
    return false;
  };

  // ---- approvals waiting out of sight ----
  // Show (the Waiting control): the next waiting tile out of sight comes on screen (that tile active, its page with it; a
  // maximise moves to it, as the arrows move one: model showSlot), scrolled into view with what waits in it. It decides
  // nothing and never moves focus: focus stays where the person left it, and the decision is made in Bots (the tile's
  // Open in Bots). The wait for the tile to draw is one pending entry like enterSoon's: a newer entry or a Board switch
  // cancels it.
  const nextShown = nextWaiting(order, board.active, waitingSlots, outOfSight);
  // true: refused (another tab's value opens), nothing moved.
  const bringOnScreen = (slot: string): boolean => {
    if (apply((st) => onActive(st, (b) => showSlot(b, slot)))) return true;
    const i = infoOf(slot);
    if (i) say(t('live.active', { label: i.label }));
    return false;
  };
  // A chip picked (or its menu opened): its tile becomes the one shown. true: refused, nothing moved.
  const pickChip = (slot: string): boolean => (board.max && !single ? bringOnScreen(slot) : activate(slot));
  // Waiting for the tile is readiness, not a clock: nothing is scrolled before the slot is the active tile and drawn
  // (not inert). The tile comes into view at once; what waits in it (`[data-gate-wrap]`: its line and Open in Bots, drawn
  // once its Bot is read, which a tile below the fold does only once in view) is waited for up to SHOW_WAIT_MS and brought
  // into what the person sees (revealInSeen: above the phone keyboard and the Board's row raised over it; each scroller
  // out from it moves what it can and passes the rest on). A tile the Ask dock drawn over the page still covers
  // (768-1279: the dock does not move the page) is uncovered by closing the dock (its draft is kept; Ask opens it again),
  // said in the polite line; a dock holding a start not taken yet, as it is at that moment, stays open. The wait stops,
  // doing nothing more, on a newer entry, a Board switch, the slot holding another tile, another tile becoming the active
  // one (the effect on board.active below), or the tile no longer waiting.
  const showing = useRef<{ gen: number; slot: string } | null>(null);
  const showWaiting = () => {
    const slot = nextShown;
    // One tile at a time (a phone): the tile only becomes the active one, as a chip pick does; a stored maximise stays.
    if (!slot || (single ? activate(slot) : bringOnScreen(slot))) return;
    const gen = ++entryGen.current, boardId = boardIdRef.current;
    showing.current = { gen, slot };
    const tileAt = boardNow.current.tiles[slot];
    const name = infoOf(slot)?.name || slot;
    const start = performance.now();
    let nudged = false;
    const end = () => { if (showing.current?.gen === gen) showing.current = null; };
    const step = () => {
      if (gen !== entryGen.current || boardIdRef.current !== boardId) return end();
      if (!sameTile(boardNow.current.tiles[slot], tileAt) || gateInTile(tileAt) === '') return end();
      if (performance.now() - start >= SHOW_WAIT_MS) return end();
      if (boardNow.current.active !== slot) { requestAnimationFrame(step); return; }
      const tile = document.getElementById(domId(boardId, slot));
      const drawn = tile && !tile.closest('[inert]') ? tile : null;
      if (!drawn) { requestAnimationFrame(step); return; }
      if (!nudged) { nudged = true; drawn.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
      const wrap = drawn.querySelector<HTMLElement>('[data-gate-wrap]');
      if (!wrap) { requestAnimationFrame(step); return; }
      end();
      // What the measure reads (outOfView measuredIn): the line's Open in Bots, else the line.
      const goal = measuredIn(drawn);
      const underDock = () => {
        const d = dockOver(goal);
        const r = goal.getBoundingClientRect();
        return !!d && r.right > d.left && r.left < d.right && r.bottom > d.top && r.top < d.bottom;
      };
      // Into view first (the tile's own scroller), then a dock still over it is closed: the dock as it is now
      // (closeAskDockKeepingStart reads and closes in one step), never as it was when Show was pressed.
      goal.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      revealInSeen(goal);
      if (underDock() && !shownEnough(goal, { whole: goal !== wrap }) && closeAskDockKeepingStart()) say(t('waiting.dockClosed', { name }));
    };
    requestAnimationFrame(step);
  };
  // The pending Show (showing, its entry and slot): the active tile moving to another slot after the press ends it.
  useEffect(() => {
    const s = showing.current;
    if (s && s.gen === entryGen.current && board.active !== s.slot) { entryGen.current++; showing.current = null; }
  }, [board.active]);
  // ---- picker ----
  // Every picker open cancels a pending entry: the picker's own focus does not count as claimed once
  // it closes, so the entry would otherwise act on a later frame.
  const showPicker = (slot: string | null) => { if (slot !== null) entryGen.current++; setPickerFor(slot); };
  const openPicker = (slot: string) => { activate(slot); showPicker(slot); };
  // Add (the bar's, and the N key) opens the picker on the Board's first empty slot: that slot's own Add names N.
  const firstEmpty = boardSlots(board).find((x) => !board.tiles[x] && !openingSlots.has(x));
  /** The Board's first empty slot, or a new one; null: refused (said by change). */
  const roomFor = (): string | null => {
    if (firstEmpty) return firstEmpty;
    let fresh = '';
    // On a Board that pages, or the add that makes it page, the new slot goes last and earlier tiles keep their page.
    if (onBoardOp((b) => {
      const last = overflowing(b) || (b.mode !== 'scroll' && boardSlots(b).length >= PAGE_MAX);
      const r = last ? splitEnd(b, rand) : splitAt(b, b.active, splitSideFor(b, b.active), rand);
      if (isRefusal(r)) return r;
      fresh = r.slot;
      return r.board;
    }, t('undo.split'))) return fresh;
    return null;
  };
  // true: a picker is open for the add (a slot was there, or the split was made); false: the split was refused.
  const addProgram = (): boolean => {
    const slot = roomFor();
    if (slot === null) return false;
    if (slot === firstEmpty) activate(slot);
    showPicker(slot);
    return true;
  };
  // An app that does not run yet gets its tile at the press, named as the app; the launcher in it opens the app, and the program
  // takes the tile once it has a place (AppOpening.tsx). "Add a tile" is never in between. Pressed again while it opens, its
  // tile is shown; later (it did not start), it is asked for anew in the same tile. False: the Board has no room.
  const openApp = (on: BoardComputer, app: string, name: string, since: number, opens: boolean): boolean => {
    holdPresses();
    const has = openings.find((o) => o.board === board.id && o.computer.id === on.id && o.app === app && openingSlots.has(o.slot));
    const slot = has?.slot ?? roomFor();
    if (slot === null) return false;
    apply((st) => onActive(st, (b) => showSlot(b, slot)));
    if (has && since - has.since < SAME_PRESS_MS) return true;
    setOpenings((all) => [...all.filter((o) => o !== has), { n: ++openingSeq, board: board.id, slot, computer: on, app, name, since, opens }]);
    return true;
  };
  const endOpening = (n: number) => setOpenings((all) => all.filter((o) => o.n !== n));
  const openingIn = (slot: string) => {
    const of = openingSlots.has(slot) ? openings.find((o) => o.board === board.id && o.slot === slot) : undefined;
    if (!of) return undefined;
    return {
      name: of.name,
      body: (
        <AppOpening
          key={of.n}
          of={of}
          onTile={(tile) => {
            change(pickEdit(slot, tile, rand, { board: of.board, tile: null }), t('undo.add', { name: tileName(tile, t) }));
            endOpening(of.n);
            // The keys go to the app only while nothing else was turned to since.
            if (board.active === slot && winNow === undefined) enterSoon(slot, ENTER_TRIES, true);
          }}
          onListed={(listed) => setOpenings((all) => all.map((o) => (o.n === of.n ? { ...o, listed } : o)))}
          onName={(name) => setOpenings((all) => all.map((o) => (o.n === of.n ? { ...o, name } : o)))}
          onAll={() => {
            endOpening(of.n);
            setAppStart({ step: 'program', computer: of.computer.id, tab: 'apps' });
            setAppRound((n) => n + 1);
            showPicker(slot);
          }}
          onEnd={() => endOpening(of.n)}
        />
      ),
    };
  };
  // A tile put into its slot meanwhile (a swap, another tab): the app moves on to an empty one. Its slot or its Board gone: so is it
  // here, and it stays in the list of opened apps.
  useEffect(() => {
    setOpenings((all) => {
      const next = all.flatMap((o) => {
        const b = state.boards.find((x) => x.id === o.board);
        if (!b || !boardSlots(b).includes(o.slot)) return [];
        if (!b.tiles[o.slot]) return [o];
        const free = boardSlots(b).find((x) => !b.tiles[x] && !all.some((p) => p.board === o.board && p.slot === x));
        return free === undefined ? [] : [{ ...o, slot: free }];
      });
      return next.length === all.length && next.every((o, i) => o === all[i]) ? all : next;
    });
  }, [state, openings, setOpenings]);
  // `was`: a Change's Board and the tile it opened on. The edit (changePick.ts pickEdit) checks them on every state it is
  // applied to, a commit's replay on another tab's stored value included.
  const pick = (slot: string, tile: TileKind, verb: 'add' | 'change', was?: { board: string; tile: TileKind | null | undefined }) => unlessHeld([slot], () => {
    const name = tileName(tile, t);
    change(pickEdit(slot, tile, rand, was), t(verb === 'add' ? 'undo.add' : 'undo.change', { name }));
    setPickerFor(null);
    setChangeFor(null);
    setSshPrefill(null);
    // The keys go to the new program at once: typing after a pick never lands on the Board keys.
    enterSoon(slot, ENTER_TRIES, true);
  });
  // The link's values are read once, then the address drops them (the Board keeps only its own `b`), and the picker
  // opens on Connect over SSH, as Add a program would.
  useEffect(() => {
    const pre = connect;
    if (!pre) return;
    // The details wait only for the picker this link opens: a refused add (a full Board) keeps none for a later one.
    const opened = addProgram();
    setSshPrefill(opened ? pre : null);
    const clean = bParam ? links.boardById(String(bParam)) : links.board;
    go(opened ? clean + (bParam ? '&' : '?') + 'win=board-add' : clean, { replace: true });
    // Only a new link counts; the values are read with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectParam]);
  // An app sent here (links.ts app) gets a tile of its own, as from the empty Board's own line. One that runs is placed at
  // once; one that does not is opened first, only after a press in this Hub, and what went wrong is said there. Taken from
  // the address once; a computer not listed yet is waited for, and a list that did not load is said once.
  const appTold = useRef<AppRequest | null>(null);
  const [winNow] = useSearchParam('win');
  useEffect(() => {
    // Another window open here is never closed by it: the link waits until that one is done.
    if (!appAsked || size === null || api.refreshing || api.isRefreshing() || winNow !== undefined) return;
    const on = comps.rows?.find((c) => c.id === appAsked.computer);
    const failed = comps.failed || comps.rest === 'failed';
    if (!on && (failed || (addSlow && (comps.rows === null || comps.rest === 'reading')))) {
      if (appTold.current === appAsked) return;
      appTold.current = appAsked;
      const info = failed && comps.error !== undefined ? errorInfo(comps.error) : null;
      showToast({ title: t(failed ? 'add.listFailed' : 'add.listSlow', { count: 1 }), tone: info?.outcome === 'failed' ? 'error' : 'info', ...(info ? { details: info } : {}), action: { label: t('tile.tryAgain'), onAction: comps.retry } });
      return;
    }
    if (!on && (comps.rows === null || comps.rest === 'reading')) return;
    appLink.settle();
    const { key } = appAsked;
    const opens = pressCounts(appAsked.pressed) || key.startsWith('run:');
    // Its own tile, at once. Only a computer that does not run is started first, in the window, which goes on to the app.
    if (on && computerState(on.status) === 'running') {
      if (!openApp(on, key, appAsked.name, appAsked.pressed || Date.now(), opens) && warned) showToast({ title: t('add.full'), tone: 'info' });
      return;
    }
    // The window takes the place of the link's own history entry, below: Back leads to the page the press was on.
    inPlace.current = true;
    const opened = !!on && addProgram();
    inPlace.current = false;
    if (!on) showToast({ title: t(!comps.complete ? 'add.listPartial' : 'add.notFound'), tone: 'info' });
    // A full Board is said by the first refusal only (change); each link hears its own.
    else if (!opened && warned && isRefusal(splitEnd(board, rand))) showToast({ title: t('add.full'), tone: 'info' });
    setAppStart(opened && on ? { step: 'program', computer: on.id, tab: 'apps', ...(opens ? { app: key } : {}) } : null);
    if (!opened) return;
    setAppRound((n) => n + 1);
    go(links.board + '?win=board-add', { replace: true });
    // The link, the list and the wait are what count; the rest is read with them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appAsked, size === null, api.refreshing, comps.rows, comps.failed, comps.rest, addSlow, winNow]);
  // New Board, sent from another page (links.ts newBoard): once for each history entry.
  const [newParam] = useSearchParam('new');
  const newEntry = useLocationEntry();
  const newTaken = useRef<string | null>(null);
  useEffect(() => {
    if (newParam === undefined || size === null || api.refreshing || api.isRefreshing() || newTaken.current === newEntry) return;
    newTaken.current = newEntry;
    go(links.board, { replace: true });
    unlessHeld(boardSlots(board), () => createNow(true));
    // Only a new link counts; the rest is read with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newParam, newEntry, size === null, api.refreshing]);
  // A first list read unanswered for ADD_WAIT_MS while links wait (the read has no timeout of its own).
  useEffect(() => {
    if (!addWaiting) return; // once said, slow stays: the notice is not repeated, and a later answer settles the links
    const id = setTimeout(() => setAddSlow(true), ADD_WAIT_MS);
    return () => clearTimeout(id);
  }, [addWaiting]);
  // A "new terminal" link waits for its computer's live sessions (readLiveFor, at most ADD_WAIT_MS) so its
  // number is past them, and settles once placed: one read per request; a Board that goes before the read answers adds
  // nothing, and the link waits for the next Board (which reads again), as any waiting link does. While a drag or a
  // rename holds the state (api.isHeld(): set at once by hold(), before any render) no read starts, and an answer that
  // comes during one is dropped: the release reads again, so the merge applyFresh does never lands under a held
  // interaction.
  const isHeld = api.isHeld;
  // A hold belongs to a drag or a rename of this view: when the view goes (the Board stops being ready, or lockGen
  // moves) its dialogs and drags go with it, so its hold goes too, or nothing would merge and no link would read again.
  const releaseHold = api.hold;
  useEffect(() => () => releaseHold(false), [releaseHold]);
  const newReads = useRef(new Map<number, AbortController>());
  useEffect(() => {
    const m = newReads.current;
    return () => { for (const ac of m.values()) ac.abort(); m.clear(); };
  }, []);
  // The terminal goes on one Board: the one the link names, else the one active when its first read starts (kept by
  // useAddLinks, so a later read for the same request keeps it). When the answer comes and that Board is no longer the
  // active one (another Board was chosen, or it is gone), nothing is added and a notice says so.
  function addNewTerminal(n: number, c: BoardComputer, named: string | undefined) {
    if (newReads.current.has(n)) return;
    const dest = addDest.current.get(n) ?? named ?? activeBoard(api.state).id;
    addDest.current.set(n, dest);
    const ac = new AbortController();
    newReads.current.set(n, ac);
    void readLiveFor(c, ac.signal, ADD_WAIT_MS).then((live) => {
      // Gone with its Board, or settled meanwhile (the list stopped showing its computer): nothing more.
      if (ac.signal.aborted || addDone.current >= n) return;
      newReads.current.delete(n);
      // A hold began while the read was out, rendered or not (isHeld reads it at once): read again after the release
      // (the queue effect follows api.held).
      if (isHeld()) return;
      // The number over every Board as stored now, another tab's included (applyFresh merges first; an op that
      // changes nothing writes only what the merge owes). The placement right after runs in the same task on that state.
      // Refused (another tab's value opens): the link stays queued, unsettled, and is read again once that value opens.
      let k: number | null = null;
      if (api.applyFresh((st) => { k = newTerminalNumber(st, c.id, live); return st; })?.refused === 'UPDATING') return;
      addSettle(n);
      if (k === null) { showToast({ title: t('add.noNumber'), tone: 'info' }); return; }
      const session: number = k;
      const view = startView(CATALOG, 'terminal');
      const tile: TileKind = { project: c.project_id, computer: c.id, program: 'terminal', session, ...(view !== undefined ? { view } : {}) };
      let at: string | null = null;
      let moved = false;
      const refused = apply((st, held) => {
        if (activeBoard(st).id !== dest) { moved = true; return { refused: 'NOT_FOUND' } as const; }
        const x = onActive(st, (b, taken) => { const y = addTile(b, tile, rand, taken, overflowing(b), openingSlots); if (isRefusal(y)) return y; at = y.slot; return y.board; }, held);
        return isRefusal(x) ? x : pushRecent(x, tile);
      }, { record: t('undo.add', { name: tileName(tile, t) }) });
      if (moved) { showToast({ title: t('add.moved'), tone: 'info' }); return; }
      if (refused) { if (refused.refused === 'UPDATING') showToast({ title: t('notice.updating'), tone: 'info' }); else showToast({ title: t('add.full'), tone: 'info' }); }
      else if (at) setAddEnter(at);
    });
  }
  // A keyed Add link (Open with): the launch's tile goes on its program board on that computer
  // ("Nano · atlas", found by its key, made when there is none), committed under the cross-tab lock against the stored
  // Boards (data.ts applyLocked), in one undo step on that board (a board made by it goes back to empty). The launch
  // already runs, so a refusal adds and changes nothing and offers its own view: Show it (the single-program view); an
  // add whose store was not seen through is said as not known, with the same Show it.
  function landOnProgramBoard(c: BoardComputer, program: TileRef['program'], session: number, key: BoardKey) {
    const view = startView(CATALOG, program);
    const tile: TileRef = { project: c.project_id, computer: c.id, program, session, ...(view !== undefined ? { view } : {}) };
    const add: KeyedAdd = { for: { c: c.id, k: key.k }, name: `${key.label} · ${c.name}` };
    let at: string | null = null;
    let made: Board | undefined;
    let full = '';
    const from = capture();
    unlessHeld(boardFor(state, add.for)?.id === board.id ? [] : boardSlots(board), () => void api.applyLocked((st, r, held) => {
      const x = keyedAddTile(st, add, tile, r, held, overflowing);
      if (isRefusal(x)) { const b = boardFor(st, add.for); full = b ? labelOf(b) : ''; return x; }
      at = x.slot;
      made = x.made;
      return x.state;
    }, { record: t('undo.add', { name: tileName(tile, t) }), made: () => made }).then((r: LockedRefusal | null) => {
      if (!r) { if (at) setAddEnter(at); return; }
      const words = { name: key.label, computer: c.name, board: full };
      const show = { from, label: t('keyed.show'), onAction: () => go(programViewPath({ handle: handleOf(c), program, session })) };
      if (r.refused === 'NOT_KNOWN') { showToast({ title: t('keyed.unknown', words), tone: 'unknown', action: show /* noDetails: the store was accepted and its answer not seen yet (data.ts NOT_KNOWN); there is no rejection */ }); return; }
      const title = r.refused === 'BOARDS_FULL' ? t('keyed.boardsFull', words) : r.refused === 'BOARD_FULL' ? t('keyed.boardFull', words) : t('keyed.notAdded', words);
      showToast({ title, tone: 'info', action: show });
    }));
  }
  // The oldest waiting link, once a list read proves something: the computer is the realm list's one with that exact
  // id (rows a failed refresh kept still prove it is there); the tile goes where Add to Board puts one (the first empty
  // slot, else a split of the active tile), to recents, with an undo, and gets the keys. A full Board adds nothing and
  // says so for this link. A successful read without the computer: nothing is added, and a notice says so. A failed
  // read, or a first read unanswered for ADD_WAIT_MS, proves nothing: the links wait (the list's own rereads, or Try
  // again, settle them while the Board is open), and one notice covers every link not yet told. Each request settles
  // once (addDone).
  useEffect(() => {
    const r = addQueue[0];
    if (!r || addDone.current >= r.n) return;
    // Where a tile goes depends on whether the Board pages at its size: the link waits for the first measure (this effect
    // runs again on it; the measure effect above sets it in the same commit).
    if (size === null) return;
    // Another tab's value is opening (rendered, or read now before its render): the link waits for it, unsettled (this
    // effect runs again on api.refreshing).
    if (api.refreshing || api.isRefreshing()) return;
    const c = comps.rows?.find((x) => x.id === r.ref.cid);
    // A settled request's live read is dropped with it.
    const dropRead = () => { newReads.current.get(r.n)?.abort(); newReads.current.delete(r.n); };
    // The further pages of a longer list are being read (this effect runs again on them). Until then a row may be one the Board
    // listed before and the list no longer has, so a computer that is there waits too.
    if (comps.rest === 'reading' && !comps.failed) return;
    if (!c) {
      const failed = comps.failed || comps.rest === 'failed';
      if (comps.rows !== null && !failed && !comps.complete) {
        // A longer list: no read of it proves the computer is absent, and rereading it cannot change that.
        dropRead();
        addSettle(r.n);
        showToast({ title: t('add.listPartial'), tone: 'info' });
      } else if (comps.rows !== null && !failed) {
        dropRead();
        addSettle(r.n);
        showToast({ title: t('add.notFound'), tone: 'info' });
      } else if ((failed || addSlow) && addQueue[addQueue.length - 1]!.n > addTold.current) {
        addTold.current = addQueue[addQueue.length - 1]!.n;
        const count = addQueue.length;
        const retry = { label: t('tile.tryAgain'), onAction: comps.retry };
        // A definite read failure is an error with its Details; a slow read, or one that sent nothing (offline), is information.
        const info = comps.error !== undefined ? errorInfo(comps.error) : null;
        showToast(info ? { title: t('add.listFailed', { count }), tone: info.outcome === 'failed' ? 'error' : 'info', details: info, action: retry } : { title: t('add.listSlow', { count }), tone: 'info', action: retry });
      }
      return;
    }
    const ref = r.ref;
    if (isNewTerminal(ref)) { if (!api.isHeld()) addNewTerminal(r.n, c, r.board); return; }
    addSettle(r.n);
    if ('program' in ref && ref.board) { landOnProgramBoard(c, ref.program, ref.session, ref.board); return; }
    const opens = 'program' in ref && ref.open ? openTile(ref.program, ref.open) : null;
    const view = 'program' in ref ? (opens ? opens.view : startView(CATALOG, ref.program)) : undefined;
    // A picture, sound or video: a web tile at the file's own address, never another view in its place.
    const own = 'program' in ref && ref.open?.view === 'page' ? fileTile(c, ref.open.path) : undefined;
    if (own === null) { showToast({ title: t('add.bad'), tone: 'info' }); return; }
    const tile: TileKind = own ? own : 'program' in ref
      ? { project: c.project_id, computer: c.id, program: ref.program, session: ref.session, ...(view !== undefined ? { view } : {}), ...(opens ? { params: opens.params } : {}) }
      : { project: c.project_id, computer: c.id, protocol: 'http', port: ref.port, ...(ref.path !== undefined ? { path: ref.path } : {}), ...(ref.page !== undefined ? { page: ref.page } : {}) };
    let at: string | null = null;
    // apply, not change(): change() says a refusal once per mount; each link hears its own.
    const refused = apply((st, held) => {
      const x = onActive(st, (b, taken) => { const y = addTile(b, tile, rand, taken, overflowing(b), openingSlots); if (isRefusal(y)) return y; at = y.slot; return y.board; }, held);
      return isRefusal(x) || !isProgramTile(tile) ? x : pushRecent(x, tile);
    }, { record: t('undo.add', { name: tileName(tile, t) }) });
    if (refused) { if (refused.refused === 'UPDATING') showToast({ title: t('notice.updating'), tone: 'info' }); else showToast({ title: t('add.full'), tone: 'info' }); }
    else if (at) setAddEnter(at);
    // The queue, the list and the wait are what count; the rest is read with them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addQueue, comps.rows, comps.failed, comps.complete, comps.rest, addSlow, api.held, api.refreshing, size === null]);
  // The keys go to the added tile after the change is drawn (enterSoon follows the Board shown then; the tile went on
  // that Board, the active one). Scheduled by an effect, so StrictMode's second run schedules it again after its
  // cleanup cancelled the first.
  useEffect(() => {
    if (!addEnter) return;
    enterSoon(addEnter, ENTER_TRIES, true);
    setAddEnter(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addEnter]);
  // A page of the Hub sent here (kit pageTileLink): taken from the address once, as an Add link is, and put on the
  // active Board. It names no computer, so nothing is waited for but the Board itself.
  const [pageParam] = useSearchParam('tile');
  const [pageName] = useSearchParam('label');
  const pageEntry = useLocationEntry();
  const pageTaken = useRef('');
  useEffect(() => {
    if (pageParam === undefined || size === null || api.refreshing || api.isRefreshing()) return;
    const key = `${pageEntry}\n${pageParam}`;
    if (pageTaken.current === key) return;
    pageTaken.current = key;
    holdPresses();
    go(bParam ? links.boardById(String(bParam)) : links.board, { replace: true });
    const tile = hubPageTile(hubOrigin(), String(pageParam), pageName === undefined ? undefined : String(pageName));
    if (!tile) { showToast({ title: t(/^\/board(?:[/?]|$)/i.test(String(pageParam)) ? 'board.inTile' : 'add.bad'), tone: 'info' }); return; }
    let at: string | null = null;
    if (onBoardOp((b, taken) => { const y = addTile(b, tile, rand, taken, overflowing(b), openingSlots); if (isRefusal(y)) return y; at = y.slot; return y.board; }, t('undo.add', { name: tileName(tile, t) })) && at) setAddEnter(at);
    // Only a new link counts; the rest is read with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageParam, pageName, pageEntry, size === null, api.refreshing]);
  const allTiles = useMemo(() => state.boards.flatMap((b) => Object.values(b.tiles).filter(isProgramTile)), [state.boards]);
  const boardTiles = useMemo(() => Object.values(board.tiles).filter(isProgramTile), [board.tiles]);
  // The chats this Board holds, by canonical link: the picker's Conversation step marks them "On this Board".
  const boardChats = useMemo(() => Object.values(board.tiles).flatMap((x) => { const r = tileConv(x); return r ? [convTileUrl(hubOrigin(), r)] : []; }), [board.tiles]);
  const onRecent = useMemo(() => ({
    drop: (r: TileRef) => { api.apply((s) => dropRecent(s, r)); },
    clear: () => {
      const before = api.state.recents;
      // The list is this realm's and this account's: its Undo puts it back only there. api.apply writes under whatever
      // the page shows when it runs (data.ts), so the scope is taken now and checked at the press: after a realm,
      // account or Forget switch nothing is restored, and the toast says so.
      const still = recentScope();
      if (api.apply(clearRecents)) return; // refused (the 'updating' band says why): nothing cleared, nothing to undo
      showToast({ title: t('recent.cleared'), action: { label: t('undo.label'), onAction: () => {
        if (!still()) { showToast({ title: t('recent.notRestored'), tone: 'info' }); return; }
        api.apply((s) => restoreRecents(s, before));
      } } });
    },
  }), [api, t]);
  const recentTiles = state.recents.map((tile) => tile.program === 'browser'
    ? { ...tile, view: startView(CATALOG, 'browser')! }
    : tile);
  const pickerBase = {
    computers: comps.rows, failed: comps.failed, complete: comps.complete, error: comps.error, onRetry: comps.retry, recents: recentTiles, known: allTiles, onBoard: boardTiles, onBoardChats: boardChats,
    realmName: realmId === 'all' ? null : realmName, onComputers: computersLink ? () => followPageLink(computersLink, go) : null,
    power, heldFrom: heldFromLink, onRecent, current: currentRow?.id,
  };
  // The welcome's Open a terminal: the Board's own new-terminal Add link on the current computer (as Computers' New
  // terminal), so the tile gets the number past the computer's live sessions and lands as that link's does. Only for a
  // computer the Board's list holds: absent without one, off with the reason while it is not running.
  const quickTerminal: QuickTerminal | null = !currentRow
    ? null
    : computerState(currentRow.status) !== 'running'
      ? { off: t('empty.terminalOff', { name: currentRow.name }) }
      : {
          open: () => {
            // The link names this Board, so the terminal goes here or nowhere.
            const path = boardAddPath(boardTarget(currentRow), { kind: 'terminal', session: 'new' });
            if (path) go(path + '&' + new URLSearchParams({ b: board.id }).toString(), { replace: true, keepScroll: true });
          },
        };
  // The tiles used last that are not on this Board already.
  const recentChips = recentTiles.filter((r) => !boardTiles.some((x) => x.computer === r.computer && x.program === r.program && x.session === r.session)).slice(0, 3).map((r) => ({ tile: r, label: t('tile.label', { name: sessionName(t, r.program, r.session), computer: comps.rows?.find((c) => c.id === r.computer)?.name ?? t('tile.unknownComputer') }) }));

  // ---- tile actions ----
  // A toast's Undo is for the change it names only: the step that change recorded (taken right after it, data.ts
  // undoMark). Once that step is not the newest of the Board active at the press (a later change, another Board,
  // another tab, a realm switch), nothing is undone and the toast says so; it never undoes another step.
  const undoToast = () => {
    const mark = api.undoMark();
    return { label: t('undo.label'), onAction: () => undoBy(() => { if (!api.undoOwn(mark)) showToast({ title: t('undo.notLast'), tone: 'info' }); }) };
  };
  // Undo puts the Board back as it was, but a Hub page that went on to another place meanwhile stays there: where it stands
  // is no step of the Board.
  const undoBy = (run: () => void) => {
    const before = api.undoMark()?.step.board;
    unlessHeld(before ? anew(before) : [], () => {
      const places = new Map(boardSlots(boardNow.current).flatMap((x) => {
        const tile = boardNow.current.tiles[x];
        return tile?.tid && isUrlTile(tile) && hubPageOf(tile.url, hubOrigin()) !== null ? [[tile.tid, tile] as const] : [];
      }));
      run();
      if (places.size === 0) return;
      apply((st) => onActive(st, (b, taken) => boardSlots(b).reduce<Board>((all, x) => {
        const tile = all.tiles[x];
        const now = tile?.tid && isUrlTile(tile) ? places.get(tile.tid) : undefined;
        if (!now || !tile || !isUrlTile(tile) || now.url === tile.url) return all;
        // Its name with it: "Open in this tile" gave it that of another page.
        const { name: _was, ...rest } = tile;
        const kept = setTile(all, x, { ...rest, url: now.url, ...(now.name ? { name: now.name } : {}) }, rand, { taken, keepTid: true });
        return isRefusal(kept) ? all : kept;
      }, b)));
    });
  };
  // Words typed into a Hub page's tile go with the tile: whatever takes the tile away asks first.
  const heldPages = useRef(new Map<string, PageHold>());
  const tilePages = usePageTiles()?.pages ?? [];
  const [dropAsk, setDropAsk] = useState<{ name: string; go: () => void } | null>(null);
  /** The person has just said that the words may go: what runs now asks no second time. */
  const sure = useRef(false);
  const holdsWords = (slot: string): boolean => heldPages.current.get(slot)?.current?.() === true;
  /** The places of the Board shown whose tile `next` no longer has there (read now: a toast asks later than it was drawn). */
  const anew = (next: Board): string[] => {
    const b = boardNow.current;
    return boardSlots(b).filter((x) => next.id !== b.id || next.tiles[x]?.tid !== b.tiles[x]?.tid);
  };
  /** Before another Board opens in place of this one. */
  const beforeOpen = (go: () => void) => unlessHeld(boardSlots(boardNow.current), go);
  const unlessHeld = (slots: readonly string[], go: () => void) => {
    const held = sure.current ? undefined : slots.find(holdsWords);
    if (held === undefined) go();
    else setDropAsk({ name: infoOf(held)?.name ?? '', go });
  };
  const close = (slot: string) => unlessHeld([slot], () => closeNow(slot));
  const closeNow = (slot: string) => {
    const i = infoOf(slot);
    const empty = !i?.tile && !openingSlots.has(slot);
    // On a Board that pages, the next tile of the page takes over, so closing a tile stays on its page.
    if (!onBoardOp((b) => closeSlot(b, slot, heirOf(b, slot)), empty ? t('undo.closeEmpty') : t('undo.close', { name: i?.name ?? '' }))) return;
    // An app that was opening there goes on by itself: it stands in the list of opened apps.
    setOpenings((all) => all.filter((o) => o.board !== board.id || o.slot !== slot));
    showToast({ title: empty ? t('tile.closedEmpty') : i?.state === 'live' ? t('tile.closed', { name: i.name, computer: i.computerName }) : t('tile.closedIdle'), action: undoToast() });
    // It names the key; without it the toast says that the tile is closed and holds Undo.
    if (plainKeys) say(t('live.closed'));
  };
  const reload = (slot: string) => unlessHeld([slot], () => setReloads((r) => ({ ...r, [slot]: (r[slot] ?? 0) + 1 })));
  // A changed terminal (Change shell): every tile of the Board shown now that still is that terminal reloads; a
  // tile replaced since (another program, number or an ssh tile) is left alone (boardNow: the Board shown now).
  const reloadTerminal = (at: ShellAt) => { for (const slot of tilesShowing(boardNow.current.tiles, at)) reload(slot); };
  // Save is one undo step; a running frame reloads once with the new address.
  // A sign-in token typed into a plain option is not stored (storageRefusal): say so instead of dropping it silently.
  const tokenNotice = (params: Saved['params']) => {
    const n = refusedParams(params).length;
    if (n) showToast({ title: t('tile.tokenNotSaved', { count: n }), tone: 'warn' });
  };
  const saveOptions = (slot: string, next: Saved) => {
    const i = infoOf(slot);
    const tile = i?.tile;
    if (!i || !tile || !isProgramTile(tile)) return;
    const { view: _v, params: _p, dropped: _d, ...ref } = tile;
    const updated = { ...ref, ...(next.view !== undefined ? { view: next.view } : {}), ...(Object.keys(next.params).length ? { params: next.params } : {}) };
    if (!onBoardOp((b, taken) => setTile(b, slot, updated, rand, { taken, keepTid: true }), t('undo.options', { name: i.name }))) return;
    const running = i.state === 'live' && !!i.url;
    if (running) reload(slot);
    showToast({ title: running ? t('options.reloaded', { name: i.name }) : t('options.saved', { name: i.name }), action: undoToast() });
  };
  const changedOf = (i: TileInfo): number => (cat && i.tile && isProgramTile(i.tile) ? changedCount(cat, i.tile.program, i.tile.view, i.tile.params ?? {}) : 0);
  const toggleMaximise = (slot: string) => apply((st) => onActive(st, (b) => toggleMax(b, slot)));
  const split = (slot: string, side: Side) => {
    let fresh = '';
    if (onBoardOp((b) => { const r = overflowing(b) ? splitEnd(b, rand) : splitAt(b, slot, side, rand); if (isRefusal(r)) return r; fresh = r.slot; return r.board; }, t('undo.split'))) showPicker(fresh);
  };
  const duplicateTile = (slot: string) => {
    const tile = board.tiles[slot];
    const box = boxes[slot];
    if (!tile) return;
    const side: Side = box && box.width < NARROW_TILE ? 'down' : 'right';
    // A program tile gets the lowest free session, read from the Boards the change is made on (its own label stays the
    // default); every number in use refuses (SESSIONS_FULL) and nothing is added. A web or port tile is the same address again.
    change((st, held) => {
      const session = isProgramTile(tile) ? nextSession(st, tile.computer, tile.program) : 0;
      if (isRefusal(session)) return session;
      const copy: TileKind = isProgramTile(tile)
        ? { project: tile.project, computer: tile.computer, program: tile.program, session, ...(tile.view ? { view: tile.view } : {}), ...(tile.params ? { params: tile.params } : {}) }
        : tile;
      return onActive(st, (b, taken) => { const r = overflowing(b) ? splitEnd(b, rand) : splitAt(b, slot, side, rand); if (isRefusal(r)) return r; return setTile(r.board, r.slot, copy, rand, { taken }); }, held);
    }, t('undo.duplicate', { name: infoOf(slot)?.name ?? '' }));
  };
  // Move to another Board: what moves is captured when the move begins (the tile by its id and its
  // Board), and committed under the cross-tab lock on the Boards as stored, so a tile closed, replaced or moved off
  // meanwhile is refused (moveTileToBoard NOT_FOUND) and nothing moves. Both Boards' undo steps go (one would put the
  // tile back while the other still holds it): the toast's Move back is the way back.
  const openMove = (slot: string) => {
    const tid = board.tiles[slot]?.tid;
    if (tid) setMoving({ tid, fromBoardId: board.id, name: infoOf(slot)?.name ?? '' }, ...addressOf(slot));
  };
  const moveTile = (c: MoveCapture, target: MoveTarget, back = false) => beforeOpen(() => moveTileNow(c, target, back)); // the Board it goes to opens; "Move back" asks for the Board shown then
  const moveTileNow = (c: MoveCapture, target: MoveTarget, back: boolean) => {
    let toId = target.kind === 'board' ? target.toBoardId : '';
    let toName = '';
    const from = capture();
    const named: MoveTarget = target.kind === 'new' ? { kind: 'new', name: [...(target.name ?? '')].slice(0, NAME_MAX).join('') } : target;
    void api.applyLocked((st, r, _held, stored) => {
      const m = moveTileToBoard(st, { tid: c.tid, fromBoardId: c.fromBoardId, target: named, deleted: stored.gone }, r);
      if (isRefusal(m)) return m;
      toId = m.toBoardId;
      const to = m.state.boards.find((b) => b.id === m.toBoardId);
      toName = to ? labelOf(to) : '';
      return m.state;
    }, { clearUndoIds: () => [c.fromBoardId, toId] }).then((r) => {
      if (r?.refused === 'NOT_FOUND') { showToast({ title: t('move.stale', { name: c.name }), tone: 'info' }); return; }
      if (r) { sayLocked(r, fullRealmText); return; }
      if (!toId || !toName) return;
      say(t('live.moved', { name: c.name, board: toName }));
      if (back) showToast({ title: t('move.movedBack', { name: c.name, board: toName }), tone: 'ok' });
      else showToast({ title: t('move.moved', { name: c.name, board: toName }), tone: 'ok', action: { from, label: t('move.back'), onAction: () => moveTile({ tid: c.tid, fromBoardId: toId, name: c.name }, { kind: 'board', toBoardId: c.fromBoardId }, true) } });
      setTimeout(() => focusSurface(), 0);
    });
  };
  const swapWith = (a: string, b: string) => {
    if (onBoardOp((x) => swapSlots(x, a, b), t('undo.swap'))) say(t('live.swapped', { label: infoOf(b)?.label ?? '' }));
  };

  const shellEntry = (i: TileInfo): MenuEntry[] => {
    const target = shellTarget(i);
    return target
      ? [
          { id: 'shell', icon: 'terminal' as const, label: t('tile.shell'), opens: true, onAction: () => setShellFor({ slot: i.slot, target }, ...addressOf(i.slot)) },
          { id: 'restart', icon: 'reload' as const, label: t('tile.restart'), opens: true, onAction: () => setRestartFor(target, ...addressOf(i.slot)) },
        ]
      : [];
  };
  /** A Hub page tile's own steps: back to where it was, and the page its last link opened in the Hub, here instead. */
  const pageSteps = (i: TileInfo): MenuEntry[] => {
    const tid = i.tile?.tid;
    if (i.hub === undefined || !tid) return [];
    const came = pageCame.get(tid) ?? [];
    const last = came.at(-1);
    const within = heldPages.current.get(i.slot)?.back.current?.() ?? null;
    const step = within ?? (last ? () => {
      if (replaceTile(tid, hubPageTile(hubOrigin(), last.path, last.name))) pageCame.set(tid, came.slice(0, -1));
    } : null);
    // A step back can take the form away, and no guard of the page is asked about it.
    const back = step && (() => unlessHeld([i.slot], step));
    const path = pageWent.get(tid);
    const page = path === undefined ? undefined : tilePageAt(tilePages, path);
    const here = path !== undefined && page ? hubPageTile(hubOrigin(), path, page.title) : null;
    const from = i.hub;
    return [
      ...(back ? [{ id: 'page-back', icon: 'arrow-left' as const, label: t('tile.pageBack'), onAction: back }] : []),
      ...(here && page ? [{ id: 'page-here', icon: 'arrow-right' as const, label: t('tile.pageHere', { name: page.title }), onAction: () => unlessHeld([i.slot], () => {
        if (!replaceTile(tid, here)) return;
        pageCame.set(tid, [...came, { path: from, name: i.name }]);
        pageWent.delete(tid);
      }) }] : []),
      ...(back || here ? ['-' as const] : []),
    ];
  };
  const tileMenu = (i: TileInfo): MenuEntry[] => {
    const others = infos.filter((o) => o.slot !== i.slot);
    // Sessions and options belong to the tile programs; a port, a Bot, a script or a web address has neither, so its Duplicate
    // promises no new session.
    const prog = isProgramTile(i.tile);
    // What is reached another way too (a tile is swapped by dragging it, the pages stand in the left menu) waits behind
    // "More", so that Close stays in sight on a full Board.
    const rest: MenuEntry[] = [
      ...others.map((o): MenuEntry => ({ id: 'swap-' + o.slot, icon: 'arrow-right', label: t('tile.swapWith', { label: o.label }), onAction: () => swapWith(i.slot, o.slot) })),
      ...computerLinks(i.computer, power(i.computer)),
    ];
    return [
      ...pageSteps(i),
      { id: 'program', icon: 'apps' as const, label: t('tile.changeProgram'), opens: true, onAction: () => setChangeFor({ slot: i.slot, step: 'program' }) },
      ...(prog ? [{ id: 'session', icon: 'terminal' as const, label: t('tile.changeSession'), opens: true, onAction: () => setChangeFor({ slot: i.slot, step: 'session' }) } as MenuEntry] : []),
      '-',
      { id: 'split-r', icon: 'split-right' as const, label: t('tile.splitRight'), ...cap('S'), isDisabled: full, disabledReason: full ? t('board.full') : undefined, onAction: () => split(i.slot, 'right') },
      { id: 'split-d', icon: 'split-down' as const, label: t('tile.splitDown'), ...cap('V'), isDisabled: full, disabledReason: full ? t('board.full') : undefined, onAction: () => split(i.slot, 'down') },
      { id: 'dup', icon: 'copy' as const, label: t(prog ? 'tile.duplicate' : 'tile.duplicateSame'), isDisabled: full, disabledReason: full ? t('board.full') : undefined, onAction: () => duplicateTile(i.slot) },
      ...(i.tile ? [{ id: 'move', icon: 'board' as const, label: t('tile.moveTo'), ...cap('B'), opens: true, onAction: () => openMove(i.slot) } as MenuEntry] : []),
      '-',
      ...(prog ? [{ id: 'options', icon: 'sliders' as const, label: t('tile.options'), ...cap('O'), opens: true, onAction: () => setOptionsFor(i.slot) } as MenuEntry] : []),
      ...(i.shareUrl ? [{ id: 'copy', icon: 'link' as const, label: t('tile.copyLink'), copy: i.shareUrl, onAction: () => undefined } as MenuEntry] : []),
      ...browserViewMenu(i, t, (next) => saveOptions(i.slot, next)),
      ...terminalMenu(i, t),
      ...shellEntry(i),
      ...(browserTarget(i) ? [{ id: 'devtools', icon: 'browser' as const, label: t('tile.devtools'), opens: true, onAction: () => setDevtoolsFor(browserTarget(i), ...addressOf(i.slot)) } as MenuEntry] : []),
      '-',
      ...(rest.length < 3 || menuAll === i.slot ? rest : [{ id: 'more', icon: 'dots' as const, label: t('tile.more'), stays: true, relists: true, onAction: () => setMenuAll(i.slot) } as MenuEntry]),
      '-',
      { id: 'close', icon: 'x' as const, label: t('tile.close'), ...cap('X'), onAction: () => close(i.slot) },
    ];
  };

  // ---- Boards ----
  // A new Board (New, Duplicate, Import) is committed under the cross-tab lock against the stored Boards (data.ts
  // applyLocked, Open with): the nine-Board cap is checked again on what another tab stored meanwhile.
  const sayLocked = (r: LockedRefusal | null, full: string) => {
    if (r?.refused === 'NOT_KNOWN') showToast({ title: t('board.unknown'), tone: 'unknown' /* noDetails: the store was accepted and its answer not seen yet (data.ts NOT_KNOWN); there is no rejection */ });
    else if (r) showToast({ title: r.refused === 'NOT_ADDED' ? t('board.notAdded') : r.refused === 'BOARDS_FULL' ? full : refusalText(r), tone: 'info' });
  };
  // One press makes one Board: none starts while the last is still being stored, nor in the first moment after it came (a
  // double-click's second press). After a refusal the next press counts at once.
  const making = useRef(false);
  const [made, setMade] = useState(0);
  const newArmed = useGateArm(`made:${made}`);
  const createNew = () => unlessHeld(boardSlots(board), () => createNow());
  // `link`: the press was made on another page (`/board?new=1`), so it cannot be one meant for what stood here before.
  const createNow = (link = false) => {
    if (making.current || (!link && !newArmed())) return;
    making.current = true;
    void api.applyLocked((st, r) => createBoard(st, r, t('board.numbered', { n: st.boards.length + 1 }))).then((r) => {
      if (r === null) setMade((n) => n + 1);
      sayLocked(r, fullRealmText);
    }).finally(() => { making.current = false; });
  };
  const duplicate = (id: string) => unlessHeld(boardSlots(board), () => {
    void api.applyLocked((st, r, held) => {
      const src = st.boards.find((b) => b.id === id);
      return src ? duplicateBoard(st, id, r, copyName(labelOf(src), t('board.copyWord'), st.boards.map(labelOf)), held) : st;
    }).then((r) => sayLocked(r, fullRealmText));
  });
  const exportBoard = () => (jsonAddresses.length ? setExporting({ id: board.id, asks: false }) : saveExport());
  // Download as HTML: a static copy made here, in the browser, from what the Board shows (boardHtml.ts). No request.
  const downloadHtml = async () => {
    setHtmlFor(null);
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const text: HtmlText = {
      saved: t('html.saved', { date }), notSynced: t('html.notSynced'), openHub: t('html.openHub'), openNew: t('tile.openNew'), empty: t('empty.chip'),
      cardHub: t('html.cardHub'), cardNoAddress: t('html.cardNoAddress'), frameHelp: t('html.frameHelp'), safari: t('html.safari'),
    };
    const origin = hubOrigin();
    let ok = false;
    const from = capture();
    try {
      const html = await boardHtml({
        board: labelOf(board), language: hubLanguage(), realm: realmId === 'all' ? null : realmName, hubUrl: origin ? `${origin}/auth/home#${links.board}` : '', text, layout: board.layout,
        tiles: Object.fromEntries(infos.map((i) => [i.slot, htmlTile(i, text)])),
      });
      ok = 'ok' in save(htmlFileName(realmId === 'all' ? null : realmName, state.boards.map(labelOf), state.boards.findIndex((b) => b.id === board.id), now), [html], { maxBytes: 262144 }); // reason: the bytes of the downloaded page (8 tiles at most)
    } catch { ok = false; }
    if (!ok) showToast({ title: t('html.failed', { name: labelOf(board) }), body: t('html.failedBody'), tone: 'error' /* noDetails: the file is made in the browser; no request, so no rejection to show */, action: { from, label: t('html.retry'), onAction: () => { void downloadHtml(); } } });
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    const from = capture();
    let raw: unknown = null;
    try { raw = f.size <= 65536 ? JSON.parse(await f.text()) : null; } catch { raw = null; }
    const doc = raw && typeof raw === 'object' ? (raw as { kind?: unknown; v?: unknown; board?: unknown }) : null;
    const loaded = doc && doc.kind === 'hoody-board' && doc.v === 1 ? parseRealmBoards({ v: 1, active: (doc.board as { id?: unknown })?.id, boards: [doc.board], recents: [] }) : null;
    const b = loaded && loaded.notice === null ? loaded.state.boards[0] : undefined;
    // The fix of a wrong file is another file: the toast's action opens the file chooser again.
    if (!b) { showToast({ title: t('board.notABoard'), tone: 'error', action: { from, label: t('board.chooseFile'), onAction: () => fileInput.current?.click() } }); return; }
    unlessHeld(boardSlots(board), () => {
      void api.applyLocked((st, rr, held) => importBoard(st, b, rr, held))
        .then((r) => sayLocked(r, realmId === 'all' ? t('board.importFullAll') : t('board.importFull', { realm: realmName })));
    });
    // Imported: the new Board opens at once (importBoard makes it active) and its name is announced (live.board), so no toast.
  };
  const switchTo = (op: (st: RealmBoards) => RealmBoards | Refusal) => unlessHeld(boardSlots(board), () => {
    entryGen.current++;
    const r = apply(op);
    if (!r) setTimeout(() => focusSurface(), 0);
  });
  useEffect(() => { say(t('live.board', { name: labelOf(board) })); }, [board.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // An approval waiting in a tile out of sight is said once (politely), by its gate (the tile and the gate's id and
  // generation): a poll, a page step or a resize that shows the same gate again says nothing; a new gate, or the same one
  // asked again, is said. Gates that arrive together are said in one line. Nothing moves and focus stays where it is.
  // After the Board's own line above, so a Board that opens with a tile waiting out of sight says that last.
  const gateOfSlot = (slot: string): string => {
    const tile = infoOf(slot)?.tile;
    return tile && isBotTile(tile) ? awaiting.gates.get(botKeyOf(tile.computer, tile.realm, tile.bot)) ?? '' : '';
  };
  const waitingOffKey = waitingOff.map((x) => x + '\t' + gateOfSlot(x)).join('\n');
  const waitingSaid = useRef<Set<string>>(new Set());
  useEffect(() => {
    const fresh = (waitingOffKey ? waitingOffKey.split('\n') : []).filter((x) => !waitingSaid.current.has(x));
    for (const x of fresh) waitingSaid.current.add(x);
    // sayAgain: each newly said gate is its own announcement, even in the same words as the line before it (the same Bot
    // asked again, with nothing said in between).
    if (fresh.length > 1) { sayAgain(t('waiting.saidMany', { count: fresh.length })); return; }
    const i = fresh[0] ? infoOf(fresh[0].split('\t')[0] ?? '') : null;
    if (i) sayAgain(t('waiting.said', { name: i.name }));
  }, [waitingOffKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close Board: the Board goes to Closed Boards first, then off the strip (closed.ts close). Its
  // toast's Undo makes it again from its entry (restore). A Board with no tile is not kept, so it has no Undo.
  const closeBoard = (id: string) => unlessHeld(id === board.id ? boardSlots(board) : [], () => closeBoardNow(id));
  const closeBoardNow = (id: string) => {
    const b = state.boards.find((x) => x.id === id);
    if (!b) return;
    const name = labelOf(b);
    const from = capture();
    void closedBoards.close(id).then((r) => {
      if ('refused' in r) { showToast(closeText(t, name, r) /* noDetails: an outcome told by its own words, no rejection to show (an unknown one is tone unknown) */); return; }
      const cid = r.cid;
      if (cid === null) { showToast({ title: t('closed.closedEmpty', { name }), tone: 'info' }); return; }
      showToast({ title: t('closed.closed', { name }), action: { from, label: t('undo.label'), onAction: () => beforeOpen(() => { void closedOne.run(() => closedBoards.restore(cid)).then((x) => { if (x) sayRestore(name, x); else showToast({ title: t('closed.busy'), tone: 'info' }); }); }) } });
    });
  };
  // A restore's outcome (the dialog's Restore and Close's Undo alike): a Board that opened says nothing more, unless its
  // entry stayed in the history too.
  const sayRestore = (name: string, r: { readonly entryKept: boolean } | ClosedRefusal) => {
    const said = restoreText(t, name, fullRealmText, r);
    if (said) showToast(said /* noDetails: an outcome told by its own words, no rejection to show (an unknown one is tone unknown) */);
  };
  // Closing the realm's one Board when it is empty would only put an empty Board in its place.
  const closeReason = (b: Board) => (state.boards.length < 2 && filledCount(b) === 0 ? t('closed.lastEmpty') : undefined);
  const scrollEntry = useScrollEntry(board.mode, (next, label) => onBoardOp((b) => setBoardMode(b, next), label));
  // Boards ▾: the Boards' one menu, the same on desktop and phone. Every Board (its tile
  // count; 1-9 switch on desktop), New Board, then the open Board's own rows under its name, then the realm's: Closed
  // Boards…, Export, Import… (refused at 9 Boards, said here first), Keep frames loaded, Keyboard shortcuts… On a phone
  // (no tabs to reorder, no Undo button) it also moves the Board and undoes.
  const tabsRef = useRef<TabsEditHandle>(null);
  // A rename in place on a tab (F2, double-click, or Boards ▾ > Rename) is the rename dialog's twin: open, it is the
  // rename a lock reports as not kept (onRenaming); once its draft differs from the name it holds the state (api.hold),
  // released when it ends. Only the hold it took is released.
  const tabHeld = useRef(false);
  const onTabEditing = (st: { id: string; draft: string } | null) => {
    if (st === null) {
      // With this BoardReady's lockGen: a rename the strip ends as a lock remounts the Board stays open for the lock.
      onRenaming(false, api.lockGen);
      if (tabHeld.current) { tabHeld.current = false; api.hold(false); }
      return;
    }
    onRenaming(true);
    const b = tabBoard(st.id);
    if (!tabHeld.current && b && st.draft !== labelOf(b)) { tabHeld.current = true; api.hold(true); }
  };
  const at = state.boards.findIndex((b) => b.id === board.id);
  const importFull = boardsFull ? (realmId === 'all' ? t('board.importFullAll') : t('board.importFull', { realm: realmName })) : undefined;
  const boardMenuItems: MenuList = [
    {
      id: 'boards',
      select: 'one',
      name: t('boards'),
      current: 'b-' + board.id,
      items: state.boards.map((b, i) => ({ id: 'b-' + b.id, label: labelOf(b) + ' · ' + t('board.tileCount', { count: filledCount(b) }), ...(phone || i > 8 ? {} : cap(String(i + 1))), onAction: () => switchTo((st) => setActiveBoard(st, b.id)) })),
    },
    { id: 'make', items: [
      { id: 'new', icon: 'plus' as const, label: t('board.new'), isDisabled: boardsFull, disabledReason: boardsFull ? fullRealmText : undefined, onAction: createNew },
      { id: 'ready', icon: 'columns' as const, label: t('ready.title'), opens: true, onAction: () => setReadyWindow(recipe ?? 'site', recipe ?? 'site') },
      ...(portable ? [{ id: 'copy-layout', icon: 'link' as const, label: t('ready.copy'), copy: portable, onAction: () => undefined }] : []),
    ] },
    {
      id: 'this',
      ...(state.boards.length > 1 ? { label: labelOf(board) } : {}),
      items: [
        // Desktop: the rename in place on its tab (as F2 there). A phone has no tabs, and a single Board's tab is out of sight
        // (Strip.tsx): there it has its dialog.
        phone || state.boards.length < 2
          ? { id: 'rename', icon: 'pen' as const, label: t('board.rename'), opens: true, onAction: () => { setRenaming({ id: board.id, draft: labelOf(board) }); onRenaming(true); } }
          : { id: 'rename', icon: 'pen' as const, label: t('board.rename'), shortcut: 'F2', onAction: () => { renameChosen.current = true; tabsRef.current?.rename(board.id); } },
        ...(state.boards.length > 1 ? [
          { id: 'left', icon: 'arrow-left' as const, label: t('board.moveLeft'), isDisabled: at <= 0, disabledReason: at <= 0 ? t('board.alreadyFirst') : undefined, onAction: () => change((st) => reorderBoard(st, at, at - 1)) },
          { id: 'right', icon: 'arrow-right' as const, label: t('board.moveRight'), isDisabled: at >= state.boards.length - 1, disabledReason: at >= state.boards.length - 1 ? t('board.alreadyLast') : undefined, onAction: () => change((st) => reorderBoard(st, at, at + 1)) },
        ] : []),
        { id: 'dup', icon: 'copy' as const, label: t('board.duplicate'), isDisabled: boardsFull, disabledReason: boardsFull ? fullRealmText : undefined, onAction: () => duplicate(board.id) },
        { id: 'close', icon: 'x' as const, label: t('board.close'), isDisabled: !!closeReason(board), disabledReason: closeReason(board), onAction: () => closeBoard(board.id) },
        ...(phone ? [{ id: 'undo', icon: 'reply' as const, label: api.undoLabel ? t('layout.undoWhat', { what: api.undoLabel }) : api.undoStale ? t('layout.undoStale') : t('layout.undo'), isDisabled: !api.undoLabel, disabledReason: !api.undoLabel && !api.undoStale ? t('layout.nothingToUndo') : undefined, onAction: () => undoBy(() => api.undo()) }] : []),
      ],
    },
    {
      id: 'realm',
      items: [
        { id: 'closed', icon: 'history' as const, label: t('closed.title'), opens: true, onAction: () => setClosedOpen(true) },
        { id: 'export', icon: 'download' as const, label: t('board.export'), onAction: exportBoard },
        { id: 'html', icon: 'file' as const, label: t('board.html'), opens: true, isDisabled: filledCount(board) === 0, disabledReason: filledCount(board) === 0 ? t('html.empty') : undefined, onAction: () => setHtmlFor(board.id, board.id) },
        { id: 'import', icon: 'upload' as const, label: t('board.import'), opens: true, isDisabled: boardsFull, disabledReason: importFull, onAction: () => fileInput.current?.click() },
      ],
    },
    // The shell keeps the Board loaded and hidden on other pages (view.tsx useKeepPage). A menu row
    // holds no second control, so what it does is said once it is switched.
    {
      id: 'keep',
      select: 'many',
      items: [{ id: 'keep', label: t('board.keepLoaded'), checked: !!state.keep, onAction: () => {
        const on = !state.keep;
        if (!apply((st) => setKeepLoaded(st, on))) showToast({ title: t(on ? 'board.keepLoadedOn' : 'board.keepLoadedOff'), tone: 'info' });
      } }],
    },
    { id: 'help', items: [{ id: 'shortcuts', icon: 'command' as const, label: t('board.shortcuts'), opens: true, ...(phone ? {} : { shortcut: '?' }), onAction: openShortcutsSheet }] },
  ];
  const tabBoard = (id: string) => state.boards.find((b) => b.id === id);
  const tabMenu = (id: string): MenuEntry[] => [
    { id: 'dup', icon: 'copy' as const, label: t('board.duplicate'), isDisabled: boardsFull, disabledReason: boardsFull ? fullRealmText : undefined, onAction: () => duplicate(id) },
    { id: 'close', icon: 'x' as const, label: t('board.close'), isDisabled: !!(tabBoard(id) && closeReason(tabBoard(id) as Board)), disabledReason: tabBoard(id) ? closeReason(tabBoard(id) as Board) : undefined, onAction: () => closeBoard(id) },
  ];

  // ---- Layout menu ----
  const filled = filledCount(board);
  const addReason = full && !firstEmpty ? t('board.full') : null;
  const matches = (p: Preset): boolean => {
    const ids = slots(board.layout);
    if (ids.length !== PRESET_SLOTS[p]) return false;
    const want = applyPreset(board, p, rand);
    return !isRefusal(want) && JSON.stringify(equalise(want.layout)) === JSON.stringify(equalise(board.layout));
  };
  // Grouped: the presets as one choice, headed by the Board's tile count while it shows one (it
  // left the strip: here it explains the disabled presets); Scroll as an on/off; Equalise and Undo. A Board with nothing
  // on it shows no count, however many empty slots it has ("2 of 6" read as tiles); a paged Board says it in its note.
  const tileCount = single || filled === 0 || (paging && pager) ? null : t('board.count', { n: boardSlots(board).length });
  const scrollRow = scrollEntry as MenuAction & { checked: boolean; tone?: 'default' };
  const shownPreset = PRESETS.find((p) => matches(p)) ?? null;
  const layoutMenu: MenuList = [
    {
      id: 'presets',
      select: 'one',
      ...(tileCount ? { label: tileCount } : { name: t('layout') }),
      current: shownPreset ? 'preset-' + shownPreset : null,
      items: PRESETS.map((p) => {
        const tooSmall = filled > PRESET_SLOTS[p];
        const narrow = size ? !presetFitsIn(board.mode, p, size.w, size.h) : false;
        return {
          id: 'preset-' + p,
          label: t('layout.' + p),
          picture: <MenuThumb cells={PRESET_CELLS[p]} />,
          isDisabled: tooSmall || narrow,
          // One sentence for all of them: the menu says a shared reason once.
          disabledReason: tooSmall ? t('layout.tooSmall', { n: filled }) : narrow ? t('layout.tooNarrow') : undefined,
          onAction: () => onBoardOp((b) => applyPreset(b, p, rand), t('undo.preset')),
        };
      }),
    },
    { id: 'mode', select: 'many', name: scrollRow.label, items: [scrollRow] },
    {
      id: 'tidy',
      items: [
        { id: 'equalise', icon: 'columns' as const, label: t('layout.equalise'), ...cap('='), onAction: () => onBoardOp(equaliseBoard, t('undo.equalise')) },
        { id: 'undo', icon: 'reply' as const, label: api.undoLabel ? t('layout.undoWhat', { what: api.undoLabel }) : api.undoStale ? t('layout.undoStale') : t('layout.undo'), ...cap('U'), isDisabled: !api.undoLabel, disabledReason: !api.undoLabel && !api.undoStale ? t('layout.nothingToUndo') : undefined, onAction: () => undoBy(() => api.undo()) },
      ],
    },
  ];

  // ---- frames: focus inside (the keys lock), parent keys ----
  // The lock follows focus into a frame and stays while focus is anywhere on that tile (its header, its buttons);
  // focus anywhere else (another tile, the strip, the shell) ends it.
  const boardIdRef = useRef(board.id);
  boardIdRef.current = board.id;
  /** The active tile is an app opened a moment ago, still on its way. */
  const justOpened = useRef<() => boolean>(() => false);
  justOpened.current = () => openings.some((o) => o.board === board.id && o.slot === board.active && Date.now() - o.since < JUST_OPENED_MS);
  useEffect(() => {
    const check = () => setTimeout(() => {
      const a = document.activeElement;
      let hit: string | null = null;
      // contains, not ===: a conversation tile's FrameHandle is its native body, focus anywhere in it enters the tile.
      for (const [slot, f] of frames.current) if (f && a && f.element()?.contains(a)) hit = slot;
      // A program that loads takes the focus by itself: that never leads away from the app just opened.
      if (hit && justOpened.current() && !frames.current.get(hit)?.element()?.matches(':hover')) { focusSurface(); return; }
      if (hit) { setInside(hit); apply((st) => onActive(st, (b) => focusSlot(b, hit as string))); return; }
      setInside((cur) => (cur && a && document.getElementById(domId(boardIdRef.current, cur))?.contains(a) ? cur : null));
    }, 0);
    window.addEventListener('blur', check);
    window.addEventListener('focus', check);
    document.addEventListener('focusin', check);
    return () => { window.removeEventListener('blur', check); window.removeEventListener('focus', check); document.removeEventListener('focusin', check); };
  }, [apply, focusSurface]);

  const chordRef = useRef<(slot: string, chord: unknown) => void>(() => undefined);
  chordRef.current = (slot, chord) => {
    if (chord === 'escape') { leaveTile(slot); return; }
    const side = ({ left: 'left', right: 'right', up: 'up', down: 'down' } as Record<string, Side>)[String(chord)];
    if (!side) return;
    let to = '';
    apply((st) => onActive(st, (b) => { const x = focusSlot(b, slot) as Board; const n = focusToward(x, side, drawn(x)); to = n.active; return n; }));
    if (to) setTimeout(() => enterTile(to), 0);
  };
  useEffect(() => {
    const on = (e: MessageEvent) => {
      for (const [slot, w] of wins.current) {
        if (e.source !== w.win || e.origin !== w.origin || !w.origin) continue;
        const d = e.data as { type?: unknown; v?: unknown; chord?: unknown } | null;
        if (d && typeof d === 'object' && d.type === 'hoody-parent-key' && d.v === 1) chordRef.current(slot, d.chord);
        return;
      }
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);

  // ---- dragging a tile (header) ----
  // A tile drag's window listeners end with the view (a remount on lockGen): its release then moves nothing. One
  // gesture at a time: it owns its pointer (another finger or a second press is not it), its hold timer and its
  // listeners, and it ends, moving nothing, when the Board under it changes (a keyboard swap, maximise, a close, a
  // layout that stops fitting): the feedback never stays on a slot whose tile changed.
  const endTileDrag = useRef<(() => void) | null>(null);
  const gestureKey = JSON.stringify([board.id, board.layout, board.tiles, board.max, single, pageKey]);
  useEffect(() => { endTileDrag.current?.(); }, [gestureKey]);
  const startTileDrag = (slot: string) => (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, a')) return;
    if (endTileDrag.current) return;
    if (board.max) {
      // No dragging here, but a plain click on the header still enters the program. The click is the same
      // owned gesture: its own pointer only, ended by a cancel, a Board change or the view ending, never a later release.
      const tileRoot = document.getElementById(domId(boardIdRef.current, slot));
      const cpid = e.pointerId;
      const cend = () => {
        if (endTileDrag.current === cend) endTileDrag.current = null;
        window.removeEventListener('pointerup', cup);
        window.removeEventListener('pointercancel', ccancel);
      };
      const cup = (ev: PointerEvent) => { if (ev.pointerId !== cpid) return; cend(); if (tileRoot?.contains(ev.target as Node)) enterSoon(slot, 0); };
      const ccancel = (ev: PointerEvent) => { if (ev.pointerId === cpid) cend(); };
      endTileDrag.current = cend;
      window.addEventListener('pointerup', cup);
      window.addEventListener('pointercancel', ccancel);
      return;
    }
    const area = areaRef.current?.getBoundingClientRect();
    if (!area) return;
    // The drag threshold is measured on the screen: a view scrolling under a pressed header moves no pointer.
    const cx0 = e.clientX, cy0 = e.clientY;
    let st: DragTile = { from: slot, on: false, target: null, zone: null, strip: null, chip: null };
    // A filled tile dragged onto a strip tab or New Board moves to that Board. What moves is captured now,
    // by the tile's id and Board, so a tile closed, replaced or moved off during the drag is refused at the drop.
    const tid0 = board.tiles[slot]?.tid;
    const cap: MoveCapture | null = tid0 ? { tid: tid0, fromBoardId: board.id, name: infoOf(slot)?.name ?? '' } : null;
    let hold: ReturnType<typeof setTimeout> | null = null;
    // The only tile drags as it always did (a drag still holds the state), but shows no pressed feedback: there is no
    // other tile to move it to, and its header reads as fixed (.solo).
    const solo = boardSlots(board).length === 1;
    const begin = () => { st = { ...st, on: true }; setDrag(st); if (!solo) setPressed({ slot, phase: 'press' }); api.hold(true); };
    if (!solo) setPressed({ slot, phase: e.pointerType === 'touch' ? 'hold' : 'press' });
    // A finger held still is dragging over its own tile once the hold passes: the target is read then, so "Release to
    // cancel" shows without a move.
    if (e.pointerType === 'touch') hold = setTimeout(() => { hold = null; begin(); move(last); }, TOUCH_HOLD_MS);
    const pid = e.pointerId;
    const mine = (ev: PointerEvent) => ev.pointerId === pid;
    const onMove = (ev: PointerEvent) => { if (mine(ev)) move(ev); };
    const onCancel = (ev: PointerEvent) => { if (mine(ev)) end(); };
    // The area is read again on every move: in Scroll mode the view can scroll during the drag, and a
    // scroll with the pointer still re-reads the target under it.
    let last: { clientX: number; clientY: number } = { clientX: e.clientX, clientY: e.clientY };
    const move = (ev: { clientX: number; clientY: number }) => {
      last = { clientX: ev.clientX, clientY: ev.clientY };
      const now = areaRef.current?.getBoundingClientRect() ?? area;
      const x = ev.clientX - now.left, y = ev.clientY - now.top;
      if (!st.on) {
        if (Math.hypot(ev.clientX - cx0, ev.clientY - cy0) < DRAG_PX) return;
        if (e.pointerType === 'touch') { end(); return; }
        begin();
      }
      // Only a point inside the view targets a tile: in Scroll the area runs past it, and a tile it clips is not a drop
      // place. A view with no size yet (not laid out) does not limit.
      const vr = viewRef.current?.getBoundingClientRect();
      const inView = !vr || vr.height === 0 || (ev.clientX >= vr.left && ev.clientX <= vr.right && ev.clientY >= vr.top && ev.clientY <= vr.bottom);
      // The strip lies outside the view: the element under the pointer says whether it is over a tab or New Board.
      const strip = cap ? stripDropAt(ev.clientX, ev.clientY, cap.fromBoardId) : null;
      // The chips row lies outside the view too: a chip of another slot is a swap there, so a tile reaches another page
      // by drag. Its own chip is no place, and over any chip no tile is one.
      const overChip = strip === null ? chipDropAt(ev.clientX, ev.clientY) : null;
      const chip = overChip !== null && overChip !== slot ? overChip : null;
      // On a page only the tiles on screen are places, and a drop swaps: an edge would split the saved layout, which is not drawn.
      // One tile at a time, no tile is a place: the drag is for the chips (and the strip), a click still enters.
      const places = single ? [] : paging ? paging.slots : Object.keys(boxes);
      const target = inView && strip === null && overChip === null ? places.find((p) => dropZone(boxes[p] as Box, x, y) !== null) ?? null : null;
      const zone = target ? (paging ? 'centre' : dropZone(boxes[target] as Box, x, y)) : null;
      // The Board is drawn again only when the place under the pointer is another one, not for every step on the way.
      if (target === st.target && zone === st.zone && strip === st.strip && chip === st.chip) return;
      st = { ...st, target, zone, strip, chip };
      setDrag(st);
    };
    const end = () => {
      if (endTileDrag.current === end) endTileDrag.current = null;
      if (hold) clearTimeout(hold);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', onCancel);
      document.removeEventListener('scroll', onScroll, true);
      setPressed((x) => (x?.slot === slot ? null : x));
      if (st.on) { setDrag(null); api.hold(false); }
    };
    const up = (ev: PointerEvent) => {
      if (!mine(ev)) return;
      // A drop is judged where the pointer is released over the area as it is now (a scroll event may still be
      // queued); with the area gone it drops nothing. A strip place is dropped on only as drawn: one that differs at the
      // release (the strip scrolled under a still pointer, a tab moved) drops nothing.
      const shownStrip = st.strip;
      const shownChip = st.chip;
      if (st.on) {
        if (!areaRef.current) { end(); return; }
        move(ev);
      }
      const done = st;
      end();
      // A click on the header enters the program. Leaving: Escape on the tile bar, Ctrl+Alt+B where the
      // program forwards it, or focus moving outside the tile.
      if (!done.on) { enterSoon(slot, 0); return; }
      if (cap && (done.strip !== null || shownStrip !== null)) {
        if (done.strip === shownStrip && done.strip !== null) moveTile(cap, done.strip === NEW_BOARD_DROP ? { kind: 'new', name: cap.name } : { kind: 'board', toBoardId: done.strip });
        return;
      }
      // A chip, like a strip place, is dropped on only as drawn.
      if (done.chip !== null || shownChip !== null) {
        const to = done.chip;
        if (to !== null && to === shownChip) onBoardOp((b) => moveSlot(b, done.from, to, 'centre'), t('undo.swap'));
        return;
      }
      if (done.target && done.zone && done.target !== done.from) {
        onBoardOp((b) => moveSlot(b, done.from, done.target as string, done.zone as 'centre'), done.zone === 'centre' ? t('undo.swap') : t('undo.move'));
      }
    };
    // Any scroll under a still pointer (the view in Scroll mode; the Board strip when its tabs overflow) reads the
    // target under it again, so what is drawn is what a release drops on.
    const onScroll = () => { if (st.on) move(last); };
    document.addEventListener('scroll', onScroll, true);
    endTileDrag.current = end;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', onCancel);
  };

  // ---- dividers ----
  const splitAtPath = (path: Path) => nodeAt(board.layout, path) as SplitNode | null;
  const stepDivider = (d: Split, delta: number) => {
    const n = splitAtPath(d.path);
    if (n && !isSlot(n)) onBoardOp((b) => setBoardRatio(b, d.path, dragRatio(n, n.ratio + delta, d.length)), t('undo.resize'));
  };
  const equaliseDivider = (d: Split) => {
    const n = splitAtPath(d.path);
    if (n && !isSlot(n)) onBoardOp((b) => setBoardRatio(b, d.path, (equalise(n) as SplitNode).ratio), t('undo.resize'));
  };
  // A drag (the kit Splitter's pointer events): the node and the area are taken at its start; the ratio follows the
  // pointer and lands as one undoable change on release.
  const divRun = useRef<{ n: SplitNode; area: DOMRect; ratio: number } | null>(null);
  const divEls = useRef(new Map<string, HTMLElement>());
  const ratioRef = useRef<HTMLDivElement>(null);
  // Whether places were written since the Board last drew its own, and which tiles are narrow at them (null: as drawn).
  const placesMoved = useRef(false);
  const [thin, setThin] = useState<string | null>(null);
  /** Writes the places at the held divider's ratio onto the tiles; null: the Board's own, as it draws them. */
  const putPlaces = (held: { path: Path; ratio: number } | null) => {
    if (!size) return;
    const next = held ? setRatio(board.layout, held.path, held.ratio) : null;
    const at = next ? tileBoxes(next, size.w, areaH) : boxes;
    for (const slot of boardSlots(board)) putPlace(document.getElementById(domId(board.id, slot)), !next && slot === shown ? fullBox : at[slot]);
    for (const x of next ? dividers(next, size.w, areaH) : divs) {
      putDivider(divEls.current.get(dividerKey(x)), x.box, Math.round(x.ratio * 100));
      if (held && ratioRef.current && x.path.join('') === held.path.join('')) {
        ratioRef.current.textContent = ratioLabel(held.ratio);
        ratioRef.current.style.left = `${x.box.left + 8}px`;
        ratioRef.current.style.top = `${x.box.top + 8}px`;
      }
    }
    // A tile that becomes narrow, or no longer is, is drawn for it.
    setThin(next ? boardSlots(board).filter((x) => (at[x]?.width ?? NARROW_TILE) < NARROW_TILE).join(' ') : null);
  };
  // After every draw of the Board: a divider still held keeps its places, whatever changed meanwhile; one let go gives them back.
  useLayoutEffect(() => {
    if (!placesMoved.current) return;
    const run = divRun.current;
    if (run && divDrag && divs.length > 0) putPlaces({ path: divDrag.div.path, ratio: run.ratio });
    else {
      putPlaces(null);
      placesMoved.current = run !== null;
    }
  });
  useEffect(() => () => { endTileDrag.current?.(); bodyPress.current?.(); divRun.current = null; setDivDrag(null); entryGen.current++; }, []);
  // The held divider is no longer drawn (a tile maximized, the Board pages now), so its release will not be heard: the drag ends
  // here and the Board keeps its places.
  const divGone = !!divDrag && !divs.some((x) => dividerKey(x) === dividerKey(divDrag.div));
  useEffect(() => {
    if (!divGone) return;
    divRun.current = null;
    setDivDrag(null);
    releaseHold(false);
  }, [divGone, releaseHold]);
  const startDivider = (d: Split) => {
    const n = splitAtPath(d.path);
    const area = areaRef.current?.getBoundingClientRect();
    if (!n || isSlot(n) || !area) return;
    api.hold(true);
    divRun.current = { n, area, ratio: n.ratio };
    setDivDrag({ div: d });
  };
  const moveDivider = (d: Split, x: number, y: number) => {
    const run = divRun.current;
    if (!run) return;
    const area = areaRef.current?.getBoundingClientRect() ?? run.area; // read again: the view may have scrolled since the drag began
    const pos = d.dir === 'row' ? x - area.left : y - area.top;
    let ratio = dragRatio(run.n, (pos - d.start) / d.length, d.length);
    // In Scroll the area keeps its height during the drag (it grows on release): stop at the last ratio that still
    // draws every tile at its minimum there, nested ratios included.
    if (board.mode === 'scroll' && size) {
      const ok = (r: number) => fits(setRatio(board.layout, d.path, r), size.w, areaH);
      if (!ok(ratio)) {
        let lo = run.ratio, hi = ratio;
        for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
        ratio = lo;
      }
    }
    if (ratio === run.ratio) return;
    run.ratio = ratio;
    if (!size || divs.length === 0) return; // one tile fills the Board now: there is nothing between tiles to move
    placesMoved.current = true;
    putPlaces({ path: d.path, ratio });
  };
  const endDivider = (d: Split) => {
    const run = divRun.current;
    divRun.current = null;
    setDivDrag(null);
    api.hold(false);
    if (run && run.ratio !== run.n.ratio) onBoardOp((b) => setBoardRatio(b, d.path, run.ratio), t('undo.resize'));
  };

  // U after another tab changed this Board says so once, then is off until there is something to undo.
  const [staleSaid, setStaleSaid] = useState(false);
  useEffect(() => { if (api.undoLabel) setStaleSaid(false); }, [api.undoLabel]);
  const undoKey = () => {
    if (api.undoLabel) { undoBy(() => api.undo()); return; }
    if (api.undoStale && !staleSaid) { showToast({ title: t('layout.undoStaleSaid'), tone: 'info' }); setStaleSaid(true); }
  };

  // Keyboard resize keeps every tile at its 240 x 160 minimum while the Board has the room.
  const keyResize = (b: Board, side: Side): Board => {
    const r = resizeActive(b, side);
    return size && layoutFits(b.mode, b.layout, size.w, size.h) && !layoutFits(b.mode, r.layout, size.w, size.h) ? b : r;
  };

  // Previous or next page: the first tile of that page becomes active, which shows the page. The keys stay on the Board.
  const stepPage = (step: 1 | -1) => {
    const to = pager?.pages[pager.index + step];
    const first = to?.[0];
    if (!pager || !to || !first) return;
    entryGen.current++;
    if (apply((st) => onActive(st, (b) => focusSlot(b, first)))) return; // refused (another tab's value opens): stays
    say(t('announce.paged', { page: pager.index + step + 1, pages: pager.pages.length, shown: to.length, count: boardSlots(board).length }));
    focusSurface();
  };

  // ---- keys ----
  const activeInfo = infoOf(board.active);
  const hasTile = !!activeInfo?.tile;
  // Groups for the ? sheet; moving, swapping and resizing are keys, not commands, so they stay out of the palette.
  const move = { group: t('key.groupMove'), palette: false } as const;
  const arrange = { group: t('key.groupArrange'), palette: false } as const;
  const tiles = { group: t('key.groupTiles') } as const;
  const boards = { group: t('key.groupBoards') } as const;
  const keys: PageShortcut[] = [
    ...SIDES.flatMap((side): PageShortcut[] => [
      { ...move, key: ARROW[side], label: t('key.' + side), run: () => apply((st) => onActive(st, (b) => focusToward(b, side, drawn(b)))) },
      { ...move, key: VIM[side], label: t('key.' + side), run: () => apply((st) => onActive(st, (b) => focusToward(b, side, drawn(b)))) },
      { ...arrange, key: VIM[side].toUpperCase(), label: t(SIDE_KEY[side].swap), run: () => onBoardOp((b) => swapToward(b, side, drawn(b)), t('undo.swap')) },
      { ...arrange, key: ARROW[side], mods: ['shift'], label: t(SIDE_KEY[side].swap), run: () => onBoardOp((b) => swapToward(b, side, drawn(b)), t('undo.swap')) },
      { ...arrange, key: ARROW[side], mods: ['alt', 'shift'], label: t(SIDE_KEY[side].resize), enabled: !overflows, run: () => onBoardOp((b) => keyResize(b, side), t('undo.resize')) },
      { ...move, key: ARROW[side], mods: ['ctrl', 'alt'], label: t('key.' + side), run: () => { let to = ''; apply((st) => onActive(st, (b) => { const n = focusToward(b, side, drawn(b)); to = n.active; return n; })); if (to) setTimeout(() => enterTile(to), 0); } },
    ]),
    { ...move, key: 'PageUp', label: t('pager.prev'), enabled: !!pager && pager.index > 0, run: () => stepPage(-1) },
    { ...move, key: 'PageDown', label: t('pager.next'), enabled: !!pager && pager.index < pager.pages.length - 1, run: () => stepPage(1) },
    { ...tiles, palette: false, key: 'KeyB', mods: ['ctrl', 'alt'], whileTyping: true, label: t('key.leave'), run: () => { if (inside) { setInside(null); focusSurface(); } else enterTile(board.active); } },
    { ...tiles, key: 'Enter', label: t('key.enter'), run: () => enterTile(board.active) },
    { ...tiles, key: 'z', label: t('key.max'), run: () => toggleMaximise(board.active) },
    // Held down, a key that adds, splits or closes counts once: each repeat would take the next tile.
    { ...tiles, key: 'n', label: t('key.add'), once: true, run: addProgram },
    { ...tiles, key: 's', label: t('key.splitRight'), enabled: !full, once: true, run: () => split(board.active, 'right') },
    { ...tiles, key: 'v', label: t('key.splitDown'), enabled: !full, once: true, run: () => split(board.active, 'down') },
    { ...tiles, key: 'x', label: t('key.close'), once: true, enabled: hasTile || boardSlots(board).length > 1, run: () => close(board.active) },
    { ...tiles, key: 'r', label: t('key.reload'), enabled: hasTile, run: () => reload(board.active) },
    { ...tiles, key: 'b', label: t('key.moveTo'), enabled: hasTile, run: () => openMove(board.active) },
    { ...tiles, key: 'o', label: t('key.options'), enabled: isProgramTile(board.tiles[board.active]), run: () => setOptionsFor(board.active) },
    { ...tiles, key: '.', label: t('key.menu'), enabled: hasTile, run: () => setMenuFor(board.active) },
    { ...tiles, key: '=', label: t('key.equalise'), run: () => onBoardOp(equaliseBoard, t('undo.equalise')) },
    { ...tiles, key: 'u', label: t('key.undo'), enabled: !!api.undoLabel || (api.undoStale && !staleSaid), run: undoKey },
    { ...tiles, palette: false, key: 'KeyZ', mods: ['mod'], label: t('key.undo'), enabled: !!api.undoLabel || (api.undoStale && !staleSaid), run: undoKey },
    ...state.boards.map((_, i): PageShortcut => ({ ...boards, palette: false, key: String(i + 1), label: t('key.board', { n: i + 1 }), run: () => switchTo((st) => boardByNumber(st, i + 1)) })),
    { ...boards, key: '{', label: t('key.prevBoard'), enabled: state.boards.length > 1, run: () => switchTo((st) => stepBoard(st, -1)) },
    { ...boards, key: '}', label: t('key.nextBoard'), enabled: state.boards.length > 1, run: () => switchTo((st) => stepBoard(st, 1)) },
    { ...boards, palette: false, key: 'BracketLeft', mods: ['ctrl', 'alt'], label: t('key.prevBoard'), enabled: state.boards.length > 1, run: () => switchTo((st) => stepBoard(st, -1)) },
    { ...boards, palette: false, key: 'BracketRight', mods: ['ctrl', 'alt'], label: t('key.nextBoard'), enabled: state.boards.length > 1, run: () => switchTo((st) => stepBoard(st, 1)) },
    { ...tiles, key: 'f', label: t('key.focus'), run: () => setFocus((f) => !f) },
    { ...tiles, palette: false, key: 'Escape', label: t('key.escape'), enabled: !!board.max && !focus, run: () => toggleMaximise(board.active) },
  ];
  usePageShortcuts(behind ? [] : plainKeys ? keys : keys.filter((k) => k.key === 'Escape' || (k.mods?.includes('ctrl') && k.mods.includes('alt'))));

  // ---- render ----
  const tabItems = state.boards.map((b) => ({ id: b.id, label: labelOf(b) }));
  const noticeText = (() => {
    const n = api.notice;
    if (!n) return null;
    if (n.kind === 'reset') return t('notice.reset');
    if (n.kind === 'boards') return t('notice.boards', { count: n.n });
    if (n.kind === 'tile') return t('notice.tile');
    if (n.kind === 'other' || n.kind === 'deleted') return t('notice.' + n.kind, { name: n.name || t('board.main') });
    if (n.kind === 'capped') return t('notice.capped', { name: n.name || t('board.main') });
    if (n.kind === 'unreadable') return n.reason === 'foreign' ? t('notice.foreign') : n.reason === 'newer' ? t('notice.newer') : n.reason === 'locked' ? t('notice.locked') : n.reason === 'oversized' ? t('notice.oversized') : t('notice.malformed');
    if (n.kind === 'replaced') return t('notice.replaced');
    if (n.kind === 'updating') return t('notice.updating');
    if (n.kind === 'evicted') {
      const parts = [n.accounts ? t('notice.evictedAccounts', { count: n.accounts }) : '', n.parts ? t('notice.evictedRealms', { count: n.parts }) : ''];
      return parts.filter(Boolean).join(' ');
    }
    return t('notice.unsaved');
  })();
  // The two-tab bands have no button: they clear by themselves (data.ts), and are announced politely.
  const twoTab = api.notice?.kind === 'other' || api.notice?.kind === 'deleted';
  useEffect(() => { if (twoTab && noticeText) say(noticeText); }, [twoTab, noticeText]);
  const pickerStart = (slot: string, step: PickerStep) => {
    const tile = board.tiles[slot];
    if (isProgramTile(tile)) return { step, computer: tile.computer, program: tile.program };
    return tile && 'computer' in tile ? { step: 'program' as PickerStep, computer: tile.computer } : { step: 'computer' as PickerStep };
  };

  const tileStyle = (slot: string): CSSProperties | undefined => {
    const b = shown ? (slot === shown ? fullBox : boxes[slot]) : boxes[slot];
    return b ? { left: b.left, top: b.top, width: b.width, height: b.height } : { visibility: 'hidden' };
  };

  // What a tile can do, always as of this draw: a tile that did not change is not drawn again, and its presses come here.
  const acts = useRef<TileActs>(null as unknown as TileActs);
  acts.current = {
    menu: tileMenu,
    card: (i) => (
      <>
        {i.state === 'gone' && (
          <Button variant="secondary" onPress={() => setChangeFor({ slot: i.slot, step: 'computer' })}>
            {t('tile.pickAnother')}
          </Button>
        )}
        <Button variant="secondary" onPress={() => close(i.slot)}>
          {t('tile.close')}
        </Button>
      </>
    ),
    leave: leaveTile,
    frame: (slot) => (f) => { frames.current.set(slot, f); },
    menuOpen: (slot, o) => setMenuFor(o ? slot : null),
    activate,
    headDown: (slot, e) => startTileDrag(slot)(e),
    bodyDown: (slot, e) => startBodyEnter(slot)(e),
    max: toggleMaximise,
    reload,
    frameState: (slot, fs) => setFrameStates((m) => (m[slot] === fs ? m : { ...m, [slot]: fs })),
    register: (slot, win, origin) => { if (win && origin) wins.current.set(slot, { win, origin }); else wins.current.delete(slot); },
    back: focusSurface,
    retry: retryComputers,
    openComputers: (i) => { if (computersLink) followPageLink(computersAt(computersLink, i.computer), go); },
    openBilling: () => { if (billingLink) followPageLink(billingLink, go); },
    options: setOptionsFor,
    session: (slot) => setChangeFor({ slot, step: 'session' }),
    launched: (tile, place) => {
      if (place.kind === 'port' && isPortTile(tile)) { const { page: _page, ...plain } = tile; replaceTile(tile.tid, { ...plain, port: place.port, path: place.path }); }
      if (place.kind !== 'port' && isProgramTile(tile)) replaceTile(tile.tid, { ...tile, program: place.kind, session: place.session });
    },
    modelOpen: (slot, open) => modelWindow(open ? slot : null, ...addressOf(slot)),
    opened: (tile, ref, name) => replaceTile(tile?.tid, convTile(hubOrigin(), ref, name)),
    retiredStart: (i) => {
      if (i.computer && replaceTile(i.tile?.tid, newConvTile(hubOrigin(), { computer: handleOf(i.computer), realm: chatRealm, idEnd: idTail(i.computer.id) }, t('picker.newConv')))) enterSoon(i.slot, ENTER_TRIES, true);
    },
    close,
    // The place goes with the tile, its name too; it is no step for Undo.
    pageMoved: (tile, path) => { if (tile) replaceTile(tile.tid, hubPageTile(hubOrigin(), path, tileName(tile, t))); },
    pageLeft: (slot, path) => { const tid = infoOf(slot)?.tile?.tid; if (tid) pageWent.set(tid, path); },
    pageHeld: (slot) => {
      const had = heldPages.current.get(slot);
      if (had) return had;
      const fresh: PageHold = { current: null, back: { current: null } };
      heldPages.current.set(slot, fresh);
      return fresh;
    },
  };

  /** The page's title: the open Board's name, once it has one or there are several. */
  const headName = board.name || state.boards.length > 1 ? labelOf(board) : t('title');
  const ready: ReadyProps = {
    initial: 'site', more: (layout) => setReadyWindow(layout, layout), power, heldFrom: heldFromLink, computers: comps, readRest: () => setAllAsked(true), computer: currentRow, choose, realm: realmId, realmName,
    another: !blank(board), blocked: !blank(board) && boardsFull ? fullRealmText : undefined,
    canLaunch: () => !making.current && boardNow.current.id === board.id && newArmed(),
    open: async (choice) => {
      // On a Board with tiles it opens a new Board in place of this one.
      let made: Promise<void> | undefined;
      unlessHeld(blank(board) ? [] : boardSlots(boardNow.current), () => { made = openReady(choice); });
      await made;
    },
  };
  const openReady: ReadyProps['open'] = async (choice) => {
      if (making.current || boardNow.current.id !== board.id) return;
      making.current = true;
      try {
        // Filling an existing slot is one undoable edit. Creating another Board requires the realm lock.
        const result = blank(board)
          ? api.applyFresh((st, held) => applyArrangement(st, rand, held, board, choice), { record: t('undo.preset') })
          : await api.applyLocked((st, draw, held) => applyArrangement(st, draw, held, board, choice));
        if (result?.refused === 'UPDATING') return;
        if (result?.refused === 'NOT_FOUND') showToast({ title: t('board.notAdded'), tone: 'info' });
        else sayLocked(result, fullRealmText);
        if (result === null) {
          setMade((n) => n + 1);
          setReadyWindow(null);
          focusSurface();
        }
      } finally { making.current = false; }
  };
  const area = (
    <div ref={viewRef} className={cx(scrollStyles.view, board.mode === 'scroll' && scrollStyles.gutter, scrolls && scrollStyles.scroll)}>
      {/* The Board surface: one tab stop whose active tile is named by aria-activedescendant; its keys are the page's. */}
      <div
        ref={(el) => { areaRef.current = el; surface.current = el; }}
        className={s.area}
        style={scrolls ? { flex: 'none', height: areaH } : undefined}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="group"
        aria-label={t('tiles')}
        aria-activedescendant={domId(board.id, board.active)}
      >
        {infos.map((i) => {
          const active = i.slot === board.active;
          // Nor is any seen behind what stands in front of the Board.
          const hidden = behind || off.has(i.slot);
          const box = boxes[i.slot];
          if (!i.tile) {
            return (
              <EmptySlot
                name={headName}
                boards={phone && !hasChips ? <ActionMenu items={boardMenuItems} label={t('boards')} title={t('boards')} trigger={<IconButton icon="dots" label={t('boards')} size="toolbar" />} isOpen={boardMenu} onOpenChange={onBoardMenu} /> : undefined}
                ready={{ ...ready, covered: !!pickerFor || !!readyWindow }}
                key={i.slot}
                domId={domId(board.id, i.slot)}
                style={tileStyle(i.slot)}
                active={active}
                hidden={hidden}
                only={boardSlots(board).length === 1}
                keys={plainKeys}
                addKey={i.slot === firstEmpty}
                pickerOpen={pickerFor === i.slot}
                onPickerOpen={(o, start) => {
                  if (o && start?.tab === 'apps') {
                    entryGen.current++;
                    pickerWindow({ slot: i.slot, apps: true }, board.id, i.slot, 'empty', 'apps');
                  } else showPicker(o ? i.slot : null);
                  if (!o) setSshPrefill(null);
                }}
                pickerRound={appRound}
                picker={sshPrefill && pickerFor === i.slot ? { ...pickerBase, start: { step: 'ssh', ssh: sshPrefill } }
                  : appStart && pickerFor === i.slot ? { ...pickerBase, start: appStart }
                  : pickerTarget?.apps && currentRow && pickerFor === i.slot ? { ...pickerBase, start: { step: 'program', computer: currentRow.id, tab: 'apps' } }
                  : pickerBase}
                opening={openingIn(i.slot)}
                onOpenApp={currentRow ? (app, name) => { if (!openApp(currentRow, app, name, Date.now(), true) && warned) showToast({ title: t('add.full'), tone: 'info' }); } : undefined}
                recents={recentChips}
                current={currentRow}
                openComputer={currentRow && computersLink && !hiddenSenderHold(power(currentRow), computersServed)
                  ? () => followPageLink(computersAt(computersLink, currentRow), go) : undefined}
                terminal={quickTerminal}
                onPick={(x) => pick(i.slot, x, 'add')}
                onClose={() => close(i.slot)}
                onActivate={() => activate(i.slot)}
                onHeadPointerDown={startTileDrag(i.slot)}
                {...(pressed?.slot === i.slot ? { pressed: pressed.phase } : {})}
              />
            );
          }
          return (
            <BoardTile
              key={i.slot}
              info={i}
              acts={acts}
              placeKnown={placeKnown}
              realmKnown={realmKnown}
              domId={domId(board.id, i.slot)}
              box={(shown === i.slot ? fullBox : box) ?? null}
              active={active}
              maximised={board.max === i.slot}
              hidden={hidden}
              narrow={(thin === null ? !!box && box.width < NARROW_TILE : thin.split(' ').includes(i.slot)) && !shown}
              inside={inside === i.slot}
              reloadKey={reloads[i.slot] ?? 0}
              frameState={frameStates[i.slot] ?? 'loading'}
              keys={plainKeys}
              menuOpen={menuFor === i.slot}
              fresh={menuFor === i.slot ? {} : null}
              pressed={pressed?.slot === i.slot ? pressed.phase : null}
              power={power(i.computer)}
              heldFrom={heldFromLink(power(i.computer), i.computer)}
              changed={phone ? 0 : changedOf(i)}
              modelOpen={i.newConv ? modelFor === i.slot : null}
              can={{ max: !single, computers: !!computersLink, billing: !!billingLink, session: isProgramTile(i.tile), retired: isRetiredTile(i.tile) && !!i.computer }}
            />
          );
        })}
        {divs.map((d) => {
          const key = dividerKey(d);
          const pct = Math.round(d.ratio * 100);
          const names = (ids: readonly string[]) => ids.map((x) => infoOf(x)?.name || t('empty.chip')).join(', ');
          return (
            // The Splitter keeps its arrows and Enter: page shortcuts skip a prevented key and a focused separator.
            <div
              key={key}
              ref={(el) => { if (el) divEls.current.set(key, el); else divEls.current.delete(key); }}
              className={cx(s.divSlot, d.dir === 'row' ? s.divRow : s.divCol)}
              style={{ left: d.box.left, top: d.box.top, width: d.box.width, height: d.box.height }}
            >
              <Splitter
                orientation={d.dir === 'row' ? 'vertical' : 'horizontal'}
                value={pct}
                min={10}
                max={90}
                label={t('divider', { a: names(d.a), b: names(d.b) })}
                onStep={(delta: number) => stepDivider(d, delta / 100)}
                onEqualise={() => equaliseDivider(d)}
                onDragStart={() => startDivider(d)}
                onDrag={(x, y) => moveDivider(d, x, y)}
                onDragEnd={() => endDivider(d)}
              />
            </div>
          );
        })}
        {(drag?.on || divDrag) && <div className={cx(s.shield, drag?.on && s.shieldGrab)} aria-hidden="true" />}
        {/* The drop ghost: over another tile, where the tile lands (Swap / Split here); still over the tile it started
            on (a Board with another tile to move to), the origin outlined, and releasing there moves nothing. */}
        {drag?.on && drag.target && boxes[drag.target] && (drag.target === drag.from ? boardSlots(board).length > 1 : !!drag.zone) && (() => {
          const b = boxes[drag.target] as Box;
          const back = drag.target === drag.from;
          const g = back || drag.zone === 'centre' ? b
            : drag.zone === 'left' ? { ...b, width: b.width / 2 } : drag.zone === 'right' ? { ...b, left: b.left + b.width / 2, width: b.width / 2 }
            : drag.zone === 'up' ? { ...b, height: b.height / 2 } : { ...b, top: b.top + b.height / 2, height: b.height / 2 };
          return (
            <div className={s.ghost} style={{ left: g.left, top: g.top, width: g.width, height: g.height }} aria-hidden="true">
              {back ? t('drag.cancel') : drag.zone === 'centre' ? t('drag.swap') : t('drag.split')}
            </div>
          );
        })()}
        {divDrag && (
          // Its words are written as the divider moves (moveDivider); drawn again meanwhile, they stay.
          <div ref={ratioRef} className={s.ratio} style={{ left: divDrag.div.box.left + 8, top: divDrag.div.box.top + 8 }} aria-hidden="true">
            {ratioLabel(divDrag.div.ratio)}
          </div>
        )}
      </div>
    </div>
  );

  const chips = hasChips ? (
    <Chips
      infos={infos}
      current={board.active}
      canAdd={!full || !!firstEmpty}
      addReason={t('board.full')}
      // A chip switches and enters: a live tile's frame takes focus once it shows; a card hands focus to the Board
      // surface (enterSoon's fallback); the Empty chip only shows its slot (its own button opens the picker).
      // A chip picked while a tile is maximised moves the maximise to it (the row shows then only for a waiting tile behind),
      // so the tile made active is the one shown. One tile at a time (phone, narrow) shows the active tile whatever is
      // maximised: there a chip only makes it active and a stored maximise stays for the wide Board. A chip's menu (long
      // press, the menu key, a right click) does the same first and opens only once its tile is the one shown.
      onSelect={(slot) => { pickChip(slot); if (infoOf(slot)?.tile) enterSoon(slot, 0, true); }}
      onMenu={(slot) => { if (!pickChip(slot)) setMenuFor(slot); }}
      onAdd={addProgram}
      pager={pager ? { page: pager.index, pages: pager.pages.length, onStep: stepPage } : null}
      dropTarget={drag?.on ? drag.chip : null}
      waiting={waitingSlots}
      waitingControl={nextShown ? <BoardWaiting names={waitingOff.map((x) => infoOf(x)?.name || x)} next={infoOf(nextShown)?.name || nextShown} onShow={showWaiting} /> : null}
      // The phone row starts with the same Boards menu, its button the open Board's name (a bottom tray).
      start={phone ? <ActionMenu items={boardMenuItems} label={t('boards')} title={t('boards')} trigger={<Button variant="ghost" literal shrink iconEnd="chevron-down">{labelOf(board)}</Button>} isOpen={boardMenu} onOpenChange={onBoardMenu} /> : undefined}
      end={phone ? <IconButton icon="maximize" label={t('focus.on')} onPress={() => setFocus((f) => !f)} /> : undefined}
    />
  ) : null;

  // Only a tile of the shown Board: a Board or realm switch closes the panel.
  const optionsInfo = optionsFor ? infoOf(optionsFor) : null;
  // Still the Board and tile the dialog opened for (a switch closes it; until that renders, it is not shown).
  const changeHere = (c: typeof changeFor): c is NonNullable<typeof changeFor> => !!c && c.board === boardNow.current.id && sameTile(boardNow.current.tiles[c.slot], c.tile);
  const changeOpen = changeHere(changeFor) ? changeFor : null;
  const changeTile = changeOpen?.tile ?? null;

  return (
    // Another tab's value opening: the Board stays shown with its dialogs, its edit controls busy (data.ts refreshing).
    <div className={cx(s.page, coarse && s.coarse, keyboardOpen && s.keyboardOpen)} aria-busy={api.refreshing || undefined} data-refreshing={api.refreshing || undefined}>
      {noticeText && (
        <Band size="table" tone={api.notice?.kind === 'unsaved' ? 'warn' : 'neutral'} onDismiss={twoTab || api.notice?.kind === 'unsaved' || api.notice?.kind === 'updating' ? undefined : api.dismissNotice} className={s.notice}>
          {noticeText}
        </Band>
      )}
      {/* The strip is a bar only; the tile area stays in one place whether it shows or not (focus mode, phones), so
          toggling focus never remounts a frame. */}
      {!(phone || focus) && (
        <div className={cx(start.headRow, blank(board) && start.headAlone)}>
        {/* The page's name is the open Board's: the menu at the left and Boards ▾ list the others. */}
        <PageLead low title={headName} scene="board" />
        <Faq faq={{ items: questions }} />
        <Strip
          dragging={!!drag?.on}
          items={tabItems}
          active={board.id}
          onSelect={(id) => switchTo((st) => setActiveBoard(st, id))}
          onRename={(id, name) => change((st) => renameBoard(st, id, name))}
          onMove={(id, to) => change((st) => reorderBoard(st, st.boards.findIndex((b) => b.id === id), to))}
          tabMenu={tabMenu}
          tabsRef={tabsRef}
          onTabEditing={onTabEditing}
          onCloseTab={(id) => { const b = tabBoard(id); if (b && !closeReason(b)) closeBoard(id); }}
          canCreate={!boardsFull}
          createReason={fullRealmText}
          onCreate={createNew}
          onCopy={() => duplicate(board.id)}
          addTile={{ onPress: addProgram, reason: addReason }}
          onEven={evenFixes ? () => { onBoardOp(equaliseBoard, t('undo.equalise')); } : null}
          note={single ? { full: t('board.oneAtATime'), short: t('board.oneAtATimeShort') } : paging ? (pager ? { full: t('overflow.paged', { shown: paging.slots.length, count: boardSlots(board).length }), short: t('overflow.pagedShort', { shown: paging.slots.length, count: boardSlots(board).length }) } : { full: t('overflow.fitted'), short: t('overflow.fittedShort') }) : null}
          readout={filled ? t('board.tileCount', { count: filled }) : null}
          // An empty Board has nothing to lay out: its bar is the Boards alone (and the Broadcast, which may be live).
          // Undo stands in it: the last tile closed can come back after its toast is gone.
          layoutMenu={blank(board) && !api.undoLabel ? null : layoutMenu}
          boardMenu={boardMenuItems}
          boardMenuOpen={boardMenu}
          onBoardMenuOpen={onBoardMenu}
          onFocus={() => setFocus(true)}
          plainKeys={plainKeys}
          endSlot={castSlot}
          dropTarget={drag?.on ? drag.strip : null}
          add={filled === 0 && boardSlots(board).length === 1 ? null : { onPress: addProgram, reason: addReason }}
        />
        </div>
      )}
      <span ref={holdCast} hidden />
      {castNode && createPortal(<Broadcast empty={!filledCount(board)} panel={broadcastWindow} computers={comps.rows} read={comps} area={areaRef} shown={!(phone || focus)} restoreFocus={focusSurface} />, castNode)}
      <div className={cx(s.tabsPanel, !(phone || focus) && s.underStrip, !(phone || focus) && board.mode !== 'scroll' && s.endRoom)} data-bar-host={phone || focus ? undefined : ''}>{area}</div>
      {chips}
      <DockWatch onChange={onDock} />
      {/* A line said again (the same words for a newer gate) is a new node, so it is announced again (sayAgain). */}
      <span className={s.srOnly} aria-live="polite">
        <span key={said.n}>{said.m}</span>
      </span>
      <input ref={fileInput} className={s.fileInput} type="file" accept="application/json,.json" tabIndex={-1} aria-hidden="true" onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
      {optionsInfo?.tile && isProgramTile(optionsInfo.tile) && (
        <OptionsPanel
          isOpen
          onOpenChange={(o) => { if (!o) setOptionsFor(null); }}
          cat={cat}
          program={optionsInfo.tile.program}
          defaults={boardDefaults(optionsInfo.tile.program, scheme)}
          tileName={optionsInfo.name + (optionsInfo.suffix ?? '')}
          computerName={optionsInfo.computerName}
          computer={optionsInfo.computer}
          onOpenComputer={computersLink && optionsInfo.computer && !hiddenSenderHold(power(optionsInfo.computer), computersServed) ? () => followPageLink(computersAt(computersLink, optionsInfo.computer), go) : null}
          view={optionsInfo.tile.view}
          params={optionsInfo.tile.params}
          dropped={optionsInfo.tile.dropped}
          running={optionsInfo.state === 'live' && !!optionsInfo.url}
          onSave={(next) => { saveOptions(optionsInfo.slot, next); setOptionsFor(null); tokenNotice(next.params); }}
          shell={(() => { const shown = shellShown(optionsInfo); const target = shellTarget(optionsInfo); return shown ? { target: shown, onChange: target ? () => setNestedShell(target) : null } : null; })()}
        />
      )}
      {readyWindow && <ReadyLayouts key={board.id + readyWindow} {...ready} initial={readyWindow} close={() => setReadyWindow(null)} />}
      <ClosedBoardsDialog
        isOpen={closedOpen || toClear !== null}
        clearRequest={[toClear, (ids) => ids ? askClear(ids, realmId) : setClosedOpen(true)]}
        onClose={() => setClosedOpen(false)}
        closed={closedBoards}
        one={closedOne}
        fullReason={boardsFull ? fullRealmText : null}
        nameOf={(e) => labelOf(e.board)}
        beforeOpen={beforeOpen}
        sayRestore={sayRestore}
      />
      <ConfirmDialog
        overlayId="board-page-unsaved"
        isOpen={dropAsk !== null}
        onOpenChange={(o) => { if (!o) setDropAsk(null); }}
        tone="danger"
        title={t('tile.pageUnsaved', { name: dropAsk?.name ?? '' })}
        body={t('tile.pageUnsavedBody')}
        confirmLabel={t('tile.pageDiscard')}
        cancelLabel={t('tile.pageKeep')}
        onConfirm={() => {
          sure.current = true;
          try { dropAsk?.go(); } finally { sure.current = false; }
          setDropAsk(null);
        }}
      />
      <ConfirmDialog
        overlayId="board-download-html" sign="disk"
        isOpen={htmlFor === board.id}
        onOpenChange={(o) => { if (!o) setHtmlFor(null); }}
        title={t('html.title', { name: labelOf(board) })}
        body={t('html.body')}
        consequences={htmlOpens.lines.length ? htmlOpens.lines : undefined}
        confirmLabel={t('html.download')}
        onConfirm={() => { void downloadHtml(); }}
      />
      <FileOpensReads of={htmlOpens.reads} onCan={htmlOpens.onCan} />
      <ConfirmDialog
        overlayId="board-export" sign="disk"
        isOpen={exporting?.id === board.id && exporting.asks}
        onOpenChange={(o) => { if (!o) setExporting(null); }}
        title={t('file.title', { name: labelOf(board) })}
        body={t('file.body')}
        consequences={jsonOpens.lines.length ? jsonOpens.lines : undefined}
        confirmLabel={t('board.export')}
        onConfirm={saveExport}
      />
      <FileOpensReads of={jsonOpens.reads} onCan={jsonOpens.onCan} />
      <Dialog
        overlayId="board-rename" sign="projects"
        why={t('board.renameWhy')}
        dirty={!!renaming && renaming.draft !== labelOf(board)}
        guardParams={['win']}
        isOpen={!!renaming}
        onOpenChange={(o) => { if (!o) { setRenaming(null); } }}
        title={t('board.renameTitle')}
        primaryLabel={t('board.rename')}
        onPrimary={() => { if (renaming) change((st) => renameBoard(st, renaming.id, renaming.draft)); setRenaming(null); }}
      >
        {renaming && <TextField label={t('board.nameField')} value={renaming.draft} maxLength={32} onChange={(v: string) => { api.hold(true); setRenaming({ ...renaming, draft: v }); }} />}
      </Dialog>
      <MoveTileDialog capture={moving} boards={state.boards} labelOf={labelOf} t={t} onClose={() => setMoving(null)} onMove={(c, target) => moveTile(c, target)} />
      <ShellDialog target={nestedShell ?? shellFor?.target ?? null} onClose={() => nestedShell ? setNestedShell(null) : setShellFor(null)} onChanged={(at) => reloadTerminal(at)} />
      <RestartDialog target={restartFor} onClose={() => setRestartFor(null)} onChanged={(at) => reloadTerminal(at)} />
      <DevToolsDialog target={devtoolsFor} onClose={() => setDevtoolsFor(null)} />
      <Dialog
        overlayId="board-change-tile"
        sign="board"
        className={s.pickWindow}
        title={changeFor?.step === 'session' ? t('tile.changeSession') : t('tile.changeProgram')}
        why={changeTile ? t('tile.changeWhy', { name: tileName(changeTile, t) }) : undefined}
        guardParams={['win']}
        dirty={changeFilled}
        isOpen={!!changeOpen}
        onOpenChange={(o) => { if (!o) setChangeFor(null); }}
      >
        {changeOpen && (
          <Picker
            {...pickerBase}
            onDirty={setChangeFilled}
            onInstall={() => setChangeFor(null)}
            start={changeTile ? pickerStart(changeOpen.slot, changeOpen.step) : { step: 'computer' }}
            // A pick that answers later (a web address opened in the computer's browser) lands only on the tile it was
            // asked for: on another Board, or once that slot holds another tile, nothing changes.
            onPick={(x, how) => { if (changeHere(changeOpen)) pick(changeOpen.slot, changedPick(changeTile, x, changeOpen.step, how), 'change', { board: changeOpen.board, tile: changeOpen.tile }); else setChangeForRaw(null); }}
          />
        )}
      </Dialog>
    </div>
  );
}

