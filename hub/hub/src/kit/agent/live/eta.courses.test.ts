// How often the time left was right: made-up courses of 30 tasks run through the whole engine, each range a person could have read
// held against the task's real end. The numbers are printed, and the rule is held: at least 6 of 10 right, or nothing is shown.
import { describe, expect, it } from 'vitest';
import { holds, replay, trusted, type Left } from './eta';
import { createLiveEngine, type LiveDeps, type LiveInput, type PastTask } from './engine';

/** A made-up generator with a fixed start, so each run draws the same tasks. */
function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const TITLES = ['Fix the login', 'Write an article', 'Build the website', 'Translate the text', 'Make a logo'];
/** The usual minutes of each kind. */
const USUAL = [8, 5, 25, 3.5, 14];
const bell = (roll: () => number): number => (roll() + roll() + roll() + roll() - 2) / 0.577;

interface Course {
  name: string;
  minutes(kind: number, roll: () => number): number;
  steps?: boolean;
  /** The share of tasks that must get a time at all. With five kinds and four earlier tasks of a kind needed, about 10 of 30 tasks
   *  can have one without steps. */
  least: number;
}
const COURSES: Course[] = [
  { name: 'alike', minutes: (k, r) => USUAL[k]! * Math.exp(0.25 * bell(r)), least: 0.25 },
  { name: 'far apart', minutes: (k, r) => USUAL[k]! * Math.exp(0.5 * bell(r)), least: 0.1 },
  { name: 'some three times as long', minutes: (k, r) => USUAL[k]! * Math.exp(0.25 * bell(r)) * (r() < 0.15 ? 3 : 1), least: 0.15 },
  { name: 'in steps', minutes: (k, r) => USUAL[k]! * Math.exp(0.6 * bell(r)), steps: true, least: 0.6 },
  { name: 'without any order', minutes: (_, r) => Math.exp(r() * Math.log(150)), least: 0 },
];

interface Tally { shown: number; right: number; changes: number; ups: number; tasks: number; withTime: number }
const NOTHING: Tally = { shown: 0, right: 0, changes: 0, ups: 0, tasks: 0, withTime: 0 };
const top = (l: Left): number => (l.kind === 'about' ? l.m : l.kind === 'late' ? 0 : l.kind === 'over' ? Infinity : l.hi);
const STEPS = 6;

/** 30 tasks one after the other, one look each 15 seconds. */
function runCourse(c: Course, seed: number, tasks = 30): Tally {
  const roll = dice(seed);
  let now = Date.UTC(2026, 11, 25, 8), notes: string | null = null;
  const deps: LiveDeps = {
    now: () => now, today: () => '2026-12-25', on: () => true, visible: () => true, used: () => null,
    book: { read: () => null, write: () => true }, notes: { read: () => notes, write: (x) => { notes = x; return true; } }, alone: async (fn) => fn(), ask: null,
  };
  const e = createLiveEngine(deps);
  const past: PastTask[] = [];
  const out: Tally = { ...NOTHING, tasks };
  for (let i = 0; i < tasks; i++) {
    const kind = Math.floor(roll() * TITLES.length), title = TITLES[kind]!, minutes = Math.max(0.5, c.minutes(kind, roll)), start = now;
    const share = Array.from({ length: STEPS }, () => 0.5 + roll()), sum = share.reduce((a, b) => a + b, 0);
    let before: Left | null = null, had = false;
    for (; now - start < minutes * 60_000; now += 15_000) {
      const ran = (now - start) / 60_000;
      let done = 0;
      for (let acc = 0; done < STEPS - 1 && acc + (share[done]! / sum) * minutes <= ran; done++) acc += (share[done]! / sum) * minutes;
      const input: LiveInput = {
        bot: 'b', task: `t${i}`, title, startedAt: start, step: { kind: 'tool', tool: 'read_file', since: start }, past, onScreen: true,
        ...(c.steps ? { steps: { done, total: STEPS, since: start } } : {}),
      };
      const left: Left | null = e.look(input).eta?.left ?? null;
      if (left && JSON.stringify(left) !== JSON.stringify(before)) {
        if (left.kind !== 'late') {
          out.shown++;
          had = true;
          if (holds(left, minutes - ran)) out.right++;
        }
        if (before) {
          out.changes++;
          if (top(left) > top(before)) out.ups++;
        }
        before = left;
      }
    }
    if (had) out.withTime++;
    past.unshift({ id: `t${i}`, title, minutes });
    now += 60_000;
  }
  return out;
}
const sum = (a: Tally, b: Tally): Tally => ({ shown: a.shown + b.shown, right: a.right + b.right, changes: a.changes + b.changes, ups: a.ups + b.ups, tasks: a.tasks + b.tasks, withTime: a.withTime + b.withTime });

describe('how often it was right, over 10 courses of 30 tasks each', () => {
  it.each(COURSES)('$name', (c) => {
    const t = Array.from({ length: 10 }, (_, i) => runCourse(c, i + 1)).reduce(sum, NOTHING);
    const pct = (a: number, b: number): string => `${b ? Math.round((100 * a) / b) : 0}%`;
    // eslint-disable-next-line no-console -- the measure itself, for the reader of a run
    console.log(`live status time, "${c.name}": ${t.right} of ${t.shown} ranges right (${pct(t.right, t.shown)}); ${t.withTime} of ${t.tasks} tasks had one (${pct(t.withTime, t.tasks)}); ${(t.changes / Math.max(1, t.withTime)).toFixed(1)} changes in a task; ${t.ups} rises`);
    expect(t.withTime / t.tasks).toBeGreaterThanOrEqual(c.least);
    // At most one rise in a task.
    expect(t.ups).toBeLessThanOrEqual(t.withTime);
    // Times without any order cannot be foretold: nearly always nothing is said.
    if (c.least === 0) expect(t.withTime / t.tasks).toBeLessThan(0.15);
    else expect(t.right / t.shown).toBeGreaterThanOrEqual(0.6);
  });
  it('the replay rule hides earlier tasks that do not foretell each other', () => {
    expect(trusted(replay([10, 11, 9, 10, 12]))).toBe(true);
    expect(trusted(replay([1, 200, 6, 45, 2, 400]))).toBe(false);
  });
});
