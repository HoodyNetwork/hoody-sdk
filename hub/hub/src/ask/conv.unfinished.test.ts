// A reply whose turn has not ended is unfinished, whatever its caret shows: an earlier part of a running turn (a follow-up's
// boundary ends it on the page, not in the agent), a background turn's reply still being written, a reply drawn while an approval
// waits (no caret then). It carries `unfinished` from the blocks through the kit blocks, so nothing offers it as a finished answer:
// no Copy of it or of its code, and the Markdown export marks it unfinished. A turn that ended has no unfinished reply.
import { describe, expect, it } from 'vitest';
import type { ConvSnapshot } from '@kit';
import { exportMarkdown, type ExportWords } from '../pages/ai/parts/exportMd.pure';
import * as C from './conv';
import type * as L from './logic';
import { savedOf, transcript } from './saved';
import { blocksOf } from './source';

let SEQ = 0;
const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } }, now: 1 }) as unknown as L.Action;
const chunk = (text: string) => frame('event.stream_chunk', { text });
const user = (id: string, via: C.Via): C.UserMsg => ({ id, text: 'msg ' + id, at: 0, key: 'k' + id, via, state: 'sent', reason: '', turnId: via === 'turn' ? 'T1' : null, commandId: via === 'command' ? 'c' + id : null });
const W: ExportWords = {
  untitled: 'Untitled', you: 'You', assistant: 'Assistant', earlier: 'Earlier.', unfinished: 'UNFINISHED', cut: (n) => `Cut ${n}`,
  attached: (n) => n, step: { ok: 'ok', failed: 'failed', running: 'running', unknown: 'unknown' },
  decided: { once: 'o', session: 's', deny: 'd', answered: 'a', declined: 'x', elsewhere: 'e', notUsed: 'u', ended: 'n' },
};

/** A turn that wrote "First part.", took a follow-up (its commit frame in the stream: the part before it is accepted, so it draws
 *  with no caret), and writes "Second part." */
function split(): C.Conv {
  let c = C.addUser(C.addUser(C.emptyConv('s1'), user('u0', 'turn')), user('f1', 'command'));
  c = C.addTurn(c, { turnId: 'T1', user: 'u0', now: 0 });
  c = C.onTurn(c, chunk('First part.'));
  c = C.onTurn(c, frame('event.command_committed', { how: 'next_step', ids: ['cf1'], turn_id: 'T1' }));
  c = C.commitIntoTurn(c, 'f1');
  return C.onTurn(c, chunk('Second part.'));
}
const replies = (c: C.Conv) => C.blocks(c, 1).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');
const exported = (bs: readonly C.Block[], gate = false) =>
  exportMarkdown({ facts: {} as ConvSnapshot['facts'], title: 'x', gates: [], blocks: blocksOf(bs, { now: 1, gate }) }, W);

describe('a reply of a turn that has not ended is unfinished', () => {
  it('every part of a running turn, the one before a follow-up too (it shows no caret)', () => {
    const rs = replies(split());
    expect(rs.map((r) => [r.text, r.streaming, r.unfinished])).toEqual([['First part.', false, true], ['Second part.', true, true]]);
  });

  it('the export marks each part unfinished, the earlier one too', () => {
    const md = exported(C.blocks(split(), 1));
    const parts = md.split('\n## ').filter((x) => x.startsWith('Assistant'));
    expect(parts).toHaveLength(2);
    for (const p of parts) expect(p).toContain('UNFINISHED');
  });

  it('while an approval waits the caret goes, and the reply stays unfinished (kit block and export)', () => {
    const bs = C.blocks(split(), 1);
    const kit = blocksOf(bs, { now: 1, gate: true }).filter((b) => b.k === 'reply');
    expect(kit.map((b) => b.k === 'reply' && [b.streaming, b.unfinished])).toEqual([[false, true], [false, true]]);
    expect(exported(bs, true).split('\n## ').filter((x) => x.startsWith('Assistant')).every((p) => p.includes('UNFINISHED'))).toBe(true);
  });

  it("a background turn's reply before its own end is unfinished", () => {
    const c = split();
    const t = C.current(c)!;
    const bg: C.Conv = { ...c, turns: [{ ...t, background: true }] };
    expect(replies(bg).map((r) => r.unfinished)).toEqual([true, true]);
  });

  it('saved progress past the last closed turn (it may still be running) is unfinished: no code Copy, the export says so', () => {
    const body = transcript({ session_id: 's1', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1], messages: [
      { role: 'user', blocks: [{ kind: 'text', text: 'Hi' }] },
      { role: 'assistant', blocks: [{ kind: 'text', text: 'Hello.' }] },
      { role: 'user', blocks: [{ kind: 'text', text: 'Fix the build' }] },
      { role: 'assistant', blocks: [{ kind: 'text', text: 'Run this:\n\n```sh\nnpm te' }] },
    ] }, 's1');
    if (!body) throw new Error('transcript refused');
    const saved = savedOf(body, 0);
    const open = saved.progress.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');
    expect(open.map((r) => [r.final, r.unfinished])).toEqual([[false, true]]);
    // (the closed turn's answer is finished)
    const closed = saved.closed.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');
    expect(closed.map((r) => r.unfinished)).toEqual([undefined]);
    const md = exported(saved.progress);
    expect(md.split('\n## ').filter((x) => x.startsWith('Assistant')).every((p) => p.includes('UNFINISHED'))).toBe(true);
  });

  it('once the turn ended, no reply is unfinished', () => {
    const c = C.onTurn(split(), { type: 'receipt', body: { turn_id: 'T1', state: 'completed' } });
    const rs = replies(c);
    expect(rs.map((r) => r.unfinished)).toEqual([undefined, undefined]);
    expect(rs.at(-1)?.final).toBe(true);
    expect(exported(C.blocks(c, 1))).not.toContain('UNFINISHED');
  });
});
