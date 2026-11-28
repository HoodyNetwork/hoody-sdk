// The outcomes scroll into view on a new note or a new hold, never on a hold that goes or a repeat check.
import { describe, expect, it } from 'vitest';
import { NO_REVEAL, nextReveal } from './outcomesReveal';

const run = (steps: { note: object | null; holds: string[] }[]) => {
  let m = NO_REVEAL;
  return steps.map((s) => {
    const r = nextReveal(m, s.note, s.holds);
    m = r.memory;
    return r.reveal;
  });
};

describe('nextReveal', () => {
  const a = { n: 1 };
  const b = { n: 1 };
  it('a new hold reveals; one going does not; one coming back reveals again', () => {
    expect(run([{ note: null, holds: ['h1'] }, { note: null, holds: ['h1', 'h2'] }, { note: null, holds: ['h1'] }, { note: null, holds: ['h1', 'h2'] }])).toEqual([true, true, false, true]);
  });
  it('a new note reveals (a repeat with the same words is a new object); a hold going under a note does not', () => {
    expect(run([{ note: a, holds: ['h1'] }, { note: a, holds: [] }, { note: b, holds: [] }, { note: null, holds: [] }])).toEqual([true, false, true, false]);
  });
  it('the same outcomes checked twice (an effect run again) decide the same both times', () => {
    expect(run([{ note: a, holds: [] }, { note: a, holds: [] }])).toEqual([true, true]);
    expect(run([{ note: null, holds: ['h1', 'h2'] }, { note: null, holds: ['h1'] }, { note: null, holds: ['h1'] }])).toEqual([true, false, false]);
  });
});
