// The shared shell controller: the behaviour every shell uses, whatever its document. It decides the rail
// (railCollapsed: the person, the AI-page rule, the tier's railDefault), the dock mode and
// width (--dock-cur), the sidebar's drag width and its memory (--sidebar-w), focus mode and the pinned notice, the
// phone drawer, and the inert and focus moves. The shell document only says how each state looks (shell/grid); a
// document cannot change any of this. The parts no document sets stay in AppShell.module.css and the region
// components: the phone end padding and FAB room, the phone scrollbar gutter, the drawer's width and slide, the overlay
// dock's top inset, the coarse-pointer edge handle, the tab bar hiding while Ask is open, TopBar's own 1024 rule.
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from '@tanstack/react-router';
import { pageOpens } from '@core';
import { DOCK_MAX, focusAskDock, useAskDock } from '@kit/ask';
import { hubFrame } from '@kit/hubFrame';
import { usePaneWidth } from '@kit/layouts/PaneSeparator';
import { readPaneWidth } from '@kit/layouts/paneWidth';
import { focusPage } from './AskDock';
import { useChromeIsHidden } from './chrome';
// The frame's numbers have one source, the kit's (kit/geometry/frame.ts); shell/frame.ts wraps it for the theme's tokens.
import { dockMax as dockMaxOf, FRAME_FIXED, sidebarDrawn as drawnSidebar } from '@kit/geometry/frame';
import { AREAS_W, AREAS_WIDE, STRIP_GREW } from './areas';
import { FULL_FRAME, MENU_FRAME, rootFrameProps, sidebarRange, type FrameTokens } from './frame';
import { useFocusHandoff } from './handoff';
import { useNoticePinned } from './notices';
import { focusShownTitle, pageCalled } from './pageHost';
import { useMedia, useShellPrefs } from './prefs';
import { besideChat, CHAT_TIGHT, onAiTab, railCollapsed } from './railMode';
import { drawnTier, fullShell, PHONE_QUERY, shellGrid, tierOfMedia, WIDE_QUERY, XL_QUERY, type ShellDoc, type ShellGridOut, type ShellTier, type TierId } from './grid/shellGrid';
import s from './AppShell.module.css';

/** The frame's custom properties beyond FULL's on the document root (frame.ts rootFrameProps), so the parts drawn
 *  outside the shell (the drawers, the palette) read the same lengths; removed again when the frame goes. FULL's frame
 *  sets none. */
function useRootFrame(frame: FrameTokens, viewportWidth: number): void {
  const props = rootFrameProps(frame, viewportWidth);
  const key = JSON.stringify(props);
  useLayoutEffect(() => {
    const set = JSON.parse(key) as Record<string, string>;
    const root = document.documentElement;
    for (const [k, v] of Object.entries(set)) root.style.setProperty(k, v);
    return () => {
      for (const k of Object.keys(set)) root.style.removeProperty(k);
    };
  }, [key]);
}

/** The width the Hub has: the window's, at most its frame's (kit/hubFrame.ts). Followed on resize (0 where there is no window). */
function useViewportWidth(): number {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener('resize', onChange);
      return () => window.removeEventListener('resize', onChange);
    },
    () => hubFrame().width,
    () => 0,
  );
}

/** How Ask's dock draws at this tier; "none": no dock (the tier's ask "none"). */
export type DockMode = 'sheet' | 'overlay' | 'push' | 'none';

/** The tier's own rail default: "collapsed" and "expanded" say it; "default" is FULL's rule (a rail below 1280). The
 *  person's own toggle and the AI-page rule still decide over it (railCollapsed). */
const railDefaultOf = (d: string, wide: boolean): boolean => (d === 'collapsed' ? true : d === 'expanded' ? false : !wide);

export type NavMode = 'list' | 'rail' | 'tabs' | 'none';

export interface ShellController {
  tier: TierId;
  phone: boolean;
  wide: boolean;
  xl: boolean;
  grid: ShellGridOut;
  /** The tier's nav mode as drawn ("strip" and "menu" draw as "list" for now). */
  navMode: NavMode;
  /** The tier always draws the rail: no fold toggle and no width handle. */
  railOnly: boolean;
  /** A nav is drawn (inline or as the phone drawer); without one the tab bar has no More. */
  navDrawn: boolean;
  collapsed: boolean;
  toggleCollapsed: () => void;
  dockMode: DockMode;
  dockWidth: number;
  dockMax: number;
  sidebarDrawn: number;
  sidebarOverride: boolean;
  /** The edge handle's value: the rail's width or the drawn sidebar width. */
  side: number;
  /** The edge handle's range: from the rail's width to the sidebar's widest; its default (Enter) is the frame's width. */
  edgeRange: { min: number; max: number; def: number };
  edge: {
    drag: boolean;
    resize: (w: number) => void;
    pointerDown: () => void;
    pointerEnd: () => void;
    keyDown: () => void;
  };
  focus: boolean;
  pinned: boolean;
  sheetOpen: boolean;
  /** The nav is the phone drawer (the tier's navAt: drawer). */
  drawer: boolean;
  moreOpen: boolean;
  drawerOpen: boolean;
  toggleMore: () => void;
  closeMore: () => void;
  dismissMore: () => void;
  /** The chrome and the page behind a phone's sheet or open drawer. */
  inert: boolean;
  shellRef: React.RefObject<HTMLDivElement | null>;
}

/** `alone`: a page that has no list in the menu (areas.ts standsAlone): only the strip stands beside it, and nothing folds or drags. */
export function useShellController({ shell, frame = FULL_FRAME, path, alone = false }: { shell: ShellDoc; frame?: FrameTokens; path: string; alone?: boolean }): ShellController {
  const prefs = useShellPrefs();
  const ask = useAskDock();
  const wide = useMedia(WIDE_QUERY);
  const roomy = useMedia(AREAS_WIDE);
  const phone = useMedia(PHONE_QUERY);
  const xl = useMedia(XL_QUERY);
  const tier = tierOfMedia({ phone, wide, xl });
  // The tier as the shell draws it (shellGrid.ts drawnTier: the same answer the grid gives).
  const def = drawnTier((shell.tiers as unknown as Record<TierId, ShellTier>)[tier], tier);
  // The tier's nav mode: "list" is the sidebar as today (the person folds it to the rail); "rail" always draws the rail
  // (no fold toggle, no width handle); "none" draws no nav, and "tabs" none beside the tab bar. "strip" and "menu" are
  // not drawn yet: they draw as "list".
  const navMode: NavMode = def.nav === 'rail' || def.nav === 'none' || def.nav === 'tabs' ? def.nav : 'list';
  // The Hub's own menu, with areas; a shell drawn from a document has the kit's frame and the plain sidebar.
  const areas = frame === MENU_FRAME;
  const railOnly = (navMode === 'rail' || (alone && areas && navMode === 'list')) && def.navAt === 'inline';
  const navDrawn = navMode !== 'none' && !(navMode === 'tabs' && def.navAt === 'inline');
  const [moreOpen, setMoreOpen] = useState(false);
  // Rail mode (railMode.ts): on the AI tab under 1560 px the sidebar is a rail unless toggled there; leaving forgets the
  // toggle and draws the person's own setting again. Leaving is read from every history entry, not from a render off the
  // AI tab: /ai -> /home -> /ai in one tick renders only the last /ai, and the toggle must still be forgotten.
  const router = useRouter();
  // The menu with areas holds the chats itself, so there it stays open on the AI tab.
  const onAi = onAiTab(path) && !areas;
  const [aiChoice, setAiChoice] = useState<boolean | null>(null);
  useEffect(
    () =>
      router.history.subscribe(({ location }) => {
        if (!onAiTab(location.pathname)) setAiChoice(null);
      }),
    [router],
  );
  const own = prefs.collapsed ?? railDefaultOf(def.railDefault, areas ? roomy : wide);
  // The menu with areas makes room for the side chat (railMode.ts besideChat): never saved, so it is back when the chat closes.
  const [chatChoice, setChatChoice] = useState<boolean | null>(null);
  const tight = useMedia(CHAT_TIGHT) && areas && ask.isOpen && !phone;
  useEffect(() => { if (!tight) setChatChoice(null); }, [tight]);
  const collapsed = railOnly || (tight ? besideChat(chatChoice) : railCollapsed({ own, onAi, xl, choice: aiChoice }));
  const toggleCollapsed = () => {
    if (railOnly) return;
    if (tight) setChatChoice(!collapsed);
    else if (onAi) setAiChoice(!collapsed);
    else prefs.setCollapsed(!collapsed);
  };
  // The tier's ask mode (FULL: sheet on phones, overlay 768-1279, push from 1280). "page" is not drawn today: it
  // keeps FULL's mode for the width (drawnTier). "none" draws no dock: Ask never opens as a dock there.
  const dockMode: DockMode = def.ask === 'page' ? (phone ? 'sheet' : wide ? 'push' : 'overlay') : def.ask;
  // Overlaying (768-1279), the dock never covers the whole page: it leaves OVERLAY_PAGE_MIN beside the sidebar, even
  // when that draws it narrower than DOCK_MIN (768 with FULL's sidebar expanded: 768 - 240 - OVERLAY_PAGE_MIN leaves 240). The width the
  // person asked for is stored as is and drawn again where there is room.
  const vw = useViewportWidth();
  // The frame (frame.ts): the theme's lengths, FULL's by default. The sidebar's width is the person's drag first (the
  // remembered width), else the frame's; the rail is the frame's.
  useRootFrame(frame, vw);
  // The menu with areas has its own width and remembers its own drag: its strip never gets narrower, only its panel.
  const pane = areas ? 'sidebar-areas' : 'sidebar';
  const SIDEBAR = useMemo(() => areas ? { ...sidebarRange(frame), min: AREAS_W - 20, max: 500 + STRIP_GREW, def: AREAS_W } : sidebarRange(frame), [areas, frame]);
  const RAIL_W = frame['sidebar-w-collapsed'];
  // What is remembered leaves out what the strip grew since (areas.ts STRIP_GREW).
  const grew = areas ? STRIP_GREW : 0;
  const kept = useMemo(() => ({ ...SIDEBAR, min: SIDEBAR.min - grew, max: SIDEBAR.max - grew, def: SIDEBAR.def - grew }), [SIDEBAR, grew]);
  const [storedW, storeW] = usePaneWidth(pane, 'w', kept);
  // Whether the person has a width of their own (a drag or a key on the handle, now or on an earlier load): only then
  // does the remembered width draw; otherwise the frame's, also when the frame changes while the shell stays mounted.
  const [ownW, setOwnW] = useState(() => Number.isFinite(readPaneWidth(pane, 'w', { ...kept, def: Number.NaN })));
  const sidebarW = ownW ? storedW + grew : SIDEBAR.def;
  const setSidebarW = (w: number) => {
    setOwnW(true);
    storeW(w - grew);
  };
  const sidebarDrawn = drawnSidebar(sidebarW, vw);
  const side = collapsed ? RAIL_W : sidebarDrawn;
  const edgeRange = useMemo(() => ({ min: RAIL_W, max: SIDEBAR.max, def: SIDEBAR.def }), [RAIL_W, SIDEBAR]);
  // The edge handle: one width from the rail to SIDEBAR.max. A drag under RAIL_SNAP draws the rail (the collapse
  // toggle) and keeps the width the drag started from, not the last one it passed on the way; out of the
  // rail, past it, the sidebar at the drawn width, never under SIDEBAR.min. A key step crosses the gap between the rail
  // and SIDEBAR.min at once: narrower than the minimum is the rail, wider than the rail the remembered
  // width. The wrapper tells a key from a drag (capture handlers, before the separator's own).
  const edgeGesture = useRef({ key: false, from: SIDEBAR.def });
  // A drag in progress keeps the handle drawn even where the rail has none (a touch screen), so a drag that crosses
  // into the rail keeps its pointer and can come back out before it ends.
  const [edgeDrag, setEdgeDrag] = useState(false);
  const resizeSidebar = (w: number) => {
    const g = edgeGesture.current;
    if (g.key && w < SIDEBAR.min && (collapsed ? w > RAIL_W : true)) {
      toggleCollapsed();
      return;
    }
    if (w < FRAME_FIXED.railSnap) {
      if (!collapsed) {
        toggleCollapsed();
        if (!g.key) setSidebarW(g.from);
      }
      return;
    }
    if (collapsed) toggleCollapsed();
    setSidebarW(Math.max(SIDEBAR.min, w));
  };
  const dockMax = dockMode === 'none' ? DOCK_MAX : dockMaxOf(dockMode, vw, side, DOCK_MAX);
  const dock = FRAME_FIXED.dockDefault;
  const dockWidth = Math.min(dockMax, ask.width ?? (xl ? dock.wide : wide ? dock.desktop : dock.tablet));
  // Focus mode (useChromeHidden): the chrome is hidden, never unmounted, the dock included, so no sheet covers the
  // page then; the More drawer closes.
  const focus = useChromeIsHidden();
  const pinned = useNoticePinned();
  const sheetOpen = ask.isOpen && dockMode === 'sheet' && !focus;
  useEffect(() => {
    if (focus || sheetOpen) setMoreOpen(false);
  }, [focus, sheetOpen]);

  // Opening the dock by any entry (top bar, phone tab, a page's Ask button) puts focus in it, as
  // Ctrl/⌘J does; closing it puts focus back on what had it before (the entry that opened it), else on the page,
  // never on <body>. A dock restored open at load takes no focus, and a close while focus is on the page leaves it.
  const askOpened = useRef(ask.isOpen);
  const askReturn = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (ask.isOpen === askOpened.current) return;
    askOpened.current = ask.isOpen;
    const inDock = () => !!document.querySelector('[data-hub-dock]')?.contains(document.activeElement);
    if (ask.isOpen) {
      const a = document.activeElement;
      askReturn.current = a instanceof HTMLElement && a !== document.body && !a.closest('[data-hub-dock]') ? a : null;
      // After the dock has drawn; not when the person put focus somewhere else in between (a newer choice wins).
      const raf = requestAnimationFrame(() => {
        const now = document.activeElement;
        if (!inDock() && (now === a || now === document.body || !now)) focusAskDock();
      });
      return () => cancelAnimationFrame(raf);
    }
    const back = askReturn.current;
    askReturn.current = null;
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    back?.focus({ preventScroll: true });
    if (!back?.isConnected || document.activeElement !== back) focusPage();
  }, [ask.isOpen]);

  // The open dock becomes the phone's sheet (a resize below 768, or focus mode ending on a phone): the page under it
  // goes inert, so focus left there moves into the sheet. Only on that change, never on every resize; opening is the
  // effect above's.
  const sheetWas = useRef(sheetOpen);
  const askWasOpen = useRef(ask.isOpen);
  useEffect(() => {
    const was = sheetWas.current;
    const openBefore = askWasOpen.current;
    sheetWas.current = sheetOpen;
    askWasOpen.current = ask.isOpen;
    if (!sheetOpen || was || !openBefore) return;
    const raf = requestAnimationFrame(() => {
      if (!document.querySelector('[data-hub-dock]')?.contains(document.activeElement)) focusAskDock();
    });
    return () => cancelAnimationFrame(raf);
  }, [sheetOpen, ask.isOpen]);

  // With no nav drawn there is no drawer to open.
  const toggleMore = useCallback(() => setMoreOpen((v) => !v && navDrawn), [navDrawn]);
  useEffect(() => {
    if (!navDrawn) setMoreOpen(false);
  }, [navDrawn]);
  const closeMore = useCallback(() => setMoreOpen(false), []);

  // Close the phone drawer on navigation.
  const lastPath = useRef(path);
  useEffect(() => {
    if (lastPath.current === path) return;
    lastPath.current = path;
    setMoreOpen(false);
  }, [path]);
  // The pages draw a step behind the route (app/router.tsx): this path moves in the same background render
  // that gets the new page ready (its view loaded), so the title focused is the new page's, even when its view loaded
  // late. The view change itself (core setView) is the page host's (ShellView): it moves before the new page
  // renders, and the page renders in the pass right after it, before the frame paints.
  useLayoutEffect(pageCalled, [path]);
  // Until it stands, what the Hub reads for itself keeps still (core/newVersion.ts).
  const calledBefore = useRef(path);
  useLayoutEffect(() => { if (calledBefore.current !== path) { pageOpens(path, calledBefore.current); calledBefore.current = path; } }, [path]);
  const shownPath = useDeferredValue(path);
  const lastShown = useRef(shownPath);
  useLayoutEffect(() => {
    if (lastShown.current === shownPath) return;
    lastShown.current = shownPath;
    const id = requestAnimationFrame(focusShownTitle);
    return () => cancelAnimationFrame(id);
  }, [shownPath]);

  // The phone More drawer is modal while open: focus moves into it (the current page's row, else its first link), the skip
  // link, top bar, switch line, page and bottom bar behind its scrim are inert, and Escape or the scrim closes it and gives
  // focus back to what had it before (the More tab). A close by navigation leaves focus to the new page's title. A layout
  // effect: it reads the focused element in the commit that makes the bottom bar inert, before a style pass can move focus
  // off it.
  const grid = shellGrid(shell, tier, { rail: collapsed, focus, pinned, askOpen: ask.isOpen, navOff: !navDrawn });
  const drawer = grid.outside.side === 'drawer';
  const drawerOpen = moreOpen && drawer;
  const shellRef = useRef<HTMLDivElement>(null);
  // Under a theme's shell, a resize or zoom that takes the focused nav element away hands focus on, never offscreen
  // (handoff.ts). The default Hub's shell leaves focus to the browser.
  useFocusHandoff(shellRef, shell !== fullShell());
  const moreOpener = useRef<HTMLElement | null>(null);
  const moreGiveBack = useRef(false);
  const dismissMore = useCallback(() => {
    moreGiveBack.current = true;
    setMoreOpen(false);
  }, []);
  useLayoutEffect(() => {
    if (drawerOpen) {
      const had = document.activeElement;
      moreOpener.current = had instanceof HTMLElement && had !== document.body ? had : null;
      moreGiveBack.current = false;
      const nav = shellRef.current?.querySelector<HTMLElement>(`.${s.sidebar}`);
      const first = nav?.querySelector<HTMLElement>('[aria-current="page"]') ?? nav?.querySelector<HTMLElement>('a[href]');
      first?.focus();
      return;
    }
    const back = moreOpener.current;
    moreOpener.current = null;
    if (moreGiveBack.current && back?.isConnected) back.focus();
    moreGiveBack.current = false;
  }, [drawerOpen]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismissMore();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen, dismissMore]);

  return {
    tier,
    phone,
    wide,
    xl,
    grid,
    navMode,
    railOnly,
    navDrawn,
    collapsed,
    toggleCollapsed,
    dockMode,
    dockWidth,
    dockMax,
    sidebarDrawn,
    sidebarOverride: areas || ownW || frame !== MENU_FRAME || sidebarDrawn !== sidebarW,
    side,
    edgeRange,
    edge: {
      drag: edgeDrag,
      resize: resizeSidebar,
      pointerDown: () => {
        edgeGesture.current = { key: false, from: sidebarW };
        setEdgeDrag(true);
      },
      pointerEnd: () => setEdgeDrag(false),
      keyDown: () => (edgeGesture.current = { key: true, from: sidebarW }),
    },
    focus,
    pinned,
    sheetOpen,
    drawer,
    moreOpen,
    drawerOpen,
    toggleMore,
    closeMore,
    dismissMore,
    inert: sheetOpen || drawerOpen,
    shellRef,
  };
}
