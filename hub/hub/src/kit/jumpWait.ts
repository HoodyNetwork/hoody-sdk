// Whether a two-key jump (`g`, then a page's letter) waits for its second key. The focused control hears a key before the
// shell does, on the web and in a terminal, so a control with letter keys of its own (a table row's actions) asks here
// first and leaves the letter to the jump: `g p` on a schedule's row goes to Programs and never runs the row's `p`.
// The key map that holds the `g` answers (shell/keys.ts on the web, term/shell/keymap.ts in a terminal): one clock, no copy. It
// lives in the kit because the kit asks: kit/agent takes nothing from the shell (agent.boundary.test.ts).
let holder: (() => boolean) | null = null;

/** The mounted key map answers for its own `g`; returns the release. */
export function answerJumpWait(waits: () => boolean): () => void {
  holder = waits;
  return () => { if (holder === waits) holder = null; };
}

/** True when this key (a KeyboardEvent.key) is the second one of a jump: only a character is, so arrows, Enter and Esc
 *  stay the control's. */
export const jumpTakes = (key: string): boolean => key.length === 1 && holder !== null && holder();
