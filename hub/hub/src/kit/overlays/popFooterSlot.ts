// Where a terminal Popover's pinned footer is drawn: PopoverFooter (PopoverParts.term) draws its content into the box the
// popover around it keeps under its scroll (Popover.term PopBody), so the actions stay in view while the list scrolls. A
// portal, not the content handed over: the footer stays where the caller wrote it in the React tree, so it still reads
// what stands around it there (a Form's submit and its busy state, a CardScope).
import { createContext } from 'react';
import type { BoxRenderable } from '@term/kit';

export interface FooterSlot {
  /** The box under the scroll; null until it is drawn. */
  box: BoxRenderable | null;
  /** Says that a footer stands in it (the box takes no line without one). */
  setPinned: (on: boolean) => void;
}

/** The footer box of the popover around the caller; null outside a popover. */
export const PopFooterSlot = createContext<FooterSlot | null>(null);
