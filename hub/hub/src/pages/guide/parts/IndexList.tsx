// The index's list: the kit's section menu. Its direction is the stylesheet's (guide.module.css sets the menu's
// `--section-menu-flow` hook to row under 760 px); a part of its own so the terminal can draw the strip (IndexList.term.tsx).
import { SectionMenuList, useContainerNarrow } from '@kit';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import s from './guide.module.css';

/** The width under which the index is a strip: guide.module.css `@container guide (width < 760px)`. */
export const STRIP_BELOW_PX = 760;

export function IndexList({ children }: { children: ReactNode }) {
  return <SectionMenuList>{children}</SectionMenuList>;
}

/**
 * True while the index is the narrow strip: the `guide` container (the `.layout` box around the index) is under
 * STRIP_BELOW_PX, the same box and size the stylesheet's strip rule reads. `inside` is an element in that box (the index
 * itself). Measuring the index's own element was wrong: its rail column is 192 px, under 760 px at every width, so the
 * wide rail lost its icons, chevrons and J/K hint.
 */
export function useIndexStrip(inside: RefObject<HTMLElement | null>): boolean {
  const box = useRef<HTMLElement | null>(null);
  // Declared before useContainerNarrow so this layout effect runs first and the kit's measure finds the box on mount.
  useLayoutEffect(() => {
    box.current = inside.current?.closest<HTMLElement>(`.${s.layout}`) ?? null;
  }, [inside]);
  return useContainerNarrow(STRIP_BELOW_PX, box);
}
