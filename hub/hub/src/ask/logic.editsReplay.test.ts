// A new history's backlog that replays a file edit this page already has: the edit stays in the turn's edits (Details > Edits, the
// reply's changed-file count) exactly once, with its outcome.
import { describe, expect, it } from 'vitest';
import * as L from './logic';

let SEQ = 0;
const env = (inc: string, type: string, data: unknown) => ({ seq: ++SEQ, incarnation: inc, turn_id: 'T1', event: { type, data } });
const frame = (inc: string, type: string, data: unknown, backlog = false) =>
  ({ type: 'frame', name: type.slice(6), data: env(inc, type, data), now: 1, ...(backlog ? { backlog: true } : {}) }) as unknown as L.Action;
const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
const EDIT = { path: 'src/app.ts', old_string: 'let x = 1', new_string: 'let x = 2' };

describe('a known edit replayed by a new history', () => {
  it('keeps the edit, once, with its outcome', () => {
    let s = run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action,
      frame('i1', 'event.tool_call', { tool_id: 'e1', name: 'edit_file', summary: 'src/app.ts', arguments: EDIT }),
      frame('i1', 'event.tool_result', { tool_id: 'e1', is_error: false }),
      frame('i1', 'event.stream_chunk', { text: 'Changed it.' }));
    expect(s.edits.map((e) => [e.path, e.ok])).toEqual([['src/app.ts', true]]);
    SEQ = 1;
    s = run(s,
      frame('i2', 'event.tool_call', { tool_id: 'e1', name: 'edit_file', summary: 'src/app.ts', arguments: EDIT }, true),
      frame('i2', 'event.tool_result', { tool_id: 'e1', is_error: false }, true),
      frame('i2', 'event.stream_chunk', { text: 'Changed it.' }, true),
      { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' } } as unknown as L.Action);
    expect(s.edits.map((e) => [e.path, e.ok])).toEqual([['src/app.ts', true]]);
  });
});
