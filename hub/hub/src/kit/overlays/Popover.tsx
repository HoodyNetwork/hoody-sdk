// Popover, Sheet and Tooltip.
//   Popover: a non-modal panel anchored to its trigger, for help, a picker or a short list. Use ActionMenu instead for
//     actions, InfoTip for one or two sentences about a label, Dialog for a decision. Never past the screen; as tall
//     as the room on its side of the trigger (React Aria measures it), flips to stay on screen. `phone="sheet"` turns
//     it into a full-screen Sheet below 600 px (pickers, the bell); help popovers stay popovers.
//   Sheet: the phone full-screen surface: a head bar with ‹ (close) and the title, a scrolling body, an optional
//     sticky footer. Use Drawer instead when the surface also exists on a desktop. Like Dialog and Drawer it is counted
//     by the overlay stack, closes on a context end and gives focus back (the page title when its invoker is gone). It
//     sits at the drawer layer, so a Dialog opens over it; one opened while a Dialog is open sits above that Dialog.
//   Tooltip: a control's name or shortcut on hover or keyboard focus, with optional extra lines (one fact each).
//     IconButton has its own; use InfoTip instead for an explanation a touch user must reach.
import './windowStyle.css';
import { type ReactElement, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  Dialog as AriaDialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
  Popover as AriaPopover,
  Pressable,
  Tooltip as AriaTooltip,
  TooltipTrigger,
} from 'react-aria-components';
import { IconButton, cameBack, cx } from '../controls/Button';
import { Kbd } from '../controls/Kbd';
import { frameEdge } from '../hubFrame';
import { CardScopeReset } from '../layouts/CardEdge';
import { useStrings } from '../strings';
import { OverlayClosedNotice, POPOVER_OFFSET, useCloseOnContextEnd, useEndsAtRest, useFocusReturn, useIsPhone, useOpenedOverDialog, useOverlayStack } from './shared';
import { standsOpen } from './openFrom';
import strings from './strings.en.json';
import btn from '../controls/Button.module.css';
import type { PixelSignName } from '../PixelSign';
import { TipParts } from './TipParts';
import { usePanelViewport } from './usePanelViewport';
import footRow from './footRow.module.css';
import sheet from './PhoneSheet.module.css';
import s from './Popover.module.css';

export type PopoverWidth = 'sm' | 'md' | 'lg' | 'picker' | 'form' | 'wide' | 'browse' | 'bell';

export interface PopoverProps {
  /** The pressable that opens it (a kit Button or IconButton). Null: the caller opens it (`isOpen`) and says where it stands
   *  (`anchor`), as a menu's own entry does. */
  trigger: ReactElement | null;
  /** Accessible name of the popover dialog. */
  label: string;
  /** Title shown above the content. */
  title?: string;
  /** How many the content lists, finished text ("3"), quiet after the title. */
  count?: string;
  /** Preferred position relative to the trigger. */
  placement?: 'bottom start' | 'bottom end' | 'bottom' | 'top' | 'top start' | 'top end' | 'start' | 'end' | 'end top';
  /** sm 280, md 320 (default), lg 360, picker 440, form 480 (a picker with a pinned footer), wide 640, browse 920, bell 400;
   *  never past the screen. */
  width?: PopoverWidth;
  /** Below 600 px: stay a popover (help) or become a full-screen sheet (pickers, the bell). */
  phone?: 'popover' | 'sheet';
  /** Body without padding (lists that run edge to edge). */
  flush?: boolean;
  /** Controlled open state. */
  isOpen?: boolean;
  /** Receive a request to open or close. */
  onOpenChange?: (open: boolean) => void;
  /** Content, or a function getting `close` (a picker closes after a choice). */
  children: ReactNode | ((close: () => void) => ReactNode);
  /** Extra class for the component root. */
  className?: string;
  /** The element the popover is placed against, in place of the trigger (an empty Board slot's body, while its own Add
   *  hides). The trigger still opens it and gets focus back. Unset: placed against the trigger. Not used for the
   *  phone sheet. */
  anchor?: RefObject<Element | null>;
  /** While a dialog asks about this popover's own content ("Discard changes?"): the popover lies under that dialog.
   *  Unset: a popover stands above dialogs. The phone sheet and the terminal draw a later dialog above by themselves. */
  underDialog?: boolean;
}

/** Anchor temporary content to an interactive trigger. */
export function Popover({ trigger: given, label, title, count, placement = 'bottom start', width = 'md', phone = 'popover', flush, isOpen, onOpenChange, children, className, anchor, underDialog }: PopoverProps) {
  const isPhone = useIsPhone();
  // Held here when the caller does not control it: the phone sheet needs the open state for the overlay plumbing.
  const [ownOpen, setOwnOpen] = useState(false);
  // While the caller controls it, the held state follows the caller's: a caller that lets go later leaves the popover
  // as it was shown last, never as it was before the caller took over.
  if (isOpen !== undefined && ownOpen !== isOpen) setOwnOpen(isOpen);
  const open = isOpen ?? ownOpen;
  const setOpen = (next: boolean) => {
    if (isOpen === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  };
  // Opened from the left menu's panel (the account menu's Look) it goes with the panel, and the panel waits for it. The sheet says so itself.
  const box = useRef<HTMLElement>(null);
  const change = useRef(setOpen);
  change.current = setOpen;
  const asSheet = isPhone && phone === 'sheet';
  useEffect(() => (open && !asSheet ? standsOpen({ kind: 'menu', close: () => change.current(false), box: () => box.current }) : undefined), [open, asSheet]);
  const over = useEndsAtRest(box);
  // React Aria's trigger still needs a pressable child: hidden and off, it is never pressed or seen.
  const trigger = given ?? <Pressable isDisabled><button type="button" hidden tabIndex={-1} aria-label={label} /></Pressable>;
  const content = (close: () => void) => (typeof children === 'function' ? children(close) : children);
  if (asSheet) {
    return (
      <DialogTrigger isOpen={open} onOpenChange={setOpen}>
        {trigger}
        <SheetFrame title={title ?? label} count={count} isOpen={open} onOpenChange={setOpen}>
          {(close) => content(close)}
        </SheetFrame>
      </DialogTrigger>
    );
  }
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      {trigger}
      {!over && <AriaPopover ref={box} data-window-frame="popup" placement={placement} offset={POPOVER_OFFSET} {...frameEdge()} className={cx(s.popover, s[width], underDialog && s.underDialog, className)} {...(anchor ? { triggerRef: anchor } : {})}>
        <AriaDialog className={cx(s.dialog, flush && s.flush)} aria-label={label}>
          {({ close }) => (
            <>
              {title && (
                <Heading slot="title" className={s.title}>
                  {title}
                  {count && <span className={s.count}>{` ${count}`}</span>}
                </Heading>
              )}
              <CardScopeReset>{content(close)}</CardScopeReset>
            </>
          )}
        </AriaDialog>
      </AriaPopover>}
    </DialogTrigger>
  );
}

// ── Sheet ───────────────────────────────────────────────────────────────────────────

export interface SheetProps {
  /** Whether the surface is open. */
  isOpen: boolean;
  /** Receive a request to open or close. */
  onOpenChange: (open: boolean) => void;
  /** Title shown above the content. */
  title: string;
  /** Header actions right of the title. */
  actions?: ReactNode;
  /** Sticky footer (actions within thumb reach). */
  footer?: ReactNode;
  /** The overlay's name: `data-hub-overlay` on the open sheet's dialog element (see DialogProps.overlayId). */
  overlayId?: string;
  /** Content supplied by the caller. */
  children: ReactNode | ((close: () => void) => ReactNode);
}

/** A full-screen phone sheet (context switcher, Filters, pickers). Esc and ‹ close it. */
export function Sheet({ isOpen, onOpenChange, title, actions, footer, overlayId, children }: SheetProps) {
  return (
    <SheetFrame title={title} actions={actions} footer={footer} overlayId={overlayId} isOpen={isOpen} onOpenChange={onOpenChange}>
      {children}
    </SheetFrame>
  );
}

interface SheetFrameProps {
  title: string;
  count?: string | undefined;
  actions?: ReactNode;
  footer?: ReactNode;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  overlayId?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}

function SheetFrame({ title, count, actions, footer, overlayId, isOpen, onOpenChange, children }: SheetFrameProps) {
  const t = useStrings(strings);
  const viewport = usePanelViewport(isOpen);
  useOverlayStack('sheet', isOpen);
  useFocusReturn(isOpen);
  useCloseOnContextEnd(isOpen, () => onOpenChange(false));
  const overDialog = useOpenedOverDialog(isOpen);
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className={s.sheetScrim} data-over-dialog={overDialog ? '' : undefined}>
      <Modal data-window-frame="sheet" ref={viewport} className={cx(s.sheet, sheet.frame, sheet.tall)}>
        <OverlayClosedNotice />
        <AriaDialog className={s.sheetDialog} data-hub-overlay={overlayId} aria-label={title}>
          {({ close }) => (
            // The whole sheet is the new surface: its actions and footer as well as its body.
            <CardScopeReset>
              <header className={cx(s.sheetHead, sheet.head)}>
                <IconButton icon="arrow-left" label={t('close')} shortcut="Esc" onPress={close} />
                <Heading slot="title" className={s.sheetTitle}>
                  {title}
                  {count && <span className={s.count}>{` ${count}`}</span>}
                </Heading>
                {actions}
              </header>
              <div className={s.sheetBody}>{typeof children === 'function' ? children(close) : children}</div>
              {footer && <footer className={cx(s.sheetFoot, sheet.foot, footRow.row)}>{footer}</footer>}
            </CardScopeReset>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}

// ── Tooltip ─────────────────────────────────────────────────────────────────────────

export interface TooltipProps {
  /** A focusable React Aria element: a kit Button or Link, or a React Aria Link (a nav row). IconButton already has its
   *  own tooltip. */
  children: ReactElement;
  /** The tip's first line: the name, or the one sentence. */
  content: string;
  /** What the sentence is about, with its sign: the tip is then an explanation (TipParts), not a name alone. */
  name?: string;
  sign?: PixelSignName;
  /** More lines under `content`, one fact each (a place, a state, a count sentence), read top to bottom; empty lines
   *  are left out. The tip then draws as IconButton's stacked tip. */
  lines?: readonly string[];
  /** `content` and `lines` are names people gave (a server, a city), not words of the page: each reads in its own
   *  direction (`<bdi>`), so an Arabic or Hebrew name stays in order on any page. */
  isolate?: boolean;
  /** Keyboard equivalent shown in the hint. */
  shortcut?: string;
  /** Preferred position relative to the trigger. */
  placement?: 'top' | 'bottom' | 'start' | 'end';
  /** The tip does not show; the trigger is left as it is (keep the wrapper mounted so the trigger keeps its element). */
  isDisabled?: boolean;
  /** Names for tests and the shell (`data-hub-…`), set on the tooltip element. */
  [data: `data-${string}`]: string | undefined;
}

/** Describe a trigger on hover or keyboard focus. */
export function Tooltip({ children, content, name, sign, lines, isolate = false, shortcut, placement = 'top', isDisabled, ...data }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const more = (lines ?? []).filter((line) => line !== '');
  const shown = (line: string): ReactNode => (isolate ? <bdi>{line}</bdi> : line);
  // Turned off, the tip forgets that it was open, so turning it back on never shows it again without a new hover or
  // focus.
  useEffect(() => {
    if (isDisabled) setOpen(false);
  }, [isDisabled]);
  // React Aria's open tooltip stops every Escape (a document capture listener), which inside a drawer or dialog would
  // swallow the Escape meant for the overlay (as IconButton's useTooltipEscape): an Escape aimed inside an overlay
  // closes the tooltip first, synchronously, so the overlay closes on the same press.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && e.target instanceof Element && e.target.closest('[role="dialog"], [role="alertdialog"]')) flushSync(() => setOpen(false));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  // As IconButton's label: not for focus that only comes back, but a button that is off says why.
  const change = (next: boolean) => {
    if (!next || !cameBack() || document.activeElement?.getAttribute('aria-disabled') === 'true') setOpen(next);
  };
  return (
    <TooltipTrigger delay={400} closeDelay={0} isOpen={open && !isDisabled} onOpenChange={change} isDisabled={isDisabled}>
      {children}
      <AriaTooltip placement={placement} offset={name || more.length > 0 ? 11 : 8} className={btn.tooltip} data-tp-card={name || more.length > 0 ? '' : undefined} {...data}>
        {name || more.length > 0 ? (
          <TipParts sign={sign} title={name ?? shown(content)}>
            <span className={btn.tipStack}>
              {name && <span>{shown(content)}</span>}
              {more.map((line, i) => (
                <span key={i}>{shown(line)}</span>
              ))}
            </span>
          </TipParts>
        ) : (
          shown(content)
        )}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
