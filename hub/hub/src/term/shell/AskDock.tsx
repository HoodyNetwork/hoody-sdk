// The Ask dock in a terminal (the web's shell/AskDock.tsx + AppShell's dock modes, in cells).
//   >= ASK_PANE_MIN_COLS columns: a pane on the right of the page, inside the shell's row (the page shrinks, never
//          unmounts). Its width is a pane width (kit/layouts/paneWidth.ts, key `hub.v3.pane.shell.ask`, web px), moved by
//          the rule on its left (PaneSeparator: ←/→, Home/End, Enter resets, mouse drag). The pane is a region, as on the
//          web from 768 px: Esc leaves it (focus back on the page, the dock stays open); Alt+J closes it.
//   below: a full-screen sheet on the overlay layer (the web's phone sheet): Esc or Alt+J closes it.
// Open/closed is kit/ask's useAskDock() (the same store the web and AskPanel use: a page's "Ask" button, AskPanel's
// Close, startAgentConversation all open or close this). The dock is its own FocusRoot: entering it takes the keys from
// the page's root (the page keeps its focused row, undrawn), leaving gives them back to the same row.
// Opening by any entry puts focus in the dock: the panel's registered focus (setAskFocus), else its first tab stop.
// What it shows: provideAskDock(render) when someone provided it (tests, a host), else src/ask's AskPanel, loaded on
// first open (src/ask itself is loaded at shell start, after the host env: loadAsk()).
import { Component, type ReactNode, type RefObject, Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AskDockFrameCtx, type AskDockFrame } from './askDockFrame';
import { isLocked } from '@core/shell';
import { DOCK_MAX, DOCK_MIN, useAskDock } from '@kit/ask';
import { focusFn } from '@kit/ask.pure';
import { PaneSeparator, usePaneWidth } from '@kit/layouts/PaneSeparator';
import { useStrings } from '@kit/strings';
import { Box, FocusRegion, PaneSize, Text, useFocusControl, useFocusable, useFocusedNode, useKeys, type FocusControl, type FocusId } from '../prim';
import type { BoxRenderable } from '../prim/otui';
import { Layer, useEnteredKeys, useCoveredNow, useGlobalKey, useLayerCount } from '../prim/Overlay';
import { useKeyHint } from '../prim/hintScope';
import { hubKey } from './hubKey';
import type { ShellKeymap } from './keymap';
import strings from './strings.en.json';

/** From this many columns the dock is a pane beside the page; below, a full-screen sheet. */
export const ASK_PANE_MIN_COLS = 120;
/** What the pane always leaves of the page (sidebar not counted), in columns. */
export const ASK_PAGE_MIN_COLS = 48;
/** Web px per column (the pane width store keeps web px, as PaneSeparator.term does). */
const CELL_PX = 8;
const RANGE = { min: DOCK_MIN, max: DOCK_MAX, def: 400 } as const;

const isChord = (k: { name?: string; ctrl?: boolean; meta?: boolean; option?: boolean; shift?: boolean; super?: boolean }) =>
  k.name === 'j' && (k.meta === true || k.option === true) && !k.ctrl && !k.shift && k.super !== true;

// ── What the dock shows ───────────────────────────────────────────────────────────────

let provided: (() => ReactNode) | null = null;
const providers = new Set<() => void>();
/** Puts `render` in the dock instead of src/ask's AskPanel (tests, a host with its own panel). Returns the undo. */
export function provideAskDock(render: () => ReactNode): () => void {
  provided = render;
  for (const l of providers) l();
  return () => { if (provided === render) { provided = null; for (const l of providers) l(); } };
}
const useProvided = () => useSyncExternalStore((l) => { providers.add(l); return () => providers.delete(l); }, () => provided, () => provided);

let askModule: Promise<typeof import('../../ask')> | null = null;
/** Loads src/ask once (its active-chat provider registers itself on load). Only after the host env is installed. */
export function loadAsk(): Promise<typeof import('../../ask')> {
  return (askModule ??= import('../../ask'));
}
const LazyPanel = lazy(() => loadAsk().then((m) => ({ default: () => <m.AskPanel /> })));

class DockBoundary extends Component<{ children: ReactNode; failed: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true }; }
  override componentDidCatch(e: unknown): void { console.error('ask dock:', e); }
  override render(): ReactNode { return this.state.failed ? this.props.failed : this.props.children; }
}

// ── The frame's state, for the panel ─────────────────────────────────────────────────

// In askDockFrame.ts (the panel's terminal parts read it from there, without importing this file).
export { useAskDockFrame, type AskDockFrame } from './askDockFrame';

/** Hands the dock root's focus control out. */
function CtlInto({ into }: { into: RefObject<FocusControl | null> }): null {
  into.current = useFocusControl();
  return null;
}

/** In the dock's root, on its own key source (hintScope.ts): what the status line says while the dock has the keys.
 *  In the pane Esc goes back to the page and only Alt+J closes (the neutral "Esc close" would be wrong); in the sheet
 *  Esc closes. Both forward Ctrl+K to the shell (ShellChords), so the line names it. */
function DockHint({ pane }: { pane: boolean }): null {
  const tt = useStrings(strings);
  useKeyHint({ keys: [tt(pane ? 'dock.hint' : 'dock.hintSheet')], typing: [tt('dock.hintTyping')] });
  return null;
}

/** In the dock's root: a focus taken there by a click enters a pane that was not entered. */
function EnterOnFocus({ entered, enter }: { entered: boolean; enter: () => void }): null {
  useFocusedNode((node) => { if (node && !entered) enter(); });
  return null;
}

/** In the dock's root: the shell's chords (Ctrl+K, Alt+R, …) a dock control declined, as from the page. */
function ShellChords({ keymap }: { keymap: ShellKeymap }): null {
  const ctl = useFocusControl();
  useKeys((k) => (k.ctrl || k.meta || k.option ? keymap.capture(hubKey(k), ctl.inField()) : false));
  return null;
}

/** The pane's place in the page scope's Tab and F6 order (after the sidebar, top bar and page): a stop that draws nothing
 *  and, when the focus arrives on it, enters the pane. So Tab past the page's last control, or F6, reaches an open pane
 *  the person had left with Esc (before, only a click got back in). */
function DockDoor({ enter, into }: { enter: (by: 1 | -1 | 0) => void; into: RefObject<Door | null> }): ReactNode {
  const f = useFocusable({ tabStop: true });
  const ctl = useFocusControl();
  const mine = useRef<FocusId | null>(null);
  const was = useRef(false);
  const held = useRef(false);
  const lastPage = useRef<FocusId | null>(null);
  // Tab enters the pane at its first stop, Shift-Tab at its last, as a browser's sequential focus does. Only the arrival
  // enters: while the door keeps the page scope's focus (the pane has the keys), a later change there is not an entry.
  useFocusedNode((node) => {
    const on = node !== null && node === f.ref.current;
    const id = ctl.current();
    if (on) { mine.current = id; held.current = true; if (!was.current) enter(ctl.lastMove()); }
    else if (node !== null) { held.current = false; lastPage.current = id; }
    was.current = on;
  });
  into.current = { focus: f.focus, id: () => mine.current, page: ctl, held: () => held.current, lastPage: () => lastPage.current };
  return <Box boxRef={f.ref} width={0} height={0} />;
}
/** The door as the pane sees it. */
interface Door {
  focus(): void;
  /** The door's own focus id, once it has had the focus. */
  id(): FocusId | null;
  /** The page scope's focus control (the scope Tab leaves the pane into). */
  page: FocusControl;
  /** True while the door is what the page scope last focused (also after the door is gone with the pane). */
  held(): boolean;
  /** The last page control that had the focus: what Esc gives back after a Tab or F6 entry. */
  lastPage(): FocusId | null;
}

/** In the pane's root: F6 / Shift+F6 leave the pane to the next or previous area of the page scope. */
function RegionKeys({ out }: { out: (by: 1 | -1, region: boolean) => void }): null {
  useKeys((k) => { if (k.name !== 'f6' || k.ctrl || k.meta) return false; out(k.shift ? -1 : 1, true); return true; });
  return null;
}

/** Inside the Suspense, after the panel: its effect runs once the panel is mounted (the panel's own effects, its
 *  focus registration among them, run first), however long the panel took to load. */
function PanelMounted({ on }: { on: () => void }): null {
  useEffect(() => { on(); }, []);
  return null;
}

function Body({ children, onPanel }: { children: ReactNode; onPanel: () => void }) {
  const tt = useStrings(strings);
  const render = useProvided();
  return (
    <DockBoundary failed={<Box padX={1}><Text colour="danger">{tt('dock.failed')}</Text></Box>}>
      <Suspense fallback={<Box padX={1}><Text colour="muted">{tt('dock.loading')}</Text></Box>}>
        {render ? render() : <LazyPanel />}
        <PanelMounted on={onPanel} />
      </Suspense>
      {children}
    </DockBoundary>
  );
}

// ── The slot ─────────────────────────────────────────────────────────────────────────

export interface AskDockSlotProps {
  /** The terminal's width. */
  width: number;
  /** Columns the sidebar (and its gap) take beside the page. */
  side: number;
  keymap: ShellKeymap;
  /** The page's focus: entering the dock remembers nothing of it (the page root keeps it), but a click on the page
   *  while the dock has the keys leaves the dock. Call with the page root's focused id on every change. */
  pageFocus: RefObject<((id: FocusId | null) => void) | null>;
}

/**
 * The dock, drawn by the shell inside its row (as the row's last child). Renders nothing while closed.
 */
export function AskDockSlot({ width, side, keymap, pageFocus }: AskDockSlotProps) {
  const tt = useStrings(strings);
  const dock = useAskDock();
  const pane = width >= ASK_PANE_MIN_COLS;
  const [entered, setEntered] = useState(false);
  const [px, setPx] = usePaneWidth('shell', 'ask', RANGE);
  const ctl = useRef<FocusControl | null>(null);
  const body = useRef<BoxRenderable | null>(null);
  // Counts the panel's mounts: a panel that loaded after the short looks below gave up still gets the focus.
  const [panelMounts, setPanelMounts] = useState(0);
  const saved = useRef<FocusId | null>(null);
  // How the pane was last entered through its door: 1 Tab or F6 (its first stop), -1 Shift-Tab (its last), 0 otherwise.
  const entryBy = useRef<1 | -1 | 0>(0);
  // Entered because a control of the pane took the focus (a click, a card that arrived): it stays there.
  const byFocus = useRef(false);
  // Every way out of the pane: how it was entered counts for that one entry only, never for the next.
  const left = (): void => { setEntered(false); byFocus.current = false; entryBy.current = 0; };
  const layers = useLayerCount();
  const coveredNow = useCoveredNow();
  const ownLayer = dock.isOpen && (pane ? entered : true);

  const door = useRef<Door | null>(null);
  // The page control that had the focus before the person entered the pane: Esc gives it back.
  const before = useRef<FocusId | null>(null);
  const leave = () => {
    if (!pane) { dock.close(); return; }
    saved.current = ctl.current?.current() ?? null;
    ctl.current?.blur();
    left();
    backToPage();
  };
  // Entered by Tab or F6 (the door has the page scope's focus): back to the control the person came from; when that one
  // is gone, to the page's last stop. The page scope is never left focused on the door, which draws nothing.
  const backToPage = (): void => {
    const d = door.current;
    if (!d || !d.held()) return;
    const p = d.page;
    if (before.current !== null) p.restore(before.current);
    if (p.current() !== null && p.current() !== d.id()) return;
    const last = d.lastPage();
    if (last !== null) p.restore(last);
    // Given back, not a Tab of the person's: the same rule as for any focus given back (focus.ts onlyByPerson).
    if (p.current() === d.id()) { p.moveFocus(-1); p.restore(p.current()); }
  };
  // Tab past the pane's last stop, or F6: out to the next area of the page scope, as if from the pane's place.
  const out = (by: 1 | -1, region = false): boolean => {
    const p = door.current?.page;
    if (!pane || !p) return false;
    saved.current = ctl.current?.current() ?? null;
    ctl.current?.blur();
    left();
    door.current?.focus();
    if (by === 1 || region) p.moveRegion(by); else p.moveFocus(-1);
    return true;
  };
  const { wrap, panel } = useEnteredKeys(dock.isOpen && pane && entered, leave, (by) => out(by), byFocus);

  // Opened (any entry), or a sheet that became a pane while open: focus goes in.
  const wasOpen = useRef(false);
  const wasPane = useRef(pane);
  useEffect(() => {
    const opened = dock.isOpen && !wasOpen.current;
    const toPane = dock.isOpen && pane && !wasPane.current;
    wasOpen.current = dock.isOpen;
    wasPane.current = pane;
    // The pane went (closed, or the screen got too narrow for it) while its door had the page scope's focus: the door
    // is gone with it, and the focus goes back to the page.
    if (!dock.isOpen || !pane) { backToPage(); door.current = null; }
    if (!dock.isOpen) { left(); saved.current = null; return; }
    if (opened || toPane) setEntered(true);
  }, [dock.isOpen, pane]);

  // Into the dock once its root is drawn (after useEnteredKeys's own first-stop focus, which this refines): where it
  // was left, else the panel's own focus, else the first tab stop of the panel (never the width rule).
  const live = dock.isOpen && (pane ? entered : true);
  useEffect(() => {
    if (!live) return;
    // A sheet's root is drawn by the overlay layer a turn later than a pane's, and the panel itself loads lazily: with
    // nothing focused yet, look again (a few short turns), so the first key after opening is the composer's. A panel
    // slower than those turns is not waited for by time: its mount (panelMounts) runs this again.
    let id: ReturnType<typeof setTimeout>;
    const go = (tries: number): void => {
      const c = ctl.current;
      if (byFocus.current) { byFocus.current = false; entryBy.current = 0; if (c && c.current() !== null) { saved.current = null; return; } }
      // Entered by Shift-Tab: the pane's last stop (from nothing, one Shift-Tab is the last stop of the scope).
      if (c && entryBy.current === -1) { entryBy.current = 0; c.blur(); c.moveFocus(-1); if (c.current() !== null) return; }
      if (c && entryBy.current === 1) { entryBy.current = 0; if (c.focusFirst(body.current) || c.focusFirst()) return; }
      if (c) {
        if (saved.current !== null) { c.restore(saved.current); saved.current = null; if (c.current() !== null) return; }
        if (focusFn?.() && c.current() !== null) return;
        if (!c.focusFirst(body.current)) c.focusFirst();
        if (c.current() !== null) return;
      }
      if (tries > 0) id = setTimeout(() => go(tries - 1), 30);
    };
    id = setTimeout(() => go(10), 0);
    return () => clearTimeout(id);
  }, [live, pane, panelMounts]);

  // A click on the page while the dock has the keys: back to the page (its click already moved the page's focus).
  pageFocus.current = (id) => { if (pane && entered && id !== null) { ctl.current?.blur(); left(); } };

  // Alt+J: open (and enter), enter an open pane the person had left, or close from inside; not under a dialog, a menu or
  // the lock screen. Before, Alt+J from the page closed a pane that was open but left: only a click got back in.
  useGlobalKey((k) => {
    if (k.eventType === 'release' || !isChord(k)) return false;
    if (isLocked() || layers - (ownLayer ? 1 : 0) > 0) return false;
    if (dock.isOpen && pane && !entered) { before.current = door.current?.page.current() ?? null; setEntered(true); return true; }
    dock.toggle();
    return true;
  });

  if (!dock.isOpen) return null;
  const frame: AskDockFrame = { mode: pane ? 'pane' : 'sheet', entered: pane ? entered : true, leave };
  const inner = (
    <AskDockFrameCtx value={frame}>
      <CtlInto into={ctl} />
      <DockHint pane={pane} />
      <ShellChords keymap={keymap} />
      {/* What took the focus keeps it: not the control the person left the pane from (an approval's Allow once). Under a layer (a
          dialog, the command search, the lock screen) nothing enters: the pane's keys would go above it. */}
      {pane && <EnterOnFocus entered={entered} enter={() => {
        if (coveredNow() || isLocked()) { ctl.current?.blur(); return; }
        saved.current = ctl.current?.current() ?? null;
        byFocus.current = true;
        setEntered(true);
      }} />}
      {pane && <RegionKeys out={(by, region) => { out(by, region); }} />}
      <Box dir="row" grow={1} shrink={1} minWidth={0}>
        {pane && <PaneSeparator value={px} range={RANGE} onChange={setPx} dir={-1} label={tt('dock.resize')} />}
        <PaneSize dir="column" grow={1} shrink={1} minWidth={0} clip boxRef={body}>
          <Body onPanel={() => setPanelMounts((n) => n + 1)}>{null}</Body>
        </PaneSize>
      </Box>
    </AskDockFrameCtx>
  );

  if (!pane) {
    return (
      <Layer open kind="modal" place={{ at: 'full' }} frame="none" onEscape={() => dock.close()} initialFocus="none" sem={{ role: 'complementary', name: tt('dock.name') }}>
        {inner}
      </Layer>
    );
  }
  // The pane's columns: the stored width, never leaving the page less than ASK_PAGE_MIN_COLS.
  const cols = Math.max(DOCK_MIN / CELL_PX, Math.min(Math.round(px / CELL_PX), width - side - ASK_PAGE_MIN_COLS));
  return (
    <Box dir="column" width={cols} shrink={0} boxRef={panel} sem={{ role: 'complementary', name: tt('dock.name') }}>
      {/* In the PAGE scope (outside the pane's own root): the pane's stop in the page's Tab and F6 order. */}
      <FocusRegion order={3}><DockDoor into={door} enter={(by) => { if (!entered) { before.current = door.current?.lastPage() ?? null; entryBy.current = by; if (by !== 0) saved.current = null; setEntered(true); } }} /></FocusRegion>
      {wrap(inner)}
    </Box>
  );
}
