// A step asked for from beside the talk ("Show in the chat"): the list of steps that holds it opens and brings it into view.
import { useEffect, type RefObject } from 'react';

type Hear = (id: string) => void;
const hearers = new Set<Hear>();
export const showStep = (id: string): void => { for (const h of [...hearers]) h(id); };

/** `open` opens the list; the step's row carries `data-step-id`. */
export function useShownStep(box: RefObject<HTMLElement | null>, ids: readonly string[], open: () => void): void {
  useEffect(() => {
    const hear: Hear = (id) => {
      if (!ids.includes(id)) return;
      open();
      // Two frames: the list is drawn in the first and has its height in the second.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const row = box.current?.querySelector<HTMLElement>(`[data-step-id="${CSS.escape(id)}"]`);
        row?.scrollIntoView({ block: 'center' });
        row?.querySelector('button')?.focus({ preventScroll: true });
        row?.animate?.([{ background: 'color-mix(in srgb, var(--hx-blue) 24%, transparent)' }, { background: 'transparent' }], { duration: 1600 });
      }));
    };
    hearers.add(hear);
    return () => { hearers.delete(hear); };
  });
}
