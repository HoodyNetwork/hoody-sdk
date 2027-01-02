// Router assembly without the shell: TanStack Router with code routes built from the discovered manifests (no
// generated route file). Hash history: the server serves the Hub at /auth/home only, so the
// app's own path lives after the '#'. Search values are plain strings (?sel=abc), not JSON.
// app/router.tsx puts the shell around it; page tests (app/testing.ts) build from here, so they never load the shell
// or Ask.
import type { QueryClient } from '@tanstack/react-query';
import { createBrowserHistory, parseHref } from '@tanstack/history';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  Outlet,
  type RouterHistory,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { Component, type ErrorInfo, memo, type ReactNode, Suspense, use, useContext, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { BOTS, FIRST_PAGE, firstPage, isBareBots, isOldHome, keptOf, ledToFirst } from '@kit/firstPage';
import type { PageManifest } from '@kit/page';
import { PLANS_PATH, plansAddress } from '@kit/plansAddress';
// states/States before layouts/Layouts: Layouts reaches states/Toast first (controls/Tabs -> perf), States reaches it
// through forms/Outcome. A test that mocks @kit/states/Toast gets the leave notice of an unknown outcome in its mock
// only when Outcome loads first (kit/barrel.toastmock.test.tsx; app/testing.toastmock.test.tsx pins this order).
import { Skeleton } from '@kit/states/States';
import { PageLoading } from '@kit/layouts/Layouts';
import { PageArtProvider } from '@kit/layouts/PageArt';
import { usePhoneHead } from '@kit/look/parts';
import { installBackCloses } from '@kit/overlays/backCloses';
import { makeT } from '@kit/strings';
import { useWindowTitleState } from '@kit/windowTitle';
import { useLocked } from '@core';
import { useVisible } from '@core/shell';
import shellStrings from '@shell/strings.en.json';
import { ownEntries, withoutMark } from '@shell/entryOwner';
import { type HubPlace, TalkWaitSlot } from '@shell/arriving/slot';
import { NavPending, PageHost, type PageHostProps, RouteVisit, ShownPageWait } from '@shell/pageHost';
import { useNewsCount } from '@shell/news';
import { framedRefused, pageReady, pageView } from '@shell/preload';
import { moveMarked } from '@shell/pressFirst';
import { LoadedPages } from '@shell/recentPages';
import { RoutePlace } from '@shell/routePlace';
import { RowActions } from '@shell/rowActions/RowActions';
import { hubHref, hubNavigate } from './hrefs';
import { FramedRefused, NotFound, PageError } from './PageStates';

export interface RouterContext {
  queryClient: QueryClient;
}

/** Decodes the search portion of a Hub route. */
export function parseSearch(search: string): Record<string, string> {
  const out: Record<string, string> = {};
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  for (const [k, v] of q) out[k] = v;
  return out;
}

/** Encodes search values for a Hub route. */
export function stringifySearch(search: Record<string, unknown>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(search)) {
    if (v === undefined || v === null || v === '') continue;
    q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/**
 * Hash history that reads the app location from the hash alone. TanStack's createHashHistory
 * merges window.location.search into the app's search, which would leak the page's own query
 * (/auth/home?hub=v3) into every route.
 *
 * An address the person changes themselves (typed, or a bookmark or link opened in the same tab) makes an entry without
 * the router's place number. The router takes that for 0: a form that holds Back with its question then steps back over the
 * wrong distance, or by 0, which loads the page again, and the typed words are gone. So such an entry gets its number here,
 * one above the entry it was made from, before the router hears of it: its own listener is added after this one. Written by
 * the prototype's `replaceState`, as in kit/nav.web.tsx, so the router isn't told of a step.
 *
 * An entry of another account keeps only its page, also before the router reads it, and every entry written here carries its
 * account's mark (shell/entryOwner.ts).
 */
export function createHubHashHistory() {
  const entries = ownEntries();
  const numberEntry = () => {
    const state = window.history.state as { __TSR_index?: unknown } | null;
    if (typeof state?.__TSR_index === 'number') return;
    const key = Math.random().toString(36).slice(2, 9);
    History.prototype.replaceState.call(window.history, { ...state, __TSR_index: history.location.state.__TSR_index + 1, key, __TSR_key: key }, '');
  };
  // Before everything else that hears a step: one that only closes a menu is no step for them.
  const stopCloses = installBackCloses(() => ({ index: history.location.state.__TSR_index, key: history.location.state.__TSR_key, address: history.location.href }));
  window.addEventListener('popstate', numberEntry);
  window.addEventListener('popstate', entries.settle);
  const history = createBrowserHistory({
    parseLocation: () => {
      const [path = '/', ...rest] = window.location.hash.split('#').slice(1);
      return parseHref(`${path || '/'}${rest.length ? `#${rest.join('#')}` : ''}`, withoutMark(window.history.state));
    },
    createHref: (href) => `${window.location.pathname}${window.location.search}#${href}`,
  });
  const destroy = history.destroy;
  history.destroy = () => {
    stopCloses();
    window.removeEventListener('popstate', numberEntry);
    window.removeEventListener('popstate', entries.settle);
    destroy();
    entries.stop();
  };
  return history;
}

/** RAC links and menus navigate through the router; hrefs inside the Hub are hash paths, and an
 * '/auth/' server page loads as a full document (app/hrefs.ts). */
export function AriaBridge({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <AriaRouterProvider
      navigate={(to) =>
        hubNavigate(to, (href) => moveMarked(() => {
          void router.navigate({ href } as never);
        }))
      }
      useHref={hubHref}
    >
      {children}
    </AriaRouterProvider>
  );
}

const st = makeT(shellStrings);

/** Sets the document title for the current page; "Locked · Hub" while this tab is locked, the
 *  page's title again at unlock. A person's dashboard stands there by its own name. */
function PageFrame({ page, children }: { page: PageManifest; children: ReactNode }) {
  const locked = useLocked();
  const { detail } = useWindowTitleState();
  const name = page.id === 'dashboards' ? detail : null;
  // Only in the background: on the page itself the menu shows it.
  const visible = useVisible(), news = useNewsCount();
  const many = visible || !news ? '' : `(${news}) `;
  useEffect(() => {
    const t = makeT(page.strings);
    document.title = locked ? st('lock.tabTitle') : `${many}${name ?? t(page.title)} · Hub`;
  }, [page, locked, name, many]);
  return <PageArtProvider art={page.art}>{children}</PageArtProvider>;
}

/**
 * A page that failed to render shows the page error; it tries again on the page's next route match (any navigation on
 * it, search-only too, as the router's own boundary did). Kept hidden, the page has no match, and nothing resets.
 */
export class PageBoundary extends Component<{ resetKey: unknown; children: ReactNode; /** Try again draws only this page anew, after this. */ onRetry?: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(_error: unknown, _info: ErrorInfo): void {}
  override componentDidUpdate(prev: { resetKey: unknown }): void {
    if (this.state.failed && this.props.resetKey !== undefined && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }
  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const { onRetry } = this.props;
    return onRetry ? <PageError retry={() => { onRetry(); this.setState({ failed: false }); }} /> : <PageError />;
  }
}

/**
 * What stands in a page's place while its view loads: the page's own object and title over the loading lines, so the
 * header does not come and go. It names the object itself: on the first load it stands outside every page's own frame.
 * A canvas page has no header row, and with no page known there is no title: the lines alone. The same on a phone for a page
 * whose title stands lower there (`titleLower`): it would jump down.
 */
export function PageWait({ page }: { page: PageManifest | undefined }) {
  const phone = usePhoneHead();
  if (!page || page.layout === 'canvas' || (phone && page.titleLower)) return <Skeleton variant="detail" rows={8} />;
  return <PageArtProvider art={page.art}><PageLoading title={makeT(page.strings)(page.title)} /></PageArtProvider>;
}

/**
 * The page's view, from its one load (shell/preload.ts): drawn in the same pass once loaded. Memo: the view renders on
 * its own state and contexts only, never because the route moved (PageContent re-renders on every navigation).
 */
export const PageView = memo(function PageView({ page }: { page: PageManifest }) {
  const View = use(pageView(page));
  return <View />;
});

/** One page's content in its slot: title, error boundary, and the view (a failed load shows the page error). A
 *  sensitive page in a framed Hub draws the refusal in place of its view, which is never loaded (shell/preload.ts). */
function PageContent({ page }: { page: PageManifest }) {
  const match = useRouterState({ select: (s) => s.matches.find((m) => m.staticData.pageId === page.id) });
  return (
    <PageFrame page={page}>
      {framedRefused(page) ? (
        <FramedRefused title={makeT(page.strings)(page.title)} />
      ) : (
        <PageBoundary resetKey={match}>
          <Suspense fallback={<PageWait page={page} />}>
            <PageView page={page} />
          </Suspense>
        </PageBoundary>
      )}
    </PageFrame>
  );
}

const renderPage = (page: PageManifest) => <PageContent page={page} />;

/** Whether the bare address of this page leads on to the first page: the Bots', where there is an overview. */
const leadsToFirst = (pages: readonly PageManifest[], page: PageManifest) => page.path === BOTS && firstPage(pages)?.id === FIRST_PAGE;
/** Never settles: the route goes on by itself, and the pages are drawn anew for its next address. */
const GOES_ON = new Promise<never>(() => {});

/**
 * The pages, once the page to draw has its view: until then this suspends, outside every page's own boundary. In the
 * background render of a switch (RoutedPages) that keeps the page shown as it is; on the first load the fallback around
 * it shows. A failed load does not wait here: the page draws and shows its error. While the shell holds the page the
 * route shows (ShownPageWait), nothing waits: that page is not drawn. A wait starts at once, and ends in a background
 * render: the page it held draws once its view has loaded, the wait showing until then (ending it at once would suspend
 * in the click's own render and put the first-load fallback over every page, kept ones included).
 * An address that only leads on to the first page has no page of its own to draw: it waits like a page that is not loaded, until the
 * route has gone on (BotsLead).
 */
function DrawnPages({ pages, current, location, visit }: { pages: readonly PageManifest[]; current: string | undefined; location: PageHostProps['location']; visit: number }) {
  const waitNow = useContext(ShownPageWait);
  const waitLate = useDeferredValue(waitNow);
  const wait = waitNow ?? waitLate;
  const page = wait === null ? pages.find((p) => p.id === current) : undefined;
  if (page && leadsToFirst(pages, page) && isBareBots(location)) use(GOES_ON);
  // A page the framed lock refuses has nothing to wait for: its view is never loaded.
  if (page && !framedRefused(page)) use(pageReady(page));
  return (
    <ShownPageWait value={wait}>
      <PageHost pages={pages} current={current} location={location} visit={visit} render={renderPage} />
    </ShownPageWait>
  );
}

export interface PageRouterOptions {
  queryClient: QueryClient;
  history?: RouterHistory;
}

/** What draws around the pages: the app shell (app/router.tsx). Without one, the pages alone (page unit tests). */
export type ShellFrame = (pages: readonly PageManifest[], routed: ReactNode) => ReactNode;

/** Builds the router from the served pages and optional shell frame. */
export function buildPageRouter(pages: readonly PageManifest[], opts: PageRouterOptions, frame?: ShellFrame) {
  // Each page is its own chunk, loaded on first visit or ahead of it (shell/preload.ts).
  // The page routes match and draw nothing: the page host draws the page the route names (and any page kept
  // loaded). The outlet still draws Not Found and the index's move to Home.
  function RoutedPages() {
    // The location the matched page belongs to: `location` moves first, while a navigation still resolves.
    const location = useRouterState({ select: (s) => s.resolvedLocation ?? s.location });
    const current = useRouterState({ select: (s) => s.matches[s.matches.length - 1]?.staticData.pageId });
    // The pages draw a step behind the route, in a background render. The click's own render only
    // updates the shell (the nav marks the new page at once); the page shown stays, whole and live, until the next
    // page's view (its chunk) has loaded (DrawnPages suspends in a boundary already showing, and a deferred render that
    // suspends there keeps what is shown); the wait yields to input, so the click never waits on a chunk. Once it is
    // ready, the page host moves the core view and renders the new page in the pass right after, before the frame
    // paints (shell/pageHost.tsx): that render itself is not interruptible.
    // Each time the route names another page is a new visit. Drawn a step behind, a page left and come
    // back to before the next one drew never saw the leave: the route's visit (RouteVisit, now) keeps it on its own last
    // location meanwhile, and the drawn visit tells the page host to mount it afresh, not move it inside the old visit.
    const [entered, setEntered] = useState({ current, visit: 0 });
    if (entered.current !== current) setEntered({ current, visit: entered.visit + 1 });
    const visit = entered.current === current ? entered.visit : entered.visit + 1;
    const routed = useMemo(() => ({ current, location, visit }), [current, location, visit]);
    // A page that stands loaded behind the shown one has nothing to build or wait for: it shows in the click's own render. A
    // background render would come late there, since every answer that arrives meanwhile starts it again. A move inside the
    // page shown (a chat opened from the list), or back to it at another address than it was left at, has all that to build:
    // it stays a background render.
    const loaded = useRef<ReadonlyMap<string, string | undefined>>(new Map());
    const late = useDeferredValue(routed);
    const last = useRef(routed);
    // On the way to a page its name can come a step before its address: only from one of its own addresses to another is a move inside.
    const base = pages.find((p) => p.id === current)?.path, was = last.current.location;
    const inside = (path: string) => base !== undefined && (path === base || path.startsWith(`${base}/`));
    const here = visit === last.current.visit && inside(was.pathname);
    const moves = here && location.href !== was.href;
    const elsewhere = !here && inside(location.pathname) && current !== undefined && loaded.current.get(current) !== location.href;
    // A background value of an older step is never drawn over the page that stands there.
    const waits = late === routed ? routed : last.current;
    const next = moves ? waits : !elsewhere && current !== undefined && loaded.current.has(current) ? routed : late;
    // The background value can still be the one from before a page that showed at once: never a step back.
    const drawn = next.visit < last.current.visit ? last.current : next;
    useLayoutEffect(() => { last.current = drawn; }, [drawn]);
    // On a phone the talk on its way in shows its face and name at once, over the page left or the first load's lines.
    const TalkWait = useContext(TalkWaitSlot);
    const at = location as HubPlace;
    return (
      <>
        <NavPending on={drawn !== routed} />
        {TalkWait && drawn !== routed && <TalkWait at={at} drawn={drawn.location as HubPlace} />}
        <Suspense fallback={<><PageWait page={pages.find((p) => p.id === current)} />{TalkWait && <TalkWait at={at} drawn={null} />}</>}>
          <RouteVisit value={visit}>
            <RoutePlace value={routed}>
              <LoadedPages value={loaded}>
                <DrawnPages pages={pages} current={drawn.current} location={drawn.location} visit={drawn.visit} />
              </LoadedPages>
            </RoutePlace>
          </RouteVisit>
        </Suspense>
        <Outlet />
      </>
    );
  }
  const root = createRootRouteWithContext<RouterContext>()({
    component: () => (
      <AriaBridge>{frame ? frame(pages, <RoutedPages />) : <><RoutedPages /><RowActions /></>}</AriaBridge>
    ),
    notFoundComponent: NotFound,
  });

  const first = firstPage(pages);
  /** Leads on to the first page; of an old address of Home only what that page still knows goes along (keptOf). */
  function ToFirst() {
    const router = useRouter();
    useEffect(() => {
      if (!first) return;
      const search = router.parseLocation(router.history.location).search as Record<string, unknown>;
      ledToFirst(search);
      void router.navigate({ href: first.path + keptOf(search), replace: true } as never);
    }, [router]);
    return null;
  }
  const index = createRoute({ getParentRoute: () => root, path: '/', component: ToFirst });
  const oldHome = isOldHome(pages, '/home') ? [createRoute({ getParentRoute: () => root, path: '/home/$', component: ToFirst })] : [];

  /** The bare address of the Bots, with no Bot and no list named, is the overview: there are never two of them. The Bots page
   *  is not drawn on the way, however late the overview's file comes (DrawnPages). */
  function BotsLead() {
    const router = useRouter();
    const bare = useRouterState({ select: (s) => isBareBots(s.location) });
    useEffect(() => {
      if (bare && first) void router.navigate({ href: first.path, replace: true } as never);
    }, [router, bare]);
    return null;
  }
  const leadsOn = (page: PageManifest) => leadsToFirst(pages, page);

  /** The plans were a view of Billing: their old addresses open the page Plans, before anything of Billing is loaded. */
  const toPlans = (page: PageManifest) => page.path === '/billing' && pages.some((p) => p.path === PLANS_PATH) ? {
    beforeLoad: ({ location }: { location: { pathname: string; searchStr: string; hash: string } }) => {
      const to = plansAddress(location.pathname + location.searchStr + (location.hash ? '#' + location.hash : ''));
      if (to === null) return;
      const at = new URL(to, 'http://hub');
      throw redirect({ to: at.pathname, search: parseSearch(at.search), ...(at.hash ? { hash: at.hash.slice(1) } : {}), replace: true } as never);
    },
  } : {};

  // One splat route per page: it matches the page path itself and every sub-path below it.
  const pageRoutes = pages.map((page) =>
    createRoute({ getParentRoute: () => root, path: `${page.path}/$`, ...toPlans(page), component: leadsOn(page) ? BotsLead : () => null, errorComponent: () => <PageError />, staticData: { pageId: page.id } }),
  );

  return createRouter({
    routeTree: root.addChildren([index, ...oldHome, ...pageRoutes]),
    history: opts.history ?? createHubHashHistory(),
    context: { queryClient: opts.queryClient },
    parseSearch,
    stringifySearch,
    defaultPreload: 'intent',
    scrollRestoration: true,
  });
}

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    pageId?: string;
  }
}
