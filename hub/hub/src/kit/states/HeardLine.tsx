// The line that says there is nothing, or what stands in its place (heardWords.ts).
import type { ReactNode } from 'react';
import { useHeardWords, type Heard } from './heardWords';

/** `children`: the sentence that says there is nothing. */
export function HeardLine({ heard, children }: { heard: Heard; children: ReactNode }) {
  const words = useHeardWords(heard);
  // The empty place is as high as a line of words, so nothing under it moves when they come.
  return <span role="status">{words === undefined ? children : words || '\u00a0'}</span>;
}
