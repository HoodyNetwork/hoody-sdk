// A last result as a pill: the word in its tone. On the web a dot leads it. Its own part so the terminal
// (LastPill.term.tsx) can lead with the tone's own mark instead: there one dot for every result says nothing without colour.
import { StatusPill, type Tone } from '@kit';
import type { ReactNode } from 'react';

/** Render a schedule's last run result as a body-font dot and word status pill. */
export function LastPill({ tone, children, fullWidth = false }: { tone: Tone; children: ReactNode; fullWidth?: boolean }) {
  return (
    <StatusPill tone={tone} dot fullWidth={fullWidth}>
      {children}
    </StatusPill>
  );
}
