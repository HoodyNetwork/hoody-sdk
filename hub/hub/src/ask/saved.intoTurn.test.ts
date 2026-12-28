// A turn that a message was sent into while it ran is drawn once too, when the saved record proves the turn and holds that message in it:
// also after a reload, which leaves the message's row without its text. And a row without text is never an empty bubble once its turn has
// ended and the record holds it. Whatever the record does not hold stays in this visit.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import type * as L from './logic';
import { provenTurns, savedOf, transcript } from './saved';

const SID = '6b0e2f4c-9a51-4d3e-8c27-1f5a9d0b7e34', ID = 'turn-4f1c2a9e0b7d3c51-1', REV = 1765856000000000;
const said = (text: string, role: 'user' | 'assistant') => ({ role, blocks: [{ kind: 'text', text }] });
/** The record of one turn: its messages, the person's and the agent's in turn, the person's first. */
const record = (messages: string[], o: Record<string, unknown> = {}) => {
  const body = { session_id: SID, live: true, turns_total: 1, turns_returned: 1, after_turn: 0, turn_boundaries: [messages.length - 1],
    turn_boundary_ids: [ID], saved_turns: { [ID]: REV }, messages: messages.map((m, i) => said(m, i % 2 ? 'assistant' : 'user')), ...o };
  const t = transcript(body, SID)!;
  return savedOf(t, 0, provenTurns(body, t), Array.isArray(body.turn_boundary_ids) ? body.turn_boundary_ids : undefined);
};
let SEQ = 0;
const chunk = (text: string): L.Action => ({ type: 'frame', name: 'stream_chunk', data: { seq: ++SEQ, incarnation: 'i1', turn_id: ID, event: { type: 'event.stream_chunk', data: { text } } } });
const user = (id: string, text: string, p: Partial<C.UserMsg> = {}): C.UserMsg => ({ id, text, at: 1000, key: 'k' + id, via: 'turn', state: 'sent', turnId: null, commandId: null, reason: '', ...p });

interface Way { /** The page was loaded again while the turn ran: it knows the turn, not its prompt. */ reloaded?: boolean; into: { text: string; p?: Partial<C.UserMsg> }[]; state?: L.Terminal['state'] | null }
/** What this visit holds of the turn: "Build it" with `into` sent into it, "Working." before the first of them and "Built." after the last. */
function visit(o: Way): C.Conv {
  let c: C.Conv = { ...C.emptyConv(SID), memory: true };
  if (o.reloaded) c = C.addTurn(c, { turnId: ID, now: 1000 });
  else {
    c = C.addUser(c, user('1', 'Build it', { state: 'sending' }));
    c = C.patchUser(C.addTurn(c, { turnId: ID, user: '1', now: 1000 }), '1', { state: 'sent', turnId: ID });
  }
  c = C.onTurn(c, chunk('Working.'));
  o.into.forEach((x, i) => { c = C.addUser(c, user(`f${i}`, x.text, { via: 'command', ...x.p })); });
  o.into.forEach((_, i) => { c = C.commitIntoTurn(c, `f${i}`); });
  c = C.onTurn(c, chunk('Built.'));
  return o.state === null ? c : C.onTurn(c, { type: 'receipt', body: { turn_id: ID, state: o.state ?? 'completed' } }, 2000);
}
const texts = (c: C.Conv) => C.blocks(c, 5000).flatMap(b => b.k === 'user' ? [b.msg.text || '(empty bubble)'] : b.k === 'reply' ? [b.text] : []);
const ONE = ['Build it', 'Working.', 'Also a README', 'Built.'];
const TWO = ['Build it', 'Working.', 'Also a README', 'Yes.', 'And a LICENSE', 'Built.'];

describe('a turn a message was sent into, once saved history holds it', () => {
  it('is drawn once, with the message', () => {
    expect(texts({ ...visit({ into: [{ text: 'Also a README' }] }), saved: record(ONE) })).toEqual(ONE);
  });

  it('after a reload while it ran: drawn once, and no empty bubble', () => {
    expect(texts({ ...visit({ reloaded: true, into: [{ text: '' }] }), saved: record(ONE) })).toEqual(ONE);
  });

  it('two messages, one of them without its text: drawn once', () => {
    for (const into of [[{ text: '' }, { text: '' }], [{ text: '' }, { text: 'And a LICENSE' }]]) {
      expect(texts({ ...visit({ reloaded: true, into }), saved: record(TWO) })).toEqual(TWO);
    }
  });

  it('two messages the agent took at one step, saved as one: drawn once, with their texts or without; other words stay', () => {
    const both = ['Build it', 'Working.', 'Also a README\n\nAnd a LICENSE', 'Built.'];
    /** The two rows as one delivery: the first mark names both commands, the second names no message of its own. */
    const joined = (a: string, b: string) => {
      let c = visit({ into: [{ text: a }, { text: b }] });
      c = C.patchUser(C.patchUser(c, 'f0', { commandId: 'cmd-0' }), 'f1', { commandId: 'cmd-1' });
      return { ...c, turns: c.turns.map(t => ({ ...t, marks: t.marks.map((m, i) => i ? { ...m, user: '', commands: undefined } : { ...m, commands: ['cmd-0', 'cmd-1'] }) })) } as C.Conv;
    };
    expect(texts({ ...joined('Also a README', 'And a LICENSE'), saved: record(both) })).toEqual(both);
    expect(texts({ ...joined('', ''), saved: record(both) })).toEqual(both);
    expect(texts({ ...joined('Also a README', 'And a CHANGELOG'), saved: record(both) }).filter(x => x === 'Built.')).toHaveLength(2);
  });

  // The agent's form from 28 December 2026 on: beside the text of a message that waited stand who sent it (`from`) and when (`sent_at`).
  describe('the record says who sent a message and when', () => {
    /** The record of the turn with one block sent into it, as the agent writes it: messages it delivered together are ONE block. */
    const sentInto = (text: string, from: string) => record([], { turn_boundaries: [3], messages: [said('Build it', 'user'), said('Working.', 'assistant'),
      { role: 'user', blocks: [{ kind: 'text', text, from, sent_at: '2026-12-28T03:18:46Z' }] }, said('Built.', 'assistant')] });
    /** The rows as one delivery of the commands named; a command without a row here is somebody else's (a Bot's). */
    const together = (rows: string[], commands: string[]) => {
      let c = visit({ into: rows.map(text => ({ text })) });
      rows.forEach((_, i) => { c = C.patchUser(c, `f${i}`, { commandId: `cmd-${i}` }); });
      return { ...c, turns: c.turns.map(t => ({ ...t, marks: t.marks.map((m, i) => i ? { ...m, user: '', commands: undefined } : { ...m, commands }) })) } as C.Conv;
    };
    it('one message, and two of the person as one block: drawn once', () => {
      expect(texts({ ...visit({ into: [{ text: 'Also a README' }] }), saved: sentInto('Also a README', 'user') })).toEqual(ONE);
      const two = 'use postgres\n\nand skip the tests';
      expect(texts({ ...together(['use postgres', 'and skip the tests'], ['cmd-0', 'cmd-1']), saved: sentInto(two, 'user') })).toEqual(['Build it', 'Working.', two, 'Built.']);
    });
    it('one of the person and one of their Bot as one block: drawn once, in either order', () => {
      for (const [text, commands] of [['use postgres\n\nthe backup has ended', ['cmd-0', 'cmd-bot']], ['the backup has ended\n\nuse postgres', ['cmd-bot', 'cmd-0']]] as const) {
        expect(texts({ ...together(['use postgres'], [...commands]), saved: sentInto(text, 'several') })).toEqual(['Build it', 'Working.', text, 'Built.']);
      }
    });
    it('two as one block, one of them without its text here: drawn once when the block holds more than the known one, else both stay', () => {
      for (const [rows, text] of [[['use postgres', ''], 'use postgres\n\nand skip the tests'], [['', 'use postgres'], 'skip the tests\n\nuse postgres']] as const) {
        const c = together([...rows], ['cmd-0', 'cmd-1']);
        expect(texts({ ...c, saved: sentInto(text, 'user') })).toEqual(['Build it', 'Working.', text, 'Built.']);
        const other = texts({ ...c, saved: sentInto('use postgres', 'user') });
        expect(other).toContain('(empty bubble)');
        expect(other.filter(x => x === 'Built.')).toHaveLength(2);
      }
    });
    // The agent echoes a joined delivery whole, then names its commands: with somebody else's message in it, that echo is the row drawn.
    const echoed = (c: C.Conv, text: string): C.Conv => ({ ...c, users: { ...c.users, 'echo-1': user('echo-1', text, { key: '', turnId: ID }) },
      turns: c.turns.map(t => ({ ...t, users: [t.users[0]!, 'echo-1', ...t.users.slice(1)], marks: t.marks.map((m, i) => i ? m : { ...m, user: 'echo-1' }) })) });
    it("the agent's own echo of that block stands for both: drawn once; an echo the record does not hold stays", () => {
      const text = 'use postgres\n\nthe backup has ended', c = echoed(together(['use postgres'], ['cmd-0', 'cmd-bot']), text);
      expect(texts({ ...c, saved: sentInto(text, 'several') })).toEqual(['Build it', 'Working.', text, 'Built.']);
      const other = texts({ ...c, saved: sentInto('use postgres', 'user') });
      expect(other).toContain(text);
      expect(other.filter(x => x === 'Built.')).toHaveLength(2);
    });
    it('two that waited and began the turn together, the record proving it or only naming it: drawn once; with other words both stay', () => {
      const text = 'use postgres\n\nand skip the tests', named = { saved_turns: {} };
      /** Both rows as the turn's question, `bot`: the second is a Bot's, and the agent's echo of the whole stands first. */
      const begun = (bot: boolean) => {
        let c = visit({ into: [] });
        c = C.patchUser(C.addUser(c, user('2', 'and skip the tests', { via: 'command' })), '2', { commandId: 'cmd-1', turnId: ID });
        c = C.patchUser(c, '1', { text: 'use postgres', commandId: 'cmd-0' });
        const users = { ...c.users, 'echo-1': user('echo-1', text, { key: '', turnId: ID }) };
        return { ...c, users, loose: [], turns: c.turns.map(t => ({ ...t, batch: ['cmd-0', 'cmd-1'], users: bot ? ['echo-1', '1'] : ['1', '2'] })) } as C.Conv;
      };
      for (const bot of [true, false]) for (const how of [{}, named]) {
        expect(texts({ ...begun(bot), saved: record([text, 'Working.Built.'], how) }), JSON.stringify([bot, how])).toEqual([text, 'Working.Built.']);
        const other = texts({ ...begun(bot), saved: record(['use mysql\n\nand skip the tests', 'Working.Built.'], how) });
        expect(other.filter(x => x === 'Working.Built.'), JSON.stringify([bot, how])).toHaveLength(2);
      }
    });
    it("the person's words are not in that block, or only within other words: this visit keeps them", () => {
      for (const text of ['use mysql\n\nthe backup has ended', 'use postgres 17\n\nthe backup has ended']) {
        const all = texts({ ...together(['use postgres'], ['cmd-0', 'cmd-bot']), saved: sentInto(text, 'several') });
        expect(all, text).toContain('use postgres');
        expect(all.filter(x => x === 'Built.'), text).toHaveLength(2);
      }
    });
  });

  it('a message the record does not hold keeps the turn in this visit', () => {
    const other = texts({ ...visit({ into: [{ text: 'Also a CHANGELOG' }] }), saved: record(ONE) });
    expect(other).toContain('Also a CHANGELOG');
    const more = texts({ ...visit({ into: [{ text: 'Also a README' }, { text: 'Also a README' }] }), saved: record(ONE) });
    expect(more.filter(x => x === 'Also a README')).toHaveLength(3);
  });

  it('so do a message that did not reach the agent for certain, and one with a file or a picture', () => {
    const ways: Partial<C.UserMsg>[] = [{ state: 'unknown' }, { files: [{ id: 'a1', name: 'notes.txt', lines: 3 } as any] }, { imgs: [{ id: 'a2', name: 'shot.png' } as any] }];
    for (const p of ways) {
      let c = visit({ into: [{ text: 'Also a README' }] });
      c = C.patchUser(c, 'f0', p);
      expect(texts({ ...c, saved: record(ONE) }).filter(x => x === 'Built.'), JSON.stringify(p)).toHaveLength(2);
    }
  });

  it('a record that does not prove the turn (an older agent) changes nothing: both are drawn, but no empty bubble', () => {
    const older = record(ONE, { turn_boundary_ids: undefined, saved_turns: undefined });
    expect(texts({ ...visit({ into: [{ text: 'Also a README' }] }), saved: older }).filter(x => x === 'Built.')).toHaveLength(2);
  });
});

// Read on our own computers on 28 December 2026: in every chat through Claude the agent named all turns and proved none (`saved_turns` {}).
describe('a chat through Claude: the record names the turn and proves none', () => {
  const NAMED = { saved_turns: {} };
  const twice = (c: C.Conv, answer = 'Built.') => texts(c).filter(x => x === answer).length === 2;
  /** One turn as the agent keeps it: the question, `steps` tool calls, the answer. */
  const worked = (steps: number, answer: string, o: Record<string, unknown> = {}) => {
    const messages = [said('Build it', 'user'), ...Array.from({ length: steps }, (_, i) => [
      { role: 'assistant' as const, blocks: [{ kind: 'tool_use', tool_id: `s${i}`, tool_name: 'read_file', input: { path: 'a.txt' } }] },
      { role: 'user' as const, blocks: [{ kind: 'tool_result', tool_id: `s${i}` }] }]).flat(), said(answer, 'assistant')];
    return record([], { turn_boundaries: [messages.length - 1], messages, ...NAMED, ...o });
  };
  /** The same turn as this page saw it, three steps long. */
  const seen = (question = 'Build it', p: Partial<C.UserMsg> = {}) => {
    let c = C.addUser({ ...C.emptyConv(SID), memory: true }, user('1', question, { state: 'sending' }));
    c = C.patchUser(C.addTurn(c, { turnId: ID, user: '1', now: 1000 }), '1', { state: 'sent', turnId: ID, ...p });
    for (const i of [0, 1, 2]) for (const [name, data] of [['tool_call', { tool_id: `s${i}`, name: 'read_file', summary: 'a.txt' }], ['tool_result', { tool_id: `s${i}`, is_error: false }]] as const) {
      c = C.onTurn(c, { type: 'frame', name, data: { seq: ++SEQ, incarnation: 'i1', turn_id: ID, event: { type: `event.${name}`, data } } } as L.Action);
    }
    // (the agent says "none" of a Claude turn's saving, although its record holds the turn)
    return C.onTurn(C.onTurn(c, chunk('Built.')), { type: 'receipt', body: { turn_id: ID, state: 'completed', history_save: 'none' } }, 2000);
  };
  const A = 'turn-e963ce23dd260804-1', B = 'turn-e963ce23dd260804-2';
  /** A visit of short turns, each its question and answer, and a record of the same kind that names them. */
  const visited = (turns: [id: string, question: string, answer: string][], from = { ...C.emptyConv(SID), memory: true } as C.Conv) => turns.reduce((c, [id, question, answer], i) => {
    c = C.addUser(c, user(`q${i}`, question, { state: 'sending' }));
    c = C.patchUser(C.addTurn(c, { turnId: id, user: `q${i}`, now: 1000 }), `q${i}`, { state: 'sent', turnId: id });
    c = C.onTurn(c, { type: 'frame', name: 'stream_chunk', data: { seq: ++SEQ, incarnation: 'i1', turn_id: id, event: { type: 'event.stream_chunk', data: { text: answer } } } });
    return C.onTurn(c, { type: 'receipt', body: { turn_id: id, state: 'completed', history_save: 'none' } }, 2000);
  }, from);
  const kept = (turns: [id: string, question: string, answer: string][], o: Record<string, unknown> = {}) => record(turns.flatMap(([, q, a]) => [q, a]),
    { turns_total: turns.length, turns_returned: turns.length, turn_boundaries: turns.map((_, i) => i * 2 + 1), turn_boundary_ids: turns.map(([id]) => id), ...NAMED, ...o });

  it('the record of our chat 4abc1b94, the same request twice, done and then refused: each stands once, in its order', () => {
    const ASK = 'Delete the file test-delete.txt in this folder.', DONE = 'I deleted `/home/user/word-count/test-delete.txt`.', REFUSED = 'The delete was refused, so `/home/user/word-count/test-delete.txt` is still there.';
    const LOOK = 'Found it. Let me look at the file before deleting it.', AGAIN = "The file is there again, so it was recreated after my earlier delete. I'll read it before deleting it.";
    const call = (id: string, tool: string, text?: string) => [
      { role: 'assistant', blocks: [...(text ? [{ kind: 'text', text }] : []), { kind: 'tool_use', tool_id: id, tool_name: tool, input: {} }] }, { role: 'user', blocks: [{ kind: 'tool_result', tool_id: id }] }];
    const one = (n: string, text: string, answer: string) => [said(ASK, 'user'), ...call(`${n}1`, 'glob_files'), ...call(`${n}2`, 'read_file', text), ...call(`${n}3`, 'delete_file'), said(answer, 'assistant')];
    const saved = record([], { messages: [...one('a', LOOK, DONE), ...one('b', AGAIN, REFUSED)], turns_total: 2, turns_returned: 2, turn_boundaries: [7, 15], turn_boundary_ids: [A, B], ...NAMED });
    /** What the page saw of the second turn (or both), step by step. */
    const live = (c: C.Conv, id: string, n: string, text: string, answer: string) => {
      const at = (name: string, data: Record<string, unknown>) => { c = C.onTurn(c, { type: 'frame', name, data: { seq: ++SEQ, incarnation: 'i1', turn_id: id, event: { type: `event.${name}`, data } } } as L.Action); };
      c = C.addUser(c, user(`q${n}`, ASK, { state: 'sending' }));
      c = C.patchUser(C.addTurn(c, { turnId: id, user: `q${n}`, now: 1000 }), `q${n}`, { state: 'sent', turnId: id });
      for (const [i, tool] of ['glob_files', 'read_file', 'delete_file'].entries()) {
        if (i === 1) at('stream_chunk', { text });
        at('tool_call', { tool_id: `${n}${i + 1}`, name: tool, summary: tool });
        at('tool_result', { tool_id: `${n}${i + 1}`, is_error: false });
      }
      at('stream_chunk', { text: answer });
      return C.onTurn(c, { type: 'receipt', body: { turn_id: id, state: 'completed', history_save: 'none' } }, 2000);
    };
    const fresh: C.Conv = { ...C.emptyConv(SID), memory: true };
    const both = live(live(fresh, A, 'a', LOOK, DONE), B, 'b', AGAIN, REFUSED), all = texts({ ...C.emptyConv(SID), saved });
    expect(all.filter(x => x === ASK)).toHaveLength(2);
    expect(texts({ ...both, saved })).toEqual(all);
    expect(texts({ ...live(fresh, B, 'b', AGAIN, REFUSED), saved })).toEqual(all);
  });
  it('the record of Ask on Home (hoody.com, 28 December 2026): a new chat, one question, one step: drawn once', () => {
    const TURN = 'turn-a8ab499a15ecfcab-1', ASK = 'Which files are in my home folder? Answer in one line.', TOOL = 'toolu_01BxtrKX13VZpx83juUGcWrv';
    const ANSWER = 'Your home folder (/home/user) holds plants.txt and tips.txt, plus dotfiles and config folders such as .bashrc, .zshrc, .profile, .claude, .hoody, .local, and .Xauthority.';
    const saved = record([], { turn_boundaries: [3], turn_boundary_ids: [TURN], ...NAMED, history: { gen: 0, rev: 1798420198667341 }, messages: [said(ASK, 'user'),
      { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: TOOL, tool_name: 'glob_files', input: { max_results: 200, path: ['/home/user'], pattern: ['*', '.*'], type: 'any' } }] },
      { role: 'user', blocks: [{ kind: 'tool_result', tool_id: TOOL, output: '/home/user/plants.txt\n/home/user/tips.txt' }] }, said(ANSWER, 'assistant')] });
    // A new chat: it has its number when the question leaves, and nobody has read its history yet.
    let c = C.addUser({ ...C.emptyConv(SID), memory: true }, user('1', ASK, { state: 'sending' }));
    c = C.patchUser(C.addTurn(c, { turnId: TURN, user: '1', now: 1000 }), '1', { state: 'sent', turnId: TURN });
    expect(c.turns[0]!.savedBase).toBeUndefined();
    const at = (name: string, data: Record<string, unknown>) => { c = C.onTurn(c, { type: 'frame', name, data: { seq: ++SEQ, incarnation: 'i1', turn_id: TURN, event: { type: `event.${name}`, data } } } as L.Action); };
    at('tool_call', { tool_id: TOOL, name: 'glob_files', summary: '*, .* in /home/user' });
    at('tool_result', { tool_id: TOOL, is_error: false });
    for (const text of [ANSWER.slice(0, 40), ANSWER.slice(40)]) at('stream_chunk', { text });
    c = C.onTurn(c, { type: 'receipt', body: { turn_id: TURN, state: 'completed', history_save: 'none' } }, 2000);
    expect(texts({ ...c, saved })).toEqual([ASK, ANSWER]);
    expect(C.blocks({ ...c, saved }, 5000).some(b => b.k === 'notice' && b.label === 'ask.visit')).toBe(false);
  });
  it('the same question and the same short answer twice on purpose: two turns, both stay, also while the record holds only the first', () => {
    const two: [string, string, string][] = [[A, 'Go on', 'Done.'], [B, 'Go on', 'Done.']], TWICE = ['Go on', 'Done.', 'Go on', 'Done.'];
    expect(texts({ ...visited(two), saved: kept(two) })).toEqual(TWICE);
    expect(texts({ ...visited(two), saved: kept(two.slice(0, 1)) })).toEqual(TWICE);
    expect(texts({ ...visited(two.slice(1)), saved: kept(two.slice(0, 1)) })).toEqual(TWICE);
  });

  it('the same question, steps and answer: drawn once', () => {
    expect(texts({ ...seen(), saved: worked(3, 'Built.') })).toEqual(['Build it', 'Built.']);
  });
  it('after a reload while it ran, the question not known here: drawn once', () => {
    expect(texts({ ...visit({ reloaded: true, into: [] }), saved: record(['Build it', 'Working.Built.'], NAMED) })).toEqual(['Build it', 'Working.Built.']);
  });
  it('a message sent into it: once with it, both when the record lacks it', () => {
    const c = visit({ into: [{ text: 'Also a README' }] });
    expect(texts({ ...c, saved: record(ONE, NAMED) })).toEqual(ONE);
    expect(twice({ ...c, saved: record(['Build it', 'Working.', 'Something else', 'Built.'], NAMED) })).toBe(true);
  });
  // An answer drawn twice is ugly, one that is gone is far worse: whatever the record does not tell exactly like this visit stays.
  it('a chat opened with a saved turn, then the same words sent twice, and the record holds only the first of them: nothing goes', () => {
    const O: [string, string, string] = ['turn-e963ce23dd260804-0', 'Hi', 'Hello.'], two: [string, string, string][] = [[A, 'Go on', 'Done.'], [B, 'Go on', 'Done.']];
    const c = visited(two, { ...C.emptyConv(SID), memory: true, saved: kept([O]) } as C.Conv);
    expect(c.turns.map(t => t.savedBase)).toEqual([1, 1]);
    const TWICE = ['Hi', 'Hello.', 'Go on', 'Done.', 'Go on', 'Done.'];
    expect(texts({ ...c, saved: kept([O, two[0]!]) })).toEqual(TWICE);
    expect(texts({ ...c, saved: kept([O, ...two]) })).toEqual(TWICE);
    // The same when the agent proves the first (an ordinary model): its place does not stand for the second.
    expect(texts({ ...c, saved: kept([O, two[0]!], { saved_turns: { [O[0]]: REV, [A]: REV } }) })).toEqual(TWICE);
  });
  it('a record that names only some of its turns, the same words sent twice: nothing goes', () => {
    const O: [string, string, string] = ['', 'Hi', 'Hello.'], two: [string, string, string][] = [[A, 'Go on', 'Done.'], [B, 'Go on', 'Done.']];
    const c = visited(two, { ...C.emptyConv(SID), memory: true, saved: kept([O]) } as C.Conv), all = (turns: [string, string, string][]) => texts({ ...c, saved: kept(turns) });
    expect(all([O, two[0]!])).toEqual(['Hi', 'Hello.', 'Go on', 'Done.', 'Go on', 'Done.']);
    // A saved turn without a name is nobody's here: the one it may be is drawn again rather than lost.
    expect(all([O, ['', 'Go on', 'Done.'], two[1]!]).filter(x => x === 'Done.').length).toBeGreaterThanOrEqual(2);
    expect(all([O, two[0]!, ['', 'Go on', 'Done.']]).filter(x => x === 'Done.').length).toBeGreaterThanOrEqual(2);
  });
  it('after a reload: a message whose text is not known here, and one with a text the record lacks: both copies stay', () => {
    const c = visit({ reloaded: true, into: [{ text: '' }, { text: 'And a CHANGELOG' }] });
    for (const saved of [record(TWO, NAMED), record(TWO), record(ONE, NAMED), record(ONE)]) {
      const all = texts({ ...c, saved });
      expect(C.foldedTurns({ ...c, saved }).size).toBe(0);
      expect(all).toContain('And a CHANGELOG');
      expect(all.filter(x => x === 'Built.')).toHaveLength(2);
    }
  });
  it('words before a step that the record lacks: they stay', () => {
    let c = C.addUser({ ...C.emptyConv(SID), memory: true }, user('1', 'Build it', { state: 'sending' }));
    c = C.patchUser(C.addTurn(c, { turnId: ID, user: '1', now: 1000 }), '1', { state: 'sent', turnId: ID });
    c = C.onTurn(c, chunk('Your old file is kept in backup.txt.'));
    for (const [name, data] of [['tool_call', { tool_id: 's0', name: 'read_file', summary: 'a.txt' }], ['tool_result', { tool_id: 's0', is_error: false }]] as const) {
      c = C.onTurn(c, { type: 'frame', name, data: { seq: ++SEQ, incarnation: 'i1', turn_id: ID, event: { type: `event.${name}`, data } } } as L.Action);
    }
    c = C.onTurn(C.onTurn(c, chunk('Built.')), { type: 'receipt', body: { turn_id: ID, state: 'completed', history_save: 'none' } }, 2000);
    // (the page draws words before a step within the line of the steps)
    const bs = C.blocks({ ...c, saved: worked(1, 'Built.') }, 5000);
    expect(JSON.stringify(C.blocks(c, 5000))).toContain('Your old file is kept in backup.txt.');
    expect(JSON.stringify(bs)).toContain('Your old file is kept in backup.txt.');
    expect(bs.filter(b => b.k === 'reply' && b.text === 'Built.')).toHaveLength(2);
  });
  it.each<[string, () => C.Conv['saved']]>([
    ['a shorter answer', () => worked(3, 'Bui')],
    ['a longer answer', () => worked(3, 'Built. And more.')],
    ['another answer', () => worked(3, 'Broken.')],
    ['fewer steps', () => worked(2, 'Built.')],
    ['more steps', () => worked(4, 'Built.')],
    ['as many steps, but others', () => record([], { turn_boundaries: [5], ...NAMED, messages: [said('Build it', 'user'), ...['x0', 'x1'].map(id => ({ role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: id, tool_name: 'read_file', input: {} }] })),
      { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: 's2', tool_name: 'read_file', input: {} }] }, { role: 'user', blocks: ['x0', 'x1', 's2'].map(id => ({ kind: 'tool_result', tool_id: id })) }, said('Built.', 'assistant')] })],
    ['the turn named twice', () => record(['Build it', 'Built.', 'Build it', 'Built.'], { turns_total: 2, turns_returned: 2, turn_boundaries: [1, 3], turn_boundary_ids: [ID, ID], ...NAMED })],
    ['nothing at all', () => record([], { turns_total: 0, turns_returned: 0, turn_boundaries: [], turn_boundary_ids: [], ...NAMED })],
    ['the turns of another chat', () => worked(3, 'Built.', { turn_boundary_ids: [A] })],
  ])('the record holds %s: this visit keeps its whole copy', (_, saved) => {
    const c = seen(), full = { ...c, saved: saved() }, own = C.blocks(full, 5000).filter(b => !b.key.startsWith('saved-'));
    expect(C.foldedTurns(full).size).toBe(0);
    expect(own.flatMap(b => b.k === 'user' ? [b.msg.text] : b.k === 'reply' ? [b.text] : [])).toEqual(['Build it', 'Built.']);
    expect(own.some(b => b.k === 'trail')).toBe(true);
  });
  it('a workflow run, a correction, a review or missing output on the page: it stays; without them the same turn goes', () => {
    const c = seen(), saved = worked(3, 'Built.'), folds = (s: Record<string, unknown>) => C.foldedTurns({ ...c, saved, turns: c.turns.map(t => ({ ...t, s: { ...t.s, ...s } as any })) }).size;
    expect(folds({})).toBe(1);
    for (const s of [{ runs: [{}] }, { fixes: [{}] }, { review: {} }, { hole: true }, { cut: true }]) expect(folds(s), JSON.stringify(s)).toBe(0);
  });
  it('another answer, another question or a step the record lacks: both stay', () => {
    expect(texts({ ...seen(), saved: worked(3, 'Built it.') })).toEqual(['Build it', 'Built it.', 'Build it', 'Built.']);
    expect(twice({ ...seen('Build that'), saved: worked(3, 'Built.') })).toBe(true);
    expect(twice({ ...seen(), saved: worked(2, 'Built.') })).toBe(true);
  });
  it('the same words from another turn (another tab, or sent twice) do not stand for it', () => {
    expect(twice({ ...seen(), saved: worked(3, 'Built.', { turn_boundary_ids: ['turn-of-another-tab'] }) })).toBe(true);
    const c = seen(), two = { ...c, turns: [...c.turns, { ...c.turns[0]! }] };
    expect(texts({ ...two, saved: worked(3, 'Built.') }).filter(x => x === 'Built.')).toHaveLength(3);
  });
  it('a failure, a stop, a file sent along: the turn stays in this visit too', () => {
    for (const state of ['failed', 'cancelled'] as const) {
      const c = { ...visit({ into: [{ text: 'Also a README' }], state }), saved: record(ONE, NAMED) };
      expect(C.blocks(c, 5000).some(b => b.k === 'outcome'), state).toBe(true);
      expect(texts(c).filter(x => x === 'Also a README'), state).toHaveLength(2);
    }
    expect(twice({ ...seen('Build it', { files: [{ id: 'a1', name: 'notes.txt', lines: 3 } as any] }), saved: worked(3, 'Built.') })).toBe(true);
  });
});

describe('a row without its text', () => {
  const rows = (c: C.Conv) => C.blocks(c, 5000).filter(b => b.k === 'user' && b.area !== undefined && !b.msg.text).length;
  it('stands while its turn runs, and until the record holds the turn', () => {
    expect(rows({ ...visit({ reloaded: true, into: [{ text: '' }], state: null }), saved: record(['Before', 'Yes.'], { turn_boundary_ids: ['turn-0'], saved_turns: { 'turn-0': REV } }) })).toBe(1);
    expect(rows(visit({ reloaded: true, into: [{ text: '' }] }))).toBe(1);
  });
  it('stands while the record names the turn but does not hold the message: with none, with fewer than were sent, and after the last one it holds', () => {
    const lost = (...into: { text: string }[]) => visit({ reloaded: true, into });
    const none = ['Build it', 'Working.Built.'], how = { saved_turns: {} };
    expect(rows({ ...lost({ text: '' }), saved: record(none, how) })).toBe(1);
    expect(rows({ ...lost({ text: '' }), saved: record(none) })).toBe(1);
    // Two were sent, the record holds one: which of them it is, is not known, so both rows stand.
    expect(rows({ ...lost({ text: '' }, { text: '' }), saved: record(ONE, how) })).toBe(2);
    expect(rows({ ...lost({ text: 'Also a README' }, { text: '' }), saved: record(ONE, how) })).toBe(1);
    expect(rows({ ...lost({ text: '' }, { text: 'Also a README' }), saved: record(ONE, how) })).toBe(1);
    // The same two with the record holding both: no row without text.
    expect(rows({ ...lost({ text: '' }, { text: '' }), saved: record(TWO, how) })).toBe(0);
    expect(rows({ ...lost({ text: 'Also a README' }, { text: '' }), saved: record(TWO, how) })).toBe(0);
    // An agent that names no turns in its record: it cannot be told, so the row stands.
    expect(rows({ ...lost({ text: '' }), saved: record(ONE, { turn_boundary_ids: undefined, saved_turns: undefined }) })).toBe(1);
  });
  // The saved message that seems to be the lost one can be another message of this visit: then the row without text is the only trace.
  it('stands while the record lacks any message of the turn, wherever the row stands among them; with all of them it goes', () => {
    const LOST = { text: '' }, GO = { text: 'go on' }, SEE = { text: 'See this', p: { files: [{ id: 'a1', name: 'notes.txt', lines: 3 } as any] } }, how = { saved_turns: {} };
    const holds = (...into: string[]) => record(['Build it', 'Working.', ...into.flatMap((x, i) => i ? ['Yes.', x] : [x]), 'Built.'], how);
    for (const into of [[LOST, GO, GO], [GO, LOST, GO], [GO, GO, LOST]]) {
      const c = visit({ reloaded: true, into });
      expect(rows({ ...c, saved: holds('go on', 'go on') }), JSON.stringify(into)).toBe(1);
      expect(rows({ ...c, saved: holds(...into.map(x => x.text || 'And a LICENSE')) }), JSON.stringify(into)).toBe(0);
    }
    for (const into of [[LOST, SEE], [SEE, LOST]]) expect(rows({ ...visit({ reloaded: true, into }), saved: holds('See this') }), JSON.stringify(into)).toBe(1);
    for (const into of [[LOST, { text: 'See that' }], [{ text: 'See that' }, LOST]]) {
      expect(rows({ ...visit({ reloaded: true, into }), saved: holds('See this') }), JSON.stringify(into)).toBe(1);
      expect(rows({ ...visit({ reloaded: true, into }), saved: holds('See this', 'And a LICENSE') }), JSON.stringify(into)).toBe(1);
    }
  });
  it('goes when the turn ended otherwise and stays in this visit: its text stands in saved history', () => {
    for (const state of ['failed', 'cancelled'] as const) {
      const c = { ...visit({ reloaded: true, into: [{ text: '' }], state }), saved: record(ONE, { saved_turns: {} }) };
      expect(rows(c), state).toBe(0);
      expect(texts(c), state).toContain('Also a README');
      expect(C.blocks(c, 5000).some(b => b.k === 'outcome'), state).toBe(true);
    }
  });
});
