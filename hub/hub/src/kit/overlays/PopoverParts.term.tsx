// A picker's list and its pinned footer in a terminal popover. The popover's own scroll moves the list (Popover.term
// PopBody follows the focus), so the body is no second scroll with a Tab stop of its own; the footer is drawn by the
// popover under that scroll, below a rule, and stays in view.
import { useContext, useLayoutEffect } from 'react';
import type * as Web from './PopoverParts';
import { Box } from '../../term/prim';
import { portalInto } from '../../term/prim/Overlay';
import { PopFooterSlot } from './popFooterSlot';

export type { PopoverBodyProps } from './PopoverParts';

/** Terminal PopoverBody — the part of a popover's content that scrolls above its footer. */
export const PopoverBody: typeof Web.PopoverBody = ({ label, children }) => (
  <Box dir="column" shrink={0} sem={{ role: 'region', name: label }}>{children}</Box>
);

/** Terminal PopoverFooter — keep a popover's actions in view under its scrolling content. */
export const PopoverFooter: typeof Web.PopoverFooter = ({ children }) => {
  const slot = useContext(PopFooterSlot);
  const setPinned = slot?.setPinned;
  useLayoutEffect(() => {
    setPinned?.(true);
    return () => setPinned?.(false);
  }, [setPinned]);
  if (!slot) return <Box dir="column" shrink={0} border={['top']} borderColour="line">{children}</Box>;
  return slot.box ? portalInto(children, slot.box) : <></>;
};
