// Vitest: the whole call behind a Bot's approval is taken from the Bot's session only for the very approval the Bot's read names
// (id and generation), and the Bot's own line counts as cut when the agent says so or, for an agent that does not say, when it ends
// in "…" at the limit.
import { describe, expect, it } from 'vitest';
import { rowOf, viewOf } from './data';
import { firstLines, gateReadOf, gateWholeOf, lineCut, lineTool } from './gateWhole';

const p = { sid: 'sess-1', gate: 'gate-k3x9-2', generation: 2 };
const own = { id: p.gate, generation: 2, type: 'confirm', tool_name: 'bash', risk: 'write', human_only: false, params: { command: 'a\nb', cwd: '/srv' }, lease_required: false };
const read = (over: Record<string, unknown> = {}) => ({ session: { id: 'sess-1' }, attached: true, ...over });

describe('the whole call, from the session that asks', () => {
  it('is the tool, its params as written and the risk, for the same id and generation', () => {
    expect(gateWholeOf(read({ pending_gate: own }), p)).toEqual({ k: 'call', tool: 'bash', params: { command: 'a\nb', cwd: '/srv' }, risk: 'write' });
  });

  it.each([
    ['another id', { ...own, id: 'gate-k3x9-3' }],
    ['the same id in a later generation', { ...own, generation: 3 }],
  ])('%s is another approval: never its call', (_what, pending_gate) => {
    expect(gateWholeOf(read({ pending_gate }), p)).toEqual({ k: 'other' });
  });

  it('no approval in the session at all is said as such; a helper\'s, which carries no call, is not', () => {
    expect(gateWholeOf(read(), p)).toEqual({ k: 'unsaid', none: true });
    expect(gateWholeOf(read({ pending_helper_gates: [{ id: p.gate, generation: 2, type: 'confirm', helper_id: 'h1' }] }), p)).toEqual({ k: 'unsaid' });
    expect(gateWholeOf(read({ pending_gate: { ...own, id: 'gate-k3x9-9' }, pending_helper_gates: [{ id: p.gate, generation: 2 }] }), p)).toEqual({ k: 'unsaid' });
  });

  it.each([
    ['no object', 'x'],
    ['another session', read({ session: { id: 'sess-2' }, pending_gate: own })],
    ['no params', read({ pending_gate: { ...own, params: undefined } })],
    ['params that are a list', read({ pending_gate: { ...own, params: ['a'] } })],
    ['no tool', read({ pending_gate: { ...own, tool_name: undefined } })],
    ['a gate of the wrong type', read({ pending_gate: 'gate' })],
  ])('%s says nothing', (_what, raw) => {
    expect(gateWholeOf(raw, p)).toEqual({ k: 'unsaid' });
  });
});

describe('a line known to be cut', () => {
  const long = `bash: ${'x'.repeat(294)}`;
  it.each([
    [`${long}…`, true],
    [long, false],
    ['bash: echo wait…', false],
  ])('an agent that does not say: %s', (summary, cut) => {
    expect(lineCut({ summary })).toBe(cut);
  });
  it('the agent\'s own word wins, also for a short line whose line breaks went', () => {
    expect(lineCut({ summary: 'bash: a b', cut: true })).toBe(true);
    expect(lineCut({ summary: `${long}…`, cut: false })).toBe(false);
  });
  it('the Bot\'s read keeps it, with the session that asks', () => {
    const bot = (gate: Record<string, unknown>) => viewOf({ id: 'chief', pending_gate: { session_id: 'sess-1', gate_id: 'gate-1', type: 'confirm', generation: 1, ...gate } }, 'k').gate;
    expect(bot({ summary: `${long}…` })).toMatchObject({ id: 'gate-1', session: 'sess-1', cut: true });
    expect(bot({ summary: 'bash: ls' })).not.toHaveProperty('cut');
  });
  it('the Bot\'s read and its list row say that a message waits behind an approval, only on the agent\'s own yes', () => {
    const wire = (gate: Record<string, unknown>, more = {}) => ({ id: 'chief', pending_gate: { session_id: 'sess-1', gate_id: 'gate-1', type: 'confirm', generation: 1, summary: 'bash: ls', ...gate }, ...more });
    const said = (w: Record<string, unknown>) => [viewOf(w, 'k').gate?.messageWaits, rowOf(w, 'k').messageWaits];
    // One only when it is all that waits for the Bot; the agent does not count the messages apart.
    expect(said(wire({ message_waiting: true }, { queued: 1 }))).toEqual(['one', 'one']);
    for (const more of [{ queued: 3 }, { queued: 0 }, {}]) expect(said(wire({ message_waiting: true }, more)), JSON.stringify(more)).toEqual(['more', 'more']);
    // (a waiting message answers a question by itself; an older agent says nothing)
    for (const gate of [{ message_waiting: false }, {}, { message_waiting: 'yes' }, { type: 'question', message_waiting: true }]) expect(said(wire(gate)), JSON.stringify(gate)).toEqual([undefined, undefined]);
    expect(rowOf(wire({ message_waiting: true }, { owned_elsewhere: true }), 'k').messageWaits).toBeUndefined();
  });
  it('the Bot\'s read keeps the whole text of an approval, never a part of it, nor a question\'s', () => {
    const bot = (gate: Record<string, unknown>) => viewOf({ id: 'chief', pending_gate: { session_id: 'sess-1', gate_id: 'gate-1', type: 'confirm', generation: 1, summary: 'bash: a b', cut: true, ...gate } }, 'k').gate;
    expect(bot({ text: 'a\nb', text_cut: false })).toMatchObject({ cut: true, text: 'a\nb' });
    for (const gate of [{ text: 'a\n…', text_cut: true }, { text: 'a\nb' }, { text: ' ', text_cut: false }, { text: 7, text_cut: false }, { type: 'question', text: 'a', text_cut: false }]) expect(bot(gate), JSON.stringify(gate)).not.toHaveProperty('text');
  });
  it('a text the agent has cut is kept as the beginning, only on its own word that it is cut, and never a question\'s', () => {
    const bot = (gate: Record<string, unknown>) => viewOf({ id: 'chief', pending_gate: { session_id: 'sess-1', gate_id: 'gate-1', type: 'confirm', generation: 1, summary: 'bash: a b', cut: true, ...gate } }, 'k').gate;
    expect(bot({ text: 'a\nb', text_cut: true })).toMatchObject({ begins: 'a\nb' });
    for (const gate of [{ text: 'a\nb', text_cut: false }, { text: 'a\nb' }, { text: ' \n', text_cut: true }, { text: 7, text_cut: true }, { type: 'question', text: 'a', text_cut: true }]) expect(bot(gate), JSON.stringify(gate)).not.toHaveProperty('begins');
  });
  it('the card shows the first lines of a beginning: twelve at most, and no line without an end', () => {
    const many = Array.from({ length: 40 }, (_, i) => `line ${i + 1}`);
    expect(firstLines(many.join('\n'))).toBe(many.slice(0, 12).join('\n'));
    expect(firstLines('\n  \na\n\nb\n')).toBe('a\n\nb');
    expect(firstLines('one')).toBe('one');
    const wide = firstLines('x'.repeat(64_000));
    expect(wide.length).toBeLessThanOrEqual(1201);
    expect(wide.endsWith('…')).toBe(true);
    // (a character made of two units is never cut in half)
    expect(firstLines('\u{1F600}'.repeat(2000))).toBe(`${'\u{1F600}'.repeat(1200)}…`);
  });
  it('the line names the tool before its colon', () => {
    expect([lineTool('bash: npm test'), lineTool('write_file: /srv/a'), lineTool('Run the release step'), lineTool('See: it')]).toEqual(['bash', 'write_file', undefined, 'See']);
  });
});

describe('what the card shows', () => {
  const call = { k: 'call' as const, tool: 'bash', params: { command: 'ls' }, risk: '' };
  it.each([
    ['the call, once read', { cut: true, text: 'ls -la' }, { data: call, loading: false }, { k: 'call', call }],
    ['another approval, also while it is asked again', { cut: true }, { data: { k: 'other' as const }, loading: true }, { k: 'other' }],
    ['on its way', {}, { loading: true }, { k: 'loading' }],
    ['a failed read of a cut line', { cut: true }, { loading: false }, { k: 'beginning' }],
    ['a failed read, a cut text in the Bot\'s own', { begins: 'a\nb' }, { loading: false }, { k: 'beginning' }],
    ['a failed read of a line nobody calls cut', {}, { loading: false }, { k: 'unread' }],
    ['an answer that says nothing, of a cut line', { cut: true }, { data: { k: 'unsaid' as const }, loading: false }, { k: 'beginning' }],
    ['a failed read, the whole text in the Bot\'s own', { cut: true, text: 'a\nb' }, { loading: false }, { k: 'text', text: 'a\nb' }],
    ['a session that waits on something else, the whole text of this one in the Bot\'s own', { cut: true, text: 'a\nb' }, { data: { k: 'other' as const }, loading: false }, { k: 'text', text: 'a\nb' }],
  ])('%s', (_what, gate, got, want) => {
    expect(gateReadOf(gate, got)).toEqual(want);
  });
});
