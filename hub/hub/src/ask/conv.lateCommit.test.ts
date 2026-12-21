// A follow-up whose commitment this page learns only from its request's receipt after the turn ended: where it reached the turn is not
// known, and never after the turn's final answer. It is drawn, and the final answer stays the turn's last part: finished, its own Copy
// and export, never moved into an earlier part. Its frame (live or replayed) places it in the stream's order instead: a split there.
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import type * as L from './logic';

let SEQ = 0;
const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } }, now: 1 }) as unknown as L.Action;
const user = (id: string, via: C.Via): C.UserMsg => ({ id, text: 'msg ' + id, at: 0, key: 'k' + id, via, state: 'sent', reason: '', turnId: via === 'turn' ? 'T1' : null, commandId: via === 'command' ? 'c' + id : null });

function ended(): C.Conv {
  let c = C.addUser(C.addUser(C.emptyConv('s1'), user('u0', 'turn')), user('f1', 'command'));
  c = C.addTurn(c, { turnId: 'T1', user: 'u0', now: 0 });
  c = C.onTurn(c, frame('event.stream_chunk', { text: 'Looking. ' }));
  c = C.onTurn(c, frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }));
  c = C.onTurn(c, frame('event.tool_result', { tool_id: 't1', is_error: false }));
  c = C.onTurn(c, frame('event.stream_chunk', { text: 'The final answer.' }));
  return C.onTurn(c, { type: 'receipt', body: { turn_id: 'T1', state: 'completed' } });
}
const replies = (c: C.Conv) => C.blocks(c, 1).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');

describe('a follow-up committed after its turn ended', () => {
  it('its final answer stays the last part, finished; the follow-up is drawn', () => {
    const before = replies(ended()).map((b) => [b.text, b.final]);
    const c = C.commitIntoTurn(ended(), 'f1', { late: true });
    expect(replies(c).map((b) => [b.text, b.final])).toEqual(before);
    expect(replies(c).at(-1)).toMatchObject({ text: 'The final answer.', final: true });
    expect(C.blocks(c, 1).some((b) => b.k === 'user' && b.msg.id === 'f1')).toBe(true);
    expect(c.users.f1?.state).toBe('sent');
  });
  it('the same after its end frame alone (no receipt yet)', () => {
    let c = C.addUser(C.addUser(C.emptyConv('s1'), user('u0', 'turn')), user('f1', 'command'));
    c = C.addTurn(c, { turnId: 'T1', user: 'u0', now: 0 });
    c = C.onTurn(c, frame('event.stream_chunk', { text: 'The final answer.' }));
    c = C.onTurn(c, frame('event.agent_done', { outcome: 'completed' }));
    c = C.commitIntoTurn(c, 'f1', { late: true });
    expect(replies(c).map((b) => [b.text, b.final])).toEqual([['The final answer.', true]]);
  });
  it('drawn just before the final answer, after the steps', () => {
    const bs = C.blocks(C.commitIntoTurn(ended(), 'f1', { late: true }), 1);
    const at = (k: string, id?: string) => bs.findIndex((b) => b.k === k && (id === undefined || (b.k === 'user' && b.msg.id === id)));
    expect(at('trail')).toBeLessThan(at('user', 'f1'));
    expect(at('user', 'f1')).toBeLessThan(at('reply'));
  });
  it('its frame (live or replayed) places it in the stream order: the turn splits there, as before', () => {
    const c = C.commitIntoTurn(ended(), 'f1');
    expect(C.current(c)!.marks.map((m) => m.late)).toEqual([undefined]);
    expect(C.current(c)!.s.segs.at(-1)).toBe('');
  });
});
