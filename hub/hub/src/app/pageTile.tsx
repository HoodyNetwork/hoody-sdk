// A page of the Hub inside a tile of another page: the page's own view, drawn by this app, with an address of its own.
//
// Contract, in plain words:
//   - One app, one store: the page reads the same answers as everywhere, and nothing of the Hub is loaded twice.
//   - The page moves inside its tile only. Its address is kept in memory (never the browser's), starts at the tile's stored
//     path and is reported when it changes, without the name of an open window. A step to another page of the Hub is no step
//     of the tile: it opens that page in the Hub itself, as a press on the same link does anywhere.
//   - It says nothing for the whole Hub: no window title, no page keys, no focus mode, no name for the way back
//     (kit/pageBox.ts). A window it opens lies over the whole Hub, as every window does.
//   - The tile is the page's content region: its width decides the page's form, and the page scrolls in it.
import { useQueryClient } from '@tanstack/react-query';
import { createMemoryHistory, createRootRouteWithContext, createRoute, createRouter, type RouterHistory, RouterProvider, useRouter } from '@tanstack/react-router';
import { Activity, type ReactNode, Suspense, useCallback, useContext, useEffect, useLayoutEffect,useMemo, useRef, useState } from 'react';
import { PageArtProvider } from '@kit/layouts/PageArt';
import { type PageNavHold, PageNavHoldContext, useHiddenNow } from '@kit/navhold';
import type { PageManifest } from '@kit/page';
import { type PageBox, PageBoxContext, type PageInTileProps, type PageTiles, PageTilesContext } from '@kit/pageBox';
import { LeaveGuard } from '@kit/overlays/LeaveGuard';
import { UnsavedIn } from '@kit/overlays/unsavedLoss';
import { makeT } from '@kit/strings';
import { placeOnly as placeOf } from '@kit/windowParams';
import { AreaHere, AreaSlot } from '@kit/layouts/AreaList';
import { pageSign } from '@shell/nav';
import { OPEN_REALM } from '@shell/realmParam';
import { ShellView } from '@shell/pageHost';
import { AriaBridge, PageBoundary, PageView, PageWait, parseSearch, type RouterContext, stringifySearch } from './pageRouter';
import { forgetFailedView, framedRefused } from '@shell/preload';
import { FramedRefused, PageError } from './PageStates';
import s from './pageTile.module.css';

/** Pages that never stand in a tile: a Board in a Board would hold itself, and the first steps are walked once. */
const NEVER = new Set(['board', 'onboarding']);
const allowed = (p: PageManifest): boolean => !NEVER.has(p.id);

const pageAt = (pages: readonly PageManifest[], path: string): PageManifest | undefined => {
  const at = path.split(/[?#]/)[0]!.toLowerCase();
  return pages.find((p) => at === p.path.toLowerCase() || at.startsWith(`${p.path.toLowerCase()}/`));
};

/** A link that also asks for another realm: the realm is the whole Hub's, so the Hub follows it, not the tile. */
const asksRealm = (href: string): boolean => new URLSearchParams(href.split('#')[0]!.split('?')[1] ?? '').has(OPEN_REALM);

type Leave = (href: string) => void;

function tileRouter(page: PageManifest, path: string, queryClient: RouterContext['queryClient'], leave: { current: Leave }) {
  const history: RouterHistory = createMemoryHistory({ initialEntries: [path] });
  const root = createRootRouteWithContext<RouterContext>()({
    component: () => <AriaBridge><Content page={page} /></AriaBridge>,
  });
  // One route for all: a path that is not the page's never gets here (navigate below).
  const all = createRoute({ getParentRoute: () => root, path: '$', component: () => null, errorComponent: ({ reset }) => <PageError retry={reset} /> });
  const router = createRouter({
    routeTree: root.addChildren([all]),
    history,
    context: { queryClient },
    parseSearch,
    stringifySearch,
  });
  const inside = router.navigate;
  router.navigate = ((to: { href?: string }) => {
    const href = typeof to.href === 'string' ? to.href : router.buildLocation(to as never).href;
    if (pageAt([page], href) && !asksRealm(href)) return inside(to as never);
    leave.current(href);
    return Promise.resolve();
  }) as typeof router.navigate;
  return router;
}

function Content({ page }: { page: PageManifest }): ReactNode {
  if (framedRefused(page)) return <FramedRefused title={makeT(page.strings)(page.title)} />;
  return (
    <PageArtProvider art={page.art}>
      <PageBoundary resetKey={page.id} onRetry={() => forgetFailedView(page)}>
        <Suspense fallback={<PageWait page={page} />}>
          <PageView page={page} />
        </Suspense>
      </PageBoundary>
    </PageArtProvider>
  );
}

/** The tile's own width, for the page's form. */
function usePageBox() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const width = useRef(0);
  const node = useRef<HTMLElement | null>(null);
  const told = useRef(new Set<() => void>());
  const box = useMemo<PageBox>(() => ({
    width: () => width.current,
    subscribe: (f) => { told.current.add(f); return () => { told.current.delete(f); }; },
    region: () => node.current,
  }), []);
  // Measured before the page is drawn, so it never shows the other form first.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    node.current = el;
    if (!el) return;
    const measure = () => {
      // Hidden, the tile has no width: the page keeps the form it had.
      if (el.clientWidth === 0 || el.clientWidth === width.current) return;
      width.current = el.clientWidth;
      for (const f of [...told.current]) f();
    };
    measure();
    setReady(true);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return { box, setEl, ready };
}

function InTile({ page, path, onMoved, hidden: resting = false, held, back, onLeft }: PageInTileProps & { page: PageManifest }) {
  const hub = useRouter();
  const queryClient = useQueryClient();
  const leave = useRef<Leave>(() => undefined);
  leave.current = (href) => {
    // In another realm the page would not be the one the link means.
    if (!asksRealm(href)) onLeft?.(placeOf(href));
    void hub.navigate({ href } as never);
  };
  const [router] = useState(() => tileRouter(page, path, queryClient, leave));
  const { box, setEl, ready } = usePageBox();
  // The page reads its own address, never the one of the page around it; kept hidden with that page, it stands still too.
  const hidden = useHiddenNow();
  const rests = useRef(resting);
  rests.current = resting;
  const hold = useMemo<PageNavHold>(() => ({ location: null, owns: () => true, hidden: () => rests.current || hidden() }), [hidden]);
  const at = useRef(placeOf(path));
  const moved = useRef(onMoved);
  moved.current = onMoved;
  useEffect(() => router.history.subscribe(({ location }) => {
    const now = placeOf(location.href);
    if (now === at.current) return;
    at.current = now;
    moved.current(now);
  }), [router]);
  // The stored place changed by something else (undo, another tab): the page follows.
  useEffect(() => {
    if (placeOf(path) === at.current) return;
    at.current = placeOf(path);
    router.history.replace(path);
  }, [path, router]);
  // Unsaved words of the page: the tile's owner asks before the tile goes, and a step that leaves the page around it asks here.
  const [unsaved, setUnsaved] = useState(0);
  const tell = useCallback(() => {
    setUnsaved((n) => n + 1);
    return () => setUnsaved((n) => n - 1);
  }, []);
  // A resting page tells nothing: what it held when it went out of sight still counts.
  const before = useRef(false);
  if (!resting) before.current = unsaved > 0;
  const asks = before.current || unsaved > 0;
  const holds = useRef(false);
  holds.current = asks;
  // Its place in the page comes back with it (the box is empty meanwhile, so it stands at the top).
  const el = useRef<HTMLDivElement | null>(null);
  const scrolled = useRef(0);
  const restingNow = useRef(resting);
  useLayoutEffect(() => {
    if (restingNow.current && !resting && el.current) el.current.scrollTop = scrolled.current;
    restingNow.current = resting;
  }, [resting]);
  const root = useCallback((node: HTMLDivElement | null) => { el.current = node; setEl(node); }, [setEl]);
  useEffect(() => {
    if (!held) return;
    const ask = () => holds.current;
    held.current = ask;
    return () => { if (held.current === ask) held.current = null; };
  }, [held]);
  useEffect(() => {
    if (!back) return;
    const ask = () => (router.history.canGoBack() ? () => router.history.back() : null);
    back.current = ask;
    return () => { if (back.current === ask) back.current = null; };
  }, [back, router]);
  return (
    <div ref={root} className={s.region} data-hub-content="" data-page-tile={page.id} onScroll={(e) => { if (e.target === e.currentTarget && !restingNow.current) scrolled.current = e.currentTarget.scrollTop; }}>
      {/* Every other path: a program's own view (/board/open/...) takes the Board's tiles away too. The page names its loss to a
          realm switch itself while it is awake. */}
      <LeaveGuard active={asks} named={!resting} />
      {ready && (
        <PageBoxContext value={box}>
          <ShellView value={null}>
            <AreaSlot value={undefined}>
              <AreaHere value={null}>
                <PageNavHoldContext value={hold}>
                  <UnsavedIn value={tell}>
                    <Activity mode={resting ? 'hidden' : 'visible'}>
                      <RouterProvider router={router} />
                    </Activity>
                  </UnsavedIn>
                </PageNavHoldContext>
              </AreaHere>
            </AreaSlot>
          </ShellView>
        </PageBoxContext>
      )}
    </div>
  );
}

/** Gives the pages the means to show another page in a tile. */
export function PageTilesProvider({ pages, children }: { pages: readonly PageManifest[]; children: ReactNode }) {
  const outer = useContext(PageTilesContext);
  const value = useMemo<PageTiles>(() => {
    const can = pages.filter(allowed);
    return {
      pages: can.map((p) => ({ id: p.id, title: makeT(p.strings)(p.title), path: p.path, sign: pageSign[p.id] ?? 'hub' })),
      View: function PageTile(props: PageInTileProps) {
        const page = pageAt(can, props.path);
        // A fault in one page is a word in its tile; the tiles beside it go on.
        return page ? <PageBoundary key={page.id} resetKey={page.id} onRetry={() => forgetFailedView(page)}><InTile page={page} {...props} /></PageBoundary> : null;
      },
    };
  }, [pages]);
  return <PageTilesContext value={outer ?? value}>{children}</PageTilesContext>;
}
