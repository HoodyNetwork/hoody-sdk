// Checks what the UI can infer from a saved transcript.
import { describe, expect, it } from 'vitest';
import { transcript, savedOf } from './saved';
import { blocksOf } from './source';
import { COMPACTION_SUMMARY_PREFIX } from './conv';

const text = (role: string, value: string) => ({ role, blocks: [{ kind: 'text', text: value }] });
const body = {
  session_id: 'one', after_turn: 0, turns_returned: 2, turns_total: 2, turn_boundaries: [1, 3],
  messages: [text('user', 'print this'), text('assistant', '[response failed: context_overflow]'),
    text('user', 'again'), text('assistant', 'Here:\n\n[response failed: context_overflow]')],
};
describe('full transcript observations', () => {
  it.each([
    { session_id: 'another' }, { after_turn: 1 }, { turns_returned: 0 }, { turns_total: 3 },
    { truncated: true }, { has_more: true }, { messages: null }, { turn_boundaries: null },
    ...[[0, -1], [-2, 1], [1.5, 2], [1, 4], [1, '3']].map(turn_boundaries => ({ turn_boundaries })),
    ...[{}, { role: 'unknown', blocks: [] }, { role: 'user', blocks: [{ kind: 'text' }] },
      { role: 'assistant', blocks: [{ kind: 'tool_use' }] }].map(m => ({ messages: [m, ...body.messages.slice(1)] })),
  ])('rejects inconsistent or incomplete data %#', patch => {
    expect(transcript({ ...body, ...patch }, 'one')).toBeNull();
  });
  it.each([[-1, -1], [-1, 1], [1, 1], [3, 3]])('honors empty projections %i and %i', (a, b) => {
    const s = savedOf(transcript({ ...body, turn_boundaries: [a, b] }, 'one')!, 0);
    expect(s.cuts).toEqual([]);
    expect(s.closed.length + s.progress.length).toBe(4);
    expect(s.closed).toHaveLength(b + 1);
  });
  it.each(['rate_limited', 'context_overflow', 'unknown', 'invalid_key', ''])('projects a closing code without changing the record for %s', code => {
    const value = 'Here:\n\n[response failed: ' + code + ']';
    const s = savedOf(transcript({ ...body, messages: [...body.messages.slice(0, 3), text('assistant', value)] }, 'one')!, 0);
    expect(s.closed.filter(b => b.k === 'reply').map(b => b.text)).toEqual(['[response failed: context_overflow]', value]);
    expect(blocksOf(s.closed).filter(b => b.k === 'reply').map(b => b.text)).toEqual([code ? 'Here:' : value]);
    expect(s.closed.some(b => b.k === 'outcome')).toBe(false);
  });
  it('does not guess whether a prefix was typed, echoed or generated', () => {
    const words = COMPACTION_SUMMARY_PREFIX + 'A direct quote';
    const s = savedOf(transcript({ ...body, messages: [text('user', words), ...body.messages.slice(1)] }, 'one')!, 0);
    expect(blocksOf(s.closed)[0]).toMatchObject({ k: 'summary', text: words });
  });
});
