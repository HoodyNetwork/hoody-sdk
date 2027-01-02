// The app shell: sidebar (expanded, rail or phone drawer), top bar, the content
// area `main` (the named `content` container and the one scroll container), the Ask dock, and on
// phones the bottom tab bar. Nav items, commands and titles come from page manifests; the shell
// never imports a page.
// The behaviour is the shared shell controller's (controller.ts), the parts are
// the region components (regions.tsx), and the grid is the ShellGrid renderer's (grid/shellGrid.ts) from a normalized
// v3 shell (FULL's by default), drawn inside the shell boundaries (shellBoundary.tsx).
import { memo, type ReactNode, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { askOn, dropAskDraft, focusAskDock, useAskDock } from '@kit/ask';
import { cx } from '@kit/controls/Button';
import { FULL_LAYOUT, ThemeLayoutContext, type ThemeLayout } from '@kit/layouts/composed/ThemeLayout';
import { useGo, usePathname } from '@kit/nav';
import type { PageManifest } from '@kit/page';
import { Toaster } from '@kit/states/Toast';
import { useRootFlag } from '@kit/useRootFlag';
import { useStrings } from '@kit/strings';
import './pageTitle.css';
import { focusPage } from './AskDock';
import { warmAsk } from './askWarm';
import { FindHost, toggleFind } from './FindHost';
import { warmFind } from './findWarm';
import { usePanel } from './usePanel';
import { preloadOnIdle, type IdleScheduler } from './preload';
import { useReadyWords } from './readyWords';
import { NavTotalsProvider } from './navCount';
import { ChromeRestore } from './chrome';
import { ContributionsProvider } from './contributions';
import { useGlobalKeys } from './keys';
import { capture, queryClient, useCore } from '@core';
import { isLocked, personActs, personCalls, personPresses, setView, snapshot, useLocked } from '@core/shell';
import { pageOfHash } from '@app/pageOfHash';
import { askHasFocus } from '../ask';
import { switchTarget, useShellData } from './context';
import { LiveShellData, SWITCH_SHOW_MS } from './live';
import { NewsWatch } from './news';
import { RenameRealmsProvider } from './RenameRealms';
import { PagesProvider, segment } from './pageLinks';
import { QuestionsAsideProvider } from './QuestionsAside';
import { ShellView, ShownPageWait } from './pageHost';
import { CoreNotices } from './notices';
import { RealmWait, useRealmParam } from './realmParam';
import { ChatWait } from './ChatWait';
import { TalkWaits } from './arriving/TalkWait';
import { LatestChat, toLatestChat, useBareChat } from './lastChat';
import { BotHintPlacement } from './notify/NotifyHint';
import { AlertRunner } from './notify/AlertRunner';
import { RowActions } from './rowActions/RowActions';
import { ComputerLoginDialog } from './ComputerLogin';
import { HubRoom } from './HubRoom';
import { OneFileSlot } from './OneFileSlot';
import { OtpDialog } from './OtpDialog';
import { SignOutConfirm } from './signOut';
import { LeaveConfirm } from './LeaveConfirm';
import { openCommandPalette, setShortcutsOpener } from './shortcutsOpen';
import { useUpgradeOffer } from './navigation/serverOffer';
import { ContextOutlet, useOnContextSwitch } from './switch';
import { cancelSwitch } from './switchOp';
import { useShellController } from './controller';
import { useWindow } from '@kit/overlays/useWindow';
import { AreaFrame } from './AreaFrame';
import { MenuBesideContext } from '@kit/look/places';
import { useMedia } from '@kit/media';
import { WayPhone } from './way/WayPhone';
import { LatestChatKey } from './areaHere';
import { FIRST_PAGE } from '@kit/firstPage';
import { AREAS, standsAlone } from './areas';
import { useHereArea } from './AreasStrip';
import { DockRegion, LineRegion, MainRegion, NoticeRegion, ScrimPart, SideRegion, SkipRegion, TabbarPart, TopRegion } from './regions';
import { PartNet, ResetPart, ShellBoundaries } from './shellBoundary';
import type { ShellTheme } from './shellTheme';
import { endThemePreview, usePreviewTheme } from './themePreview';
import { FULL_FRAME, MENU_FRAME, type FrameTokens } from './frame';
import { fullShellNav, type ShellNav } from './navDoc';
import { useOwnLook } from './ownLook';
import { routeChanged, useReadyShellTheme } from './readyTheme';
import { useResetLoad } from './resetLoad';
import { fullShell, gridStyle, type ShellDoc } from './grid/shellGrid';
import { useGoLastLeft } from './way/way';
import { LinkAhead, PlansAhead } from './ahead';
import { followKeyboard } from './writeRoom';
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
const StillRowActions = memo(RowActions);
const StillOneFile = memo(OneFileSlot);
const StillToaster = memo(Toaster);
const StillLatestChat = memo(LatestChat);

// Keep the shell interactive while a first open loads. Retain the component for focus
// restoration, exit transitions and subsequent opens with a warm search index.
/** The window in which the first page and the list of AI & Bots both have room. */
const OVERVIEW_BESIDE = '(min-width: 1440px)';
/** Once the page has come to rest: the search first (its key is pressed blind), then the Ask panel. A failure leaves the open free to try again. */
const warmPanels = () => {
  warmFind();
  if (askOn()) warmAsk();
};
const loadShortcuts = () => import('./ShortcutsSheet').then(({ ShortcutsSheet }) => memo(ShortcutsSheet));

// Realm switch progress takes priority over a setup hint in the same row.
const hideHint = () => null;
/** The pages the left menu lists itself: their area draws no second column. */
const IN_MENU: readonly string[] = AREAS.flatMap((a) => a.groups.flatMap((g) => g.ids));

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

export function usePageWarmup(pages: readonly PageManifest[], idle?: IdleScheduler) {
  const core = useCore();
  const locked = useLocked();
  const active = !!core.account && !core.loggingOut && !locked;
  const current = useCallback(() => pageOfHash(pages, window.location.hash)?.id, [pages]);
  const busy = useCallback(() => {
    const session = snapshot();
    if (!session.account || session.loggingOut || isLocked() || queryClient.isFetching({ predicate: (q) => q.state.data === undefined }) > 0) return true;
    // The previous page stays visible while its successor's view loads.
    const shown = document.querySelector('[data-hub-page]:not([data-hub-page-hidden])');
    return !shown || shown.getAttribute('data-hub-page') !== current();
  }, [current]);
  useEffect(() => {
    if (!active || (!idle && import.meta.env.MODE === 'test')) return;
    return preloadOnIdle(pages, idle, warmPanels, current, busy);
  }, [pages, active, current, busy, idle]);
}

/** Tells the core when a person waits for what comes (core/answersTogether.ts): the Hub opens or is looked at again, a press, a key, and
 *  from the call of a page until it stands. */
function usePersonActs(path: string): void {
  const before = useRef(path);
  useLayoutEffect(() => {
    // One that was loaded may stand already (core setView).
    if (before.current !== path && capture().view !== path) personCalls();
    before.current = path;
  }, [path]);
  useEffect(() => {
    personActs();
    const back = () => { if (document.visibilityState === 'visible') personActs(); };
    document.addEventListener('pointerdown', personPresses, { passive: true, capture: true });
    document.addEventListener('keydown', personPresses, { passive: true, capture: true });
    document.addEventListener('visibilitychange', back);
    return () => {
      document.removeEventListener('pointerdown', personPresses, { capture: true });
      document.removeEventListener('keydown', personPresses, { capture: true });
      document.removeEventListener('visibilitychange', back);
    };
  }, []);
}

/** The shell over the shown session's live data (realms, computers, account, bell). */
export function AppShell(props: AppShellProps) {
  const shownPath = usePathname();
  usePersonActs(shownPath);
  usePageWarmup(props.pages);
  useReadyWords();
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
      <NewsWatch />
      <LinkAhead pages={props.pages} />
      <PlansAhead pages={props.pages} />
      <RenameRealmsProvider>
        <QuestionsAsideProvider pages={props.pages}>
          <ShellBoundaries
            themed={themed ? () => <ShellFrame {...props} shell={themed.shell} frame={themed.frame} nav={themed.nav} layout={themed.layout} look={themed.look ?? null} previewing={preview !== null} themed /> : null}
            themedKey={themed}
            full={() => <ShellFrame {...props} shell={fullShell()} frame={MENU_FRAME} nav={fullShellNav()} layout={FULL_LAYOUT} look={null} previewing={false} themed={false} />}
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
  // With the page, not with the address: until the new page is drawn, the one shown keeps its width.
  // The first page needs its width for its own lists: in a smaller window the list of AI & Bots comes only where one points at its sign.
  const overview = pages.find((p) => p.id === FIRST_PAGE)?.path;
  const area = useHereArea(pages);
  const roomBeside = useMedia(OVERVIEW_BESIDE);
  const alone = useDeferredValue(standsAlone(area) || (path === overview && !roomBeside)) && nav === fullShellNav() && !themed;
  const ctl = useShellController({ shell, frame, path, alone });
  useRootFlag('data-shell-preview', previewing);
  useRootFlag('data-shell-focus', ctl.focus);
  // Without a theme the layout is handed on as it is (the same value, so no page draws again for it).
  const quiet = themed && !ctl.grid.def.topbar.includes('context');
  const pageLayout = useMemo(() => (quiet ? { ...themeLayout, quiet } : themeLayout), [quiet, themeLayout]);
  const [hintRow, setHintRow] = useState<HTMLDivElement | null>(null);
  const placeBotHint = useCallback((hint: ReactNode) => hintRow && createPortal(hint, hintRow), [hintRow]);
  const [shortcuts, setShortcuts] = useWindow('shortcuts');
  const Shortcuts = usePanel(shortcuts, setShortcuts, loadShortcuts);
  useEffect(() => setShortcutsOpener(() => setShortcuts(true)), [setShortcuts]);

  // An account or realm switch: nothing of the old context stays in the Ask draft (nor in the search: FindHost.tsx).
  useOnContextSwitch(() => {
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
  // The menu with areas has one entry AI & Bots, which opens the latest chat; so do the jump key of the Bots and bare /ai.
  const areas = nav === fullShellNav() && !themed;
  const lands = areas && !realmWait;
  const chatWait = useBareChat(lands);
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

  const goLastLeft = useGoLastLeft();
  useGlobalKeys(pages, {
    palette: toggleFind,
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
    go: (to) => go(toLatestChat(areas && to === '/bots' ? '/ai' : to)),
    lastPlace: goLastLeft,
    cancelSwitch: going ? cancelShown : undefined,
  });

  const { shellRef } = ctl;
  useEffect(() => (shellRef.current ? followKeyboard(shellRef.current) : undefined), [shellRef]);
  const openShortcuts = useCallback(() => setShortcuts(true), [setShortcuts]);
  const line = { text: lineText, still: lineStill, cancellable: !!going, cancel: () => void cancelShown(), hintRow: setHintRow };

  return (
    <LatestChatKey value={areas}>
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
          ['--sidebar-w' as string]: ctl.sidebarOverride ? `${ctl.sidebarDrawn}px` : undefined,
          ['--topbar-h' as string]: ctl.phone && frame === MENU_FRAME ? 'var(--topbar-phone, 56px)' : undefined,
          // The grid: the ShellGrid renderer's, from the shell document at the controller's tier and state.
          ...gridStyle(ctl.grid),
        }}
      >
        <StillLatestChat pages={pages} on={areas} lands={lands} />
        <SkipRegion ctl={ctl} />
        <HubRoom bar={!ctl.focus} />
        {/* While a theme preview draws, the Reset link stays in reach, in its own boundary, whatever the preview's
            shell leaves out, and in Hoody's own colours, whatever its look draws (kit/theme/look/css.ts WAY_BACK). */}
        {previewing && (
          <div className={s.previewReset} data-hx-way-back="">
            <ResetPart />
            <MenuAtEnd width={/\bmain\b[^"]*\bside\b/.test(ctl.grid.areas) ? ctl.side : 0} />
          </div>
        )}
        <NoticeRegion ctl={ctl} />
        <PartNet><SideRegion ctl={ctl} pages={pages} nav={nav} offerUpgrade={offerUpgrade} /></PartNet>
        <ScrimPart ctl={ctl} />
        <PartNet><TopRegion ctl={ctl} pages={pages} nav={nav} onOpenPalette={openCommandPalette} onOpenShortcuts={openShortcuts} /></PartNet>
        <LineRegion ctl={ctl} line={line} />
        <MenuBesideContext value={!ctl.phone && !ctl.collapsed}><WayPhone phone={ctl.phone}><AreaFrame pages={pages} id={nav === fullShellNav() && !ctl.focus && !themed ? page?.id : undefined} inMenu={IN_MENU} phone={ctl.phone} inert={ctl.inert}>
        <MainRegion ctl={ctl} mode={canvas ? 'canvas' : wizard ? 'wizard' : null} wallpaper={page?.wallpaper}>
          <ShownPageWait value={realmWait ? <RealmWait /> : chatWait ? <ChatWait /> : null}>
            <ShellView value={setView}>
              <BotHintPlacement value={lineText === null ? placeBotHint : hideHint}>
                {/* The theme's page arrangements and table density (the default Hub's without a theme). Always here, so a
                    theme switch redraws the page in place. */}
                <ThemeLayoutContext.Provider value={pageLayout}>
                  <TalkWaits><ContextOutlet>{children}</ContextOutlet></TalkWaits>
                </ThemeLayoutContext.Provider>
              </BotHintPlacement>
            </ShellView>
          </ShownPageWait>
        </MainRegion>
        </AreaFrame></WayPhone></MenuBesideContext>
        <DockRegion ctl={ctl} open={ask.isOpen} onNew={onNewConversation}>
          <PartNet>{dock}</PartNet>
        </DockRegion>
        <PartNet><TabbarPart ctl={ctl} pages={pages} nav={nav} /></PartNet>
        <StillChromeRestore />
        <PartNet><FindHost pages={pages} catalogue={nav === fullShellNav()} themed={themed} toChat={toLatestChat} /></PartNet>
        <PartNet>{Shortcuts && <Shortcuts isOpen={shortcuts} onOpenChange={setShortcuts} />}</PartNet>
        <StillOtpDialog />
        <StillComputerLogin />
        <StillSignOutConfirm />
        <StillLeaveConfirm />
        <PartNet><StillRowActions /></PartNet>
        <PartNet><StillOneFile /></PartNet>
        <StillAlertRunner />
        <CoreNotices path={path} />
        <StillToaster />
      </div>
    </NavTotalsProvider>
    </ContributionsProvider>
    </PagesProvider>
    </LatestChatKey>
  );
}
