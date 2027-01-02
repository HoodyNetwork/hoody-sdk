// The button that stands for the person (a letter on the look's own colour) and the box it opens: a popover, or on a phone a sheet at the
// lower edge. What stands in the box: GroupMenu.tsx, which its owner may load later. Web only.
import { type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { Button as AriaButton, Dialog, MenuTrigger, Modal, ModalOverlay, Popover } from 'react-aria-components';
import { cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Icon } from '../icons';
import { standsOpen } from '../overlays/openFrom';
import { Tooltip } from '../overlays/Popover';
import { useEndsAtRest } from '../overlays/shared';
import s from './PersonButton.module.css';

/** One letter or two on the look's own colour. A picture beside the name: whoever shows it says the name in words. */
export function PersonFace({ letters, large }: { letters: string; large?: boolean }) {
  return <span className={cx(s.face, large && s.large)} aria-hidden="true">{letters}</span>;
}

/** About as high as the menu, for the moment its code still travels: the box does not jump. */
export const PersonWaits = () => <div className={s.waits} />;

export interface PersonButtonProps {
  anchor: RefObject<HTMLButtonElement | null>;
  letters: string;
  /** What a screen reader hears. */
  label: string;
  /** `foot`: a whole row at the foot of a menu, with the name. */
  foot?: boolean;
  /** The person's name, in the row and in the tip of a narrow row. */
  name: string;
  /** The letter alone. */
  compact?: boolean;
  /** Something new waits inside. */
  dot?: boolean;
  /** The box is a sheet at the lower edge. */
  sheet?: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** The pointer or the focus is on the button: what it opens may load. */
  onNear?: () => void;
  children: ReactNode;
}

export function PersonButton({ anchor, letters, label, foot, name, compact, dot, sheet, isOpen, onOpenChange, onNear, children }: PersonButtonProps) {
  // A window that crossed the phone's width while open changed one box for the other, and the second one does not know where the focus
  // came from. So a focus that is nowhere after closing goes to the button; one that has a place stays there.
  const wasOpen = useRef(false);
  const press = useDisabledPressRef(anchor);
  useEffect(() => {
    if (isOpen) { wasOpen.current = true; return undefined; }
    if (!wasOpen.current) return undefined;
    wasOpen.current = false;
    const later = setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) anchor.current?.focus(); }, 50);
    return () => clearTimeout(later);
  }, [isOpen, anchor]);
  // In the left menu's panel it goes with the panel, and the panel waits for it.
  const box = useRef<HTMLElement>(null);
  const change = useRef(onOpenChange);
  change.current = onOpenChange;
  useEffect(() => (isOpen && !sheet ? standsOpen({ kind: 'menu', close: () => change.current(false), box: () => box.current }) : undefined), [isOpen, sheet]);
  const over = useEndsAtRest(box);
  return (
    <MenuTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
      <Tooltip content={name} placement="end" isDisabled={!foot || !compact}>
        <AriaButton ref={press} className={cx(s.trigger, foot && s.foot)} onHoverStart={onNear} onFocus={onNear} aria-label={label}>
          <PersonFace letters={letters} />
          {foot && !compact && <bdi className={s.footName}>{name}</bdi>}
          {dot && <span className={s.dot} aria-hidden="true" />}
          {!compact && <Icon name={foot ? 'dots' : 'chevron-down'} size="sm" />}
        </AriaButton>
      </Tooltip>
      {sheet
        ? <ModalOverlay className={s.scrim!} isDismissable><Modal className={cx(s.box, s.sheet)}><Dialog aria-label={label}>{children}</Dialog></Modal></ModalOverlay>
        : !over && <Popover ref={box} className={cx(s.box, s.pop)} placement={foot ? 'top start' : 'bottom end'}>{children}</Popover>}
    </MenuTrigger>
  );
}
