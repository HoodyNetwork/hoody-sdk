// steadyPhase: the working bar's phase as the person sees it, steady over the facts that move under it. The facts can change
// many times a second (a step starts and ends, the reply streams between two steps, a read is out while the conversation is
// filed, the chat moves to another engine), and drawing each change as it comes makes the bar blink: it shows, goes for a
// frame, comes back, and its words flip between two lines faster than they can be read. Here:
//   - the bar appears at once and stays at least SHOW_MS; it leaves only when no phase has come back for LINGER_MS, then
//     plays its leave for LEAVE_MS (the host collapses it), so a turn that ends and a queued one that starts read as one run;
//   - a new line replaces the shown one only after the shown one stood HOLD_MS; a stop, a lost computer and a card that waits
//     replace it at once (they answer the person, or say the work cannot go on);
//   - once the run has shown live work (sending, working, waiting, stopping), "Reconnecting" is said only when it lasts SETTLE_MS:
//     a connection that comes back at once is not news to the person;
//   - "Catching up" is said only when it lasts SETTLE_MS, also as the first line of all: every chat that is opened asks what happened
//     meanwhile, and mostly has its answer before a line about it could be read. One that lasts is a real catch-up (frames missed, a
//     turn that ended unseen), and whoever waits for it must see why.
// Pure: `stepSteady` reads the state, the target and the time and says when to ask again; the hook keeps the timer.
import { useEffect, useReducer, useState } from 'react';
import type { TurnPhase } from './turnPhase';

export type BarPhase = Exclude<TurnPhase, { k: 'idle' }>;

/** The shortest time the bar stands once shown. */
export const SHOW_MS = 700;
/** How long no phase must last before the bar leaves. */
export const LINGER_MS = 300;
/** The leave (the host's collapse), after which the bar is gone. */
export const LEAVE_MS = 200;
/** The shortest time a line stands before another replaces it. */
export const HOLD_MS = 600;
/** How long "Reconnecting" must last to be said in a run that has shown live work, and "Catching up" to be said at all. */
export const SETTLE_MS = 1500;

const AT_ONCE: ReadonlySet<string> = new Set(['stopping', 'lost', 'waiting']);
const quietIfShort = (k: string, live: boolean): boolean => k === 'catching_up' || (k === 'reconnecting' && live);
const LIVE: ReadonlySet<string> = new Set(['sending', 'working', 'waiting', 'stopping']);

export interface SteadyState<P extends { k: string } = BarPhase> {
  /** What the bar shows; null: no bar. */
  shown: P | null;
  /** The shown line's identity (the host's `line`), and since when it stands. */
  line: string;
  lineAt: number;
  /** When this run of the bar began. */
  runAt: number;
  /** This run has shown live work (see LIVE). */
  live: boolean;
  /** Since when the target has had no phase (null: it has one). */
  goneAt: number | null;
  /** The bar is leaving since then (its collapse plays). */
  leavingAt: number | null;
  /** Since when the target has asked for a line that is said only when it lasts (quietIfShort), and is not shown yet; else null. */
  askedAt: number | null;
}

export const STEADY_NONE: SteadyState<never> = { shown: null, line: '', lineAt: 0, runAt: 0, live: false, goneAt: null, leavingAt: null, askedAt: null };

/** One step: the state the bar has now, given the target the facts say and the time. `wake`: when to step again (with the same
 *  target) for a pending change to land, or null when nothing is pending. `drop`: the bar goes at once (another row speaks).
 *  `meanwhile`: what a bar that has to stand says until a line that is said only when it lasts may be said. */
export function stepSteady<P extends { k: string }>(s: SteadyState<P>, target: P | null, now: number, line: (p: P) => string, drop = false, meanwhile: P | null = null): { s: SteadyState<P>; wake: number | null } {
  if (drop) return { s: STEADY_NONE as SteadyState<P>, wake: null };
  if (target === null) {
    if (s.shown === null) return { s: s.askedAt === null ? s : STEADY_NONE as SteadyState<P>, wake: null };
    const goneAt = s.goneAt ?? now;
    const leaveAt = Math.max(s.runAt + SHOW_MS, goneAt + LINGER_MS);
    if (s.leavingAt !== null) {
      if (now >= s.leavingAt + LEAVE_MS) return { s: STEADY_NONE as SteadyState<P>, wake: null };
      return { s: s.goneAt === goneAt ? s : { ...s, goneAt }, wake: s.leavingAt + LEAVE_MS };
    }
    if (now >= leaveAt) return { s: { ...s, goneAt, leavingAt: now, askedAt: null }, wake: now + LEAVE_MS };
    return { s: s.goneAt === goneAt && s.askedAt === null ? s : { ...s, goneAt, askedAt: null }, wake: leaveAt };
  }
  const want = line(target);
  const liveNow = LIVE.has(target.k);
  if (s.shown === null) {
    const askedAt = s.askedAt ?? now;
    if (quietIfShort(target.k, false) && now < askedAt + SETTLE_MS) {
      if (meanwhile) return { s: { shown: meanwhile, line: line(meanwhile), lineAt: now, runAt: now, live: LIVE.has(meanwhile.k), goneAt: null, leavingAt: null, askedAt }, wake: Math.max(now + HOLD_MS, askedAt + SETTLE_MS) };
      return { s: s.askedAt === askedAt ? s : { ...s, askedAt }, wake: askedAt + SETTLE_MS };
    }
    return { s: { shown: target, line: want, lineAt: now, runAt: now, live: liveNow, goneAt: null, leavingAt: null, askedAt: null }, wake: null };
  }
  // A phase came back while the bar waited to leave or was leaving: the same run goes on, in the same element.
  const base: SteadyState<P> = s.goneAt !== null || s.leavingAt !== null ? { ...s, goneAt: null, leavingAt: null } : s;
  if (want === base.line) {
    // The same line: nothing waits (the host draws the target's own facts under it, see useSteadyPhase). What it says is kept, so a
    // line held over or leaving is the last one drawn, never an earlier step. Compared by content: the host makes a new target each time.
    const same = JSON.stringify(base.shown) === JSON.stringify(target);
    const next = same && base.askedAt === null && (base.live || !liveNow) ? base : { ...base, shown: same ? base.shown : target, askedAt: null, live: base.live || liveNow };
    return { s: next, wake: null };
  }
  const askedAt = quietIfShort(target.k, base.live) ? base.askedAt ?? now : null;
  const switchAt = AT_ONCE.has(target.k) ? now : Math.max(base.lineAt + HOLD_MS, askedAt === null ? 0 : askedAt + SETTLE_MS);
  if (now >= switchAt) {
    return { s: { ...base, shown: target, line: want, lineAt: now, live: base.live || liveNow, askedAt: null }, wake: null };
  }
  return { s: base.askedAt === askedAt ? base : { ...base, askedAt }, wake: switchAt };
}

/** The bar's phase, steady (see the head of this file). `leaving`: the bar's last moments, while its collapse plays. `drop`: it goes at
 *  once, no leave (another pinned row takes its place). While the target asks for the line shown, the target itself is drawn (its
 *  step, its own facts); a line held over is drawn as it was shown. Timers only while a change is pending. */
export function useSteadyPhase<P extends { k: string }>(target: P | null, line: (p: P) => string, drop = false, meanwhile: P | null = null): { phase: P | null; leaving: boolean } {
  const [state, setState] = useState<SteadyState<P>>(STEADY_NONE as SteadyState<P>);
  const [, wakeUp] = useReducer((n: number) => n + 1, 0);
  const { s, wake } = stepSteady(state, target, Date.now(), line, drop, meanwhile);
  // Adjusted in the render (React's pattern for state derived from props): the next render steps from here, and a step with
  // nothing new returns the same state, so this settles at once.
  if (s !== state) setState(s);
  // One timer per pending change (keyed by its time, never re-armed for the same one): a clock that does not move with the
  // timers (a test's or a frame recorder's) leaves the bar as it stands instead of re-arming for ever.
  useEffect(() => {
    if (wake === null) return undefined;
    const id = setTimeout(wakeUp, Math.max(0, wake - Date.now()) + 1);
    return () => clearTimeout(id);
  }, [wake]);
  const phase = s.shown === null ? null : target !== null && s.leavingAt === null && line(target) === s.line ? target : s.shown;
  return { phase, leaving: s.leavingAt !== null };
}
