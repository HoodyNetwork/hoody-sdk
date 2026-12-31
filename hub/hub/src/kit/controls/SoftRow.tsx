// A row of chips, filters or examples that may run over sideways: at a side with more its edge is soft, and the cut one peeks out half,
// as in every row of tabs (Tabs.tsx). How it scrolls is its own class; that it is pulled with the mouse comes by itself (rowPull.ts).
import type { ComponentPropsWithoutRef } from 'react';
import { cx } from './Button';
import { useStripEdges } from './Tabs';

type Tag = 'span' | 'div' | 'nav' | 'dl';

/** `current` and `selector`: the open one by its key and how it is found in the row; it is brought into sight, whole. */
export function SoftRow<T extends Tag = 'span'>({ as, className, current, selector, ...rest }: { as?: T; current?: string; selector?: string } & ComponentPropsWithoutRef<T>) {
  const { ref, fadeClassName } = useStripEdges<HTMLElement>(current, selector);
  const Row = (as ?? 'span') as 'span';
  return <Row {...(rest as ComponentPropsWithoutRef<'span'>)} ref={ref} className={cx(className as string | undefined, fadeClassName)} />;
}
