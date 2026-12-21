// An old history's unsettled copy of a filtered response goes with that response, word for word; text at or below the accepted floor
// never does: a later response that repeats accepted words, filtered, never erases the accepted copy.
import { describe, expect, it } from 'vitest';
import * as L from './logic';

const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action);
const history = (inc: string, first: number) => {
  let n = first - 1;
  return {
    f: (type: string, data: unknown, backlog = false) =>
      ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: inc, turn_id: 'T1', event: { type, data } }, now: 1, ...(backlog ? { backlog: true } : {}) }) as unknown as L.Action,
    skip: () => { n++; },
  };
};
const lagged = { type: 'frame', name: 'lagged', data: { code: 'replay_gap' }, now: 1 } as unknown as L.Action;
const CALL = { tool_id: 'k', name: 'bash', summary: '$ ls' };
const FLUSH = { input_tokens: 3, output_tokens: 2, cache_read_tokens: 0, cache_creation_tokens: 0 };
const FILTERED = { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY };

describe("an old history's copy of a filtered response", () => {
  it('never takes accepted text: a later filtered response with the same words leaves the accepted copy', () => {
    const a = history('i1', 1);
    // (Checking. streams; its flush is lost in a gap; the tool call after it accepts it)
    let s = run(started(), a.f('event.stream_chunk', { text: 'Checking. ' }), lagged);
    a.skip();
    s = run(s, a.f('event.tool_call', CALL), a.f('event.tool_result', { tool_id: 'k', is_error: false }));
    expect(s.acceptedTo?.replyLen).toBe('Checking. '.length);
    // (a new history before any replay covered the gap: the stretch is the old history's now)
    const b = history('i2', 2);
    s = run(s, b.f('event.stream_chunk', { text: 'Checking. ' }, true), b.f('event.tool_call', CALL, true), b.f('event.tool_result', { tool_id: 'k', is_error: false }, true),
      { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    // (the next response repeats the words and is filtered)
    s = run(s, b.f('event.stream_chunk', { text: 'Checking. ' }), b.f('event.stream_done', FLUSH), b.f('event.retry', FILTERED));
    expect(s.segs[0]).toBe('Checking. ');
  });

  // The shape drawn at random: an answer of 1 to 3 chunks (repeated words among them), its flush lost in a gap, an accepting event
  // after it (a tool call, an output-limit continuation, a delegated edit's result), a reattach before or after a recovery that does
  // not cover the gap, the new history's backlog, then a response repeating the answer's words, flushed, and its filtered retry
  // (live, or its flush lost too). The accepted answer is always there once; the verdict never is a second time.
  it('a generated sweep of the shape: accepted text that a filtered response repeats is never erased', () => {
    const fails: string[] = [];
    let ran = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      let x = seed * 2654435761 >>> 0;
      const rnd = (n: number) => { x = (x * 1103515245 + 12345) >>> 0; return (x >>> 8) % n; };
      const words = ['Checking. ', 'ok ', 'ok ', '12', '10 ms', '\n'];
      const answer = Array.from({ length: 1 + rnd(3) }, () => words[rnd(words.length)] as string);
      const text = answer.join('');
      if (!text.trim()) continue;
      const a = history('i1', 1);
      let s = started();
      for (const w of answer) s = run(s, a.f('event.stream_chunk', { text: w }));
      s = run(s, lagged);
      a.skip();
      const how = rnd(3);
      s = run(s, how === 0 ? a.f('event.tool_call', CALL) : how === 1 ? a.f('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: 'output limit reached; continuing' })
        : a.f('event.tool_result', { tool_id: 'e1', name: 'edit', is_error: false }));
      if (how === 0) s = run(s, a.f('event.tool_result', { tool_id: 'k', is_error: false }));
      const floor = s.acceptedTo?.replyLen ?? 0;
      if (floor < text.length) continue;
      const b = history('i2', 2);
      for (const w of answer) s = run(s, b.f('event.stream_chunk', { text: w }, true));
      // (the new history's journal: the answer and what accepted it)
      s = run(s, how === 0 ? b.f('event.tool_call', CALL, true) : how === 1 ? b.f('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: 'output limit reached; continuing' }, true)
        : b.f('event.tool_result', { tool_id: 'e1', name: 'edit', is_error: false }, true));
      if (how === 0) s = run(s, b.f('event.tool_result', { tool_id: 'k', is_error: false }, true));
      s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
      ran++;
      for (const w of answer) s = run(s, b.f('event.stream_chunk', { text: w }));
      if (rnd(2)) s = run(s, b.f('event.stream_done', FLUSH)); else { s = run(s, lagged); b.skip(); }
      s = run(s, b.f('event.retry', FILTERED));
      // (the accepted copy, where it was: before the step that followed it; a replayed copy elsewhere does not stand for it)
      if (!(s.segs[0] ?? '').startsWith(text)) fails.push(`seed ${seed}: ${JSON.stringify(answer)} how=${how} -> ${JSON.stringify(s.segs)}`);
    }
    // (most seeds reach the shape: a draw whose answer is blank or not accepted is skipped)
    expect(ran).toBeGreaterThan(1000);
    expect(fails.slice(0, 5).join('\n')).toBe('');
  });

  it('still goes when nothing of it was accepted (the old copy of the filtered response itself)', () => {
    const a = history('i1', 1);
    let s = run(started(), a.f('event.stream_chunk', { text: 'Maybe filtered. ' }), lagged);
    a.skip();
    const b = history('i2', 2);
    s = run(s, b.f('event.stream_chunk', { text: 'Maybe filtered. ' }, true), { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action,
      b.f('event.stream_done', FLUSH), b.f('event.retry', FILTERED));
    expect(s.segs.join('')).not.toContain('Maybe filtered.');
  });
});
