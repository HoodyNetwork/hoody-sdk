// Dialog, ConfirmDialog, DangerConfirm: the centred modal for a confirm, a typed confirm, or one short decision with at
// most 3 fields (rename, a 2FA code). Use Drawer instead to create or edit an object, Popover for help or a picker.
// Sizes `sm`, `lg`, and `xl` for code or a table only; on phones it rises from the bottom.
//   - Focus on open: the first field when there is one, else Cancel, so a destructive action is never the default; a
//     confirm or a danger dialog opens only on a text field, never on a tick box or a choice.
//   - Enter in a one-line text field presses the primary, except in a danger dialog, which only its own button confirms.
//   - Unknown outcome: a `pending` outcome locks the primary and offers Check again; closing the dialog then moves it to
//     the sticky toast (the shell stays silent while the dialog shows it), and a dialog whose Check again is reading
//     cannot be dismissed.
//   - A disabled primary that says why (`primaryDisabledReason`, ConfirmDialog `confirmDisabledReason`) is the kit
//     Button's soft-disabled state: it stays focusable, never presses, and its visible reason is its description.
//   - The close x in the header makes the same close request as Cancel, so it closes, refuses or keeps a pending
//     outcome exactly as Cancel would; a forced single action (`hideCancel`) has neither.
//   - The header and the footer stay put and only the body between them scrolls, with a hairline under the header while
//     it is scrolled. All dialog text can be selected with the mouse.
// Read by the focus logic below and by tests: `data-dialog-cancel`, `data-dialog-primary`, `data-dialog-close`,
// `data-dialog-body`, `data-dialog-outcome`, and the native `disabled` attribute of the footer buttons (a primary
// disabled with a reason has `aria-disabled` instead).
import './windowStyle.css';
import { InWindow, useWindowScene } from './useWindowScene';
import { Scene, SafetyNote, WindowTitle, WindowDescription, type WindowHeadingProps } from './WindowHeading';
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Dialog as AriaDialog, Heading, Input, Label, Modal, ModalOverlay, TextField as AriaTextField } from 'react-aria-components';
import { Button, IconButton, cx, type ButtonLook, type ButtonProps, type ChipVariant } from '../controls/Button';
import { Icon, type IconName } from '../icons';
import { PixelSign, type PixelSignName } from '../PixelSign';
import type { OutcomeLike } from '../outcome';
import { type CheckFn, Outcome, useCheck, usePendingToast } from '../forms/Outcome';
import { CardScopeReset } from '../layouts/CardEdge';
import { FaqLink, type FaqItem } from '../layouts/Faq';
import { LostAnswerCheck } from '../states/LostAnswerFoot';
import { useStrings } from '../strings';
import { useDirtyAsk } from './Dialog.shared';
import { DialogEnter } from './dialogEnter';
import { useFieldAboveFoot } from '../layouts/fieldAboveFoot';
import { NavGuard } from './Drawer.shared';
import { OverlayClosedNotice, useCloseOnContextEnd, useFocusReturn, useOverlayStack, useScrollReach } from './shared';
import strings from './strings.en.json';
import { PanelTabs } from '../layouts/PanelFrame';
import s from './Dialog.module.css';
import { usePanelViewport } from './usePanelViewport';
import footRow from './footRow.module.css';
import sheet from './PhoneSheet.module.css';

/** A FAQ answer the dialog points at: the kit renders `<FaqLink item={item}>{label}</FaqLink>` after the body. Pressing it inside the
 *  dialog opens the answer in a peek (the dialog stays open); the explanation itself lives in the page's FAQ, not in `body`. */
export interface DialogFaq {
  item: FaqItem;
  label: string;
}

/** A pending outcome's recovery actions: nodes, or a function given the id of the outcome's detail sentence. */
export type OutcomeActions = ReactNode | ((ids: { detailId: string | undefined }) => ReactNode);

export interface DialogProps extends WindowHeadingProps {
  /** Whether the surface is open. */
  isOpen: boolean;
  /** Receive a request to open or close. */
  onOpenChange: (open: boolean) => void;
  /** Title shown above the content. */
  title: string;
  /** A small mark shown before the visible title (the computer's colour mark). Decoration beside the name: the dialog's
   * accessible name stays the plain `title` string, so the mark must be aria-hidden and carry no text of its own. */
  titleMark?: ReactNode;
  /** A low head without the picture: a window that is about its rows. */
  lowHead?: boolean;
  /** Context and controls outside the dialog's accessible name. */
  meta?: ReactNode;
  /** Controls associated with this content. */
  actions?: ReactNode;
  /** A controlled Tabs strip above the scrolling body. */
  tabs?: ReactNode;
  /** Additional content before the standard Cancel and primary actions. */
  footer?: ReactNode;
  /** The consequence, one or two sentences (put the object name in mono). */
  body?: ReactNode;
  /** Extra class for the scrolling content. */
  bodyClassName?: string;
  /** Extra class for the footer controls. */
  actionsClassName?: string;
  /** Up to 3 fields, or extra content under the body. */
  children?: ReactNode;
  /** `sm` 480 (confirm), `lg` 560 (typed confirm, a decision with fields), `xl` 800 (holds code or a table, and only then:
   * app/conformance.dialogsize.test.ts). */
  size?: 'sm' | 'lg' | 'xl';
  /** `danger` adds the warning mark and styles the primary as destructive. */
  tone?: 'default' | 'danger';
  /** The primary action's label ("Rename", "Restart it"). No label → no primary button. */
  primaryLabel?: string;
  /** Icon of the main action. */
  primaryIcon?: IconName;
  /** Centre a short decision in the available viewport. */
  centered?: boolean;
  /** Run the main action. */
  onPrimary?: () => void;
  /** The whole `button` of useQuotePress, for a main action that agrees to a price: it follows the press from its first
   *  down, also off the button and back. `onPrimary` stays for Enter in a field and for the terminal. */
  primaryPress?: Pick<ButtonProps, 'ref' | 'onPressStart' | 'onPress'>;
  /** Prevent the main action until it is available. */
  primaryDisabled?: boolean;
  /** Why the primary cannot act yet ("Name the branch first."). Only read with `primaryDisabled`: the primary is then
   *  soft-disabled as a kit Button with `disabledReason` is (focusable, aria-disabled, no press, the reason its
   *  visible description). While sending or with a `pending` outcome the primary is locked as before, with no reason. */
  primaryDisabledReason?: string;
  /** Inherits the window tone. A destructive primary uses the solid danger plate. */
  primaryTone?: 'default' | 'danger';
  /** Override the primary's variant: `secondary` for a primary that is a Cancel (Files upload while running). For a
   *  destructive primary use `primaryTone="danger"`, never a variant. */
  primaryVariant?: ChipVariant;
  /** `false` when the primary action is a Cancel (Files upload while running): no end glyph, as on every Cancel. */
  primaryChip?: boolean;
  /** Wording of the cancel action. */
  cancelLabel?: string;
  /** One forced action ("Sign in again"): no Cancel. Pair with `isDismissable={false}`. */
  hideCancel?: boolean;
  /** `false`: Esc and the scrim do nothing; only the buttons close it. */
  isDismissable?: boolean;
  /** The dialog holds text the person typed: every close (Cancel, the x, Esc, the scrim), browser Back and leaving the
   *  page ask first, in the footer, with the side panel's question (Drawer `dirty`). While it is sending there is no
   *  question: Back and leaving are refused with the reason, as the panel does. A pending outcome never asks. Pass it only while something typed would be lost. */
  dirty?: boolean;
  /** As Drawer's: search values whose change on the same page takes the dialog away, so it counts as leaving too. */
  guardParams?: readonly string[];
  /** The action is in flight: buttons and dismissal wait. */
  busy?: boolean;
  /** The last outcome (core). `done` closes the dialog; `pending` locks the primary. */
  outcome?: OutcomeLike;
  /** Set false only if the page keeps this pending result and its recovery actions visible after close. */
  toastOnLeave?: boolean;
  /** Rich text in place of the outcome's `message` (a sentence with marks or links). Pass it only with the outcome
   *  kind it was written for: like `message`, it is shown on that outcome's line. */
  outcomeDetail?: ReactNode;
  /** With a `pending` outcome only: the page's recovery actions on the dialog's own outcome, after Check again (a warned
   *  Stop tracking). Its warning sentence goes in `outcomeDetail`; the function form gets that sentence's id, for the
   *  action's aria-describedby. */
  outcomeActions?: OutcomeActions;
  /** With `outcomeActions`: a polite live line after them (what an action did: "Nothing was dismissed"), present and
   *  empty while null so its words are announced when they arrive. */
  outcomeNote?: ReactNode;
  /** Announce the outcome line at once (role alert) whatever its kind, for a reason the person must hear in the dialog
   *  (a `not_sent` one). It only raises: a pending or failed line is an alert already. */
  outcomeAlert?: boolean;
  /** The content itself says that the answer did not arrive (kit/states LostAnswer, first in `children`, with Stop tracking in
   *  its menu): a `pending` outcome is then not said a second time, and Check again takes the primary's place in the foot. */
  pendingAbove?: boolean;
  /** With a `pending` outcome: read the current state back (never resends). A check that returns a promise
   *  is tracked here (the dialog cannot be closed while it reads) unless the page passes `checking`. */
  onCheck?: CheckFn;
  /** A check for the latest result is in progress. */
  checking?: boolean;
  /** Where focus goes on open. Default: the first field, else Cancel, else the primary. A confirm (alertdialog) or a danger
   *  dialog never opens on its primary, whatever this asks: `cancel` opens on Cancel, anything else on a text field (never a
   *  tick box, a radio or a select), else Cancel; with no such target, on the dialog itself. */
  initialFocus?: 'field' | 'cancel' | 'primary';
  /** Who takes Enter in a one-line text field: `primary` (default) presses the primary; `field` leaves it to the field,
   *  for a dialog whose field acts on Enter itself (the FileChooser's path box opens or selects what was typed). On the
   *  web a field with its own Enter handler sees it first anyway; the terminal dialog reads keys before its fields, so
   *  there this is what lets the field have it. */
  fieldEnter?: 'primary' | 'field';
  /** Focus target on close when the invoker is gone. Default: the page title. */
  returnFocus?: () => HTMLElement | null | undefined;
  /** Focus target on close that wins over the invoker, as Drawer's: a programmatic target (tabindex="-1"), focused without
   *  a scroll. null: the usual return. */
  closeFocus?: () => HTMLElement | null | undefined;
  /** `alertdialog` for confirms (ConfirmDialog sets it). */
  role?: 'dialog' | 'alertdialog';
  /** Extra class for the component root. */
  className?: string;
  /** Where the overlay is portalled (default: document.body). The passcode lock screen passes its own host, so its
   *  confirm stays visible and operable while every other body child is hidden and inert. */
  portalContainer?: Element;
  /** The overlay's name, written as `data-hub-overlay` on the open dialog element, so it is present only while the
   *  dialog is open (the layout guard reads it; no two overlays of a page share one). */
  overlayId?: string;
  /** A short link to the page FAQ's answer, after the body (and the consequences of a confirm). */
  faq?: DialogFaq;
  /** More ids of text that describes the dialog, read after the body (ConfirmDialog passes its consequences list). */
  describedBy?: string;
}

/** What a press can land on in a dialog that is a control, not text (a press anywhere else, a label's text included,
 *  is on text and may start a selection). */
const DIALOG_CONTROL =
  'button, a[href], input, textarea, select, [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"]), [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="radio"], [role="slider"], [role="menuitem"], [role="option"], [role="tab"], [role="textbox"], [role="combobox"]';

/** Input types a person does not type text into: a tick box, a radio or a button is never the field Enter confirms from,
 *  and never the field a confirm opens on. */
const NOT_TEXT = ['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'hidden', 'image', 'range', 'color'];
const TEXT_INPUT = `input${NOT_TEXT.map((type) => `:not([type="${type}"])`).join('')}`;
const isTextInput = (el: EventTarget): el is HTMLInputElement => el instanceof HTMLInputElement && !NOT_TEXT.includes(el.type);
/** The field focus opens on (and the rescue's): any field in an ordinary dialog, a text field in a confirm or a danger dialog.
 *  Never a control inside an aria-hidden box in the dialog, out of the Tab order (tabindex="-1") or an <input
 *  type="hidden"> (other ways of hiding, such as CSS, are not checked): a React Aria Select given a `name` or an
 *  `autoComplete` keeps a <select tabindex="-1"> in an aria-hidden box for forms and autofill (hidden inputs past 300
 *  options; an unnamed one, every kit Select, keeps none: patches/react-aria@3.53.1.patch), and focus there would be
 *  unseen while arrow keys change the choice. That Select's field is its own button
 *  (aria-haspopup="listbox"), which comes first in its markup. A kit choice field is its button too (data-pick-field). */
const fieldIn = (root: HTMLElement, textOnly: boolean) =>
  [...root.querySelectorAll<HTMLElement>(textOnly ? `[data-dialog-body] :is(${TEXT_INPUT}, textarea):not([disabled])` : '[data-dialog-body] :is(input, textarea, select, button[aria-haspopup="listbox"], button[data-pick-field]):not([disabled])')].find(
    // Hidden inside the dialog only: a menu or a listbox opened over the dialog hides the whole dialog meanwhile.
    (el) => el.tabIndex !== -1 && !root.contains(el.closest('[aria-hidden="true"], [hidden], [inert]')) && !(el instanceof HTMLInputElement && el.type === 'hidden'),
  ) ?? null;

/** Open a labelled modal with focus restoration. */
export function Dialog({
  isOpen,
  onOpenChange,
  title,
  sign,
  why,
  safe,
  safeSign,
  scene,
  figure,
  titleMark,
  lowHead,
  meta,
  actions,
  tabs,
  footer,
  body,
  bodyClassName,
  actionsClassName,
  children,
  size = 'sm',
  tone = 'default',
  primaryLabel,
  primaryIcon,
  centered,
  onPrimary,
  primaryPress,
  primaryDisabled,
  primaryDisabledReason,
  primaryTone,
  primaryVariant,
  primaryChip,
  cancelLabel,
  hideCancel,
  isDismissable = true,
  dirty = false,
  guardParams,
  busy = false,
  outcome,
  toastOnLeave = true,
  outcomeDetail,
  outcomeActions,
  outcomeNote,
  outcomeAlert,
  pendingAbove = false,
  onCheck,
  checking,
  initialFocus,
  fieldEnter = 'primary',
  returnFocus,
  closeFocus,
  role = 'dialog',
  className,
  portalContainer,
  overlayId,
  faq,
  describedBy,
}: DialogProps) {
  const t = useStrings(strings);
  const viewport = usePanelViewport(isOpen);
  const fieldFoot = useFieldAboveFoot();
  const panel = useRef<HTMLDivElement>(null);
  const bodyId = useId();
  const detailId = useId();
  const reasonId = useId();
  const metaId = useId();
  // The body's scroll box: the header and the footer stay outside it, so scrolling never takes the title, the close x or
  // the buttons out of view. A body that scrolls with nothing focusable inside takes focus, as a Drawer's does.
  const scroller = useRef<HTMLDivElement>(null);
  const scrollReach = useScrollReach(scroller, isOpen);
  const [scrolled, setScrolled] = useState(false);
  // More of the body is below the fold (a ledger's total, a field): the footer's top line darkens as a scroll cue, the
  // header's hairline's twin. Measured after every render (content that arrives later, a quote) and on a resize.
  const [moreBelow, setMoreBelow] = useState(false);
  const measureBelow = useCallback(() => {
    const el = scroller.current;
    setMoreBelow(!!el && el.clientHeight > 0 && el.scrollHeight - el.scrollTop - el.clientHeight > 1);
  }, []);
  useLayoutEffect(() => {
    measureBelow();
  });
  useEffect(() => {
    const el = scroller.current;
    if (!isOpen || !el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measureBelow);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen, measureBelow]);
  const pTone = primaryTone ?? tone;
  const kind = tone === 'danger' || pTone === 'danger' ? 'danger' : role === 'alertdialog' ? 'small' : 'ordinary';
  // Before useOverlayStack: it asks which windows are open, and this one must not be counted yet.
  const landscape = useWindowScene(isOpen, kind, scene);
  useOverlayStack('dialog', isOpen);
  useFocusReturn(isOpen, returnFocus, closeFocus);
  // A confirm or a danger dialog: focus never opens on, or is rescued onto, a tick box, a choice or the action itself. It
  // opens on a text field, else Cancel (only Cancel when initialFocus is 'cancel'), else the dialog; the rescue tries the
  // outcome, the text field, Cancel, else the dialog.
  const guarded = role === 'alertdialog' || tone === 'danger';
  // Every close the dialog itself asks for (Cancel, Esc, the scrim, a context end) goes through here.
  const [closeAsked, setCloseAsked] = useState(false);
  const requestOpen = (open: boolean) => {
    if (!open) setCloseAsked(true);
    onOpenChange(open);
  };
  // `dirty`: the person's own closes ask first; a context end closes with no question.
  const unsaved = useDirtyAsk({ isOpen, dirty: dirty && outcome?.kind !== 'pending', busy, close: () => requestOpen(false) });
  // What held focus before the question (the field on Esc and on Back, the x when it was pressed), for Keep editing: the
  // side panel's rule (Drawer beforeAsk).
  const beforeAsk = useRef<Element | null>(null);
  const noteFocus = () => {
    if (!unsaved.asking) beforeAsk.current = document.activeElement;
  };
  const askClose = () => {
    noteFocus();
    unsaved.request();
  };
  const keepEditing = () => {
    unsaved.keep();
    const back = beforeAsk.current;
    // Cancel is out of the page while the question shows: then the rescue below finds the field.
    if (back instanceof HTMLElement && back.isConnected && panel.current?.contains(back)) back.focus();
  };
  useCloseOnContextEnd(isOpen, () => {
    unsaved.withdraw();
    requestOpen(false);
  });
  const [checkBusy, check] = useCheck(onCheck, checking);
  // The leave watch outlives the open dialog by one render, so it sees the outcome of the update that
  // closed it (a page may close the dialog in the same update its Check again proved the change). A page
  // that clears its outcome as it closes: when the person closed it (Cancel on a pending delete, then
  // setDel(null)), the pending outcome they last saw still moves to the toast; when the page closed it
  // itself (it acted on a read that answered), there is nothing left to check.
  const [watching, setWatching] = useState(isOpen);
  if (isOpen && !watching) {
    setWatching(true);
    if (closeAsked) setCloseAsked(false);
    // it opens with its body at the top: no hairline left from its last time
    if (scrolled) setScrolled(false);
  }
  const [openOutcome, setOpenOutcome] = useState(outcome);
  if (isOpen && openOutcome !== outcome) setOpenOutcome(outcome);
  useEffect(() => {
    if (!isOpen) setWatching(false);
  }, [isOpen]);
  const watched = isOpen ? outcome : (outcome ?? (closeAsked ? openOutcome : undefined));
  // The toast's Check again is the last one the person saw while the dialog was open, whatever the page
  // passes once it is closed: a page that drops its onCheck as it closes (setDel(null)), or passes a fresh
  // closure over the cleared state (`if (!del) return false`), would otherwise leave a "may have gone through"
  // toast whose Check again can never prove anything. Kept even when undefined, so a reopen for another item
  // never carries the previous item's check.
  const lastCheck = useRef(onCheck);
  useEffect(() => {
    if (isOpen) lastCheck.current = onCheck;
  }, [isOpen, onCheck]);
  const watchedCheck = isOpen ? onCheck : lastCheck.current;

  const done = outcome?.kind === 'done';
  useEffect(() => {
    if (isOpen && done) onOpenChange(false);
  }, [isOpen, done, onOpenChange]);

  // Initial focus, after React Aria's own (which focuses the dialog itself).
  useEffect(() => {
    if (!isOpen) return;
    const before = document.activeElement;
    const id = window.requestAnimationFrame(() => {
      const root = panel.current;
      if (!root) return;
      // On a slow computer a person can be on another control of the window before this frame comes: they keep it. A chooser they
      // opened from there would otherwise give the focus back to this first control when it closes.
      const at = document.activeElement;
      if (at !== before && root.contains(at)) return;
      // The content can name its first field with data-dialog-first around it (a search field that comes after a choice).
      const field = root.querySelector<HTMLElement>(`[data-dialog-body] [data-dialog-first] ${TEXT_INPUT}:not([disabled])`) ?? fieldIn(root, guarded);
      const cancel = root.querySelector<HTMLElement>('[data-dialog-cancel]');
      const primary = root.querySelector<HTMLElement>('[data-dialog-primary]');
      const order = guarded
        ? initialFocus === 'cancel' ? [cancel] : [field, cancel]
        : initialFocus === 'primary' ? [primary] : initialFocus === 'cancel' ? [cancel, primary] : [field, cancel, primary];
      const target = order.find((el) => el && !el.hasAttribute('disabled'));
      if (target) target.focus();
      else if (guarded) root.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]')?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [isOpen, initialFocus, guarded]);

  // Focus never falls to the page while the dialog is open: when the focused
  // control goes away or is disabled (the body swaps to an outcome, a field locks while sending), focus moves
  // to the outcome (so it is read out), else the first field, the primary, Cancel, or the dialog itself. A confirm or a
  // danger dialog tries its text field, then Cancel, never the primary.
  useEffect(() => {
    if (!isOpen) return;
    const root = panel.current;
    if (!root) return;
    const shell = root.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]');
    // A press on the dialog's text (anything but a control) focuses the dialog itself, and a drag from
    // there selects that text. That focus is the person's own, so the rescue leaves it, whatever changes in
    // the dialog meanwhile (a field that validates on blur adds its error, an outcome shows), until focus
    // goes to something else. The rescue's own parking on the dialog (below) is not such a press.
    let textPress = false;
    const onPointerDown = (e: PointerEvent) => {
      textPress = !(e.target instanceof Element && e.target.closest(DIALOG_CONTROL));
    };
    const onFocusIn = (e: FocusEvent) => {
      if (e.target !== shell) textPress = false;
    };
    let frame = 0;
    // A frame already asked for is kept, never asked for anew: React Aria's focus trap answers a removed control in the
    // same frame with the first control of the window, so this one has to stay ahead of it.
    const rescue = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const active = document.activeElement;
        // The dialog itself counts as nothing focused: the rescue parks focus there while every control is
        // disabled (sending), and moves it on once something usable shows (the outcome first). Unless the
        // person put it there by pressing on the text.
        if (!root.isConnected || (active && active !== document.body && active !== shell) || (active === shell && textPress)) return;
        const usable = (el: HTMLElement | null) => el && !el.hasAttribute('disabled') && el.getAttribute('aria-disabled') !== 'true';
        const primary = root.querySelector<HTMLElement>('[data-dialog-primary]');
        const cancel = root.querySelector<HTMLElement>('[data-dialog-cancel]');
        const result = root.querySelector<HTMLElement>('[data-dialog-outcome]');
        const recovery = result?.querySelector<HTMLElement>('button:not(:disabled, [aria-disabled="true"])');
        const order = [recovery ?? null, result, fieldIn(root, guarded), ...(guarded ? [cancel] : [primary, cancel])];
        const next = order.find(usable) ?? shell;
        if (next && next !== active) next.focus();
      });
    };
    const watch = new MutationObserver(rescue);
    watch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled'] });
    shell?.addEventListener('pointerdown', onPointerDown, true);
    shell?.addEventListener('focusin', onFocusIn);
    root.addEventListener('focusout', rescue);
    return () => {
      window.cancelAnimationFrame(frame);
      watch.disconnect();
      shell?.removeEventListener('pointerdown', onPointerDown, true);
      shell?.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', rescue);
    };
  }, [isOpen, guarded]);

  const locked = outcome?.kind === 'pending';
  const canPrimary = primaryLabel !== undefined && !locked && !primaryDisabled && !busy && !unsaved.asking;
  const press = () => {
    if (canPrimary) onPrimary?.();
  };
  const pressNow = useRef(press);
  pressNow.current = press;
  // Enter in a one-line text field presses the primary; never from a tick box, a radio or any other input that is not
  // text, and never in a danger dialog (only its own button confirms it). No <form> of our own: a field inside its own
  // form (the OTP host) submits that form instead, and nested forms are invalid HTML. `fieldEnter="field"`: the fields
  // keep their Enter.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = e.target;
    if (fieldEnter === 'field') return;
    if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    // Enter that picks an IME candidate (CJK input) is not a confirm.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (tone === 'danger' || !isTextInput(el) || el.form !== null) return;
    e.preventDefault();
    press();
  };
  const dismissable = isDismissable && !busy && !checkBusy;
  // Escape refused while the dialog sends or checks, or while the page holds it open on a "may have gone
  // through" outcome: an announced line says why, until it can close.
  const maybe = outcome?.kind === 'pending';
  const refused = !dismissable && (busy || checkBusy || maybe);
  const [escHint, setEscHint] = useState(false);
  if (escHint && !refused) setEscHint(false);
  // Any Escape inside this dialog counts, wherever focus sits: on the dialog itself (the rescue parks it
  // there while sending) or on the page behind; React Aria refuses it (isKeyboardDismissDisabled), this
  // only says why. An Escape inside another dialog stacked on top is that dialog's.
  useEffect(() => {
    if (!isOpen || !refused) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const shell = panel.current?.closest('[role="dialog"], [role="alertdialog"]');
      const inDialog = e.target instanceof Element ? e.target.closest('[role="dialog"], [role="alertdialog"]') : null;
      if (inDialog && inDialog !== shell) return;
      setEscHint(true);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [isOpen, refused]);
  const variant: ChipVariant = primaryVariant ?? 'primary';
  const primaryLook: ButtonLook = pTone === 'danger' ? { variant, tone: 'danger' } : { variant, ...(primaryChip === false ? { chip: false } : {}) };

  return (
    <>
    {(isOpen || watching) && <LeaveWatch outcome={toastOnLeave ? watched : undefined} onCheck={watchedCheck} />}
    {unsaved.guarded && <NavGuard onBlock={(proceed, reset) => { noteFocus(); unsaved.onNavBlock(proceed, reset); }} {...(guardParams ? { params: guardParams } : {})} />}
    <ModalOverlay ref={viewport} isOpen={isOpen} onOpenChange={(open) => (open ? requestOpen(true) : askClose())} isDismissable={dismissable} isKeyboardDismissDisabled={!dismissable} className={cx(s.scrim, size === 'xl' && s.scrimXl, centered && s.centered)} UNSTABLE_portalContainer={portalContainer}>
      <Modal data-window-frame="dialog" className={cx(s.modal, sheet.frame, kind === 'danger' && s.danger, kind === 'ordinary' && s.ordinary, size === 'lg' && s.lg, size === 'xl' && s.xl, className)}>
        <OverlayClosedNotice />
        <AriaDialog className={s.dialog} role={role} data-acts="" data-hub-overlay={overlayId} {...landscape.root} aria-label={title} aria-describedby={[why || meta ? metaId : '', body ? bodyId : '', describedBy ?? ''].filter(Boolean).join(' ') || undefined} aria-busy={busy || undefined}>
          <InWindow.Provider value={true}><DialogEnter.Provider value={fieldEnter === 'field' || tone === 'danger' ? null : pressNow}><CardScopeReset>
            {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Enter-to-confirm for the fields inside */}
            <div ref={panel} className={s.form} onKeyDown={onKeyDown}>
              <div className={cx(s.head, sheet.head)} data-dialog-head="" data-window-head="" data-window-pictured={!landscape.low && !lowHead ? '' : undefined} data-window-danger={tone === 'danger' || undefined} data-scrolled={scrolled ? '' : undefined}>
                {/* One sign before the title: the coral scene already warns; without it the warning takes the sign's place. */}
                {tone === 'danger' && landscape.low && (
                  <div className={s.mark}>
                    <Icon name="warn" />
                  </div>
                )}
                <div className={s.text}>
                  <Heading slot="title" className={s.title}>
                    <WindowTitle sign={tone === 'danger' && landscape.low ? undefined : sign ?? landscape.sign} title={title} mark={titleMark} />
                  </Heading>
                  {(why || meta) && <div id={metaId} className={s.meta}><WindowDescription why={why}>{meta}</WindowDescription></div>}
                </div>
                {!landscape.low && !lowHead && <Scene name={landscape.name} title={title} line={[why, meta]} figure={figure} />}
                {actions && <div className={s.actions}>{actions}</div>}
                {/* Cancel's own request (never onOpenChange directly): idle closes, busy or checking refuses, a pending
                    outcome closes and moves to the sticky toast. Never in the initial focus order. */}
                {!hideCancel && (
                  <IconButton
                    icon="x"
                    label={t('close')}
                    {...(dismissable ? { shortcut: 'Esc' } : {})}
                    className={s.close}
                    data-window-trail=""
                    isDisabled={busy || checkBusy}
                    onPress={askClose}
                    data-dialog-close=""
                  />
                )}
              </div>
              <PanelTabs>{tabs}</PanelTabs>
              {/* The one scroll box: the body text, the fields and the outcome. */}
              <div
                ref={scroller}
                className={s.scroll}
                data-dialog-scroll=""
                onScroll={(e) => {
                  setScrolled(e.currentTarget.scrollTop > 0);
                  measureBelow();
                }}
                {...(scrollReach ? { tabIndex: 0 } : {})}
              >
                {body && (
                  <div id={bodyId} className={cx(s.body, tone === 'danger' && s.impact, bodyClassName)}>
                    {body}
                  </div>
                )}
                {faq && (
                  <div className={s.faq} data-dialog-faq="">
                    <FaqLink item={faq.item}>{faq.label}</FaqLink>
                  </div>
                )}
                {children && (
                  <div className={s.extra} data-dialog-body="" data-parts="">
                    {children}
                  </div>
                )}
                {outcome && outcome.kind !== 'done' && !(locked && pendingAbove) && (
                  <div className={cx(s.extra, s.outcomeSlot)} data-dialog-outcome="" tabIndex={-1}>
                    {/* The page's recovery actions (a warned Stop tracking) sit on the outcome itself, beside Check again. */}
                    <Outcome
                      outcome={outcome}
                      variant="block"
                      {...(outcomeAlert ? { alert: true } : {})}
                      {...(outcomeDetail !== undefined ? { detail: <span id={detailId}>{outcomeDetail}</span> } : {})}
                      {...(check ? { onCheck: check } : {})}
                      checking={checkBusy}
                      {...(outcome.kind === 'pending' && outcomeActions
                        ? {
                            actions: (
                              <span className={s.outcomeActions} data-dialog-outcome-actions="">
                                {typeof outcomeActions === 'function' ? outcomeActions({ detailId: outcomeDetail !== undefined ? detailId : undefined }) : outcomeActions}
                              </span>
                            ),
                          }
                        : {})}
                    />
                    {outcome.kind === 'pending' && outcomeActions && (
                      <p className={s.outcomeNote} aria-live="polite" data-dialog-outcome-note="">
                        {outcomeNote}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <p className={s.escHint} role="status">
                {unsaved.leaveRefused ? t('busyLeave') : escHint ? (checkBusy ? t('checkingHint') : busy ? t('busyHint') : maybe ? t('pendingHint') : '') : ''}
              </p>
              {unsaved.asking ? (
                <DiscardAsk key={unsaved.pulse} onKeep={keepEditing} onDiscard={unsaved.discard} />
              ) : (
                <div ref={fieldFoot} className={cx(s.buttons, sheet.foot, footRow.row, actionsClassName)} data-more-below={moreBelow ? '' : undefined}>
                  <SafetyNote sign={safeSign}>{safe}</SafetyNote>
                  {footer}
                  {primaryLabel !== undefined && !locked && !busy && primaryDisabled && primaryDisabledReason && (
                    <span className={s.reason}><Icon name="info" /><span id={reasonId}>{primaryDisabledReason}</span></span>
                  )}
                  {!hideCancel && (
                    <Button chip={false} variant="secondary" wrap className={s.fits} isDisabled={busy || checkBusy} onPress={askClose} data-dialog-cancel="">
                      {/* With nothing to do in it there is nothing to cancel. */}
                      {cancelLabel ?? t(primaryLabel === undefined && !footer ? 'close' : 'cancel')}
                    </Button>
                  )}
                  {locked && pendingAbove && check ? <LostAnswerCheck onCheck={() => void check()} checking={checkBusy} /> : primaryLabel !== undefined && (
                    <Button {...primaryLook} wrap className={s.fits} icon={primaryIcon} busy={busy} isDisabled={locked || primaryDisabled} disabledReason={locked ? undefined : primaryDisabledReason} disabledReasonId={reasonId} ref={primaryPress?.ref} onPressStart={primaryPress?.onPressStart} onPress={primaryPress ? (e) => { if (canPrimary) primaryPress.onPress?.(e); } : press} data-dialog-primary="">
                      {primaryLabel}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </CardScopeReset></DialogEnter.Provider></InWindow.Provider>
        </AriaDialog>
      </Modal>
    </ModalOverlay>
    </>
  );
}

/** The question a `dirty` dialog asks before it closes, in place of the footer's buttons: the side panel's words and
 *  order. Keep editing takes focus, so Enter never discards by accident. */
function DiscardAsk({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  const t = useStrings(strings);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('button')?.focus();
  }, []);
  return (
    <div ref={ref} className={cx(s.buttons, sheet.foot, s.ask, footRow.row)} role="alert" data-dialog-ask="">
      <span className={s.askText}>{t('discardAsk')}</span>
      <Button variant="secondary" onPress={onKeep}>
        {t('keepEditing')}
      </Button>
      <Button tone="danger" onPress={onDiscard}>
        {t('discard')}
      </Button>
    </div>
  );
}

/** Mounted while the dialog is open (and for the render that closes it): when it goes with the outcome
 * still `pending`, the outcome moves to the sticky toast with the same Check again; an outcome that left
 * pending first (Check again proved it, a reset) leaves nothing. */
function LeaveWatch({ outcome, onCheck }: { outcome: OutcomeLike | undefined; onCheck: CheckFn | undefined }) {
  usePendingToast(outcome ?? null, onCheck);
  return null;
}

// ── ConfirmDialog / DangerConfirm ───────────────────────────────────────────────────

export interface ConfirmDialogProps extends WindowHeadingProps, Pick<DialogProps, 'fieldEnter'> {
  /** Whether the surface is open. */
  isOpen: boolean;
  /** Receive a request to open or close. */
  onOpenChange: (open: boolean) => void;
  /** Title shown above the content. */
  title: string;
  /** See DialogProps.titleMark. */
  titleMark?: ReactNode;
  /** Explain what the action will do. */
  body?: ReactNode;
  /** Extra class for the scrolling content. */
  bodyClassName?: string;
  /** Extra class for the footer controls. */
  actionsClassName?: string;
  /** Label of the confirm button, e.g. "Restart". Defaults to "Confirm". */
  confirmLabel?: string;
  /** Semantic treatment of the content. */
  tone?: 'default' | 'danger';
  /** Run the action. The dialog stays open while it runs and closes when the outcome is `done`. */
  onConfirm: () => void;
  /** See DialogProps.dirty (a confirm with a note field). */
  dirty?: boolean;
  /** See DialogProps.guardParams. */
  guardParams?: readonly string[];
  /** The action is in flight. */
  busy?: boolean;
  /** The last outcome of the action (from core). `pending` locks the confirm button. */
  outcome?: OutcomeLike;
  /** Set false only if the page keeps this pending result and its recovery actions visible after close. */
  toastOnLeave?: boolean;
  /** See DialogProps.outcomeAlert. */
  outcomeAlert?: boolean;
  /** See DialogProps.outcomeDetail. */
  outcomeDetail?: ReactNode;
  /** See DialogProps.outcomeActions. */
  outcomeActions?: OutcomeActions;
  /** See DialogProps.outcomeNote. */
  outcomeNote?: ReactNode;
  /** Shown with a `pending` outcome: read the current state back; resolve `true` only when the read proved it. */
  onCheck?: CheckFn;
  /** A check for the latest result is in progress. */
  checking?: boolean;
  /** Extra content between body and buttons (DangerConfirm uses it). */
  children?: ReactNode;
  /** Disable the confirm button (e.g. until the person typed the name). */
  confirmDisabled?: boolean;
  /** Why the confirm button cannot act yet. Only read with `confirmDisabled`; see DialogProps.primaryDisabledReason. */
  confirmDisabledReason?: string;
  /** DangerConfirm: the armed button turns solid danger; the dialog is the wide (560) size. */
  typed?: boolean;
  /** One forced action: no Cancel (pair with `isDismissable={false}`). */
  hideCancel?: boolean;
  /** Allow dismissal outside the dialog. */
  isDismissable?: boolean;
  /** Wording of the cancel action. */
  cancelLabel?: string;
  /** Focus target when the dialog closes. */
  returnFocus?: () => HTMLElement | null | undefined;
  /** See DialogProps.closeFocus. */
  closeFocus?: () => HTMLElement | null | undefined;
  /** See DialogProps.portalContainer. */
  portalContainer?: Element;
  /** See DialogProps.overlayId (DangerConfirm passes it on too). */
  overlayId?: string;
  /** What will happen, one line each ("Every file on the disk is erased."): a bulleted list under the body, read with it
   *  as the dialog's description. */
  consequences?: readonly string[];
  /** What goes for good, one short line each, under a red "What you lose"; `sign` is the thing's own sign. Use it in place
   *  of `consequences` for every removal. The foot then says "This cannot be undone.": where it can be, or something else
   *  matters more, give `safe` your own words. */
  lose?: readonly LoseLine[];
  /** What is not touched, one short sentence, under "What stays". */
  stays?: ReactNode;
  /** Marks associated with the consequences. */
  consequenceIcons?: readonly IconName[];
  /** Icon of the confirmation action. */
  confirmIcon?: IconName;
  /** See DialogProps.faq. */
  faq?: DialogFaq;
}

/** One line of "What you lose": the words, with the sign of the thing before them. */
export type LoseLine = string | { sign: PixelSignName; text: string };

/**
 * A confirm (alertdialog). Cancel takes focus for a plain confirm; the action is never the default.
 * Which confirm:
 * - Delete or end something (a key, a session, a schedule): `tone="danger"`, a plain confirm.
 * - Delete a Bot, a computer or the account: DangerConfirm (type the name). Nothing else asks for typing.
 * - Restart, stop or reset: the default tone; the action is the dialog's one accent primary.
 */
export function ConfirmDialog({ confirmLabel, onConfirm, confirmDisabled, confirmDisabledReason, typed, tone = 'default', consequences, consequenceIcons, lose, stays, safe, confirmIcon, children, ...rest }: ConfirmDialogProps) {
  const t = useStrings(strings);
  const rows = consequences && consequences.length > 0 ? consequences : null;
  const gone = lose && lose.length > 0 ? lose : null;
  const rowsId = useId();
  const goneId = useId();
  const staysId = useId();
  const told = [gone && goneId, rows && rowsId, stays && staysId].filter(Boolean).join(' ');
  return (
    <Dialog
      {...rest}
      {...(safe === undefined && gone ? { safe: t('final'), safeSign: 'warn' as const } : { safe })}
      {...(told ? { describedBy: told } : {})}
      centered
      primaryIcon={confirmIcon}
      role="alertdialog"
      tone={tone}
      size={typed ? 'lg' : 'sm'}
      primaryLabel={confirmLabel ?? t('confirm')}
      onPrimary={onConfirm}
      primaryDisabled={confirmDisabled}
      primaryDisabledReason={confirmDisabledReason}
      primaryTone={tone}
      // A typed destructive action stays outlined until the name matches.
      primaryVariant={tone === 'danger' && typed && confirmDisabled ? 'secondary' : 'primary'}
      // A field when the confirm has one (rename, typed name), else Cancel: never the action.
      initialFocus={typed ? 'field' : undefined}
    >
      {/* No children and no consequences: nothing at all, so the dialog draws no empty extra block. */}
      {told || children ? (
        <>
          {gone && (
            <div id={goneId} className={s.lose}>
              <p className={s.loseTitle}>{t('lose')}</p>
              <ul className={s.consequences}>
                {gone.map((c, i) => (
                  <li key={i} className={s.effect}>
                    {typeof c === 'string' ? <Icon name="x" tone="danger" /> : <PixelSign name={c.sign} size={16} />}
                    {typeof c === 'string' ? c : c.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {rows && (
            <ul id={rowsId} className={s.consequences}>
              {/* A fixed list, never reordered: its place is its key (two lines may read the same). */}
              {rows.map((c, i) => (
                <li key={i} className={consequenceIcons?.[i] ? s.effect : undefined}>
                  {consequenceIcons?.[i] && <Icon name={consequenceIcons[i]} tone={tone === 'danger' ? 'danger' : consequenceIcons[i] === 'warn' ? 'warn' : 'muted'} />}
                  {c}
                </li>
              ))}
            </ul>
          )}
          {stays && (
            <div id={staysId} className={s.stays}>
              <PixelSign name="shield" size={16} />
              <div>
                <p className={s.staysTitle}>{t('stays')}</p>
                <p className={s.staysText}>{stays}</p>
              </div>
            </div>
          )}
          {children}
        </>
      ) : undefined}
    </Dialog>
  );
}

export interface DangerConfirmProps extends Omit<ConfirmDialogProps, 'tone' | 'confirmDisabled' | 'confirmDisabledReason' | 'children' | 'typed'> {
  /** The text the person must type to arm the button (usually the resource's name). */
  confirmText: string;
}

/** A destructive confirm: the button arms only after the person types `confirmText` exactly (spaces around either are
 *  ignored; an empty one never arms). Enter never confirms it: only its button does. */
export function DangerConfirm({ confirmText, consequences, isOpen, ...rest }: DangerConfirmProps) {
  const t = useStrings(strings);
  const want = confirmText.trim();
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!isOpen) setTyped('');
  }, [isOpen]);
  return (
    <ConfirmDialog {...rest} isOpen={isOpen} tone="danger" typed consequences={consequences} confirmDisabled={want === '' || typed.trim() !== want}>
      <AriaTextField value={typed} onChange={setTyped} className={s.typeField} autoComplete="off" spellCheck="false">
        <Label className={s.typeLabel}>{t('typeToConfirm', { text: want })}</Label>
        <Input className={s.typeInput} />
      </AriaTextField>
    </ConfirmDialog>
  );
}
