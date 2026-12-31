// The shell's regions, each built once: the grid regions notice, side, top, line, main, dock
// (each one's grid-area is its region id, AppShell.module.css) and the parts outside the grid: the skip link, the scrim,
// the phone tab bar (tabbar), the phone drawer (side with navAt: drawer) and the overlay or sheet dock (dock, position:
// fixed). A shell document composes them; the controller (controller.ts) feeds them. Moved out of AppShell unchanged:
// the same elements, classes and order, so FULL draws as it did.
import { Activity, memo, startTransition, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, cx } from '@kit/controls/Button';
import type { PageManifest } from '@kit/page';
import { PaneSeparator } from '@kit/layouts/PaneSeparator';
import { usePathname } from '@kit/nav';
import { useStrings } from '@kit/strings';
import { AreasBar } from './AreasStrip';
import { AskDock } from './AskDock';
import { BandLight } from './BandLight';
import { BottomNav } from './BottomNav';
import type { ShellController } from './controller';
import { placesRegion, type RegionId } from './grid/shellGrid';
import { overlayOpen } from './keygate';
import { fullShellNav, homeForBar, type ShellNav } from './navDoc';
import { NoticeRow } from './notices';
import { browserIdle, saveData } from './preload';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import strings from './strings.en.json';
import s from './AppShell.module.css';

// The shell parts that never read the route skip the render a page switch starts in the shell (each still
// renders on its own state, stores and props). Their callbacks are stable for that.
const StillTopBar = memo(TopBar);
const StillBottomNav = memo(BottomNav);
const StillAreasBar = memo(AreasBar);
const NO_TABS: readonly string[] = [];

/** A grid region is drawn only where the tier's own areas, or the current state's grid, place it: a region the
 *  document leaves out is not drawn (it would fall into an implicit grid track). FULL places every region it draws. */
const placed = (ctl: ShellController, region: RegionId): boolean =>
  placesRegion(ctl.grid.def, region) || ctl.grid.areas.split(/["\s]+/).includes(region);

/** The skip link, the first stop; outside the grid. */
export function SkipRegion({ ctl }: { ctl: ShellController }) {
  const t = useStrings(strings);
  return (
    <a className={s.skip} href="#hub-main" inert={ctl.inert} onClick={(e) => { e.preventDefault(); document.getElementById('hub-main')?.focus(); }}>
      {t('skipToContent')}
    </a>
  );
}

/** notice: the notice row (announcement bars, else the soft-launch welcome band), drawn as the first row (above the top
 *  bar and the sidebar), after the skip link, which stays the first stop; inert like the top bar under a phone's sheet or
 *  drawer. */
export function NoticeRegion({ ctl }: { ctl: ShellController }) {
  if (!placed(ctl, 'notice')) return null;
  return (
    <div className={s.notice} inert={ctl.inert}>
      <NoticeRow hidden={ctl.focus} />
    </div>
  );
}

/** How long after the shell's first drawing a phone's closed drawer is drawn at the earliest, then once the browser is idle. */
export const DRAWER_LATER_MS = 4000;
/** Whether the sidebar is drawn yet. Inline: always. The phone's drawer holds the whole menu with its lists and their reads, and
 *  while it is closed nobody sees it: it waits until the page has had its start, so it does not hold up what is seen. Opened
 *  sooner, it is drawn with that press, in the same render (the controller moves the focus into it right after). */
function useDrawerDue({ drawer, drawerOpen }: ShellController): boolean {
  const [due, setDue] = useState(false);
  const later = drawer && !due;
  useEffect(() => {
    if (!later) return undefined;
    if (drawerOpen) {
      setDue(true);
      return undefined;
    }
    const idle = browserIdle();
    let asked: number | null = null;
    const timer = window.setTimeout(() => {
      if (idle) asked = idle.request(() => startTransition(() => setDue(true)));
    }, DRAWER_LATER_MS);
    return () => {
      window.clearTimeout(timer);
      if (asked !== null) idle?.cancel(asked);
    };
  }, [later, drawerOpen]);
  return !drawer || due || drawerOpen;
}

/** How long after its closing the phone's drawer still follows at once: past its way out (--dur-exit). */
export const DRAWER_OUT_MS = 400;
/** How long after a change of page the resting drawer is let be: past the new page's start. */
export const DRAWER_REST_MS = 1500;
/** Whether the phone's closed drawer rests (a hidden React Activity): from a change of page until the new page has had its
 *  start, when it catches up, so that More finds it ready. Without that every press that opened a page first drew the closed
 *  menu anew. `on`: the page it is drawn for; null while it is open or has just been, when it follows at once. A window of
 *  one of its rows keeps it awake. */
function useDrawerRests({ drawer, drawerOpen }: ShellController): boolean {
  const path = usePathname();
  const [on, setOn] = useState<string | null>(path);
  useEffect(() => {
    if (drawerOpen) {
      setOn(null);
      return undefined;
    }
    if (on === path) return undefined;
    const idle = browserIdle();
    let asked: number | null = null;
    const timer = window.setInterval(() => {
      if (on === null && overlayOpen()) return;
      window.clearInterval(timer);
      // Just closed, it stands on this page already: only noted, so that the next change of page finds it at rest.
      if (on === null || !idle) startTransition(() => setOn(path));
      else asked = idle.request(() => startTransition(() => setOn(path)));
    }, on === null ? DRAWER_OUT_MS : DRAWER_REST_MS);
    return () => {
      window.clearInterval(timer);
      if (asked !== null) idle?.cancel(asked);
    };
  }, [drawerOpen, on, path]);
  return drawer && !drawerOpen && on !== null && on !== path;
}

/** Holds the sidebar and lets it rest. On its own, so that noting where the drawer stands does not draw the whole menu again. */
function Resting({ ctl, children }: { ctl: ShellController; children: ReactNode }) {
  return <Activity mode={useDrawerRests(ctl) ? 'hidden' : 'visible'}>{children}</Activity>;
}

/** side: the sidebar with its edge handle (inline), or the phone's More drawer (navAt: drawer, outside the grid). */
export function SideRegion({ ctl, pages, nav, offerUpgrade }: { ctl: ShellController; pages: readonly PageManifest[]; nav: ShellNav; offerUpgrade: boolean }) {
  const t = useStrings(strings);
  const due = useDrawerDue(ctl);
  if (!due || !ctl.navDrawn || (!ctl.drawer && !placed(ctl, 'side'))) return null;
  return (
    <Resting ctl={ctl}><Sidebar
      pages={pages}
      nav={nav}
      railOnly={ctl.railOnly}
      // The drawer leaves out the tab bar's destinations only while the tier draws a tab bar.
      tabbed={ctl.grid.def.tabbar === 'tabs' ? undefined : NO_TABS}
      offerUpgrade={offerUpgrade}
      collapsed={ctl.collapsed}
      onToggleCollapsed={ctl.toggleCollapsed}
      onNavigate={ctl.closeMore}
      onDismiss={ctl.dismissMore}
      drawer={ctl.drawer}
      className={s.sidebar}
      handle={
        !ctl.railOnly && <div
          className={cx(s.edge, ctl.edge.drag && s.edgeDrag)}
          onPointerDownCapture={ctl.edge.pointerDown}
          onPointerUp={ctl.edge.pointerEnd}
          onPointerCancel={ctl.edge.pointerEnd}
          onLostPointerCapture={ctl.edge.pointerEnd}
          onKeyDownCapture={ctl.edge.keyDown}
        >
          <PaneSeparator value={ctl.side} range={ctl.edgeRange} onChange={ctl.edge.resize} dir={1} label={t('nav.resize')} />
        </div>
      }
    /></Resting>
  );
}

/** The drawer's scrim (outside the grid). */
export function ScrimPart({ ctl }: { ctl: ShellController }) {
  return <div className={s.scrim} onClick={ctl.dismissMore} aria-hidden="true" />;
}

/** top: the top bar, with the parts the tier names. Under a phone's Ask sheet (full screen) or its open More drawer the chrome and the page are inert:
 *  Tab stays in the sheet or the drawer. Where neither a menu nor a tab bar leads Home, the bar does (navDoc.ts homeForBar). */
export function TopRegion({ ctl, pages, nav, onOpenPalette, onOpenShortcuts }: { ctl: ShellController; pages: readonly PageManifest[]; nav: ShellNav; onOpenPalette: () => void; onOpenShortcuts: () => void }) {
  const side = !ctl.phone && ctl.navDrawn && placed(ctl, 'side');
  const bar = ctl.phone && ctl.grid.def.tabbar !== 'none';
  const drawer = ctl.navDrawn;
  const home = useMemo(() => homeForBar(nav, pages, { side, bar, drawer }), [nav, pages, side, bar, drawer]);
  if (!placed(ctl, 'top')) return null;
  const custom = nav !== fullShellNav() || !ctl.navDrawn || !ctl.grid.def.topbar.includes('context');
  return <StillTopBar className={s.topbar} home={home} zones={custom ? ctl.grid.def.topbar : undefined} inert={ctl.inert} onOpenPalette={onOpenPalette} onOpenShortcuts={onOpenShortcuts} />;
}

export interface SwitchLine {
  text: string | null;
  still: string | null;
  /** A switch the shell started (Cancel shows). */
  cancellable: boolean;
  cancel: () => void;
  hintRow: (el: HTMLDivElement | null) => void;
}
/** line: the switch line. The live region stays mounted, empty while idle, so its text is read out when it appears;
 *  Cancel sits outside it, so it is not read as part of the message. */
export function LineRegion({ ctl, line }: { ctl: ShellController; line: SwitchLine }) {
  const t = useStrings(strings);
  if (!placed(ctl, 'line')) return null;
  return (
    <div ref={line.hintRow} className={cx(s.switchLine, line.text !== null && s.switchOn)} data-hub-switch-line="" inert={ctl.inert}>
      <span className={s.switchText} role="status" aria-live="polite">
        {line.text !== null && <span>{line.text}</span>}
        {line.still !== null && <span className={s.switchStill}>{line.still}</span>}
      </span>
      {line.cancellable && (
        <Button variant="ghost" size="sm" aria-label={t('switchCancelName')} onPress={line.cancel}>
          {t('switchCancel')}
        </Button>
      )}
    </div>
  );
}

/** main: the content area (the named `content` container and the one scroll container). `wallpaper`: the page's manifest
 *  asks for the look's picture under its thinner veil. A person who saves data gets no picture. */
export function MainRegion({ ctl, mode, wallpaper, children }: { ctl: ShellController; mode: 'canvas' | 'wizard' | null; wallpaper?: 'clear' | undefined; children: ReactNode }) {
  return (
    <main
      id="hub-main"
      data-hub-content=""
      className={cx(s.main, mode === 'canvas' && s.canvas, mode === 'wizard' && s.wizard, wallpaper === 'clear' && s.clear, saveData() && s.plain)}
      tabIndex={-1}
      inert={ctl.inert}
    >
      {children}
      {wallpaper === 'clear' && <BandLight />}
    </main>
  );
}

/** dock: the Ask dock, drawn while Ask is open: a grid track (push), or fixed over the page (overlay, sheet). */
export function DockRegion({ ctl, open, onNew, children }: { ctl: ShellController; open: boolean; onNew?: () => void; children: ReactNode }) {
  // No dock with the tier's ask "none", nor a push dock the tier's areas leave out.
  if (!open || ctl.dockMode === 'none' || (ctl.dockMode === 'push' && !placed(ctl, 'dock'))) return null;
  return (
    <div className={s.dock}>
      <AskDock width={ctl.dockWidth} max={ctl.dockMax} sheet={ctl.sheetOpen} onNew={onNew}>
        {children}
      </AskDock>
    </div>
  );
}

/** tabbar: the phone's bottom tab bar (outside the grid; hidden while Ask is open, BottomNav). */
export function TabbarPart({ ctl, pages, nav }: { ctl: ShellController; pages: readonly PageManifest[]; nav: ShellNav }) {
  // Without a nav drawn there is no drawer behind More.
  const drawn = useMemo(() => (ctl.navDrawn || nav.more === 'none' ? nav : { ...nav, more: 'none' as const }), [ctl.navDrawn, nav]);
  // A phone tier whose tabbar is "none" draws no tab bar (wider tiers keep it hidden by CSS, as FULL does).
  if (ctl.phone && ctl.grid.def.tabbar === 'none') return null;
  if (drawn === fullShellNav()) {
    return <StillAreasBar pages={pages} open={ctl.moreOpen} onOpen={ctl.toggleMore} className={s.bottom} inert={ctl.drawerOpen} />;
  }
  return <StillBottomNav pages={pages} nav={drawn} onMore={ctl.toggleMore} moreOpen={ctl.moreOpen} className={s.bottom} inert={ctl.drawerOpen} />;
}
