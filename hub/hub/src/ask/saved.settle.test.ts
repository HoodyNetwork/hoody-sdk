// The saved answer that settles an answer this page could not check: only for a turn the read proves the record holds as the agent
// saved it, found by its id among the read's turn ids (parallel to the boundaries). Anything missing or contradictory settles nothing.
import { describe, expect, it } from 'vitest';
import { savedAnswer } from './conv';
import { provenTurns, savedOf, transcript, turnIds } from './saved';

const u = (text: string) => ({ role: 'user', blocks: [{ kind: 'text', text }] });
const a = (text: string) => ({ role: 'assistant', blocks: [{ kind: 'text', text }] });
const wire = (o: Record<string, unknown> = {}) => ({
  session_id: 's1', after_turn: 0, turns_total: 2, turns_returned: 2, turn_boundaries: [1, 3],
  messages: [u('one'), a('first answer'), u('two'), a('second answer')], turn_boundary_ids: ['T1', 'T2'], saved_turns: { T1: 1, T2: 4 }, ...o,
});
const read = (body: Record<string, unknown>) => { const t = transcript(body, 's1')!; return savedOf(t, 0, provenTurns(body, t), turnIds(body, t)); };

describe('turnIds', () => {
  it('the ids parallel to the boundaries; none when missing, mis-sized or not strings', () => {
    const t = transcript(wire(), 's1')!;
    expect(turnIds(wire(), t)).toEqual(['T1', 'T2']);
    expect(turnIds(wire({ turn_boundary_ids: undefined }), t)).toEqual([]);
    expect(turnIds(wire({ turn_boundary_ids: ['T1'] }), t)).toEqual([]);
    expect(turnIds(wire({ turn_boundary_ids: ['T1', 2] }), t)).toEqual([]);
  });
});

describe('savedAnswer', () => {
  it("a proven turn's saved answer, found by its id", () => {
    const saved = read(wire());
    expect(savedAnswer(saved, 'T2')).toBe('second answer');
    expect(savedAnswer(saved, 'T1')).toBe('first answer');
  });
  it('an empty boundary before the first turn: each id still gets its own answer, never its neighbour\'s', () => {
    const saved = read(wire({ turns_total: 3, turns_returned: 3, turn_boundaries: [-1, 1, 3], turn_boundary_ids: ['T0', 'T1', 'T2'], saved_turns: { T0: 1, T1: 1, T2: 4 } }));
    expect(savedAnswer(saved, 'T1')).toBe('first answer');
    expect(savedAnswer(saved, 'T2')).toBe('second answer');
    expect(savedAnswer(saved, 'T0')).toBeUndefined();
  });
  it('nothing for a turn the read does not prove, an unknown id, no ids, or no record', () => {
    expect(savedAnswer(read(wire({ saved_turns: { T1: 1 } })), 'T2')).toBeUndefined();
    expect(savedAnswer(read(wire()), 'T9')).toBeUndefined();
    expect(savedAnswer(read(wire({ turn_boundary_ids: undefined })), 'T2')).toBeUndefined();
    expect(savedAnswer(undefined, 'T2')).toBeUndefined();
    expect(savedAnswer(read(wire()), null)).toBeUndefined();
  });
});

// Generated transcripts: empty boundaries (before the first turn, between turns, repeated), several ids, an id that owns more than one
// boundary, follow-ups inside a turn, every answer a distinct token. The answer settled for an id is exactly the last answer of its
// own boundary's span; an id with no span of its own, or with more than one boundary, settles nothing.
describe('savedAnswer over generated transcripts', () => {
  function rng(seed: number) {
    let x = seed >>> 0;
    return (n: number) => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); };
  }
  it('settles each id with its own answer, or with nothing when its boundary is ambiguous', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 2000; seed++) {
      const r = rng(seed);
      const messages: unknown[] = [], bounds: number[] = [], ids: string[] = [], want = new Map<string, string | undefined>();
      let ans = 0;
      const turns = 1 + r(5);
      for (let i = 0; i < turns; i++) {
        const id = r(6) === 0 && ids.some(Boolean) ? ids.filter(Boolean)[r(ids.filter(Boolean).length)]! : r(8) === 0 ? '' : 'T' + i;
        let last: string | undefined;
        if (r(4) !== 0) {
          // (a turn of its own: a prompt and an answer, sometimes a follow-up and its answer too)
          for (let k = 0; k < 1 + (r(3) === 0 ? 1 : 0); k++) { last = 'ANS' + ++ans; messages.push(u('ask ' + i + '.' + k), a(last)); }
        }
        bounds.push(messages.length - 1);
        if (id) want.set(id, want.has(id) ? undefined : last);
        ids.push(id);
      }
      const proven = Object.fromEntries(ids.filter(Boolean).map((x) => [x, 1]));
      const body = { session_id: 's1', after_turn: 0, turns_total: bounds.length, turns_returned: bounds.length, turn_boundaries: bounds, messages, turn_boundary_ids: ids, saved_turns: proven };
      const t = transcript(body, 's1');
      if (!t) continue;
      const saved = savedOf(t, 0, provenTurns(body, t), turnIds(body, t));
      for (const [id, w] of want) {
        const got = savedAnswer(saved, id);
        if (got !== w) bad.push(`seed ${seed} ${id}: want ${w} got ${got} (bounds ${JSON.stringify(bounds)} ids ${JSON.stringify(ids)})`);
      }
    }
    expect(bad.slice(0, 8).join('\n')).toBe('');
  });
});
