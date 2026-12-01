// arrival: the arrival guard of the focus store. When the Hub itself puts the focus on a control (the stop that takes
// over from a removed one, a layer's first control at its opening, a wizard's new step, a control revealed under the
// person's press), the press already on its way must not act on it: Enter held down, or pressed twice, would press a
// control the person never chose (the next row's Remove after a removal). For ARRIVAL.ms after such a placement,
// Enter and Space on that control are ignored, and a held key stays ignored until it is let go. Any other key, Tab or
// a click ends the guard. Pure and engine-free; `now` is a seam so tests drive time (as kit/agent/gateArm.ts).
const REPEAT_MS = 120;
export const ARRIVAL = {
  /** How long a control the Hub focused ignores Enter and Space. */
  ms: 300,
  /** A press this soon after an ignored one is the same key still held (a terminal repeats it about every 30 ms). */
  repeatMs: REPEAT_MS,
  now: (): number => performance.now(),
};

/** Tests: set the window (and optionally the clock); returns a function that puts both back. */
export function withArrival(ms: number, now?: () => number): () => void {
  const was = { ms: ARRIVAL.ms, repeatMs: ARRIVAL.repeatMs, now: ARRIVAL.now };
  ARRIVAL.ms = ms;
  ARRIVAL.repeatMs = ms === 0 ? 0 : REPEAT_MS;
  if (now) ARRIVAL.now = now;
  return () => { ARRIVAL.ms = was.ms; ARRIVAL.repeatMs = was.repeatMs; ARRIVAL.now = was.now; };
}

let holds = 0;
let held: (() => void) | null = null;
/** A replay of recorded steps (a page session of the gates, a test file): the steps run at machine speed and each stands
 *  for a separate press, which the guard cannot tell from a held key, so it is off while any hold is out. Returns the
 *  release. A test of the guard itself turns it on with withArrival. */
export function holdArrivalOff(): () => void {
  if (holds++ === 0) held = withArrival(0);
  let done = false;
  return () => { if (done) return; done = true; if (--holds === 0) { held?.(); held = null; } };
}
