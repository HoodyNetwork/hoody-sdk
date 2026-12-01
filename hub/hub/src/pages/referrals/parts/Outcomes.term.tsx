// The writes' outcomes in the terminal: the same stack, brought into view in the page's scroll box when a new note or
// a new hold shows (the press was further down the page); a hold that goes scrolls nothing (outcomesReveal).
import { useEffect, useRef, type Ref } from 'react';
import { Box, type BoxProps } from '@term/prim';
import { BLOCK_GAP } from '../layout';
import type * as Web from './Outcomes';
import { NO_REVEAL, nextReveal } from './outcomesReveal';

/** The node the Box draws (its `boxRef` target). */
type BoxNode = NonNullable<BoxProps['boxRef']> extends Ref<infer T> ? T : never;
/** What the walk up reads of a node: a scroll box above it has scrollChildIntoView. */
interface Node { parent?: Node | null; isDestroyed?: boolean; scrollChildIntoView?: (n: unknown, o?: { align?: string }) => void }

export const Outcomes: typeof Web.Outcomes = ({ note, holds, children }) => {
  const ref = useRef<BoxNode | null>(null);
  const memory = useRef(NO_REVEAL);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The ids as one value, so a new array with the same holds is the same outcome.
  const key = JSON.stringify(holds);
  useEffect(() => {
    const next = nextReveal(memory.current, note, JSON.parse(key) as string[]);
    memory.current = next.memory;
    if (!next.reveal) return;
    // After the frame that lays the outcome out (its place is not known before). Not cancelled when the outcomes change
    // again before it runs (that change may reveal nothing): only on unmount.
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const n: Node | null = ref.current;
      if (!n || n.isDestroyed) return;
      for (let p = n.parent ?? null; p; p = p.parent ?? null) {
        if (typeof p.scrollChildIntoView === 'function') {
          try {
            p.scrollChildIntoView(n, { align: 'nearest' });
          } catch {
            /* gone mid-scroll */
          }
          return;
        }
      }
    }, 0);
  }, [note, key]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // The banners are spaced as the page's blocks (PageStack): one blank row between them.
  return (
    <Box dir="column" gap={BLOCK_GAP} shrink={0} boxRef={ref}>
      {children}
    </Box>
  );
};
