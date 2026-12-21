// An ended turn that a new history's backlog replays (a reattach after the receipt) is read in that history: its incarnation, the
// histories left behind and its epoch move with the late text, so the backlog's frames run the reattach once, not on every frame,
// and keep the response boundaries between them. Driven through the real store the way the engine's onFrame does.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import { ConversationStore } from './conversation';
import * as L from './logic';

const T = 'turn-0001';
const A = 'inc-aaaa', B = 'inc-bbbb';
const mk = (inc: string, seq: number, type: string, data: Record<string, unknown>) =>
  ({ session_id: 's1', seq, incarnation: inc, turn_id: T, event: { type, data } });
function feed(st: ConversationStore, e: ReturnType<typeof mk>, backlog: boolean): void {
  if (!st.merge({ kind: 'frame', env: e, historical: backlog } as any)) return;
  st.merge({ kind: 'turn', id: e.turn_id, action: { type: 'frame', name: e.event.type.slice(6), data: e, now: 1, ...(backlog ? { backlog: true as const } : {}) } } as any);
}
const control = (st: ConversationStore, name: string, data: Record<string, unknown>) =>
  st.merge({ kind: 'turn', id: undefined, action: { type: 'frame', name, data, now: 1 } } as any);
const receipt = (st: ConversationStore) => st.merge({ kind: 'receipt', id: T, body: { turn_id: T, state: 'completed' }, now: 1 } as any);
const finalReply = (st: ConversationStore) =>
  (C.blocks(st.view, 1) as any[]).filter((b) => b.k === 'reply' && b.final).map((b) => b.text).join('|');
const chunk = (text: string) => ['event.stream_chunk', { text }] as const;
const done = () => ['event.stream_done', { input_tokens: 10, output_tokens: 5 }] as const;

/** History A: the opening, "Looking. " and a tool step; the turn ends by its receipt; the stream lags; history B's backlog replays
 *  the turn, then `rest`. */
function play(rest: (readonly [string, Record<string, unknown>])[]): ConversationStore {
  const st = new ConversationStore('s1');
  let a = 0;
  feed(st, mk(A, ++a, 'event.user_echo', { text: 'do it' }), false);
  feed(st, mk(A, ++a, ...chunk('Looking. ')), false);
  feed(st, mk(A, ++a, 'event.tool_call', { tool_id: 'tc1', name: 'bash', summary: 'ls' }), false);
  feed(st, mk(A, ++a, 'event.tool_result', { tool_id: 'tc1', output: 'x', is_error: false }), false);
  receipt(st);
  control(st, 'lagged', { code: 'replay_gap' });
  let b = 0;
  const bk: (readonly [string, Record<string, unknown>])[] = [
    ['event.user_echo', { text: 'do it' }], chunk('Looking. '),
    ['event.tool_call', { tool_id: 'tc1', name: 'bash', summary: 'ls' }], ['event.tool_result', { tool_id: 'tc1', output: 'x', is_error: false }],
    ...rest,
  ];
  for (const [ty, d] of bk) feed(st, mk(B, ++b, ty, d), true);
  control(st, 'replay_boundary', { incarnation: B, max_seq: b });
  return st;
}

describe("an ended turn replayed by a new history's backlog", () => {
  it('a stalled first request redone after the reattach: its partial text never stays in the final answer', () => {
    const st = play([chunk('STALLED PARTIAL '), ['event.stream_done', { retired: true, input_tokens: 0, output_tokens: 0 }],
      ['event.retry', { attempt: 1, max_retries: 3, wait_secs: 1, reason: 'stream stalled' }], chunk('Final answer.'), done(), ['event.agent_done', { outcome: 'completed' }]]);
    expect(finalReply(st)).toBe('Final answer.');
    expect(st.identified.get(T)?.s.inc).toBe(B);
  });

  it("a filtered response's draft redone after the reattach: only the real answer is final", () => {
    const st = play([chunk('FILTERED DRAFT. '), done(), ['event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY }],
      chunk('Real answer.'), done(), ['event.agent_done', { outcome: 'completed' }]]);
    expect(finalReply(st)).toBe('Real answer.');
  });

  it('an ordinary answer is unchanged', () => {
    const st = play([chunk('Final answer.'), done(), ['event.agent_done', { outcome: 'completed' }]]);
    expect(finalReply(st)).toBe('Final answer.');
  });
});
