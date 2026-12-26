// Who asks, named on the card by its host (the Bots page: the Bot, and the task of its that asks). The card then says only who asks,
// what they want to do, the call and the choices ("Chief wants to run a command"); why it is asked and what one answer covers stand
// behind "Why am I asked?". No provider (the AI page, the dock): the card keeps its general heading and lines.
// One context for both builds: the web and the terminal card read it, and the kit barrel exports it from './agent/GateCard'. It
// changes words only: what can be allowed, and by whom, is the source's and the gate's.
import { createContext } from 'react';

/** The words a host gives for who asks. */
export interface GateAskerView {
  /** Who asks, by its own name (untrusted text: the card cleans it). */
  name: string;
  /** The task it asks for, by its title (untrusted text); absent when it asks for itself. */
  task?: string;
  /** The host's words for why this is asked, behind "Why am I asked?". Absent: only what one answer covers stands there. */
  why?: string;
  /** Which of several waiting requests this card is, counted from 1, and the ways to the others. Absent: the only one. */
  place?: { n: number; of: number; onPrevious: () => void; onNext: () => void };
}

/** Names who asks on the approval and question cards below it. */
export const GateAsker = createContext<GateAskerView | null>(null);
