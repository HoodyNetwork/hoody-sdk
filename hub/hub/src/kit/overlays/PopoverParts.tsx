// A picker in a Popover whose list scrolls above a pinned footer (Choose an agent): `PopoverBody` is the scrolling
// region, `PopoverFooter` the footer that stays in view (a FormFooter with Use and Cancel). Use them as the popover's
// content, in that order, with `width="form"`; the state both share stays in the caller's own component:
//
//   <Popover trigger={…} label={title} title={title} width="form" phone="sheet">
//     {(close) => <Body close={close} />}   // Body returns <><PopoverBody label={…}>…</PopoverBody><PopoverFooter>…</PopoverFooter></>
//   </Popover>
//
// The terminal's half is PopoverParts.term.tsx: its popover scrolls the body itself and draws the footer under it.
import type { ReactNode } from 'react';
import { ScrollRegion } from '../layouts/ScrollRegion';
import s from './PopoverParts.module.css';

export interface PopoverBodyProps {
  /** The scrolling region's accessible name (the list's name). */
  label: string;
  /** Content supplied by the caller. */
  children: ReactNode;
}

/** The scrolling part of a popover's content: takes the room above the PopoverFooter and scrolls past it. */
export function PopoverBody({ label, children }: PopoverBodyProps) {
  return (
    <ScrollRegion label={label} className={s.body}>
      {children}
    </ScrollRegion>
  );
}

/** The pinned footer of a popover's content, under a hairline: the actions stay in view while the body scrolls. */
export function PopoverFooter({ children }: { children: ReactNode }) {
  return <div className={s.footer}>{children}</div>;
}
