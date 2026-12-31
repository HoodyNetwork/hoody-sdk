// A loop's name and next run come from what the agent really sends (its LoopInfo: `prompt` and `next_in_ms`). The answer
// below has the fields and types of a real one, read on a test computer: no title, no moment of the next run, no last fire.
import { describe, expect, it } from 'vitest';
import { type Call, type ReadName, loadSchedules } from './live';
import { type Caps, type RawLoop, loopRow, model } from './logic';

const REAL = {
  created_at: '2026-12-29T12:41:05Z', id: 'loop_279e7456', interval_ms: 1800000, max_runs: 50, next_in_ms: 1796540, paused: false,
  prompt: 'Check CI on main and fix a red build', realm: 'global', run_count: 0, session_id: '203e7a1f-646d-4102-97a4-0b2195ae9db7', skip_count: 0, state: 'running',
};
const NOW = Date.parse('2026-12-29T12:41:09Z');
const row = (over: object = {}, caps: Caps = {}) => loopRow({ ...REAL, ...over } as RawLoop, { caps, now: NOW });

describe('a loop as the agent lists it', () => {
  it('is named by its request and says when it runs next', () => {
    expect(row().label).toEqual({ k: 'name', name: 'Check CI on main and fix a red build' });
    expect(row().next).toEqual({ at: NOW + 1796540 });
  });

  it('counts the next run from the moment the loops were answered, not from the start of the load', async () => {
    let clock = NOW;
    const answers: Partial<Record<ReadName, () => unknown>> = {
      overview: () => ({ programs: [{ name: 'hoody-agent', status: 'running' }] }),
      loops: () => { clock = NOW + 9000; return { items: [REAL], meta: { total: 1 } }; },
    };
    const call: Call = (name) => { const a = answers[name]; return a ? Promise.resolve(a()) : Promise.reject({ status: 404 }); };
    const raw = await loadSchedules(call, () => Promise.resolve({ supported: [] }), () => clock);
    expect(raw.now).toBe(NOW);
    expect(model(raw).rows.find((r) => r.src === 'loop')?.next).toEqual({ at: NOW + 9000 + 1796540 });
  });

  it('gives no moment when the agent counts none: due now, paused, running now, over', () => {
    expect(row({ next_in_ms: 0 }).next).toEqual({ k: 'none' });
    expect(row({ next_in_ms: 0, paused: true, state: 'paused' }).next).toEqual({ k: 'paused' });
    expect(row({ next_in_ms: 0, state: 'firing' }).next).toEqual({ k: 'running' });
    expect(row({ next_in_ms: 0, state: 'ended', run_count: 50 }).next).toEqual({ k: 'ended' });
  });

  it('takes a title and a moment of the next run from an agent that sends them', () => {
    const r = row({ session_title: 'Keep main green', next_run_at: '2026-12-29T13:00:00Z' }, { loop_list_titles: true });
    expect(r.label).toEqual({ k: 'name', name: 'Keep main green' });
    expect(r.next).toEqual({ at: Date.parse('2026-12-29T13:00:00Z') });
  });

  it('names a long request by its beginning, on one line, and an empty one as before', () => {
    const name = (prompt: string) => { const l = row({ prompt }).label; return 'name' in l ? l.name : l.k; };
    expect(name('  Check CI\n\n on main ')).toBe('Check CI on main');
    const long = name('word '.repeat(100));
    expect(long).toMatch(/^(?:word )+word…$/);
    expect(long.length).toBeLessThanOrEqual(81);
    expect(name(' ')).toBe('loop');
  });
});
