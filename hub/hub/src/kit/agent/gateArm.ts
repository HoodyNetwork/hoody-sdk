// gateArm: the terminal approval card's input guard. When a card appears, the keys and clicks already on their way (a
// key typed a moment before into the composer, Enter held down, a click aimed at what was there before) must not answer
// it. For GATE_ARM.ms after the card first draws, its decision controls ignore every press; the card says so in words.
// Text typed at the card starts that moment again, GATE_ARM.textMs long after the last letter (GateCard.term.tsx).
// Pure and engine-free; `now` is a seam so tests drive time.
export const GATE_ARM = {
  /** How long a new card ignores presses, and how long an answer by letter waits for a letter after it. */
  ms: 600,
  /** How long a card ignores presses that has just taken the place of another request (the terminal's; the browser's: useNextCard). */
  nextMs: 1200,
  /** How long the card ignores presses after text typed at it, and after an Enter or Space it refused. */
  textMs: 1000,
  /** One more turn when a letter's time is up, so that keys which arrived in a busy moment are read before it answers. */
  turnMs: 20,
  /** A letter this long overdue answers nothing: the program was stopped (SIGSTOP) or stood still. */
  lateMs: 1000,
  /** Not the clock on the wall: that one can be set back while a card waits. */
  now: (): number => performance.now(),
};

/** Whether a card that appeared at `since` takes a press now. */
export const gateArmed = (since: number): boolean => GATE_ARM.now() - since >= GATE_ARM.ms;

/** Tests: set the window (and optionally the clock), the one after typed text and that of a next request too (`nextMs`: else the same);
 *  returns a function that puts all back. */
export function withGateArm(ms: number, now?: () => number, nextMs = ms): () => void {
  const was = { ms: GATE_ARM.ms, nextMs: GATE_ARM.nextMs, textMs: GATE_ARM.textMs, now: GATE_ARM.now };
  GATE_ARM.ms = ms;
  GATE_ARM.nextMs = nextMs;
  GATE_ARM.textMs = ms;
  if (now) GATE_ARM.now = now;
  return () => { Object.assign(GATE_ARM, was); };
}
