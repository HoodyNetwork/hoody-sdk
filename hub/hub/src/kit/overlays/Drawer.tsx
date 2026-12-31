// Drawer: a modal side panel for creating or editing one object; a bottom sheet on phones. Use Dialog instead for a
// confirm or a decision with at most 3 fields, and Sheet for a phone-only full-screen picker. React Aria gives the
// focus trap, Escape, scrim click and scroll lock; this adds the rest of the contract:
//   - sizes sm / md / lg, a head bar, a scrolling body, and a sticky footer with the Outcome slot at the start and
//     Cancel + primary at the end; `height="fit"` makes a short form's panel as tall as its content (desktop only);
//   - the dirty guard: ×, Esc, scrim, Cancel, browser Back and leaving the page all ask
//     "Discard changes?" inline in the footer first (no second dialog); a reload gets the browser's own confirm;
//   - in flight (`busy`) nothing closes it, so the answer always has its place; an unknown
//     outcome may be closed on, and the kit Outcome line (OutcomeSlot / FormFooter) leaves its
//     "may have gone through" toast behind;
//   - focus returns to the invoker, or to `returnFocus()` / the page title when it is gone;
//   - one drawer at a time (a sub-flow replaces the body and passes `onBack`); the one exception is Beside
//     (Drawer.shared.ts): the real form of something a picker does not hold yet, over the form being filled in;
//   - resizable: a separator on the inline-start edge, drag or keys (see DrawerResizer); the width
//     is remembered per panel on this browser and never exceeds the viewport less the rail; phones keep the full-width sheet.
import './windowStyle.css';
import { InWindow, useWindowScene } from './useWindowScene';
import { Scene, SafetyNote, WindowTitle, WindowDescription, type WindowHeadingProps } from './WindowHeading';
import { memo, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { useRouter } from '@tanstack/react-router';
import { Button, IconButton, cx } from '../controls/Button';
import { hubFrame } from '../hubFrame';
import { CardScopeReset } from '../layouts/CardEdge';
import { useHeadingLevel } from '../layouts/anatomy/Heading';
import { scrollBox, useFieldAboveFoot } from '../layouts/fieldAboveFoot';
import { useStrings } from '../strings';
import { OverlayClosedNotice, useCloseOnContextEnd, useFocusReturn, useIsPhone, useOpenedOverDialog, useOverlayStack, useScrollReach } from './shared';
import strings from './strings.en.json';
import type { IconName } from '../icons';
import { PanelHint } from '../states/PanelSummary';
import { PanelTabs } from '../layouts/PanelFrame';
import s from './Drawer.module.css';
import { usePanelViewport } from './usePanelViewport';
import footRow from './footRow.module.css';
import sheet from './PhoneSheet.module.css';
// The context, the footers' reports and the URL-kept drawer hook are shared with the terminal build: Drawer.shared.ts.
import { DialogEnter } from './dialogEnter';
import { type DrawerApi, DrawerContext, drawsSomething, NavGuard, type PanelLeave, useDrawer, useDrawerReports, useOverDrawer } from './Drawer.shared';
import { footNeed, footStacks, type FootRoom } from './Drawer.pure';
import { useUnsavedLoss, WordsKept } from './unsavedLoss';
import { type WindowHead, WindowHeadSlot } from './windowHead';
import { windowLow, windowPlace, windowRoomy, windowWidth, type WindowPlace } from './windowPlace';

export { useDrawer, useDrawerParam } from './Drawer.shared';
export type { DrawerReportState } from './Drawer.shared';

export type DrawerSize = 'sm' | 'md' | 'lg';
export type DrawerHeight = 'full' | 'fit';

export interface DrawerProps extends WindowHeadingProps {
  /** Whether the surface is open. */
  isOpen: boolean;
  /** Receive a request to open or close. */
  onOpenChange: (open: boolean) => void;
  /** Title shown above the content. */
  title: string;
  /** A mark before the title in place of the window's sign (a service's own, 32 px). Decorative: the title names it. */
  titleMark?: ReactNode;
  /** No sign before the title: the scene beside it already shows the page's. */
  noSign?: boolean;
  /** One line under the title: what the panel is for, or a lasting state ("Waiting to confirm your last change.",
   *  "Read-only in this realm"), never a passing one ("Saving…" is the busy button's). It describes the dialog. */
  subtitle?: ReactNode;
  /** Context line when subtitle is absent. */
  meta?: ReactNode;
  /** A low head without the picture: a window of settings, which is about its rows. */
  lowHead?: boolean;
  /** A controlled Tabs strip above the scrolling body. */
  tabs?: ReactNode;
  /** At the side: sm 480, md 640, lg 880. In the middle: sm 560, else 704; 880 for the few in windowPlace.ts. Phones get the full screen. */
  size?: DrawerSize;
  /**
   * `full` (default): the panel runs the viewport's height. `fit`: a short form (one to five fields, one action) is as
   * tall as its content, docked to the top corner, so its footer sits under the last field instead of a screen away;
   * a taller body still scrolls. A phone or a long message field (eight or more rows) keeps the full panel.
   */
  height?: DrawerHeight;
  /** The primary action, rightmost in the footer (a kit Button, `variant="primary"`). */
  primary?: ReactNode;
  /** Extra footer actions, left of Cancel. */
  secondary?: ReactNode;
  /** The kit Outcome line (`<Outcome>`; unknown-outcome state, "Saved"), on the left of the footer. */
  outcome?: ReactNode;
  /** A visible line at the footer's start: why the primary is off, in the gate's order
   *  (the first reason only), or what pressing it does. Shown at every width (touch has no hover); an `outcome` takes
   *  its place while there is one. Keep the primary a ReasonButton too, for focus and screen readers. Part of the
   *  structured footer: a custom `footer` replaces it (put the line in that footer). */
  reason?: ReactNode;
  /** Mark for the explanation alongside the action. */
  reasonIcon?: IconName;
  /** The field already shows the same message. Keep the footer actions and outcome. */
  reasonAtField?: boolean;
  /** A guided setup's primary: it lives in the open step's foot, and the drawer's sticky footer mirrors
   *  it while the drawer's body is under 600 px wide (`data-foot-primary` on the body then tells the step to hide its
   *  own; the footer then lays out as on a phone, the reason line above the buttons). Ignored when `primary` or a
   *  custom `footer` is given: the body is never marked when the footer cannot mirror it. */
  primaryOnPhone?: ReactNode;
  /**
   * The kit Cancel button (guarded by `dirty`, refused while `busy`). On by default with
   * `primary`/`outcome`; a string relabels it ("Close" once a secret was shown); `false` drops it.
   */
  cancel?: boolean | string;
  /** A free-form footer instead of primary/secondary/reason (e.g. a FormFooter). An `outcome` stands before it. */
  footer?: ReactNode;
  /** Header actions beside the close button. */
  actions?: ReactNode;
  /** The body holds unsaved input: every close asks first, inline in the footer (not while the footer holds a pending change: nothing can be discarded). */
  dirty?: boolean;
  /** The ask's sentence, e.g. "Close? These won't be shown again" for shown-once secrets. */
  discardText?: string;
  /** The ask's confirm label (default "Discard"). */
  discardLabel?: string;
  /** A send is in flight: × / Esc / scrim / Cancel wait for its answer. */
  busy?: boolean;
  /** A sub-flow replaced the body: the header's leading arrow calls this (and the × closes, on a phone too). */
  onBack?: () => void;
  /** The back arrow's name and tooltip, "Back to <the step it returns to>". */
  backLabel?: string;
  /** Back waits for the step's answer, while the window can still be closed. */
  backLocked?: boolean | undefined;
  /** Focus target on close when the invoker is gone (the next row, say). Default: the page title. */
  returnFocus?: () => HTMLElement | null | undefined;
  /**
   * Focus target on close that wins over the invoker, for a close that took the person elsewhere on the page (a tile
   * that jumps to a section): a programmatic target (tabindex="-1"), focused without a scroll. null: the usual return.
   */
  closeFocus?: () => HTMLElement | null | undefined;
  /**
   * Names this panel for its remembered width. Required: every panel keeps its own width, and no two panels share
   * a key anywhere in the Hub (`Drawer.resizekeys.test.ts` checks it). The size joins the name. A component that wraps
   * a Drawer takes the key from its caller and forwards it.
   */
  resizeKey: string;
  /**
   * What the body's top now says, when that can change while the drawer is open (the notice a refused send puts above
   * the review): each time it changes to a value that is not null or undefined, the body scrolls back to its top, so
   * the notice is seen from wherever the press was made (a Confirm at the body's end). Nothing moves on open or when
   * the value goes back to null.
   */
  topNote?: string | number | null;
  /** Extra class for the component root. */
  className?: string;
  /** The overlay's name: `data-hub-overlay` on the open drawer's dialog element (see DialogProps.overlayId). */
  overlayId?: string;
  /**
   * `side` (default): the modal side panel. `inline`: the same head, body, footer, dirty guard (the ask in the footer,
   * Back and leaving included) and busy hold, drawn in the page's flow as a card where the caller puts it: no scrim, no
   * focus trap, no scroll lock and no resize (the page around it stays usable); Escape inside the card closes it as × does.
   * For a form that answers what stands above it (Mail's reply at the end of its conversation). A `topNote` change brings
   * the card's top into view. The terminal build always draws the side panel.
   */
  placement?: 'side' | 'inline';
  /** Where the window stands. Left out, windowPlace.ts decides by `resizeKey`: in the middle, except for what is read beside the page. */
  place?: WindowPlace;
  /**
   * Search parameters whose same-page change counts as leaving the form while it holds changes or a change runs: the
   * change waits for the Discard question (refused while busy), as Back does. For an inline form whose page can pick
   * another item under it (Mail's `sel` and `m`).
   */
  guardParams?: readonly string[];
  /** Content supplied by the caller. */
  children: ReactNode;
}

/**
 * A Cancel button that closes the enclosing Drawer through its dirty guard. `variant="primary"` makes it the footer's
 * Done (nothing is left to send, as after a key is shown once): the same guarded close, drawn as the primary.
 */
export function DrawerCancel({ label, variant = 'secondary' }: { label?: string; variant?: 'primary' | 'secondary' }) {
  const t = useStrings(strings);
  const drawer = useDrawer();
  return (
    <Button chip={false} variant={variant} isDisabled={!drawer || drawer.busy} onPress={() => drawer?.requestClose()}>
      {label ?? t('cancel')}
    </Button>
  );
}

type Ask = { kind: 'close' } | { kind: 'nav'; proceed: () => void; reset: () => void };

/** Open a resizable side panel with focus return and a guard for unsaved work. */
export const Drawer = memo(DrawerFrame) as typeof DrawerView;

/** A step in the body can give the window its head (windowHead.ts): the window's own words then wait. */
function DrawerFrame(props: DrawerProps) {
  const [given, setHead] = useState<WindowHead | null>(null);
  // On its way out the window keeps the head it had, also where the step ended by the press that closed it.
  const last = useRef(given);
  if (props.isOpen) last.current = given;
  const own = props.isOpen ? given : last.current;
  return (
    // An inline card's head has no way back: a step in it draws its own.
    <WindowHeadSlot.Provider value={props.placement === 'inline' ? null : setHead}>
      <DrawerView {...props} {...(own ? {
        title: own.title, why: own.why, subtitle: undefined, meta: undefined, titleMark: own.mark, noSign: true, figure: own.figure,
        actions: own.actions ? <>{own.actions}{props.actions}</> : props.actions,
        ...(own.onBack ? { onBack: own.onBack, backLabel: own.backLabel, backLocked: own.locked } : {}),
      } : {})} />
    </WindowHeadSlot.Provider>
  );
}

function DrawerView({
  isOpen,
  onOpenChange,
  title,
  titleMark,
  noSign,
  sign,
  why,
  safe,
  safeSign,
  scene,
  figure,
  meta,
  subtitle = meta,
  lowHead,
  tabs,
  size = 'md',
  height = 'full',
  primary,
  secondary,
  outcome,
  reason,
  reasonAtField,
  reasonIcon,
  primaryOnPhone,
  cancel,
  footer,
  actions,
  dirty = false,
  discardText,
  discardLabel,
  busy: busyProp = false,
  onBack,
  backLabel,
  backLocked,
  returnFocus,
  closeFocus,
  resizeKey,
  topNote,
  className,
  overlayId,
  placement = 'side',
  place,
  guardParams,
  children,
}: DrawerProps) {
  const t = useStrings(strings);
  const landscape = useWindowScene(isOpen, 'drawer', scene);
  const inline = placement === 'inline';
  // An inline card lays out by its own width, never as a phone's bottom sheet (Drawer.module.css .inline).
  const phone = useIsPhone() && !inline;
  // A window in the middle: as tall as its content, no edge to drag, and no width of the person's own.
  const middle = !inline && !phone && (place ?? windowPlace(resizeKey)) === 'middle';
  const width = windowWidth(resizeKey);
  // An inline card's title is one level below the region it sits in (a detail pane's h2 makes it an h3).
  const inlineLevel = Math.min(6, useHeadingLevel() + 1);
  const subtitleId = useId();
  const titleId = useId();
  const inlineRef = useRef<HTMLElement>(null);
  const resize = useDrawerWidth(isOpen, size, resizeKey);
  const [ask, setAskState] = useState<Ask | null>(null);
  // Focus before the ask, restored by Keep editing (the ask's buttons leave the DOM).
  const beforeAsk = useRef<Element | null>(null);
  const askOpen = useRef(false);
  // The ask as last set (withdrawAsk reads it outside a render).
  const askNow = useRef<Ask | null>(null);
  // Counts every request for the ask: each one mounts the ask afresh (scroll into view, focus, flash).
  const [askPulse, setAskPulse] = useState(0);
  // Keep the discard guard's dedicated height until its controls have left the drawer.
  const viewport = usePanelViewport(isOpen, ask ? '--drawer-vv-h' : '--panel-vv-h');
  const bodyRef = useRef<HTMLDivElement>(null);
  // topNote: back to the body's top when what stands there changed (not on the first render: a drawer opens at its top).
  const topNoteSeen = useRef(topNote);
  useEffect(() => {
    if (topNoteSeen.current === topNote) return;
    topNoteSeen.current = topNote;
    if (topNote === null || topNote === undefined) return;
    // Inline, the card's top comes into view (it scrolls with the page); a side panel's body goes back to its top.
    if (inline) inlineRef.current?.scrollIntoView?.({ block: 'start' });
    else if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [topNote, inline]);
  // A body that scrolls with nothing focusable inside (every field disabled while a save is pending) takes
  // keyboard focus itself, so it can still be scrolled from the keyboard (axe scrollable-region-focusable).
  const bodyReach = useScrollReach(bodyRef, isOpen);
  const footPrimary = useFootPrimary(bodyRef, isOpen && footer === undefined && primary === undefined && drawsSomething(primaryOnPhone), phone);
  const setAsk = useCallback((next: Ask | null) => {
    // A second ask over an open one keeps the field focused before the first (its buttons hold focus now).
    if (next && !askOpen.current) beforeAsk.current = document.activeElement;
    askOpen.current = next !== null;
    askNow.current = next;
    if (next) setAskPulse((n) => n + 1);
    setAskState(next);
  }, []);
  const router = useRouter({ warn: false });
  const hasRouter = Boolean(router);
  // Read after a discarded navigation step settles: a same-page Back keeps the page mounted, so a drawer held in the
  // page's own state would otherwise stay open over a URL that moved on.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const openRef = useRef(isOpen);
  openRef.current = isOpen;
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  // One entry per reporting footer (Drawer.shared.ts): one ending (or unmounting) never lifts another's busy.
  const { reportOutcome, reported } = useDrawerReports();
  const busy = busyProp || reported.busy;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const asksRef = useRef(false);
  // A footer holding a "may have gone through" change: nothing can be discarded (it may have
  // applied), so closing or leaving never asks; the footer's leave toast fires once, on the real close.
  const asks = dirty && !reported.pending;
  asksRef.current = asks;
  const wordsKept = useUnsavedLoss(isOpen && asks && !busy);
  // An inline card is no overlay: it stacks on nothing and closes no popover when it opens.
  // One over another form (Beside) is the one second drawer allowed; `leave` is set below, once requestClose is known.
  const leave = useRef<PanelLeave>(() => true);
  const { over, topFirst } = useOverDrawer(isOpen && !inline, leave);
  useOverlayStack(over ? 'over' : 'drawer', isOpen && !inline);
  const overDialog = useOpenedOverDialog(isOpen && !inline, false);
  // Inline, opening brings the card's top into view and puts focus in its first field still to fill (a reply's
  // message, a forward's To), else on the card itself; a side panel's dialog places its own focus.
  useEffect(() => {
    if (!inline || !isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      const card = inlineRef.current;
      if (!card) return;
      card.scrollIntoView?.({ block: 'start' });
      const fields = card.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-drawer-body] textarea, [data-drawer-body] input:not([type="hidden"], [type="checkbox"], [type="radio"])');
      const next = [...fields].find((f) => !f.readOnly && !f.disabled && !f.closest('[hidden], [inert]') && f.value === '');
      (next ?? card).focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [inline, isOpen]);
  useFocusReturn(isOpen, returnFocus, closeFocus);
  // A leave question withdrawn with no answer (the drawer closed, or nothing left to discard) tells the router's guard
  // so (reset): left untold, the step it holds never settles and the app stops following the browser's address.
  const withdrawAsk = useCallback(() => {
    const current = askNow.current;
    if (current?.kind === 'nav') current.reset();
    setAsk(null);
  }, [setAsk]);
  useCloseOnContextEnd(isOpen, () => {
    withdrawAsk();
    onOpenChange(false);
  });

  useEffect(() => {
    if (!isOpen || !asks) withdrawAsk();
  }, [isOpen, asks, withdrawAsk]);
  // A drawer the page unmounts (or hides in an Activity) with its question open withdraws it too (withdrawAsk is
  // stable: this cleanup runs only then). After Discard the ask is already cleared, so nothing is reset.
  useEffect(() => () => withdrawAsk(), [withdrawAsk]);

  // A navigation refused while a change runs: say why until it settles (never a Discard then).
  const [busyRefused, setBusyRefused] = useState(false);
  useEffect(() => {
    if (!busy || !isOpen) setBusyRefused(false);
  }, [busy, isOpen]);
  // Escape refused while a change runs (React Aria ignores it: isKeyboardDismissDisabled): say why until it settles, as
  // Dialog does. Any Escape inside this drawer counts, wherever focus sits; one inside a dialog stacked on top is that
  // dialog's.
  const [escRefused, setEscRefused] = useState(false);
  if (escRefused && (!busy || !isOpen)) setEscRefused(false);
  useEffect(() => {
    // Inline, Escape outside the card belongs to the page; the card's own Escape is refused while busy (requestClose).
    if (!isOpen || !busy || inline) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const shell = bodyRef.current?.closest('[role="dialog"]');
      const inDialog = e.target instanceof Element ? e.target.closest('[role="dialog"], [role="alertdialog"]') : null;
      if (inDialog && inDialog !== shell) return;
      setEscRefused(true);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [isOpen, busy, inline]);
  // How many clicks in a row the press being judged is (the browser's own count, so the person's double-click speed holds).
  // A drawer opened by the first click of a double click gets the second one beside it: that one never closes it.
  const clicksInRow = useRef(0);
  useEffect(() => {
    if (!isOpen || inline) return;
    const onDown = () => { clicksInRow.current = 0; };
    const onClick = (e: MouseEvent) => { clicksInRow.current = e.detail; };
    // On the window, capturing: before React Aria's own listener on the document asks shouldCloseOnInteractOutside.
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('click', onClick, true);
    };
  }, [isOpen, inline]);
  // A change that starts while a leave-ask is open withdraws it: Discard must not unmount a running change.
  useEffect(() => {
    if (busy && ask?.kind === 'nav') {
      ask.reset();
      setAsk(null);
      setBusyRefused(true);
    }
  }, [busy, ask, setAsk]);
  const onNavBlock = useCallback(
    (proceed: () => void, reset: () => void, back: boolean) => {
      if (topFirst(back, reset)) return;
      if (busyRef.current) {
        reset();
        setBusyRefused(true);
        return;
      }
      if (!asksRef.current) {
        proceed();
        return;
      }
      setAsk({ kind: 'nav', proceed, reset });
    },
    [setAsk, topFirst],
  );

  const requestClose = useCallback(() => {
    if (busy) return;
    // A leave question still open is withdrawn first (the router's guard stays blocked until it is told, and a later
    // Back or link would then be held with no question shown): the close question replaces it.
    if (ask?.kind === 'nav') ask.reset();
    if (asks) setAsk({ kind: 'close' });
    else onOpenChange(false);
  }, [busy, asks, ask, onOpenChange, setAsk]);
  leave.current = () => {
    if (busy) setBusyRefused(true);
    requestClose();
    return !busy && !asks;
  };

  const discard = () => {
    if (busyRef.current) return;
    const current = ask;
    setAsk(null);
    if (current?.kind !== 'nav') {
      onOpenChange(false);
      return;
    }
    // Once the step has resolved, a drawer still mounted and still open (held in component state, the page kept) is
    // closed; one the step closed itself (open follows the URL) or a page that left gets no call.
    const after = () => {
      if (mounted.current && openRef.current) onOpenChangeRef.current(false);
    };
    const stop = router?.subscribe('onResolved', () => {
      stop?.();
      after();
    });
    current.proceed();
    if (!stop) window.requestAnimationFrame(after);
  };
  const keep = () => {
    if (ask?.kind === 'nav') ask.reset();
    setAsk(null);
    const back = beforeAsk.current;
    window.requestAnimationFrame(() => {
      const box = inline ? inlineRef.current : bodyRef.current?.closest('[role="dialog"]');
      if (back instanceof HTMLElement && back.isConnected && box?.contains(back)) back.focus();
      else bodyRef.current?.querySelector<HTMLElement>('input, textarea, select, button, [tabindex="0"]')?.focus();
    });
  };

  // Focus never sits on nothing while the drawer is open: when the focused control
  // goes away or is disabled (a save pending, the body swapping to an outcome), or the drawer opens onto a
  // disabled field, focus moves to the scrolling body when it takes focus, else the drawer itself (it holds
  // Escape and names itself). Never to a field: a combobox opens its list on focus. A focused ask button,
  // popover or nested dialog is left alone.
  useEffect(() => {
    if (!isOpen) return;
    const root = inline ? inlineRef.current : bodyRef.current?.closest<HTMLElement>('[role="dialog"]');
    if (!root) return;
    let frame = 0;
    // Inline, the page around the card is the person's to click: focus is rescued only when it was in the card and the
    // control that held it went away or turned off, never when it simply left the card.
    let lastIn: Element | null = null;
    const track = (e: FocusEvent) => {
      lastIn = e.target instanceof Element ? e.target : null;
    };
    // A frame already asked for is kept, never asked for anew: React Aria's focus trap answers a removed control in the
    // same frame with the first control of the window (the close button), so this one has to stay ahead of it.
    const rescue = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const active = document.activeElement;
        if (!root.isConnected) return;
        const off = active !== null && root.contains(active) && active.matches(':disabled');
        const lost = inline
          ? off || (lastIn !== null && !lastIn.isConnected && (!active || active === document.body))
          : !active || active === document.body || !active.isConnected || off;
        if (!lost) return;
        const body = root.querySelector<HTMLElement>('[data-drawer-body][tabindex="0"]');
        (body ?? root).focus({ preventScroll: inline });
      });
    };
    if (!inline) rescue();
    const watch = new MutationObserver(rescue);
    watch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'tabindex'] });
    root.addEventListener('focusout', rescue);
    root.addEventListener('focusin', track);
    return () => {
      window.cancelAnimationFrame(frame);
      watch.disconnect();
      root.removeEventListener('focusout', rescue);
      root.removeEventListener('focusin', track);
    };
  }, [isOpen, inline]);

  const api = useMemo<DrawerApi>(() => ({ requestClose, dirty, busy, reportOutcome }), [requestClose, dirty, busy, reportOutcome]);
  const mirrored = footPrimary ? primaryOnPhone : undefined;
  const structured = primary !== undefined || secondary !== undefined || outcome !== undefined || reason !== undefined || mirrored !== undefined;
  const showCancel = cancel === undefined ? structured : cancel !== false;
  const cancelLabel = typeof cancel === 'string' ? cancel : undefined;
  const hasFooter = footer !== undefined || structured || showCancel || !!safe;
  // The structured footer keeps its reason line readable: when the line would get less than its least room beside the
  // buttons (a long primary label in a 480 px panel), the footer lays out as a narrow drawer's (data-narrow below).
  const footRef = useRef<HTMLElement>(null);
  const fieldFoot = useFieldAboveFoot(footRef);
  // Measured only while nothing else lays the footer out narrow (the drawn width, or the mirrored primary): there the
  // buttons are already stretched, so a measure would read the stretched widths as the need and never let go.
  // `hasFooter` in it: a footer that first appears after opening (a primary passed once data loads) turns it on, so it
  // is measured and watched from then on.
  const footStack = useFootStack(footRef, !inline && hasFooter && isOpen && !phone && footer === undefined && !ask && (middle || resize.shown >= NARROW_BELOW) && !footPrimary);
  // Inline, the sticky footer meets the visible bottom of the box that scrolls the card (a sticky box stops short of its
  // scroll box's end padding, which would leave the form showing under it): `--inline-foot-under` is that padding. A
  // button brought into view keeps clear of the footer: `--inline-foot-h` is the footer's own height.
  useLayoutEffect(() => {
    const card = inlineRef.current;
    if (!inline || !isOpen || !card) return;
    const scroller = scrollBox(card);
    const measure = () => {
      card.style.setProperty('--inline-foot-under', `${scroller ? Number.parseFloat(getComputedStyle(scroller).paddingBlockEnd) || 0 : 0}px`);
      card.style.setProperty('--inline-foot-h', `${footRef.current?.offsetHeight ?? 0}px`);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    if (scroller) watch.observe(scroller);
    if (footRef.current) watch.observe(footRef.current);
    return () => watch.disconnect();
  }, [inline, isOpen, ask, hasFooter]);

  // The parts both placements share: the leave guard, the head, the body, the refusal line and the footer (or the ask).
  const guard = hasRouter && isOpen && (dirty || busy || over) && <NavGuard onBlock={onNavBlock} quiet={!dirty && !busy} {...(guardParams ? { params: guardParams } : {})} />;
  const close = (
    <IconButton
      icon="x"
      label={t('close')}
      shortcut="Esc"
      className={s.close}
      isDisabled={busy}
      disabledReason={busy ? t('busyHint') : undefined}
      onPress={requestClose}
    />
  );
  const rest = (
    <>
      <div ref={bodyRef} className={s.body} data-drawer-body="" data-parts="" data-foot-primary={footPrimary ? '' : undefined} {...(bodyReach ? { tabIndex: 0 } : {})}>
        <WordsKept.Provider value={wordsKept}>{children}</WordsKept.Provider>
      </div>
      {(busyRefused || escRefused) && (
        <p className={s.waits} role="status">
          {busyRefused ? t('busyLeave') : t('busyHint')}
        </p>
      )}
      {ask && !busy ? (
        <AskFooter
          key={askPulse}
          text={discardText ?? t('discardAsk')}
          keepLabel={t('keepEditing')}
          discardLabel={discardLabel ?? t('discard')}
          onKeep={keep}
          onDiscard={discard}
        />
      ) : (
        hasFooter && (
          <footer ref={fieldFoot} className={cx(s.foot, sheet.foot, footRow.row)}>
            {footer != null && (drawsSomething(outcome) ? <div className={s.outcome}>{outcome}</div> : <SafetyNote sign={safeSign}>{safe}</SafetyNote>)}
            {footer ?? (
              <>
                <div className={s.outcome}>
                  {/* One line at a time: what the primary still waits for, then what is safe about it. */}
                  {!drawsSomething(outcome) && (reasonAtField || !drawsSomething(reason)) && <SafetyNote sign={safeSign}>{safe}</SafetyNote>}
                  {drawsSomething(outcome) ? outcome :
                    (!reasonAtField && reason !== undefined && reason !== null && (
                      <p className={s.reason} data-drawer-reason="">
                        {/* Every line at the foot's start has a sign before it (the owner's window form). */}
                        <PanelHint icon={reasonIcon ?? 'info'}>{reason}</PanelHint>
                      </p>
                    ))}
                </div>
                {secondary}
                {showCancel && <DrawerCancel {...(cancelLabel ? { label: cancelLabel } : {})} />}
                {primary ?? mirrored}
              </>
            )}
          </footer>
        )
      )}
    </>
  );

  if (inline) {
    if (!isOpen) return null;
    // A region named by its title, in the page's flow (Drawer.module.css .inline): no scrim, no trap, no resize.
    return (
      // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape anywhere in the card's fields closes the card, as the side panel's dialog does
      <section
        ref={inlineRef}
        tabIndex={-1}
        className={cx(s.inline, className)}
        data-hub-overlay={overlayId} {...landscape.root}
        data-drawer-inline=""
        aria-labelledby={titleId}
        aria-describedby={why || subtitle ? subtitleId : undefined}
        aria-busy={busy || undefined}
        onKeyDown={(e) => {
          // Escape in the card closes the card (asking first when it holds changes), never the page around it; a
          // picker or dialog that handled it first has marked it.
          if (e.key !== 'Escape' || e.defaultPrevented || e.nativeEvent.isComposing) return;
          e.preventDefault();
          e.stopPropagation();
          requestClose();
        }}
      >
        <DrawerContext.Provider value={api}>
          <InWindow.Provider value={true}><CardScopeReset>
            {guard}
            <header className={s.head} data-window-head="" data-window-pictured={!landscape.low && !lowHead ? '' : undefined}>
              {!landscape.low && !lowHead && <Scene name={landscape.name} title={title} line={[why, subtitle]} figure={figure} />}
              <Heading level={inlineLevel} id={titleId} className={s.title}><WindowTitle sign={titleMark || noSign ? undefined : sign ?? landscape.sign} title={title} mark={titleMark} /></Heading>
              {(why || subtitle) && <div id={subtitleId} className={s.subtitle}><WindowDescription why={why}>{subtitle}</WindowDescription></div>}
              <div className={s.trail}>
                {actions}
                {close}
              </div>
            </header>
            <PanelTabs>{tabs}</PanelTabs>
            {rest}
          </CardScopeReset></InWindow.Provider>
        </DrawerContext.Provider>
      </section>
    );
  }

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => (open ? onOpenChange(true) : requestClose())}
      isDismissable={!busy}
      shouldCloseOnInteractOutside={() => clicksInRow.current < 2}
      isKeyboardDismissDisabled={busy}
      className={s.scrim}
      data-over-dialog={overDialog ? '' : undefined}
    >
      <Modal
        data-window-frame={middle ? 'dialog' : 'drawer'}
        data-sheet-whole={windowRoomy(resizeKey) ? '' : undefined}
        ref={viewport}
        className={cx(s.drawer, sheet.frame, sheet.tall, middle ? cx(s.middle, s[width], windowRoomy(resizeKey) && s.roomy, windowLow(resizeKey) && s.low) : cx(s[size], !phone && resize.stored !== null && s.sized, !phone && height === 'fit' && s.fit), className)}
        data-narrow={!phone && ((!middle && resize.shown < NARROW_BELOW) || footPrimary || footStack) ? '' : undefined}
        {...(!phone && !middle && resize.stored !== null ? { style: { '--drawer-w': `${resize.stored}px` } as CSSProperties } : {})}
      >
        <OverlayClosedNotice />
        <Dialog className={s.dialog} data-acts="" data-hub-overlay={overlayId} {...landscape.root} aria-label={title} aria-describedby={why || subtitle ? subtitleId : undefined} aria-busy={busy || undefined}>
          <DrawerContext.Provider value={api}>
            <InWindow.Provider value={true}><DialogEnter.Provider value={null}><CardScopeReset>
              {/* Inside the dialog, so it is part of the named dialog; absolutely placed on the drawer's inline-start edge. */}
              {!phone && !middle && <DrawerResizer resize={resize} label={t('resize')} valueText={t('resizeValue', { width: resize.shown })} />}
              {guard}
              <div className={s.surface}>
                {/* One grid with fixed slots (Drawer.module.css .head): [leading | title, subtitle | actions, ×]. At most one
                    leading control, never two back-looking arrows: a sub-flow's way back when there is one (the × then
                    closes, a phone too), else on a phone the arrow that closes. One close control in the DOM, never two of
                    one name left to a stylesheet. While busy it stays reachable, with why it waits as its reason
                    (soft-disabled), never a name swap. */}
                <header data-window-head="" data-window-pictured={!landscape.low && !lowHead ? '' : undefined} className={cx(s.head, sheet.head)} data-lead={onBack || phone ? '' : undefined}>
                  {!landscape.low && !lowHead && <Scene name={landscape.name} title={title} line={[why, subtitle]} figure={figure} />}
                  {onBack ? (
                    <IconButton icon="arrow-left" label={backLabel ?? t('back', { title })} className={s.lead} isDisabled={busy || !!backLocked} disabledReason={busy || backLocked ? t('busyHint') : undefined} onPress={onBack} />
                  ) : (
                    phone && <IconButton icon="arrow-left" label={t('close')} className={s.lead} isDisabled={busy} disabledReason={busy ? t('busyHint') : undefined} onPress={requestClose} />
                  )}
                  <Heading slot="title" className={s.title}>
                    <WindowTitle sign={titleMark || noSign ? undefined : sign ?? landscape.sign} title={title} mark={titleMark} />
                  </Heading>
                  {(why || subtitle) && <div id={subtitleId} className={s.subtitle}><WindowDescription why={why}>{subtitle}</WindowDescription></div>}
                  {(actions || !phone || onBack) && (
                    <div ref={actions ? trailRoom : undefined} className={s.trail} data-window-trail="">
                      {actions}
                      {(!phone || onBack) && close}
                    </div>
                  )}
                </header>
                <PanelTabs>{tabs}</PanelTabs>
                <Held open={isOpen}>{rest}</Held>
              </div>
            </CardScopeReset></DialogEnter.Provider></InWindow.Provider>
          </DrawerContext.Provider>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** Wider controls than this (words, not signs) leave no room for a picture beside them. */
const TRAIL_SIGNS = 150;

/** The head's picture ends before the controls at its end, however many a page puts there (windowSky.css --window-trail). */
function trailRoom(trail: HTMLDivElement | null): (() => void) | undefined {
  const head = trail?.parentElement;
  if (!trail || !head) return undefined;
  const put = () => {
    const wide = trail.offsetWidth;
    if (!wide) return;
    head.style.setProperty('--window-trail', `${wide}px`);
    head.toggleAttribute('data-trail-words', wide > TRAIL_SIGNS);
  };
  put();
  const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(put);
  watch?.observe(trail);
  return () => {
    watch?.disconnect();
    head.style.removeProperty('--window-trail');
    head.removeAttribute('data-trail-words');
  };
}

/**
 * What the drawer shows, kept as it was at the close until it has slid away. Its page lets go of the computer, the
 * model or the form at the same moment, and without this the drawer would show a state from before on its way out
 * ("Sign in to Claude" after Create). It is gone with the drawer: nothing is kept longer than it is on screen.
 */
function Held({ open, children }: { open: boolean; children: ReactNode }) {
  const last = useRef(children);
  if (open) last.current = children;
  return <>{last.current}</>;
}

/**
 * The leave ask. Whenever it is asked for it comes into view, Keep editing takes focus (so Enter never discards by
 * accident) and the bar flashes once: the ask sits at the foot of a drawer whose close button is at the top, so it
 * must not be missed. While a phone's keyboard is open the drawer is sized to the visible viewport, so the ask is
 * not behind the keys.
 */
function AskFooter({
  text,
  keepLabel,
  discardLabel,
  onKeep,
  onDiscard,
}: {
  text: string;
  keepLabel: string;
  discardLabel: string;
  onKeep: () => void;
  onDiscard: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    bar.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    bar.querySelector('button')?.focus();
  }, []);
  return (
    <footer ref={ref} className={cx(s.foot, sheet.foot, s.ask)} role="alert" data-attention="">
      <span className={s.askText}>{text}</span>
      <span className={cx(s.askButtons, footRow.row)}>
        <Button variant="secondary" onPress={onKeep}>
          {keepLabel}
        </Button>
        <Button tone="danger" onPress={onDiscard}>
          {discardLabel}
        </Button>
      </span>
    </footer>
  );
}

// ── Resizing ────────────────────────────────────────────────────────────────────

const MIN_WIDTH = 360;
/** The widest a drawer is stored or drawn (a huge window never writes a width reading refuses). */
const MAX_WIDTH = 8000;
/** Under this body width (content box) a guided setup's primary moves to the sticky footer. */
const FOOT_PRIMARY_BELOW = 600;

function padInline(el: HTMLElement): number {
  const cs = getComputedStyle(el);
  return (parseFloat(cs.paddingInlineStart) || 0) + (parseFloat(cs.paddingInlineEnd) || 0);
}

/** Whether the footer mirrors the open step's primary: the body's content is under 600 px (on a phone, or a drawer
 *  drawn or resized narrow). Before a width is known (no layout yet), the phone viewport decides. */
function useFootPrimary(bodyRef: RefObject<HTMLDivElement | null>, wanted: boolean, phone: boolean): boolean {
  const [narrow, setNarrow] = useState(phone);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!wanted || !body) return;
    const judge = () => {
      const w = body.clientWidth - padInline(body);
      setNarrow(w > 0 ? w < FOOT_PRIMARY_BELOW : phone);
    };
    judge();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(judge);
    ro.observe(body);
    return () => ro.disconnect();
  }, [bodyRef, wanted, phone]);
  return wanted && narrow;
}

/** What the structured footer measures: its own width, and each item after the reason slot. */
function footRoom(foot: HTMLElement): FootRoom {
  const cs = getComputedStyle(foot);
  const kids = Array.from(foot.children) as HTMLElement[];
  const slot = kids.find((k) => k.classList.contains(s.outcome ?? ''));
  const items = kids.filter((k) => k !== slot).map((k) => Math.max(k.getBoundingClientRect().width, k.scrollWidth));
  return {
    width: foot.clientWidth,
    pad: padInline(foot),
    gap: parseFloat(cs.columnGap) || 0,
    items,
    hasLine: Boolean(slot && slot.childNodes.length > 0),
  };
}

/**
 * Whether the structured footer stacks its reason line above the buttons. Judged on the one-row layout, before paint:
 * a stacked footer's buttons grow, so the need found before stacking is kept, and the footer returns to one row once
 * it is that wide again. When the footer's content changes (another reason, another label) it is judged afresh.
 */
function useFootStack(footRef: RefObject<HTMLElement | null>, enabled: boolean): boolean {
  const [stack, setStack] = useState(false);
  const [judge, setJudge] = useState(0);
  const need = useRef(0);
  useLayoutEffect(() => {
    // Off (closed, narrow for another reason, a custom footer): forget the last judgement, so a reopen or a widening
    // starts from the one-row layout and is measured afresh.
    if (!enabled) {
      need.current = 0;
      setStack(false);
      return;
    }
    const foot = footRef.current;
    if (!foot || stack) return;
    const room = footRoom(foot);
    need.current = footNeed(room);
    if (footStacks(room)) setStack(true);
  }, [footRef, enabled, stack, judge]);
  useEffect(() => {
    const foot = footRef.current;
    if (!enabled || !foot) return;
    const again = () => {
      setStack(false);
      setJudge((n) => n + 1);
    };
    const words = typeof MutationObserver === 'undefined' ? null : new MutationObserver(again);
    words?.observe(foot, { childList: true, subtree: true, characterData: true });
    // Rebase both dimensions after stacking so that its own height change cannot trigger another layout.
    let width = foot.clientWidth;
    let height = foot.clientHeight;
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      const next = foot.clientWidth;
      const tall = foot.clientHeight;
      if (width === next && height === tall) return;
      const reflow = width === next;
      width = next;
      height = tall;
      if (width > 0 && (reflow || width + 0.5 >= need.current)) again();
      else setJudge((n) => n + 1);
    });
    ro?.observe(foot);
    return () => {
      words?.disconnect();
      ro?.disconnect();
    };
  }, [footRef, enabled, stack]);
  return enabled && stack;
}

/** Below this drawn width the footer lays out as on a phone (the discard ask and the buttons would not fit one row). */
const NARROW_BELOW = 480;
const KEY_STEP = 16;
const KEY_STEP_BIG = 64;
const SIZE_WIDTH: Record<DrawerSize, number> = { sm: 480, md: 640, lg: 880 };
/** The registered purge prefix of pane widths (core/registry.ts): a drawer's width leaves with the account like the list panes'. */
const STORE_PREFIX = 'hub.v3.pane.drawer.';

/** A token's px value (`--sidebar-w-collapsed`), or the fallback where the stylesheet is not loaded. */
function tokenPx(name: string, fallback: number): number {
  try {
    const v = Number.parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue(name));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  } catch {
    return fallback;
  }
}

/** A stored width: a whole number of px between the narrowest and the widest, else not stored (fails closed). */
function readStored(storeKey: string): number | null {
  try {
    const raw = window.localStorage.getItem(storeKey);
    if (raw === null || !/^\d{1,4}$/.test(raw)) return null;
    const v = Number(raw);
    return v >= MIN_WIDTH && v <= MAX_WIDTH ? v : null;
  } catch {
    return null;
  }
}

function writeStored(storeKey: string, w: number | null): void {
  try {
    if (w === null) window.localStorage.removeItem(storeKey);
    else window.localStorage.setItem(storeKey, String(Math.round(w)));
  } catch {
    /* storage refused: the width lasts for this page only */
  }
}

interface DrawerWidth {
  /** The person's width in px, or null for the size's own. The CSS keeps a wide one inside the viewport. */
  stored: number | null;
  /** The width the separator reports: the stored (or the size's) width inside [min, max]. */
  shown: number;
  min: number;
  max: number;
  /** A width while dragging (not kept yet) or after a key (kept at once). */
  set: (w: number, keep: boolean) => void;
  keep: () => void;
  reset: () => void;
}

function useDrawerWidth(isOpen: boolean, size: DrawerSize, resizeKey: string): DrawerWidth {
  // The panel's name is read when the drawer opens (the page it opens on), not on every render.
  const storeKey = useMemo(() => (isOpen ? `${STORE_PREFIX}${resizeKey}.${size}.width` : null), [isOpen, resizeKey, size]);
  const [stored, setStored] = useState<number | null>(null);
  const [viewport, setViewport] = useState(() => (typeof window === 'undefined' ? 1280 : hubFrame().width));
  const latest = useRef<number | null>(null);
  useEffect(() => {
    const v = storeKey === null ? null : readStored(storeKey);
    latest.current = v;
    setStored(v);
  }, [storeKey]);
  useEffect(() => {
    if (!isOpen) return;
    const on = () => setViewport(hubFrame().width);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [isOpen]);
  // Only an open drawer asks for the size as it stands: asking makes the browser work out the styles of the whole page first,
  // in the middle of a draw, and a page holds a dozen closed drawers.
  const max = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, viewport - (isOpen ? tokenPx('--sidebar-w-collapsed', 56) : 56)));
  const clamp = (w: number) => Math.min(max, Math.max(MIN_WIDTH, w));
  const shown = Math.round(clamp(stored ?? SIZE_WIDTH[size]));
  const set = useCallback(
    (w: number, kept: boolean) => {
      latest.current = w;
      setStored(w);
      if (kept && storeKey !== null) writeStored(storeKey, w);
    },
    [storeKey],
  );
  const keep = useCallback(() => {
    if (storeKey !== null && latest.current !== null) writeStored(storeKey, latest.current);
  }, [storeKey]);
  const reset = useCallback(() => {
    latest.current = null;
    setStored(null);
    if (storeKey !== null) writeStored(storeKey, null);
  }, [storeKey]);
  return { stored, shown, min: MIN_WIDTH, max, set, keep, reset };
}

/**
 * The drawer's resize separator (WAI-ARIA window splitter) on its inline-start edge. Its value is the drawer's width in
 * px. ArrowLeft moves the edge left (wider in a left-to-right page; the other way in a right-to-left one), 16 px a step
 * (Shift 64), Home the narrowest, End the widest, Enter or a double click the size's own width. A drag follows the
 * pointer and keeps its width when it ends. Pointer capture keeps a drag over an iframe in the body.
 */
function DrawerResizer({ resize, label, valueText }: { resize: DrawerWidth; label: string; valueText: string }) {
  const drag = useRef<{ id: number; x: number; w: number } | null>(null);
  const rtl = () => (document.documentElement.dir === 'rtl' ? -1 : 1);
  const clamp = (w: number) => Math.min(resize.max, Math.max(resize.min, Math.round(w)));
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? KEY_STEP_BIG : KEY_STEP;
    if (e.key === 'ArrowLeft') resize.set(clamp(resize.shown + step * rtl()), true);
    else if (e.key === 'ArrowRight') resize.set(clamp(resize.shown - step * rtl()), true);
    else if (e.key === 'Home') resize.set(resize.min, true);
    else if (e.key === 'End') resize.set(resize.max, true);
    else if (e.key === 'Enter') resize.reset();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || drag.current) return;
    const drawn = e.currentTarget.parentElement?.getBoundingClientRect().width ?? 0;
    drag.current = { id: e.pointerId, x: e.clientX, w: drawn > 0 ? drawn : resize.shown };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    // The default of a pointer press is cancelled (no text selection while dragging), which also skips its focus: take it here, so the keys work after a drag.
    e.currentTarget.focus();
    e.preventDefault();
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    resize.set(clamp(d.w + (d.x - e.clientX) * rtl()), false);
  };
  const stop = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    resize.keep();
  };
  return (
    // A focusable separator is the window-splitter widget; the lint rules see a static role.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- see above
    <div
      role="separator"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- see above
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={resize.min}
      aria-valuemax={resize.max}
      aria-valuenow={resize.shown}
      aria-valuetext={valueText}
      className={s.resizer}
      onKeyDown={onKeyDown}
      onDoubleClick={resize.reset}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    />
  );
}
