// Response boundaries the agent's own text collector keeps (protocol StreamText) and the reducer must keep too: a file edit a
// delegated agent reports on its own (a tool result no call announced) ends the response before it, and a review's correction
// round ends the answer under review. A refusal after either takes back only what came after it; the text before it stands.
import { describe, expect, it } from 'vitest';
import * as L from './logic';

let SEQ = 0;
const env = (type: string, data: unknown) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: env(type, data), now: 1 }) as unknown as L.Action;
const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action);
const chunk = (text: string) => frame('event.stream_chunk', { text });
const refusal = () => frame('event.error', { code: 'refusal' });
const text = (s: L.AskState) => s.segs.join('');

describe('a delegated agent: a standalone edit result is a response boundary', () => {
  it('a refusal after it (no flush between, as a delegated lead batches its flushes) keeps the progress before the edit', () => {
    const s = run(started(), chunk('Editing the config. '), frame('event.tool_result', { tool_id: 'e1', name: 'edit', is_error: false }),
      chunk('VERDICT'), refusal());
    expect(text(s)).toContain('Editing the config.');
    expect(text(s)).not.toContain('VERDICT');
  });
  it("a tool's own result after its call changes nothing (its call already bounded the response)", () => {
    const s = run(started(), chunk('Looking. '), frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }),
      frame('event.tool_result', { tool_id: 't1', is_error: false }), chunk('VERDICT'), refusal());
    expect(text(s)).toContain('Looking.');
    expect(text(s)).not.toContain('VERDICT');
  });
  it("a helper's result bounds nothing", () => {
    const s = run(started(), chunk('Part one. '), frame('event.tool_result', { tool_id: 'h1', helper_id: 'x', is_error: false }), chunk('VERDICT'), refusal());
    expect(text(s)).not.toContain('VERDICT');
  });
});

describe("a review's correction round is a response boundary", () => {
  const correcting = () => frame('event.auto_review', { turn_id: 'T1', task_id: 'task_A', state: 'correcting', round: 1, answer: 'provisional' });
  it('a refused correction (no flush between) keeps the answer under review, with the steps', () => {
    const s = run(started(), chunk('The first answer.'), correcting(), chunk('VERDICT'), refusal());
    expect(text(s)).toContain('The first answer.');
    expect(text(s)).not.toContain('VERDICT');
  });
});
