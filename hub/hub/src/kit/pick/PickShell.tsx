// PickShell: what every part of this folder that opens has in common: the closed field, the window 8 px under it (or above or beside
// it where there is more room: pickRoom.ts), and the full sheet on a phone. What stands in the field and in the window is the caller's.
import { type KeyboardEvent, type ReactNode, type Ref, useCallback, useLayoutEffect, useRef } from 'react';
import { Button as AriaButton, Dialog as AriaDialog, DialogTrigger, Heading, Modal, ModalOverlay, Popover as AriaPopover } from 'react-aria-components';
import { BarePress } from '../controls/BarePress';
import { cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import { useFieldLock } from '../forms/lock';
import { frameEdge } from '../hubFrame';
import { Icon } from '../icons';
import corner from '../overlays/cutCorner.module.css';
import { OverlayClosedNotice, useCloseOnContextEnd, useIsPhone, useOverlayStack } from '../overlays/shared';
import { usePanelViewport } from '../overlays/usePanelViewport';
import { useStrings } from '../strings';
import { PICK_EDGE, PICK_OFFSET, usePickPlace } from './pickRoom';
import strings from './strings.en.json';
import s from './Pick.module.css';

/** What every part here takes for its closed field. */
export interface PickFieldProps {
  /** What is chosen here ("Computer"): the window's name, and the field's after the words it shows. */
  label: string;
  /** md 44 px, a form's field; toolbar 36 px, its name alone. */
  size?: 'md' | 'toolbar' | undefined;
  isDisabled?: boolean | undefined;
  isInvalid?: boolean | undefined;
  'aria-describedby'?: string | undefined;
  className?: string | undefined;
  /** The field itself, so that a page can put the focus on it (the first field that is wrong). */
  fieldRef?: Ref<HTMLButtonElement> | undefined;
}

export interface PickShellProps extends PickFieldProps {
  field: ReactNode;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** wide: list and detail. below: the detail under its row. list: rows with a line each and a note at the foot. plain: as wide as
   *  its words and the field. small: a calendar, a clock, colours. */
  width: 'wide' | 'below' | 'list' | 'plain' | 'small' | 'two';
  /** The height a wide list wants, in px: where the page has it neither under nor above the field, the window opens beside it. */
  tall?: number | undefined;
  /** A key on the closed field; true: it was taken. */
  onKey?: ((e: KeyboardEvent) => boolean) | undefined;
  children: (close: () => void) => ReactNode;
}

export function PickShell({ label, size = 'md', isDisabled: disabledProp, isInvalid, className, fieldRef, field, isOpen, onOpenChange, width, tall, onKey, children, 'aria-describedby': describedBy }: PickShellProps) {
  const phone = useIsPhone();
  const isDisabled = useFieldLock(disabledProp);
  const button = useRef<HTMLButtonElement | null>(null);
  const both = useCallback((node: HTMLButtonElement | null) => {
    button.current = node;
    if (typeof fieldRef === 'function') fieldRef(node);
    else if (fieldRef) fieldRef.current = node;
  }, [fieldRef]);
  const pressRef = useDisabledPressRef<HTMLButtonElement>(both);
  // A choice that is saved at once turns the field off while it is on its way, and a button that is off can't hold the focus: it goes
  // back there with the answer, unless the person went on to something else.
  const wasOpen = useRef(false);
  const owed = useRef(false);
  useLayoutEffect(() => {
    const at = document.activeElement;
    if (isDisabled) {
      if (wasOpen.current || at === button.current) owed.current = true;
    } else if (owed.current) {
      owed.current = false;
      if (!at || at.contains(button.current)) button.current?.focus({ preventScroll: true });
    }
    wasOpen.current = isOpen;
  }, [isDisabled, isOpen]);
  const place = usePickPlace(button, isOpen && !isDisabled && !phone, tall);
  return (
    <DialogTrigger isOpen={isOpen && !isDisabled} onOpenChange={onOpenChange}>
      <AriaButton
        ref={pressRef}
        className={cx(s.pick, s.field, className)}
        data-pick-field="" // Dialog and WizardPage put the first focus on it
        data-size={size}
        data-invalid={isInvalid || undefined}
        aria-describedby={describedBy}
        isDisabled={isDisabled}
        onKeyDown={(e) => {
          if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) onOpenChange(true);
          else if (isOpen || !onKey?.(e)) e.continuePropagation();
        }}
      >
        {field}
        {/* The space keeps the value and the label apart where the button is read aloud. */}
        {' '}
        <span className={s.srOnly}>{label}</span>
        <Icon name="chevron-down" size="sm" className={s.chevron} />
      </AriaButton>
      {phone ? <Sheet label={label} isOpen={isOpen && !isDisabled} onOpenChange={onOpenChange}>{children}</Sheet> : (
        <AriaPopover placement={place?.placement ?? 'bottom start'} shouldFlip={!place?.fixed} {...(place ? { maxHeight: place.maxHeight, crossOffset: place.shift ?? 0 } : {})} offset={PICK_OFFSET} {...frameEdge()} containerPadding={PICK_EDGE} className={cx(s.pick, s.pop)} data-width={width}>
          <AriaDialog className={cx(s.frame, corner.outer)} aria-label={label}>
            {({ close }) => <div className={cx(s.inside, corner.inner)}>{children(close)}</div>}
          </AriaDialog>
        </AriaPopover>
      )}
    </DialogTrigger>
  );
}

function Sheet({ label, isOpen, onOpenChange, children }: { label: string; isOpen: boolean; onOpenChange: (open: boolean) => void; children: (close: () => void) => ReactNode }) {
  const t = useStrings(strings);
  const viewport = usePanelViewport(isOpen);
  useOverlayStack('sheet', isOpen);
  useCloseOnContextEnd(isOpen, () => onOpenChange(false));
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className={s.scrim}>
      <Modal ref={viewport} className={cx(s.pick, s.sheet)}>
        <OverlayClosedNotice />
        <AriaDialog className={s.sheetIn} aria-label={label}>
          {({ close }) => (
            <>
              <header className={s.sheetHead}>
                <Heading slot="title" className={s.sheetTitle}>{label}</Heading>
                <BarePress className={s.iconButton} aria-label={t('close')} onPress={close}><Icon name="x" /></BarePress>
              </header>
              {children(close)}
            </>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}
