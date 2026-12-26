// computer-word.ts: what each answer of a computer's address says about the computer itself, told to the shell. The shell reads
// its computer list when the Hub opens and not again while a computer runs, so a computer stopped from somewhere else stood as
// "Running" in the top bar above a page that was already told it is stopped (shell/standingWatch.ts has the list read again).
//
// Contract:
//   - noteComputerAnswer is told every HTTP answer of a call to a computer's agent or program by kit.ts's exchange, and by
//     nothing else. A 2xx says 'answered'. The proxy's own answer that the computer is stopped, paused, starting or being set
//     up (edgeCodes.ts) says that. Every other answer, and no answer at all, says nothing: a program that fails, a computer
//     that is slow and a lost connection are no word about whether the computer runs.
//   - It is a hint only, never a state: nobody may show it. What the shell shows is what the API's list says.
//   - A listener's error is dropped: it never changes a call's outcome. Nothing is stored.
import type { Target } from './ctx';
import { edgeSays } from './edgeCodes';

export type ComputerWord = 'answered' | 'stopped' | 'paused' | 'starting' | 'settingUp';

const listeners = new Set<(computerId: string, word: ComputerWord) => void>();

function wordOf(status: number, code: string | null): ComputerWord | null {
  if (status >= 200 && status < 300) return 'answered';
  const says = edgeSays(code);
  return says === 'stopped' || says === 'paused' || says === 'starting' || says === 'settingUp' ? says : null;
}

/** One HTTP answer of a call to a computer (kit.ts's exchange only); `code` is the refusal's code. */
export function noteComputerAnswer(t: Target | null | undefined, status: number, code: string | null): void {
  const id = t?.container.id;
  const word = id ? wordOf(status, code) : null;
  if (!id || word === null) return;
  for (const l of [...listeners]) {
    try { l(id, word); } catch { /* the listener's own */ }
  }
}

/** Tells fn each word; answers how to stop. */
export function onComputerWord(fn: (computerId: string, word: ComputerWord) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
