// The writes' outcomes at the top of the page (core's held banners, then the last write's note). A write is pressed far
// below them (Retire on a phone, under the wallet), so a new note or a new hold scrolls them into view: after a frame,
// once the confirm has closed and given the focus back. A hold that goes scrolls nothing (outcomesReveal). Its .term
// sibling does the same in the terminal's scroll box.
import { useEffect, useRef, type ReactNode } from 'react';
import { Stack } from '@kit';
import { NO_REVEAL, nextReveal } from './outcomesReveal';

/** `note`: the note shown (a new object for each note), or null. `holds`: the ids of the holds shown. */
export function Outcomes({ note, holds, children }: { note: object | null; holds: readonly string[]; children: ReactNode }) {
  const top = useRef<HTMLDivElement>(null);
  const memory = useRef(NO_REVEAL);
  const frame = useRef(0);
  // The ids as one value, so a new array with the same holds is the same outcome.
  const key = JSON.stringify(holds);
  useEffect(() => {
    const next = nextReveal(memory.current, note, JSON.parse(key) as string[]);
    memory.current = next.memory;
    if (!next.reveal) return;
    // Not cancelled when the outcomes change again before the frame (that change may reveal nothing): only on unmount.
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'nearest' }));
  }, [note, key]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return (
    <div ref={top}>
      <Stack gap={6}>{children}</Stack>
    </div>
  );
}
