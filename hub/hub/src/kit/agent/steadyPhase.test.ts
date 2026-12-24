// The working bar's steady phase (steadyPhase.ts): it appears once, its line changes in place and never faster than it can be
// read, a read that files the turn never flips it back to "Catching up", and it leaves once, after its leave.
import { describe, expect, it } from 'vitest';
import { HOLD_MS, LEAVE_MS, LINGER_MS, SETTLE_MS, SHOW_MS, STEADY_NONE, stepSteady, type BarPhase, type SteadyState } from './steadyPhase';
import { workWord } from './SessionView';

const sending: BarPhase = { k: 'sending' };
const thinking: BarPhase = { k: 'working', doing: 'thinking' };
const step: BarPhase = { k: 'working', step: { verb: 'Run', summary: 'npm test' } };
const step2: BarPhase = { k: 'working', step: { verb: 'Read', summary: 'a.ts' } };
const writing: BarPhase = { k: 'working', writing: true };
const catching: BarPhase = { k: 'catching_up' };
const reconnecting: BarPhase = { k: 'reconnecting' };
const stopping: BarPhase = { k: 'stopping' };

/** Plays targets at times (ms) through stepSteady, waking it when it asks, and gives what the bar showed at each step. */
function play(script: readonly [number, BarPhase | null][], until: number, drop?: (t: number) => boolean) {
  let s = STEADY_NONE as SteadyState;
  let wake: number | null = null;
  const seen: { t: number; line: string | null; leaving: boolean }[] = [];
  let i = 0;
  let target: BarPhase | null = null;
  for (let t = 0; t <= until; t += 10) {
    let moved = false;
    while (i < script.length && (script[i] as [number, BarPhase | null])[0] <= t) { target = (script[i] as [number, BarPhase | null])[1]; i += 1; moved = true; }
    if (moved || (wake !== null && t >= wake) || drop) {
      const r = stepSteady(s, target, t, workWord, drop?.(t) ?? false);
      s = r.s;
      wake = r.wake;
    }
    const line = s.shown ? s.line : null;
    const last = seen.at(-1);
    if (!last || last.line !== line || last.leaving !== (s.leavingAt !== null)) seen.push({ t, line, leaving: s.leavingAt !== null });
  }
  return seen;
}

describe('steady working bar', () => {
  it('appears at once, with the first line', () => {
    const r = stepSteady(STEADY_NONE as SteadyState, sending, 1000, workWord);
    expect(r.s.shown).toBe(sending);
    expect(r.wake).toBeNull();
  });

  it('a bar that leaves keeps the last words drawn, never an earlier step of the same line', () => {
    const at = (n: number): BarPhase => ({ k: 'working', on: `Running nightly-check, step ${n} of 3` });
    let s = stepSteady(STEADY_NONE as SteadyState, at(1), 0, workWord).s;
    s = stepSteady(s, at(3), 1000, workWord).s;
    // The same facts in a new object change nothing (the host makes one on every drawing).
    expect(stepSteady(s, at(3), 1010, workWord).s).toBe(s);
    s = stepSteady(s, null, 1020, workWord).s;
    expect(s.shown).toEqual(at(3));
    // The run is over and the turn thinks on: the run's words do not come back.
    s = stepSteady(stepSteady(s, thinking, 1100, workWord).s, null, 1200, workWord).s;
    expect(s.shown).toEqual(thinking);
  });

  it('a line stands at least HOLD_MS: a step that ends at once does not flash its words', () => {
    const seen = play([[0, thinking], [100, step], [250, thinking], [400, writing]], 3000);
    // Thinking stands until the hold ends, then the newest line is shown (the step that came and went is never drawn).
    expect(seen.map((x) => x.line)).toEqual(['sv.work.thinking', 'sv.work.writing']);
    expect(seen[1]!.t).toBe(HOLD_MS);
  });

  it('two steps in a row are one line: nothing changes between them', () => {
    const seen = play([[0, step], [300, step2]], 2000);
    expect(seen.map((x) => x.line)).toEqual(['sv.work.step']);
  });

  it('a real catch-up during live work is said with the normal hold only (the engine says it only for a real one)', () => {
    const seen = play([[0, sending], [800, thinking], [1100, catching], [3000, writing]], 5000);
    expect(seen.map((x) => [x.t, x.line])).toEqual([[0, 'sv.work.sending'], [800, 'sv.work.thinking'], [800 + HOLD_MS, 'sv.work.catchingUp'], [3000, 'sv.work.writing']]);
  });

  it('a short "Reconnecting" during live work is not said', () => {
    const seen = play([[0, thinking], [1000, reconnecting], [2000, thinking]], 4000);
    expect(seen.map((x) => x.line)).toEqual(['sv.work.thinking']);
  });

  it('"Reconnecting" that lasts is said, once SETTLE_MS have passed', () => {
    const seen = play([[0, thinking], [1000, reconnecting]], 5000);
    expect(seen.map((x) => x.line)).toEqual(['sv.work.thinking', 'sv.work.reconnecting']);
    expect(seen[1]!.t).toBe(1000 + SETTLE_MS);
  });

  it('a chat that opens catching up says so at once (nothing live was shown)', () => {
    const seen = play([[0, catching], [2000, thinking]], 4000);
    expect(seen.map((x) => x.line)).toEqual(['sv.work.catchingUp', 'sv.work.thinking']);
    expect(seen[0]!.t).toBe(0);
  });

  it('a Stop pressed is said at once, whatever the hold', () => {
    const seen = play([[0, thinking], [100, stopping]], 1000);
    expect(seen.map((x) => [x.t, x.line])).toEqual([[0, 'sv.work.thinking'], [100, 'sv.work.stopping']]);
  });

  it('leaves once: it stands SHOW_MS, lingers LINGER_MS, then plays its leave for LEAVE_MS', () => {
    const seen = play([[0, sending], [100, null]], 3000);
    expect(seen).toEqual([
      { t: 0, line: 'sv.work.sending', leaving: false },
      { t: SHOW_MS, line: 'sv.work.sending', leaving: true },
      { t: SHOW_MS + LEAVE_MS, line: null, leaving: false },
    ]);
  });

  it('a gap between a turn and the next one (a queued message starting) keeps the same bar: no leave, no second entrance', () => {
    const seen = play([[0, thinking], [2000, null], [2000 + LINGER_MS - 50, sending], [2600, thinking]], 5000);
    expect(seen.every((x) => x.line !== null && !x.leaving)).toBe(true);
  });

  it('a phase that comes back during the leave cancels it, in the same run', () => {
    const seen = play([[0, thinking], [2000, null], [2000 + LINGER_MS + 50, writing]], 5000);
    expect(seen.map((x) => [x.line, x.leaving])).toEqual([['sv.work.thinking', false], ['sv.work.thinking', true], ['sv.work.writing', false]]);
  });

  it('drop: another row takes the place, the bar goes at once', () => {
    const seen = play([[0, thinking]], 500, (t) => t >= 200);
    expect(seen.map((x) => [x.t, x.line])).toEqual([[0, 'sv.work.thinking'], [200, null]]);
  });

  it('never flips back to an earlier line within a hold, whatever the facts do', () => {
    // Facts flicker every 50 ms between three lines for 3 s.
    const lines = [thinking, step, writing];
    const script: [number, BarPhase | null][] = [];
    for (let t = 0, i = 0; t < 3000; t += 50, i += 1) script.push([t, lines[i % 3] as BarPhase]);
    const seen = play(script, 4000);
    for (let i = 1; i < seen.length; i += 1) expect((seen[i] as { t: number }).t - (seen[i - 1] as { t: number }).t).toBeGreaterThanOrEqual(HOLD_MS);
  });
});
