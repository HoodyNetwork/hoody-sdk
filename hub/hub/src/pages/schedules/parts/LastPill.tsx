// A last result as a pill: the word in its tone. On the web a dot leads it. Its own part so the terminal
// (LastPill.term.tsx) can lead with the tone's own mark instead: there one dot for every result says nothing without colour.
import { StatusPill, type Tone } from '@kit';
import type { ReactNode } from 'react';

export function LastPill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <StatusPill tone={tone} dot>
      {children}
    </StatusPill>
  );
}
