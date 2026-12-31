// What a Drawer shares with the code inside it and with the terminal build's Drawer (Drawer.term.tsx): its context
// (useDrawer, the footer reports), the URL-kept drawer hook and the small rules both drawers draw by. Nothing here
// touches a document; Drawer.tsx re-exports the public names.
import { createContext, createElement, Fragment, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { useBlocker, useRouter } from '@tanstack/react-router';
import { onLifecycle } from '@core/shell';
import { usePathname, useSearchParam } from '../nav';
import { useDiscardedWhenLeft } from '../navhold';
import { openingsOf } from './openings';
import { allowNextNavigation, takeAllowedNavigation } from './shared';
import { noteWindowParam } from '../windowParams';

export interface DrawerApi {
  /** Close as the user would: asks first when dirty, refused while busy. */
  requestClose: () => void;
  dirty: boolean;
  busy: boolean;
  /**
   * A footer inside the drawer (FormFooter) reports its send state under its own `key` (useId): several can report
   * at once (the drawer's form and a step nested in it), and any reported `busy` refuses closing like the `busy` prop.
   * A pending outcome lets the drawer close without asking to discard, unless the reporter is `nested` (its change
   * is not the drawer's dirty form). The leave toast for a pending outcome stays with the footer's Outcome line, which
   * unmounts with the drawer. `null` on unmount.
   */
  reportOutcome: (key: string, state: DrawerReportState | null) => void;
}

export interface DrawerReportState {
  pending: boolean;
  busy: boolean;
  onCheck?: () => void;
  /** A step nested in the drawer's form (a key setup): its pending outcome does not stand for the drawer's unsaved changes. */
  nested?: boolean;
}

export const DrawerContext = createContext<DrawerApi | null>(null);

// ── A panel over a panel (Beside) ────────────────────────────────────────────────────

const OverContext = createContext(false);

/**
 * The one way a drawer opens over another: a person picks something in a form, it does not exist yet, and the real form for it
 * opens over the one being filled in ("New computer" in a picker, PickerAdd). The form under it stays mounted with every word.
 * Put it beside the form's Drawer, never inside its Form. Escape, ×, the page around it and the browser's Back go one step back:
 * they close the panel on top and leave the one below. A link that leaves the page asks for both, the top one first.
 * `panel`: the form a page's own hook made (useAdding), nothing while it is closed.
 */
export function Beside({ panel, children }: { panel?: ReactNode; children?: ReactNode }) {
  return createElement(OverContext.Provider, { value: true }, panel, children);
}

/** Tries to close a panel as the person would: true when it goes at once, false when it asks first or is busy. */
export type PanelLeave = () => boolean;

/** The panels open over another one, the last on top. */
const overs: RefObject<PanelLeave>[] = [];

/** For a Drawer: whether it stands over another one, and `topFirst`, which answers a blocked step of the browser while a panel
 *  over this one is open (true: it is answered, this drawer does nothing). */
export function useOverDrawer(isOpen: boolean, leave: RefObject<PanelLeave>): { over: boolean; topFirst: (back: boolean, reset: () => void) => boolean } {
  const over = useContext(OverContext);
  useEffect(() => {
    if (!over || !isOpen) return;
    overs.push(leave);
    return () => { overs.splice(overs.indexOf(leave), 1); };
  }, [over, isOpen, leave]);
  const topFirst = useCallback((back: boolean, reset: () => void) => {
    const top = overs.at(-1);
    if (!top) return false;
    // This one is on top: Back closes it and nothing else. A link asks for its words as in any drawer.
    if (top === leave) {
      if (!back) return false;
      reset();
      leave.current();
      return true;
    }
    // Back is used up by the panel on top. A link goes on to this drawer's own question once the one on top is gone.
    if (top.current() && !back) return false;
    reset();
    return true;
  }, [leave]);
  return { over, topFirst };
}

/** Inside a Drawer: its guarded close (for a footer's own Cancel). `null` outside a drawer. */
export function useDrawer(): DrawerApi | null {
  return useContext(DrawerContext);
}

/** The footers' reports: one entry per reporting footer, so one ending (or unmounting) never lifts another's busy. */
export function useDrawerReports(): { reportOutcome: DrawerApi['reportOutcome']; reported: { busy: boolean; pending: boolean } } {
  const [reports, setReports] = useState<ReadonlyMap<string, { pending: boolean; busy: boolean; nested: boolean }>>(() => new Map());
  const reportOutcome = useCallback<DrawerApi['reportOutcome']>((key, st) => {
    setReports((prev) => {
      const cur = prev.get(key);
      if (st === null && !cur) return prev;
      const nested = st?.nested === true;
      if (st && cur && cur.busy === st.busy && cur.pending === st.pending && cur.nested === nested) return prev;
      const next = new Map(prev);
      if (st === null) next.delete(key);
      else next.set(key, { pending: st.pending, busy: st.busy, nested });
      return next;
    });
  }, []);
  const reported = useMemo(() => {
    let rBusy = false;
    let pending = false;
    for (const r of reports.values()) {
      rBusy ||= r.busy;
      pending ||= r.pending && !r.nested;
    }
    return { busy: rBusy, pending };
  }, [reports]);
  return { reportOutcome, reported };
}

/** Whether a node draws anything: React draws nothing for null, undefined, a boolean (`ready && <Button/>` while not ready) or an
 *  empty string, so a mirror of one is no mirror. */
export function drawsSomething(x: ReactNode): boolean {
  // An array or a fragment draws something only when one of its items does ([], [false], <>{false}</> draw nothing).
  // A component element counts as drawing: what it renders is its own contract (a mirror must draw its primary).
  if (Array.isArray(x)) return x.some((i: ReactNode) => drawsSomething(i));
  if (isValidElement<{ children?: ReactNode }>(x) && x.type === Fragment) return drawsSomething(x.props.children);
  return x !== undefined && x !== null && typeof x !== 'boolean' && x !== '';
}

/** Whether a navigation changes one of these search values (a leave guard's `params`: another tab, another item of a list). */
export function paramsMoved(params: readonly string[] | undefined, current: unknown, next: unknown): boolean {
  const was = current as Record<string, unknown>;
  const now = next as Record<string, unknown>;
  return (params ?? []).some((k) => String(was[k] ?? '') !== String(now[k] ?? ''));
}

/**
 * For a leave guard that is about to hold a step: whether it is there to ask. A guard already gone holds nothing. A step of
 * the page's own (a push or a replace) is judged after the next draw: a form that was saved or discarded empties itself and
 * changes the address in one press, so its guard goes with that draw. Judged before it, the step would wait for an answer
 * nobody gives, and the form would stay. The function stays the same from draw to draw (see NavGuard's `useBlocker`).
 */
export function useStillDrawn(): (action: string) => boolean | Promise<boolean> {
  const undecided = useRef<((holds: boolean) => void)[]>([]);
  const [looked, lookAgain] = useState(0);
  const drawn = useRef(false);
  useEffect(() => { undecided.current.splice(0).forEach((holds) => holds(true)); }, [looked]);
  useEffect(() => {
    drawn.current = true;
    return () => {
      drawn.current = false;
      undecided.current.splice(0).forEach((holds) => holds(false));
    };
  }, []);
  return useCallback((action) => drawn.current && ((action !== 'PUSH' && action !== 'REPLACE') || new Promise<boolean>((holds) => {
    undecided.current.push(holds);
    lookAgain((n) => n + 1);
  })), []);
}

/**
 * Blocks browser Back/Forward and leaving the page while the drawer is dirty or busy (a busy drawer
 * refuses outright: a running change is never unmounted), and asks the browser
 * to confirm a reload. The page's own same-page URL writes (closing a URL-kept drawer after a save)
 * pass, and so does a deliberate close (Discard, useDrawerParam's close).
 * When the core leaves the page (its lifecycle 'leaving' event, sent right before it navigates: another tab's sign-out
 * or account switch, a 401, a finished logout), the browser is not asked: a leave-site question there would hold a tab
 * whose account is already torn down. A context end that keeps the page (a realm switch, a fallback, a
 * suspension, a logout still waiting for its work or stopped on a retry panel) keeps the question for a drawer still open.
 * Drawer and Dialog mount it themselves (`dirty`). A page mounts it for a step inside its drawer that is not `dirty` (a list
 * to pick from, over a form with typed text): `onBlock` lets the step go (`reset`) and goes back to the form. It needs a router.
 * `onBlock`'s third word: the step was the browser's Back or Forward, no link. `quiet`: nothing would be lost, so a reload asks nothing.
 */
export function NavGuard({ onBlock, params, quiet = false }: { onBlock: (proceed: () => void, reset: () => void, back: boolean) => void; params?: readonly string[]; quiet?: boolean }) {
  const leaving = useRef(false);
  useEffect(() => onLifecycle((e) => { if (e.kind === 'leaving') leaving.current = true; }), []);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const quietRef = useRef(quiet);
  quietRef.current = quiet;
  const stillDrawn = useStillDrawn();
  useDiscardedWhenLeft();
  // Both functions stay the same from draw to draw: a new one would take the guard off and register it again, and the
  // terminal's history does not ask a guard registered after the step began.
  const blocker = useBlocker({
    shouldBlockFn: useCallback(({ action, current, next }) => {
      // A deliberate trip's token (allowNextNavigation) is spent only on a navigation this guard would stop: a same-page
      // write queued before it (the terminal history runs both after the token is set) passes without taking it.
      // `params`: a same-page change of one of these search values counts as leaving too (an inline form's page picking
      // another item: Drawer guardParams).
      const moved = paramsMoved(paramsRef.current, current.search, next.search);
      const would = action === 'BACK' || action === 'FORWARD' || action === 'GO' || current.pathname !== next.pathname || moved;
      // The token goes first: a guard already gone still spends the one its own close set.
      return would && !takeAllowedNavigation() && stillDrawn(action);
    }, [stillDrawn]),
    enableBeforeUnload: useCallback(() => !leaving.current && !quietRef.current, []),
    withResolver: true,
  });
  const onBlockRef = useRef(onBlock);
  onBlockRef.current = onBlock;
  const back = blocker.status === 'blocked' && blocker.action !== 'PUSH' && blocker.action !== 'REPLACE';
  useEffect(() => {
    if (blocker.status === 'blocked') onBlockRef.current(blocker.proceed, blocker.reset, back);
  }, [blocker.status, blocker.proceed, blocker.reset, back]);
  return null;
}

// ── URL-kept drawers ─────────────────────────────────────────────────────────────────

/** Per parameter, the history index its opener pushed from, so `close` can step back instead of piling up. */
const pushedFrom = new Map<string, number>();
const hearsNothing = () => () => undefined;

function entryIndex(state: unknown): number | undefined {
  const i = (state as { __TSR_index?: unknown } | undefined)?.__TSR_index;
  return typeof i === 'number' ? i : undefined;
}

/**
 * A drawer whose open state lives in the URL (`?edit=<id>`), so a link can open it and Back closes
 * it. Returns the value (e.g. the id being edited), an opener (pushes a history entry) and a closer:
 * it steps back over the entry its opener pushed (so Back afterwards does not reopen the drawer) and
 * otherwise removes the parameter in place. A close never trips the dirty guard; ask first.
 *
 * A close belongs to the opening it was drawn with (openings.ts). A form's late answer (a create still running when the
 * person went to another form or page) calls the close it was given: by then the address may open something else, with words
 * in it, so that close does nothing and returns false. Given an address, close goes there in the form's place, in one step. What the page does beside it (another tab, a row to show) asks that first.
 */
export function useDrawerParam(param: string): [string | undefined, (value: string) => void, (to?: unknown) => boolean] {
  const [value, set] = useSearchParam(param);
  const router = useRouter({ warn: false });
  const here = usePathname();
  useEffect(() => noteWindowParam(here, param), [here, param]);
  const openings = router ? openingsOf(router) : undefined;
  // The opening this draws: the same value opened again is another one, the same opening drawn anew is not.
  const mine = useSyncExternalStore(openings?.subscribe ?? hearsNothing, () => openings?.numberOf(param, here, value) ?? 0);
  const open = useCallback(
    (v: string) => {
      const from = router ? entryIndex(router.history.location.state) : undefined;
      if (from === undefined) pushedFrom.delete(param);
      else pushedFrom.set(param, from);
      set(v);
    },
    [set, param, router],
  );
  const close = useCallback((to?: unknown) => {
    // Before the token below: a close that does nothing must not let the next way out pass a form's question.
    if (openings && !openings.isNow(param, mine)) return false;
    allowNextNavigation();
    const from = pushedFrom.get(param);
    pushedFrom.delete(param);
    // A way out to another page takes the form's own place: a step back first would still be on its way and undo it. Back
    // from there leads to the page under the form.
    if (router && typeof to === 'string') { router.history.replace(to); return true; }
    const now = router ? entryIndex(router.history.location.state) : undefined;
    if (router && from !== undefined && now === from + 1) router.history.back();
    else set(undefined, { replace: true });
    return true;
  }, [set, param, router, openings, mine]);
  return [value, open, close];
}
