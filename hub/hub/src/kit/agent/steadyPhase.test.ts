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

  it('a bar that has to stand says something else until the catch-up has lasted, and leaves like any other', () => {
    const none = STEADY_NONE as SteadyState, at = (s: SteadyState, target: BarPhase | null, t: number) => stepSteady(s, target, t, workWord, false, thinking);
    const first = at(none, catching, 0);
    expect([first.s.line, first.wake]).toEqual(['sv.work.thinking', SETTLE_MS]);
    expect(at(first.s, catching, SETTLE_MS - 10).s).toBe(first.s);
    expect(at(first.s, catching, SETTLE_MS).s.line).toBe('sv.work.catchingUp');
    const gone = at(first.s, null, 100);
    expect([gone.s.line, gone.wake]).toEqual(['sv.work.thinking', SHOW_MS]);
    expect(at(gone.s, null, SHOW_MS).s.leavingAt).toBe(SHOW_MS);
  });

  it('a catch-up during live work is said once it has lasted SETTLE_MS, counted from when it began', () => {
    const seen = play([[0, sending], [800, thinking], [1100, catching], [4000, writing]], 6000);
    expect(seen.map((x) => [x.t, x.line])).toEqual([[0, 'sv.work.sending'], [800, 'sv.work.thinking'], [1100 + SETTLE_MS, 'sv.work.catchingUp'], [4000, 'sv.work.writing']]);
    // A line that waited for its hold just before it gives it no head start.
    expect(play([[0, thinking], [100, step], [500, catching]], 3000).at(-1)).toMatchObject({ t: 500 + SETTLE_MS, line: 'sv.work.catchingUp' });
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

  it('a chat that opens catching up says so only where it lasts: a quick answer shows no line at all', () => {
    expect(play([[0, catching], [SETTLE_MS - 10, null]], 4000)).toEqual([{ t: 0, line: null, leaving: false }]);
    const seen = play([[0, catching], [2500, thinking]], 4000);
    expect(seen.map((x) => [x.t, x.line])).toEqual([[0, null], [SETTLE_MS, 'sv.work.catchingUp'], [2500, 'sv.work.thinking']]);
    // Asked again later: the time counts from there.
    expect(play([[0, catching], [1000, null], [1200, catching]], 4000).at(-1)).toMatchObject({ t: 1200 + SETTLE_MS, line: 'sv.work.catchingUp' });
    // Work that begins meanwhile is said at once.
    expect(play([[0, catching], [400, thinking]], 1000)).toEqual([{ t: 0, line: null, leaving: false }, { t: 400, line: 'sv.work.thinking', leaving: false }]);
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
