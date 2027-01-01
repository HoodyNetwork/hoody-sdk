// Pages render here, one slot per page: the page the route shows, and any page that asked to stay
// loaded (useKeepPage) while another shows. A kept page sits in a hidden React Activity: its DOM and state stay (a
// program frame never reloads), its effects stop until it shows again (no keys, timers, observers or focus mode
// started by an effect meanwhile; bookkeeping a page sets up on purpose to outlive a hide, such as a frame's load
// watch or a pending-outcome toast, keeps going), it reads the location it last had while shown and navigates nowhere (kit/nav PageNavHold). Every page,
// kept or not, reads only its own locations: leaving, it never renders the next page's path; left and come back to
// before the next page drew, it never renders the return until the host draws that visit (RouteVisit). Slots keep the
// manifest order, never moving in the DOM (a moved iframe reloads). The host sits under the shell's ContextOutlet, so
// an account or realm switch drops every kept page. While the shell holds the page the route shows (ShownPageWait: a
// realm a link asked for), that page is not drawn (or, kept, stays hidden) and the wait shows; the kept pages stay as
// they are.
// The host moves the core view (ShellView, the shell's setView): when the page shown changes, the new page renders
// only after the view moved, so what it captures as it mounts belongs to its own view.
import { Activity, createContext, memo, type ReactNode, startTransition, useCallback, useContext, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clearSectionHere } from '@kit/layouts/Layouts';
import { type PageNavHold, PageNavHoldContext } from '@kit/nav';
import type { PageManifest } from '@kit/page';
import { useInPageBox } from '@kit/pageBox';
import { hiddenByPage } from './keygate';
import s from './pageHost.module.css';
import { LoadedPages, RECENT_MAX, RECENT_MS, RECENT_NODES } from './recentPages';
import { RoutePlace, type RoutePlaceNow } from './routePlace';

type HubLocation = NonNullable<PageNavHold['location']>;

/** Whether a path is this page's: its path or below it, without regard to case (the page's splat route). */
function belongs(page: string, pathname: string): boolean {
  const base = page.toLowerCase();
  const p = pathname.toLowerCase();
  return p === base || p.startsWith(`${base}/`);
}

/** How a page wants to stay: for good, or as one of the last visited (`recent`), or not at all. */
export type Keep = boolean | 'recent';

interface Slot {
  shown: boolean;
  keep: (on: Keep) => void;
}

/** What goes on by itself in a hidden page (a program's window, a film, a live screen): such a page unloads when it is left. */
const GOES_ON = 'iframe, video, audio, embed, object';
/** A button still at what it was pressed for (kit Button `busy`): the parts of a page drop an answer that comes while it is out of
 *  sight, so the button would stand there busy for good. */
const AT_WORK = '[data-pending]';
/** A place for a secret, empty or not (kit/forms/Secret.tsx): it is wiped as the page is left (useWipeOn), and the page goes with it. */
const SECRET = '[data-secret], [data-secret-input], input[type="password"]';
/** A window the page left open: it was left with the page, and does not come back by itself. */
const WINDOW = '[role="dialog"], [role="alertdialog"]';
/** A menu or list that stands over the page, outside its box; one that is closing already counts for nothing. */
const OVER = '[role="menu"], [role="listbox"]';
const leftOpen = (box: HTMLElement) =>
  Array.from(document.querySelectorAll(WINDOW)).some((el) => !el.closest('[role="region"]') && hiddenByPage(el)) ||
  Array.from(document.querySelectorAll(OVER)).some((el) => !box.contains(el) && !el.closest('[data-hub-page], [data-exiting]') && hiddenByPage(el));
const SlotContext = createContext<Slot | null>(null);

/** Set by the shell while the page the route shows must wait (shell/realmParam.tsx): what to draw in its place, else
 *  null. Only that page waits: a kept page stays loaded and hidden, its state intact. */
export const ShownPageWait = createContext<ReactNode>(null);

/** The route's visit as of now (app/router.tsx gives it in the click's own render; the page host draws a step behind).
 *  A page drawn for an earlier visit reads its own last location, even once the route is back on its path: until the
 *  host draws the new visit, it is the page the person left, not the one they came back to. Outside
 *  the router (page unit tests): no visits. */
export const RouteVisit = createContext<number | undefined>(undefined);

/** The core view change (setView), given by the shell. Outside it (page unit tests) no view moves. */
export const ShellView = createContext<((path: string) => void) | null>(null);

export interface PageHostProps {
  pages: readonly PageManifest[];
  /** The page the route shows (none: not found, or the index on its way to Home). */
  current: string | undefined;
  /** The router's location: what the page shown reads, and what it keeps reading once hidden. */
  location: HubLocation;
  /** Moves each time the route names another page (app/router.tsx). The router draws a step behind the route, so a page
   *  left and come back to before the next page drew is still mounted: a new visit remounts it, unless
   *  it is kept loaded (useKeepPage), which stays as it is. Absent (page unit tests): nothing remounts. */
  visit?: number;
  /** One page's content: its frame, error boundary, suspense and view. */
  render: (page: PageManifest) => ReactNode;
}

type Last = null | { id: string; location: HubLocation };

// Memo: the router draws the pages a step behind the route (app/router.tsx), so the click's own render, which
// keeps the props, skips every page. `render` must be stable.
export const PageHost = memo(function PageHost({ pages, current, location, visit, render }: PageHostProps) {
  const wait = useContext(ShownPageWait);
  const toView = useContext(ShellView);
  // The page the route shows: none while the shell holds it.
  const shown = wait === null ? current : undefined;
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set());
  const { recent, setRecent, mayStay, wants, gone: noLonger, hid, forget } = useRecentPages();
  // The location each page had when it was last shown: a page hidden behind another keeps reading it.
  // `last`: the route's page and the location it had when last drawn as shown, which it keeps reading while it waits (a
  // link into one of its own subroutes carrying ?open_realm= changes nothing it shows until the wait ends).
  const pathOf = (id: string | undefined) => pages.find((p) => p.id === id)?.path;
  const shownPath = pathOf(current);
  const waiting = shown === undefined;
  const drawn = (was: Last): Last => (!waiting && current && shownPath && belongs(shownPath, location.pathname) ? { id: current, location } : was);
  const [seen, setSeen] = useState(() => ({ current, location, held: new Map<string, HubLocation>(), stood: new Map<string, string>(), waiting, last: drawn(null), visit, mounts: new Map<string, number>() }));
  // The address the page shown last really had (PageSlot writes it): newer than `seen` when the page was left before the host drew
  // its last move. `stood`: the one it was drawn with then, which is what its content on screen says.
  const latest = useRef<RoutePlaceNow | null>(null);
  let stood = seen.stood;
  let held = seen.held;
  let last = seen.last;
  // Each page's mount number, its slot's key: a new visit to a page not kept loaded gives it a fresh mount, so it goes
  // through its normal mount path (a one-time restore runs again) instead of reading the return as a move inside the
  // visit it never left on screen. For a page that was not drawn anyway the new key changes nothing.
  let mounts = seen.mounts;
  if (seen.current !== current || seen.location !== location || seen.waiting !== waiting || seen.visit !== visit) {
    // Left: the page goes to the front of the recent ones, or, when it may not stay, out of them.
    let near = recent;
    if (seen.current && seen.current !== current) {
      const id = seen.current;
      near = [...(mayStay(id) ? [id] : []), ...recent.filter((x) => x !== id)];
      let room = RECENT_MAX;
      near = near.filter((x) => x === current || room-- > 0);
      if (near.join() !== recent.join()) setRecent(near);
    }
    // A page left and come back to before the next one drew was never hidden: it stays as it is only when it would have stayed.
    if (seen.visit !== visit && current && !kept.has(current) && !near.includes(current) && !(seen.current === current && mayStay(current))) mounts = new Map(mounts).set(current, (mounts.get(current) ?? 0) + 1);
    // Only a location of the page itself is kept for it: the router names the new page before its location settles.
    const left = pathOf(seen.current);
    const lastAt = latest.current !== null && latest.current.visit === seen.visit ? latest.current.location : seen.location;
    if (seen.current && seen.current !== current && left && belongs(left, lastAt.pathname)) {
      held = new Map(held).set(seen.current, lastAt);
      stood = new Map(stood).set(seen.current, seen.location.href);
    }
    last = drawn(last);
    setSeen({ current, location, held, stood, waiting, last, visit, mounts });
  }
  const shownOwn = shownPath && belongs(shownPath, location.pathname) ? location : (held.get(current ?? '') ?? null);
  // A kept page that is the route itself while it waits: its last shown location, else the one it was kept with.
  const waitOwn = last && last.id === current ? last.location : (held.get(current ?? '') ?? null);
  // The view: it moves when the page shown changes (a wait starting or ending included) and when the
  // page shown moves to another of its paths. A page coming into view is not drawn until its view has moved (`opened`):
  // it renders in the pass this effect's update starts, before the frame paints, so its render, its own layout effects
  // and a secret field it mounts with a value all capture the new view, never one this change ends. The page left is
  // gone (or kept and hidden) by then; what it held for its view ends with this change.
  // A page and a location that do not belong together yet (the router can name the next page before its location
  // settles) move nothing: the page drawn stays until the pair agrees, so a switch moves the view once, to the path the
  // page shows.
  const coherent = toView === null || shown === undefined || (shownPath !== undefined && belongs(shownPath, location.pathname));
  const viewKey = coherent ? `${shown ?? ''}\n${location.pathname}` : null;
  const [{ id: opened, visit: openedVisit }, setOpened] = useState({ id: shown, visit });
  const lastView = useRef<string | null>(null);
  // The page drawn as shown: the route's once its view moved; while the pair disagrees, the one drawn before.
  const target = coherent ? shown : opened;
  // One of the recent pages, back at the very address it was left at: what it last drew is on screen in this very pass, as
  // it stands, and nothing of it is drawn anew. The view moves, and the page wakes, right after that frame has painted: waking runs
  // the effects of a whole page (hundreds of reads), and React would run them before the frame. The page left stays awake,
  // out of sight, for that one frame. Not for a page left before its last move was drawn: its content still says the address before.
  const still = toView !== null && target !== undefined && opened !== undefined && opened !== target && recent.includes(target) && target === current && held.get(target)?.href === location.href && stood.get(target) === location.href;
  useLayoutEffect(() => {
    if (viewKey === null) return;
    const move = () => {
      if (lastView.current !== null && lastView.current !== viewKey) toView?.(location.pathname);
      lastView.current = viewKey;
      setOpened((was) => (was.id === shown && was.visit === visit ? was : { id: shown, visit }));
    };
    if (still) return afterPaint(move);
    move();
  }, [viewKey, location.pathname, shown, toView, still, visit]);
  const drawnShown = toView !== null && opened !== target ? undefined : target;
  /** The page in sight: awake, or for one frame still. */
  const inSight = still ? target : drawnShown;
  // The page shown as of the last commit, read when a hidden page tries to navigate.
  const shownNow = useRef(inSight);
  const loaded = useContext(LoadedPages);
  useLayoutEffect(() => {
    if (loaded) loaded.current = new Map([...kept, ...recent].map((id) => [id, held.get(id)?.href === stood.get(id) ? stood.get(id) : undefined]));
  }, [loaded, kept, recent, held, stood]);
  const noPlace = usePlaceInPage(inSight, shownOwn?.href);
  const gone = useCallback((id: string) => { noLonger(id); noPlace(id); }, [noLonger, noPlace]);
  // A page the shell held (ShownPageWait) takes the title focus once it shows: the shell's own focus moved with the
  // path, while the wait was still showing in its place.
  const wasWaiting = useRef(waiting);
  useLayoutEffect(() => {
    const ended = wasWaiting.current && !waiting;
    wasWaiting.current = waiting;
    if (!ended || !document.getElementById('hub-main')) return;
    const id = requestAnimationFrame(focusShownTitle);
    return () => cancelAnimationFrame(id);
  }, [waiting]);
  const keep = useCallback((id: string, how: Keep) => {
    wants(id, how === 'recent');
    const on = how === true;
    setKept((was) => {
      if (was.has(id) === on) return was;
      const next = new Set(was);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, [wants]);

  return (
    <>
      <ShownNow at={shownNow} page={inSight} />
      {pages
        .filter((p) => p.id === drawnShown || kept.has(p.id) || recent.includes(p.id) || (still && p.id === opened))
        .map((p) => (
          <PageSlot
            key={`${p.id}#${mounts.get(p.id) ?? 0}`}
            id={p.id}
            path={p.path}
            shown={p.id === inSight}
            awake={still ? p.id === opened : p.id === drawnShown}
            own={p.id === drawnShown && p.id === current ? shownOwn : p.id === current && !still ? waitOwn : (held.get(p.id) ?? null)}
            shownNow={shownNow}
            latest={latest}
            // The page being left keeps the visit it was drawn with to the end: another one would draw all of it once more, before
            // the next page can show.
            visit={p.id === current && !still ? visit : openedVisit}
            keep={keep}
            gone={gone}
            hid={kept.has(p.id) ? undefined : hid}
            forget={forget}
          >
            {render(p)}
          </PageSlot>
        ))}
      {wait}
    </>
  );
});

/** Notes the page in sight as a draw goes in. It stands ahead of the pages, so it does before any part of the page being left
 *  cleans up: a layout effect of that page can already tell a rest from an unload (useHiddenNow). */
function ShownNow({ at, page }: { at: { current: string | undefined }; page: string | undefined }) {
  useInsertionEffect(() => { at.current = page; }, [at, page]);
  return null;
}

/** Runs once the frame now being made is on screen; in a tab nobody sees, which paints nothing, soon after. Answers how to stop it. */
function afterPaint(run: () => void): () => void {
  let timer = window.setTimeout(done, 100);
  const frame = requestAnimationFrame(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(done, 0);
  });
  function stop() {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  }
  function done() {
    stop();
    run();
  }
  return stop;
}

/**
 * The pages that asked to stay while they are among the last visited (`useKeepPage('recent')`), the latest left first. One unloads
 * as it is left when something in it goes on by itself (GOES_ON), when a button in it is still at work (AT_WORK), when it has a place for a secret (SECRET) or an open window or menu, or when
 * the person left unsaved work behind (PageNavHold.forget). The others go after RECENT_MS, and the oldest go first when the
 * hidden ones hold more than RECENT_NODES elements together.
 */
function useRecentPages() {
  const [recent, setRecent] = useState<readonly string[]>([]);
  const asked = useRef(new Set<string>());
  const size = useRef(new Map<string, number>());
  const timers = useRef(new Map<string, number>());
  const drop = useCallback((ids: readonly string[]) => { setRecent((was) => (was.some((x) => ids.includes(x)) ? was.filter((x) => !ids.includes(x)) : was)); }, []);
  const mayStay = useCallback((id: string) => RECENT_MAX > 0 && asked.current.has(id), []);
  const wants = useCallback((id: string, on: boolean) => { if (on) asked.current.add(id); else asked.current.delete(id); }, []);
  /** The page is no longer loaded: nothing of it counts any more. */
  const gone = useCallback((id: string) => {
    asked.current.delete(id);
    size.current.delete(id);
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);
  /** The page was hidden (its box), or shows again (null). */
  const hid = useCallback((id: string, box: HTMLElement | null) => {
    window.clearTimeout(timers.current.get(id));
    size.current.delete(id);
    if (!box) return;
    if (box.querySelector(GOES_ON) || box.querySelector(AT_WORK) || box.querySelector(SECRET) || leftOpen(box)) { drop([id]); return; }
    timers.current.set(id, window.setTimeout(() => { drop([id]); }, RECENT_MS));
    size.current.set(id, box.getElementsByTagName('*').length);
    // The latest is the last one in the map.
    let all = [...size.current.values()].reduce((a, n) => a + n, 0);
    const over: string[] = [];
    for (const [old, n] of size.current) {
      if (all <= RECENT_NODES || old === id) break;
      over.push(old);
      all -= n;
    }
    if (over.length) drop(over);
  }, [drop]);
  const forget = useCallback((id: string) => { drop([id]); }, [drop]);
  return { recent, setRecent, mayStay, wants, gone, hid, forget };
}

/**
 * Another page opens at its top in the content area (#hub-main, the scroller), never at the offset of the page left: a press in the
 * menu shows its title. A page that stood loaded meanwhile and comes back to the very address it was left at stands where it stood;
 * a step back or forward returns to its own old place (way/scroll.ts, which puts it back after this). A navigation inside the page
 * shown changes nothing. Answers how to forget the place of a page that unloads: it opens at its top the next time.
 */
function usePlaceInPage(shown: string | undefined, address: string | undefined): (id: string) => void {
  const last = useRef(shown);
  const now = useRef({ shown, address });
  const places = useRef(new Map<string, { address: string | undefined; top: number }>());
  // Told as it happens: once another page shows, the scroller has that page's height and no longer says where this one stood.
  useEffect(() => {
    const main = document.getElementById('hub-main');
    if (!main) return;
    const note = () => { const { shown: id, address: at } = now.current; if (id !== undefined) places.current.set(id, { address: at, top: main.scrollTop }); };
    main.addEventListener('scroll', note, { passive: true });
    return () => main.removeEventListener('scroll', note);
  }, []);
  useLayoutEffect(() => {
    now.current = { shown, address };
    if (last.current === shown) return;
    last.current = shown;
    const main = document.getElementById('hub-main');
    if (!main || shown === undefined) return;
    const was = places.current.get(shown);
    main.scrollTop = was && was.address === address ? was.top : 0;
  }, [shown, address]);
  return useCallback((id: string) => { places.current.delete(id); }, []);
}

/**
 * The thin line at the top of the content area while the next page gets ready behind the page shown. It
 * shows only past a short wait (its CSS delay), so a quick switch draws nothing. Decorative: the page shown stays
 * readable meanwhile, and the nav already marks where the person is going.
 */
export function NavPending({ on }: { on: boolean }) {
  return on ? <div className={s.pending} data-hub-nav-pending="" aria-hidden="true" /> : null;
}

interface PageSlotProps {
  id: string;
  path: string;
  /** In sight. */
  shown: boolean;
  /** Its effects run. The same as `shown`, except for the one frame in which a recent page shows as it was left (`still`). */
  awake: boolean;
  /** The page's own location: the committed one while shown (once it is the page's), the one it last had while hidden. */
  own: HubLocation | null;
  shownNow: { readonly current: string | undefined };
  /** Where the page shown writes the address it has now, for the host to keep once it is left. */
  latest: { current: RoutePlaceNow | null };
  /** The visit the host drew (PageHostProps.visit); the slot uses it only while its page is shown. */
  visit: number | undefined;
  keep: (id: string, on: Keep) => void;
  gone: (id: string) => void;
  /** Told when the page is hidden (its box) and when it shows again (null); absent for a page kept for good. */
  hid: ((id: string, box: HTMLElement | null) => void) | undefined;
  forget: (id: string) => void;
  children: ReactNode;
}

function PageSlot({ id, path, shown, awake, own, shownNow, latest, visit, keep, gone, hid, forget, children }: PageSlotProps) {
  // A page kept for good is told when it wakes or rests. A recent one is not: at rest none of its effects run and none of its
  // reads is watched, so there is nothing to switch off, and telling it would draw the whole page twice for each visit elsewhere.
  const told = awake || hid !== undefined;
  const slot = useMemo<Slot>(() => ({ shown: told, keep: (on) => keep(id, on) }), [told, keep, id]);
  useLayoutEffect(() => () => { gone(id); }, [gone, id]);
  // Mounted outside the Activity, so it stays true while the page is kept hidden and turns false once it unloads: a
  // navigation captured by a page that is gone moves the person, as it always did.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Hidden, the page lets go of focus (a control, a program frame, a dialog it opened): focus left there would stop
  // the shell from focusing the shown page and hold the keys. React has already hidden its nodes at this point.
  // A section the page marked "here" (kit scrollSettingsSection) loses the mark too, hidden or unloaded,
  // for every page, those with their own sections (Guide) included.
  const box = useRef<HTMLDivElement>(null);
  const resting = !shown && !awake;
  useLayoutEffect(() => {
    const a = document.activeElement;
    if (resting && a instanceof HTMLElement && (box.current?.contains(a) || hiddenByPage(a))) a.blur();
    if (resting) clearSectionHere(box.current);
    hid?.(id, resting ? box.current : null);
  }, [resting, hid, id]);
  // The still frame: a resting Activity hides its nodes by their own style, which is lifted for the frame. Waking, React sets
  // that style itself; left again before it woke, the nodes are hidden as they were.
  const lifted = useRef(false);
  useLayoutEffect(() => {
    if (awake) lifted.current = false;
    else if (shown !== lifted.current) {
      lifted.current = shown;
      for (const n of box.current?.children ?? []) {
        if (!(n instanceof HTMLElement || n instanceof SVGElement)) continue;
        if (shown) n.style.removeProperty('display');
        else n.style.setProperty('display', 'none', 'important');
      }
    }
  }, [shown, awake]);
  useLayoutEffect(() => {
    const node = box.current;
    return () => clearSectionHere(node);
  }, []);
  // The route's visit, read where the page reads the location: the router moves it in the same render as the
  // location (this slot re-renders for it; the page under it does not, its hold stays the same object until the host
  // draws another visit while it is shown).
  const routeVisit = useContext(RouteVisit);
  const routeNow = useRef(routeVisit);
  routeNow.current = routeVisit;
  // Always set, so a navigation captured while shown (a late await) is still checked when it is made. The router
  // matches page paths without regard to case (the page's splat route). Hidden, a page never reads the live location,
  // even one under its own path (the route's page while the shell holds it): it reads its own last one. Drawn for an
  // earlier visit than the route's, it does not either: the person left it, and coming back is a new visit.
  // Whether it is awake, and for which visit, is read when asked and set as the draw goes in, ahead of every effect of the
  // page: a new hold would draw every link and every reader of the address on the page again, each time it rests or wakes. The page's
  // readers look at the address again as they wake. For the same reason a return to the same address keeps the location object.
  const mine = useRef({ awake, visit });
  useInsertionEffect(() => { mine.current = { awake, visit }; }, [awake, visit]);
  const [place, setPlace] = useState(own);
  const samePlace = place === own || (place !== null && own !== null && place.href === own.href);
  if (!samePlace) setPlace(own);
  const at = samePlace ? place : own;
  const hold = useMemo<PageNavHold>(
    () => ({
      location: at,
      owns: (pathname) => {
        const { awake: up, visit: drawn } = mine.current;
        return up && belongs(path, pathname) && (drawn === undefined || routeNow.current === undefined || routeNow.current === drawn);
      },
      hidden: () => mounted.current && shownNow.current !== id,
      forget: () => { forget(id); },
    }),
    [at, path, shownNow, id, forget],
  );
  // The same address again is another history entry: the page reads that one while it is left, as it did while shown.
  useInsertionEffect(() => { hold.location = own; }, [hold, own]);
  // The page moved within its visit (a window closed with Back) and the host has not drawn that yet: left now, the page reads this
  // address, not the older one it was drawn with. Written into the hold, after the line above, not a new hold: nothing on the page
  // draws again for it. A page at rest keeps its own address, also while the route is on its path for another visit.
  const route = useContext(RoutePlace);
  useInsertionEffect(() => {
    if (route === null || !awake || !shown || visit !== route.visit || !belongs(path, route.location.pathname)) return;
    hold.location = route.location;
    latest.current = route;
  }, [hold, own, route, awake, shown, visit, path, latest]);
  return (
    <div ref={box} className={s.slot} data-hub-page={id} data-hub-page-hidden={shown ? undefined : ''} data-hub-page-leaving={awake && !shown ? '' : undefined}>
      <Activity mode={awake ? 'visible' : 'hidden'}>
        <SlotContext value={slot}>
          <PageNavHoldContext value={hold}>{children}</PageNavHoldContext>
        </SlotContext>
      </Activity>
    </div>
  );
}

/**
 * Keep this page loaded, hidden, while the person is on another page (`on`), or not (it unloads when they leave, as
 * every page does). Only a shown page decides; the choice holds while it is hidden. Outside the shell (page unit
 * tests) it does nothing.
 *
 * `recent`: it stays only while it is one of the pages last visited (useRecentPages), so going back to it shows it at once,
 * as it was, and its reads are sent again behind it. Such a page may hold secret fields: they are wiped as it hides
 * (useWipeOn). With a program's window in it, it unloads.
 *
 * Hidden, a page's effects stop but its state stays, so a kept page must not use what wipes or guards on a route
 * change through effects or reads the router itself (a typed secret would survive the round trip, a table would read
 * another page's search): SecretInput, SecretField, password fields, useWipeOn, useDataView, useDrawerParam and
 * OutcomeSlot (usePendingToast itself is fine: a hide shows its toast, and the return closes it once the outcome is
 * inline again or settled; a branch drawn without the outcome passes `inline` false). An effect cleanup that must tell
 * a hide from an unload reads useHiddenNow().
 * keepPage.conformance.test.ts checks those names in every page that calls this; it cannot
 * check the page's own effects. Effect-held state must survive a hide and show: an effect that restarts work on
 * reconnect (a sign-in, a load timer) or drops a result that settles while hidden breaks the kept page. Overlays it
 * wants gone on return close in an effect cleanup (cleanups run when it hides; an effect reacting to usePageShown()
 * never runs while hidden).
 */
export function useKeepPage(on: Keep): void {
  const keep = useContext(SlotContext)?.keep;
  // In a tile, the slot is the one of the page that holds the tile: whether that stays is not this page's to say.
  const boxed = useInPageBox();
  useEffect(() => {
    if (!boxed) keep?.(on);
  }, [keep, on, boxed]);
  // What a page says of time ("5 minutes ago") is worked out as it is drawn, and a page that comes back is not drawn for that. One
  // whose ages are a minute old is, however short it was away: in the background and after its frame, so the way back stays as quick.
  const [, draw] = useState(0);
  const aged = useRef(0);
  useEffect(() => {
    const now = Date.now();
    if (aged.current && now - aged.current < AGES_MS) return;
    if (aged.current) startTransition(() => { draw((n) => n + 1); });
    aged.current = now;
  }, []);
}

/** From here on an age on a page can have changed. */
const AGES_MS = 60_000;

/** False while the shell keeps this page hidden behind another (useKeepPage), true otherwise. */
export function usePageShown(): boolean {
  return useContext(SlotContext)?.shown ?? true;
}

/** The shown page's slot in the content area (a kept page's slot is hidden), else the content area itself. */
export function shownPageRoot(): HTMLElement | null {
  const main = document.getElementById('hub-main');
  return main?.querySelector<HTMLElement>('[data-hub-page]:not([data-hub-page-hidden])') ?? main;
}

/** How long a title drawn again still gets the focus of the one before it. */
const TITLE_MS = 5000;
let stopTitle = (): void => {};

/** What the person did since the page now on its way was called: whether they pressed anything, and where they then moved focus. */
let acted = false;
let moved: EventTarget | null = null;
let watching = false;

/** A page was called (the path changed). Until it shows, a person may already move on in the menu or the top bar: where
 *  they put the focus meanwhile, focusShownTitle leaves it. The press that called the page came before this. */
export function pageCalled(): void {
  acted = false;
  moved = null;
  if (watching) return;
  watching = true;
  const act = () => { acted = true; };
  window.addEventListener('keydown', act, true);
  window.addEventListener('pointerdown', act, true);
  window.addEventListener('focusin', (e) => { if (acted) moved = e.target; }, true);
}

/** Focus the shown page's title (a page kept loaded behind it has one too), unless the person already placed focus
 *  on the shown page (focus left in a kept page's hidden slot does not count), or elsewhere since they called the page. */
export function focusShownTitle(): void {
  stopTitle();
  const at = document.activeElement;
  if (moved && moved === at && at !== document.body && !at?.closest('[data-hub-page-hidden]')) return;
  const take = () => {
    const main = document.getElementById('hub-main');
    if (main && shownPageRoot()?.contains(document.activeElement) && document.activeElement !== main) return;
    shownPageRoot()?.querySelector<HTMLElement>('h1[data-hub-title]')?.focus({ preventScroll: true });
  };
  take();
  // A page that draws its head again once it has read its data takes the focused title out of the document: the new one
  // gets the focus, as long as the person has done nothing else and it stands nowhere.
  const main = document.getElementById('hub-main');
  if (!main) return;
  const drawn = new MutationObserver(() => { if (!document.activeElement || document.activeElement === document.body) take(); });
  drawn.observe(main, { childList: true, subtree: true });
  const end = window.setTimeout(() => stopTitle(), TITLE_MS);
  const acts = ['keydown', 'pointerdown'] as const;
  stopTitle = () => {
    stopTitle = () => {};
    drawn.disconnect();
    window.clearTimeout(end);
    for (const a of acts) window.removeEventListener(a, done, true);
  };
  const done = stopTitle;
  for (const a of acts) window.addEventListener(a, done, true);
}
