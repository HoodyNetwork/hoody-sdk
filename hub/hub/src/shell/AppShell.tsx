// The app shell: sidebar (240 / 56 rail / phone drawer), 48 px top bar, the content
// area `main` (the named `content` container and the one scroll container), the Ask dock, and on
// phones the bottom tab bar. Nav items, commands and titles come from page manifests; the shell
// never imports a page.
// The behaviour is the shared shell controller's (controller.ts), the parts are
// the region components (regions.tsx), and the grid is the ShellGrid renderer's (grid/shellGrid.ts) from a normalized
// v3 shell (FULL's by default), drawn inside the shell boundaries (shellBoundary.tsx).
import { memo, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { askOn, dropAskDraft, focusAskDock, useAskDock } from '@kit/ask';
import { cx } from '@kit/controls/Button';
import { FULL_LAYOUT, ThemeLayoutContext, type ThemeLayout } from '@kit/layouts/composed/ThemeLayout';
import { useGo, usePathname } from '@kit/nav';
import type { PageManifest } from '@kit/page';
import { Toaster } from '@kit/states/Toast';
import { useStrings } from '@kit/strings';
import { focusPage } from './AskDock';
import { warmAsk } from './askWarm';
import { preloadOnIdle } from './preload';
import { NavTotalsProvider } from './navCount';
import { ChromeRestore } from './chrome';
import { ContributionsProvider } from './contributions';
import { useGlobalKeys } from './keys';
import { setView } from '@core/shell';
import { askHasFocus } from '../ask';
import { switchTarget, useShellData } from './context';
import { LiveShellData, SWITCH_SHOW_MS } from './live';
import { RenameRealmsProvider } from './RenameRealms';
import { PagesProvider, segment } from './pageLinks';
import { QuestionsAsideProvider } from './QuestionsAside';
import { ShellView, ShownPageWait } from './pageHost';
import { CoreNotices } from './notices';
import { RealmWait, useRealmParam } from './realmParam';
import { BotHintPlacement } from './notify/NotifyHint';
import { AlertRunner } from './notify/AlertRunner';
import { ComputerLoginDialog } from './ComputerLogin';
import { OtpDialog } from './OtpDialog';
import { SignOutConfirm } from './signOut';
import { LeaveConfirm } from './LeaveConfirm';
import { chunkLoadFailed } from './staleChunk';
import { setPaletteOpener, setShortcutsOpener } from './shortcutsOpen';
import { useUpgradeOffer } from './navigation/serverOffer';
import { ContextOutlet, useOnContextSwitch } from './switch';
import { cancelSwitch } from './switchOp';
import { useShellController } from './controller';
import { DockRegion, LineRegion, MainRegion, NoticeRegion, ScrimPart, SideRegion, SkipRegion, TabbarPart, TopRegion } from './regions';
import { ResetPart, ShellBoundaries } from './shellBoundary';
import type { ShellTheme } from './shellTheme';
import { endThemePreview, usePreviewTheme } from './themePreview';
import { FULL_FRAME, type FrameTokens } from './frame';
import { fullShellNav, type ShellNav } from './navDoc';
import { useOwnLook } from './ownLook';
import { routeChanged, useReadyShellTheme } from './readyTheme';
import { useResetLoad } from './resetLoad';
import { fullShell, gridStyle, type ShellDoc } from './grid/shellGrid';
import strings from './strings.en.json';
import s from './AppShell.module.css';

// The shell parts that never read the route skip the render a page switch starts in the shell (each still
// renders on its own state, stores and props). Their callbacks below are stable for that.
const StillChromeRestore = memo(ChromeRestore);
const StillOtpDialog = memo(OtpDialog);
const StillComputerLogin = memo(ComputerLoginDialog);
const StillSignOutConfirm = memo(SignOutConfirm);
const StillLeaveConfirm = memo(LeaveConfirm);
const StillAlertRunner = memo(AlertRunner);
const StillToaster = memo(Toaster);

// Keep the shell interactive while a first open loads. Retain the component for focus
// restoration, exit transitions and subsequent opens with a warm search index.
const loadPalette = () => import('./CommandPalette').then(({ CommandPalette }) => memo(CommandPalette));
const loadShortcuts = () => import('./ShortcutsSheet').then(({ ShortcutsSheet }) => memo(ShortcutsSheet));

function usePanel<C>(open: boolean, setOpen: (open: boolean) => void, load: () => Promise<C>) {
  const [Panel, setPanel] = useState<C | null>(null);
  useEffect(() => {
    if (!open || Panel) return;
    let live = true;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', cancel);
    void load().then(
      (component) => { if (live) setPanel(() => component); },
      (error: unknown) => {
        if (!live) return;
        setOpen(false);
        void chunkLoadFailed(error);
      },
    );
    return () => {
      live = false;
      window.removeEventListener('keydown', cancel);
    };
  }, [Panel, open, setOpen, load]);
  return Panel;
}

// Realm switch progress takes priority over a setup hint in the same row.
const hideHint = () => null;

export interface AppShellProps {
  pages: readonly PageManifest[];
  /** The Ask conversation. Required: the router passes AskPanel with the Board's Add link (app/router.tsx); a shell of
   *  its own cannot draw one without importing the Board into the kit's graph (app/kitGraph.test.ts). */
  dock: ReactNode;
  onNewConversation?: () => void;
  /** A themed shell (a normalized v3 shell, kit/theme/v3). Absent: FULL's. A themed shell that throws falls back to
   *  FULL's with a fresh controller; FULL's that throws, to the bare page with the Reset button. */
  shell?: ShellDoc;
  /** The themed shell's frame (its layout tokens, frame.ts frameOf). Absent: FULL's. Read only with `shell`. */
  frame?: FrameTokens;
  /** The themed shell's nav (navDoc.ts shellNavOf). Absent: FULL's. Read only with `shell`. */
  nav?: ShellNav;
  /** Tests: told when a shell stage fails. */
  onShellFail?: (stage: 'themed' | 'full', error: unknown) => void;
  children: ReactNode;
}

/** `on`, once it has held for `ms` (false again at once when it goes off). */
function useShownAfter(on: boolean, ms: number): boolean {
  const [shown, setShown] = useState(false);
  if (!on && shown) setShown(false);
  useEffect(() => {
    if (!on) return;
    const id = window.setTimeout(() => setShown(true), ms);
    return () => window.clearTimeout(id);
  }, [on, ms]);
  return on && shown;
}

/** The shell over the shown session's live data (realms, computers, account, bell). */
export function AppShell(props: AppShellProps) {
  useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    return preloadOnIdle(props.pages, undefined, askOn() ? warmAsk : undefined);
  }, [props.pages]);
  const page = props.children;
  // A theme preview (themePreview.ts) draws over the account's or the page's shell, a reset load's included; its end
  // returns to that shell in the same frame.
  const preview = usePreviewTheme();
  const given = useMemo<ShellTheme | null>(
    () => (props.shell ? { shell: props.shell, frame: props.frame ?? FULL_FRAME, nav: props.nav ?? fullShellNav(), layout: FULL_LAYOUT } : null),
    [props.shell, props.frame, props.nav],
  );
  // The account's ready-made theme (readyTheme.ts): SIMPLE for "simple", none for Full or on a reset load. A value
  // waiting for a quiet moment is drawn on a route change.
  const ready = useReadyShellTheme();
  const shownPath = usePathname();
  useEffect(() => {
    routeChanged();
  }, [shownPath]);
  // A preview first, then a shell given by the caller, then the account's ready-made theme; else FULL. A reset load
  // draws no given shell either (only a preview the person starts draws over it).
  const reset = useResetLoad();
  const themed = preview ?? (reset ? null : given) ?? ready;
  const onShellFail = props.onShellFail;
  const onFail = useCallback(
    (stage: 'themed' | 'full', error: unknown) => {
      if (stage === 'themed') endThemePreview('ended');
      onShellFail?.(stage, error);
    },
    [onShellFail],
  );
  return (
    <LiveShellData>
      <RenameRealmsProvider>
        <QuestionsAsideProvider pages={props.pages}>
          <ShellBoundaries
            themed={themed ? () => <ShellFrame {...props} shell={themed.shell} frame={themed.frame} nav={themed.nav} layout={themed.layout} look={themed.look ?? null} previewing={preview !== null} themed /> : null}
            themedKey={themed}
            full={() => <ShellFrame {...props} shell={fullShell()} frame={FULL_FRAME} nav={fullShellNav()} layout={FULL_LAYOUT} look={null} previewing={false} themed={false} />}
            // The bare page's page (drawn only after FULL itself failed): the same providers MainRegion gives it, with no
            // theme input: no realm wait, the view setter, and a new page instance on an account or realm switch.
            page={
              <PagesProvider pages={props.pages}>
                <ShownPageWait value={null}>
                  <ShellView value={setView}>
                    <ContextOutlet>{page}</ContextOutlet>
                  </ShellView>
                </ShownPageWait>
              </PagesProvider>
            }
            onFail={onFail}
          />
        </QuestionsAsideProvider>
      </RenameRealmsProvider>
    </LiveShellData>
  );
}

/** While a preview draws: the width of a menu at the inline end, on <html>, for what keeps to that side outside the shell
 *  (the designer's Keep/Discard bar, a top layer of the body). 0 with the menu at the start or none. */
function MenuAtEnd({ width }: { width: number }) {
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    style.setProperty('--hub-side-end', `${width}px`);
    return () => void style.removeProperty('--hub-side-end');
  }, [width]);
  return null;
}

function ShellFrame({ pages, dock, onNewConversation, shell, frame, nav, layout: themeLayout, look, previewing, themed, children }: AppShellProps & { shell: ShellDoc; frame: FrameTokens; nav: ShellNav; layout: ThemeLayout; look: ShellTheme['look'] | null; previewing: boolean; themed: boolean }) {
  useOwnLook(look ?? null); // the theme's own colours; a shell that throws never gets here, so FULL's keeps the Style
  const t = useStrings(strings);
  const ask = useAskDock();
  const go = useGo();
  const path = usePathname();
  const offerUpgrade = useUpgradeOffer(pages.some((p) => p.id === 'billing'));
  const ctl = useShellController({ shell, frame, path });
  // Without a theme the layout is handed on as it is (the same value, so no page draws again for it).
  const quiet = themed && !ctl.grid.def.topbar.includes('context');
  const pageLayout = useMemo(() => (quiet ? { ...themeLayout, quiet } : themeLayout), [quiet, themeLayout]);
  const [hintRow, setHintRow] = useState<HTMLDivElement | null>(null);
  const placeBotHint = useCallback((hint: ReactNode) => hintRow && createPortal(hint, hintRow), [hintRow]);
  const [palette, setPalette] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const Palette = usePanel(palette, setPalette, loadPalette);
  const Shortcuts = usePanel(shortcuts, setShortcuts, loadShortcuts);
  useEffect(() => setShortcutsOpener(() => setShortcuts(true)), []);

  // An account or realm switch: nothing of the old context stays in the palette or the Ask draft.
  useOnContextSwitch(() => {
    setPalette(false);
    dropAskDraft();
  });

  // A canvas page (the Board) fills the content area itself: no inner scroll, no extra padding.
  const page = pages.find((p) => segment(p.path) === segment(path));
  const layout = page?.layout;
  const canvas = layout === 'canvas';
  // A wizard (New realm) has no action button: on phones main keeps only the bottom bar's strip under its footer.
  const wizard = layout === 'wizard';

  // A link asking for a realm (?open_realm=<id>; a page's own ?realm= filter is not one): the page the route shows
  // waits until the shell has switched to it; pages kept loaded stay as they are.
  const keysPage = pages.find((p) => p.id === 'keys');
  const realmWait = useRealmParam(keysPage ? `${keysPage.path}/shared` : undefined);
  // The switch line, in a row of its own under the top bar (it never covers the page). It is one announcement for
  // both kinds of switch:
  // - a realm the person picked: where the Hub is going, and the realm the page still shows (the page stays usable,
  //   and a newer pick supersedes the switch);
  // - a realm a link asked for: the page waits, so the line says only where it is going ("Opening the realm…" while
  //   the shell still reads the list).
  // Either shows once it has run 300 ms. Cancel, or Esc, drops the switch the shell started (core commits nothing).
  const data = useShellData();
  const going = switchTarget(data, t('top.realmAll'));
  const showsName = data.realmId === 'all' ? t('top.realmAll') : data.realms.find((r) => r.id === data.realmId)?.name;
  const waitShown = useShownAfter(realmWait, SWITCH_SHOW_MS);
  const lineText = going ? (going.name !== null ? t('switching', { realm: going.name }) : t('switchingUnnamed')) : waitShown ? t('realmParam.opening') : null;
  const lineStill = going && !realmWait && showsName ? t('switchingStill', { realm: showsName }) : null;
  const cancelShown = () => {
    if (!cancelSwitch()) return false;
    // The Cancel button goes away with the line: focus lands on the realm switcher shown at this width, where the
    // realm still shows (the realm menu; on a phone, where it is display:none, the realm-and-computer chip; in a design
    // whose bar has neither, the account menu).
    if (document.activeElement === document.body || document.activeElement?.closest('[data-hub-switch-line]')) {
      const to = Array.from(document.querySelectorAll<HTMLElement>('[data-hub-switch="realm"], [data-hub-switch="context"], [data-hub-switch="menu"]'));
      const at = to.find((el) => el.getClientRects().length > 0) ?? to[0];
      // The account menu carries its mark on the letter inside its button.
      (at?.closest('button') ?? at)?.focus();
    }
    return true;
  };

  useGlobalKeys(pages, {
    palette: () => setPalette((v) => !v),
    shortcuts: () => setShortcuts(true),
    toggleSidebar: ctl.toggleCollapsed,
    // The Ask dock: closed → open (the panel focuses its composer); open → move focus between dock and page.
    toggleAsk: () => {
      if (!askOn()) return;
      // Opening puts focus in the dock through the controller's open effect (the composer first), one place for every
      // entry.
      if (!ask.isOpen) return ask.open();
      // A phone's sheet covers the page: there is no page to move to, so the key closes it.
      if (ctl.dockMode === 'sheet') return ask.close();
      if (askHasFocus() || document.querySelector('[data-hub-dock]')?.contains(document.activeElement)) return focusPage();
      focusAskDock();
    },
    go,
    cancelSwitch: going ? cancelShown : undefined,
  });

  const openPalette = useCallback(() => setPalette(true), []);
  useEffect(() => setPaletteOpener(openPalette), [openPalette]);
  const openShortcuts = useCallback(() => setShortcuts(true), []);
  const line = { text: lineText, still: lineStill, cancellable: !!going, cancel: () => void cancelShown(), hintRow: setHintRow };

  return (
    <PagesProvider pages={pages}>
    <ContributionsProvider pages={pages}>
    {/* The pages' own counts, read once for the sidebar and the phone bar (both show them). */}
    <NavTotalsProvider pages={pages}>
      <div
        ref={ctl.shellRef}
        className={cx(s.shell, ctl.collapsed && s.rail, ctl.moreOpen && s.moreOpen, ask.isOpen && s[`dock_${ctl.dockMode}`], ctl.focus && s.focus)}
        // The phone More drawer and the phone Ask sheet own the keyboard while open (keygate overlayOpen).
        data-hub-overlay={ctl.drawerOpen || ctl.sheetOpen ? '' : undefined}
        data-hub-shell=""
        data-hub-tier={ctl.tier}
        data-hub-preview={previewing ? '' : undefined}
        style={{
          ['--dock-cur' as string]: `${ctl.dockWidth}px`,
          ['--sidebar-w' as string]: `${ctl.sidebarDrawn}px`,
          // The grid: the ShellGrid renderer's, from the shell document at the controller's tier and state.
          ...gridStyle(ctl.grid),
        }}
      >
        <SkipRegion ctl={ctl} />
        {/* While a theme preview draws, the Reset link stays in reach, in its own boundary, whatever the preview's
            shell leaves out, and in Hoody's own colours, whatever its look draws (kit/theme/look/css.ts WAY_BACK). */}
        {previewing && (
          <div className={s.previewReset} data-hx-way-back="">
            <ResetPart />
            <MenuAtEnd width={/\bmain\b[^"]*\bside\b/.test(ctl.grid.areas) ? ctl.side : 0} />
          </div>
        )}
        <NoticeRegion ctl={ctl} />
        <SideRegion ctl={ctl} pages={pages} nav={nav} offerUpgrade={offerUpgrade} />
        <ScrimPart ctl={ctl} />
        <TopRegion ctl={ctl} pages={pages} nav={nav} onOpenPalette={openPalette} onOpenShortcuts={openShortcuts} />
        <LineRegion ctl={ctl} line={line} />
        <MainRegion ctl={ctl} mode={canvas ? 'canvas' : wizard ? 'wizard' : null} wallpaper={page?.wallpaper}>
          <ShownPageWait value={realmWait ? <RealmWait /> : null}>
            <ShellView value={setView}>
              <BotHintPlacement value={lineText === null ? placeBotHint : hideHint}>
                {/* The theme's page arrangements and table density (the default Hub's without a theme). Always here, so a
                    theme switch redraws the page in place. */}
                <ThemeLayoutContext.Provider value={pageLayout}>
                  <ContextOutlet>{children}</ContextOutlet>
                </ThemeLayoutContext.Provider>
              </BotHintPlacement>
            </ShellView>
          </ShownPageWait>
        </MainRegion>
        <DockRegion ctl={ctl} open={ask.isOpen} onNew={onNewConversation}>
          {dock}
        </DockRegion>
        <TabbarPart ctl={ctl} pages={pages} nav={nav} />
        <StillChromeRestore />
        {Palette && <Palette pages={pages} isOpen={palette} onOpenChange={setPalette} themed={themed} />}
        {Shortcuts && <Shortcuts isOpen={shortcuts} onOpenChange={setShortcuts} />}
        <StillOtpDialog />
        <StillComputerLogin />
        <StillSignOutConfirm />
        <StillLeaveConfirm />
        <StillAlertRunner />
        <CoreNotices path={path} />
        <StillToaster />
      </div>
    </NavTotalsProvider>
    </ContributionsProvider>
    </PagesProvider>
  );
}
