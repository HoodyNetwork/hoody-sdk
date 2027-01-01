// Navigation for pages: URL state (selection, tabs, filters) lives in the hash route's search
// string, so Back and deep links work everywhere. Pages use these hooks and the kit's Link;
// they never import the router.
import { useNavigate, useRouter } from '@tanstack/react-router';
import { useCallback, useContext, useLayoutEffect, useRef } from 'react';
import { PageNavHoldContext } from './navhold';
import { useLocationPart } from './navPart';

export type SearchValue = string | undefined;

export interface SetSearchOptions {
  /** Replace the history entry instead of pushing one (filters, typing). */
  replace?: boolean;
  /** Keep every scroller where it is: the router's scroll restore otherwise re-applies the position from before the change
   * and cancels a scroll the caller just started (the settings rail's jump). */
  keepScroll?: boolean;
  /** No question about unsaved changes holds this step: what the page showed is gone (it was just deleted here), or a form
   *  closes itself, saved or discarded, by taking the value out that keeps it open (a Drawer's `guardParams`). */
  gone?: boolean;
}

// The page hold (PageNavHold, its context and useHiddenNow) lives in navhold.ts, which imports no router hooks, so the
// overlays can read it where a test replaces this module with a partial mock; re-exported here for every page.
export { type PageNavHold, PageNavHoldContext, useHiddenNow } from './navhold';

/** The current route search as plain strings. */
export function useSearch(): Readonly<Record<string, string>> {
  return useLocationPart((l) => l.search as Record<string, string>);
}

// The history entry of the last move made with keepScroll. Kept here and not in the entry's own state: the router compares that
// state too, so the same link pressed again would add an entry.
let kept = '';
const entryNow = (router: ReturnType<typeof useRouter> | undefined): string => {
  const st = router?.history.location.state as { __TSR_key?: string; key?: string } | undefined;
  return st?.__TSR_key ?? st?.key ?? '';
};
/** Makes a move with keepScroll and remembers its entry, also when a question about unsaved changes lets it through later. A move
 *  to the place already shown makes no entry: its promise ends the wait. */
function keeping(router: ReturnType<typeof useRouter> | undefined, go: () => Promise<void>): void {
  const off = router?.history.subscribe(() => {
    kept = entryNow(router);
    off?.();
  });
  void Promise.resolve(go()).then(off, off);
}
/** Whether the move that made this entry asked to keep every scroller where it is: the shell's own reset (shell/way) heeds it, too. */
export const keptScroll = (entry: string): boolean => entry !== '' && entry === kept;

/** Whether the address is another page's by now, read when called: the page drawn stays whole and live until the next one has
 *  loaded, so its late answer or a press on it can still come after the person left. What it would write then lands in the
 *  next page's address, or takes the person back. The same rule as a table's own search (data/DataTableView.ts). */
function useAddressGone(): () => boolean {
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined;
  const hold = useContext(PageNavHoldContext);
  return useCallback(
    () => !!hold && (hold.hidden() || (!!hold.location && !!router && !hold.owns(router.parseLocation(router.history.location).pathname))),
    [router, hold],
  );
}

/** One search parameter and its setter; `undefined` removes it. The setter writes nothing once the person left the page. */
export function useSearchParam(name: string): [SearchValue, (value: SearchValue, opts?: SetSearchOptions) => void] {
  const value = useLocationPart((l) => (l.search as Record<string, string | undefined>)[name]);
  const navigate = useNavigate();
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined;
  const gone = useAddressGone();
  const set = useCallback(
    (next: SearchValue, opts?: SetSearchOptions) => {
      if (gone()) return;
      const go = () => navigate({
        to: '.',
        search: ((prev: Record<string, string>) => {
          const out: Record<string, string> = { ...prev };
          if (next === undefined || next === '') delete out[name];
          else out[name] = next;
          return out;
        }) as never,
        replace: opts?.replace ?? false,
        resetScroll: opts?.keepScroll ? false : undefined,
        ...(opts?.gone ? { ignoreBlocker: true } : {}),
      });
      if (opts?.keepScroll) keeping(router, go);
      else void go();
    },
    [name, navigate, router, gone],
  );
  return [value, set];
}

/** The current hash path, e.g. '/computers/abc'. */
export function usePathname(): string {
  return useLocationPart((l) => l.pathname);
}

/** The anchor after the route, without its '#': '/guide#connect' gives 'connect', and '' when there is none. It follows
 * every navigation, including the router's own (pushState fires no hashchange event). */
export function useLocationHash(): string {
  return useLocationPart((l) => l.hash);
}

/** Whether the address is just this path, with nothing asked of it and no anchor. Unlike the hooks above it draws again only when
 *  that changes, not at each parameter of the page shown. */
export function useBarePath(path: string): boolean {
  return useLocationPart((l) => l.pathname === path && !l.hash && Object.values(l.search as Record<string, unknown>).every((v) => v === undefined || v === null));
}

/** The history entry the location is, by its key: the same link pushed again is a new entry, a re-render (StrictMode's
 *  second run, a kept page drawn on its own last location) is the same one. '' when the history gives no key. */
export function useLocationEntry(): string {
  return useLocationPart((l) => {
    const st = l.state as { __TSR_key?: string; key?: string } | undefined;
    return st?.__TSR_key ?? st?.key ?? '';
  });
}

// The FAQ landing mark writes the browser's own history entry: it lives in nav.web.tsx (web-only), re-exported here.
export { useLandedMark } from './nav.web';

/**
 * The href of a FAQ question on this page: the page's path and search with the anchor `#faq-<id>`, built by the router's
 * own location builder (so a search value is serialized the router's way, never by string concatenation). A hub path
 * ('/bots?sel=x#faq-hold') for the kit Link, which renders and navigates it like any other. Reads the location through
 * the page hold, so a page redrawn as the person leaves it keeps its own path.
 */
export function useFaqHref(id: string): string {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearch();
  return router.buildLocation({ to: pathname, search, hash: `faq-${id}` } as never).href;
}

/**
 * Presses a FAQ question's link again from the place it already names: the router treats a navigation to the location it is
 * at (same href, same history state) as a reload and pushes nothing, so the press carries a fresh state nonce and pushes a
 * new entry (a new entry is what makes the FAQ land again). Through the page hold like `useGo`.
 */
export function useFaqPush(): (id: string) => void {
  const router = useRouter();
  const hold = useContext(PageNavHoldContext);
  const pathname = usePathname();
  const search = useSearch();
  return useCallback(
    (id: string) => {
      if (hold?.hidden()) return;
      const href = router.buildLocation({ to: pathname, search, hash: `faq-${id}` } as never).href;
      void router.navigate({ href, state: { faqPress: Date.now() + Math.random() } } as never);
    },
    [router, hold, pathname, search],
  );
}

export type GoOptions = SetSearchOptions;

/** Navigate to a hash path ('/bots?sel=x'). With `replace` a page puts its own address right: that is dropped once the person
 *  left the page, where it would take them back and overwrite the step they made. */
export function useGo(): (to: string, opts?: GoOptions) => void {
  const navigate = useNavigate();
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined;
  const hold = useContext(PageNavHoldContext);
  const gone = useAddressGone();
  return useCallback(
    (to: string, opts?: GoOptions) => {
      if (opts?.replace ? gone() : hold?.hidden()) return;
      const move = () => navigate({ href: to, replace: opts?.replace ?? false, resetScroll: opts?.keepScroll ? false : undefined, ...(opts?.gone ? { ignoreBlocker: true } : {}) } as never);
      if (opts?.keepScroll) keeping(router, move);
      else void move();
    },
    [navigate, router, hold, gone],
  );
}


/** A reader of the route the browser shows now: the router's own parse of its history location (its pathname, read
 *  when called), never a page's held one (PageNavHold). A page that moves itself in an effect compares it with the
 *  path it read, so a redraw while the person leaves (the host draws it with its last location) moves nobody. */
export function useLiveRoute(): () => string {
  const router = useRouter();
  return useCallback(() => router.parseLocation(router.history.location).pathname, [router]);
}

/** What the browser shows now, as useLiveRoute reads it: the path, and the search string as the router writes it ('' or
 *  '?computer=abc'). */
export interface LiveLocation { pathname: string; searchStr: string }

/** useLiveRoute with the search string: a reader of the location the history shows NOW (the router's own parse of its
 *  history location, read when called), never a page's held one (PageNavHold). For an effect or a timer that must not act
 *  after the person left the page, and that asks whether a search parameter is in the URL at that moment. It works under
 *  any router history (the web's hash history, the terminal's memory history). */
export function useLiveLocation(): () => LiveLocation {
  const router = useRouter();
  return useCallback(() => {
    const l = router.parseLocation(router.history.location);
    return { pathname: l.pathname, searchStr: l.searchStr };
  }, [router]);
}

/**
 * Hears each address once it has rendered and the router has put its kept scroll places back (its scroll restoration
 * listens to the same event and subscribed first, as the router was made): for a page that opens its scroll at a place of
 * its own. The call comes before the browser's scroll event for the router's move. `before` is called just ahead of the
 * router's move (its onResolved, sent right before onRendered): what the scroll holds then is not the router's. Returns the
 * subscribe, which returns the stop; the subscribe keeps its identity for the router's life, so an effect may depend on it.
 * Says nothing while the shell keeps the page hidden (PageNavHold).
 */
export function useRouteRendered(): (on: () => void, before?: () => void) => () => void {
  const router = useRouter();
  const hold = useContext(PageNavHoldContext);
  const latest = useRef(hold);
  useLayoutEffect(() => {
    latest.current = hold;
  }, [hold]);
  return useCallback(
    (on: () => void, before?: () => void) => {
      const shown = (f: () => void) => () => {
        const held = latest.current; // Named: the terminal's graph reads `current.hidden` as the web page's own state.
        if (!held?.hidden()) f();
      };
      const stops = [router.subscribe('onRendered', shown(on)), before && router.subscribe('onResolved', shown(before))];
      return () => stops.forEach((stop) => stop?.());
    },
    [router],
  );
}

/** The part of the path below a page's own path: '/computers/abc/ports' under '/computers' → ['abc', 'ports']. */
export function useSubPath(base: string): string[] {
  return subPathOf(usePathname(), base);
}

/** useSubPath's rule: only a path at or below `base` by whole segments ('/ai' never takes '/airports'); each segment
 *  decoded, and one that does not decode (a malformed escape such as '%E0%A4%A') kept as written, never thrown. */
export function subPathOf(path: string, base: string): string[] {
  const stem = base.endsWith('/') ? base.slice(0, -1) : base;
  if (path !== stem && !path.startsWith(`${stem}/`)) return [];
  return path
    .slice(stem.length)
    .split('/')
    .filter((p) => p.length > 0)
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
}
