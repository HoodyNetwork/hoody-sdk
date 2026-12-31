// A turn this visit saw end is drawn once when the saved record proves it holds that turn: the transcript's saved_turns
// (the agent's turn id with its confirmed saved revision) named by turn_boundary_ids. Without that proof it is drawn twice,
// in saved history and again under "This visit".
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import { signInKeyOf } from '@kit/agent/source';
import * as C from './conv';
import type * as L from './logic';
import { provenTurns, savedOf, transcript, turnIds } from './saved';
import { blocksOf } from './source';

const SID = '6b0e2f4c-9a51-4d3e-8c27-1f5a9d0b7e34';
const ID = 'turn-4f1c2a9e0b7d3c51-1';
const ANSWER = "Hello! I'm hoody, your coding agent. What would you like to work on?";
const REV = 1765856000000000;
const said = (text: string, role: 'user' | 'assistant') => ({ role, blocks: [{ kind: 'text', text }] });
/** GET /sessions/{id}/transcript after the turn ended, as the agent answers it (full read). */
const wire = (o: Record<string, unknown> = {}): Record<string, unknown> => ({
  session_id: SID, live: true, realm: 'global', name: 'Hello!', name_auto: true, model: 'hoody-ai/hoody-free', cwd: 'workspace',
  turns_total: 1, turns_returned: 1, after_turn: 0, turn_boundaries: [1], history: { rev: REV, gen: 1 },
  turn_boundary_ids: [ID], saved_turns: { [ID]: REV }, messages: [said('Hello!', 'user'), said(ANSWER, 'assistant')], ...o,
});
const proofOf = (body: Record<string, unknown>) => provenTurns(body, transcript(body, SID)!);

let SEQ = 0;
const chunk = (text: string, turn = ID): L.Action =>
  ({ type: 'frame', name: 'stream_chunk', data: { seq: ++SEQ, incarnation: 'i1', turn_id: turn, event: { type: 'event.stream_chunk', data: { text } } } });
const user = (id: string, text: string, p: Partial<C.UserMsg> = {}): C.UserMsg =>
  ({ id, text, at: 1000, key: 'k' + id, via: 'turn', state: 'sent', turnId: null, commandId: null, reason: '', ...p });
/** The same turn as this visit saw it: sent here, answered live, then its receipt. */
function visit(state: L.Terminal['state'] | null = 'completed', turnId = ID): C.Conv {
  let c: C.Conv = { ...C.addUser(C.emptyConv(SID), user('1', 'Hello!', { via: 'create', state: 'sending' })), memory: true };
  c = C.addTurn(c, { turnId, user: '1', now: 1000 });
  c = C.patchUser(c, '1', { state: 'sent', turnId });
  c = C.onTurn(c, chunk(ANSWER, turnId));
  return state ? C.onTurn(c, { type: 'receipt', body: { turn_id: turnId, state } }, 2000) : c;
}
const withSaved = (c: C.Conv, body = wire()): C.Conv => {
  const t = transcript(body, SID)!;
  return { ...c, saved: savedOf(t, 0, provenTurns(body, t)) };
};
const texts = (bs: C.Block[]) => bs.flatMap(b => b.k === 'user' ? [b.msg.text] : b.k === 'reply' ? [b.text] : []);
const labels = (bs: C.Block[]) => bs.flatMap(b => b.k === 'notice' ? [b.label] : []);

describe('a turn of this visit that saved history holds', () => {
  it('is drawn once, in saved history, when the record proves it holds that turn', () => {
    const out = C.blocks(withSaved(visit()), 3000);
    expect(texts(out)).toEqual(['Hello!', ANSWER]);
    expect(out.every(b => b.key.startsWith('saved-'))).toBe(true);
    expect(labels(out)).toEqual([]);
  });

  // The page came into a turn that ran already: what was saved of it so far is its question and the first words. Between its end and
  // the record that has it whole nothing is drawn twice, and no heading comes for that moment.
  it('one the page came into reads the same before its end, at its end and until the record is read again', () => {
    const half = wire({ turns_total: 0, turns_returned: 0, turn_boundaries: [], turn_boundary_ids: [], saved_turns: {},
      messages: [said('Hello!', 'user'), said("Hello! I'm hoody,", 'assistant')] });
    const came = (state: L.Terminal['state'] | null, words = ANSWER): C.Conv => {
      let c: C.Conv = { ...C.addTurn({ ...C.emptyConv(SID), memory: true }, { turnId: ID, now: 1000 }), };
      c = { ...c, turns: c.turns.map((t) => ({ ...t, noPrompt: true as const })) };
      c = C.onTurn(c, chunk(words));
      return withSaved(state ? C.onTurn(c, { type: 'receipt', body: { turn_id: ID, state } }, 2000) : c, half);
    };
    for (const state of [null, 'completed'] as const) {
      const out = C.blocks(came(state), 3000);
      expect(texts(out), String(state)).toEqual(['Hello!', ANSWER]);
      expect(labels(out), String(state)).toEqual([]);
    }
    // Words that only the record has are never left out.
    expect(texts(C.blocks(came('completed', 'Something else.'), 3000))).toEqual(['Hello!', "Hello! I'm hoody,", 'Something else.']);
  });

  it('keeps an earlier turn whose id is unknown, and draws the proven one once', () => {
    const body = wire({ turns_total: 2, turns_returned: 2, turn_boundaries: [1, 3], turn_boundary_ids: ['', ID],
      messages: [said('First', 'user'), said('Done', 'assistant'), said('Hello!', 'user'), said(ANSWER, 'assistant')] });
    expect(texts(C.blocks(withSaved(visit(), body), 3000))).toEqual(['First', 'Done', 'Hello!', ANSWER]);
  });

  it('is drawn in both places when nothing proves it (no ids, or another turn proven)', () => {
    for (const body of [wire({ turn_boundary_ids: undefined, saved_turns: undefined }), wire({ turn_boundary_ids: ['other'], saved_turns: { other: REV } })]) {
      const out = C.blocks(withSaved(visit(), body), 3000);
      expect(texts(out)).toEqual(['Hello!', ANSWER, 'Hello!', ANSWER]);
      expect(labels(out)).toEqual(['ask.savedHistory', 'ask.visit', 'ask.visitHelp']);
    }
  });

  it('stays in this visit while it runs, and when it ended other than completed (its outcome and Retry live there)', () => {
    const running = C.blocks(withSaved(visit(null)), 3000);
    expect(texts(running)).toEqual(['Hello!', ANSWER, 'Hello!', ANSWER]);
    for (const state of ['failed', 'cancelled', 'interrupted'] as const) {
      const out = C.blocks(withSaved(visit(state)), 3000);
      // A cancelled or interrupted receipt read before the turn's end frame: this visit could not check the last response (a refusal
      // sent then would come with its own error frame), so it is with the steps, unchecked, not drawn as the answer; the saved copy
      // still shows it.
      if (state === 'cancelled' || state === 'interrupted') {
        expect(texts(out), state).toEqual(['Hello!', ANSWER, 'Hello!']);
        expect(labels(out), state).toContain('ask.uncheckedWithheld');
      } else expect(texts(out), state).toEqual(['Hello!', ANSWER, 'Hello!', ANSWER]);
      expect(out.some(b => b.k === 'outcome' && b.state === state), state).toBe(true);
    }
  });

  it('stays in this visit when it holds what saved history cannot show: its review, a step hooks held', () => {
    const c = visit();
    const t = C.current(c)!;
    const review = { ...c, turns: [{ ...t, s: { ...t.s, review: { state: 'done' } as any } }] };
    expect(C.blocks(withSaved(review), 3000).some(b => b.k === 'review')).toBe(true);
    const step: L.Step = { id: 'x1', name: 'bash', summary: '$ ls', ok: false, n: 0, seg: 0, held: true };
    const held = { ...c, turns: [{ ...t, s: { ...t.s, steps: [step], stepsTotal: 1 } }] };
    const out = C.blocks(withSaved(held), 3000);
    expect(texts(out)).toEqual(['Hello!', ANSWER, 'Hello!', ANSWER]);
    expect(out.some(b => b.k === 'hooks')).toBe(true);
  });

  it('still draws a message sent after it, under This visit', () => {
    const c = C.addUser(visit(), user('2', 'And now?', { state: 'sending' }));
    const out = C.blocks(withSaved(c), 3000);
    expect(texts(out)).toEqual(['Hello!', ANSWER, 'And now?']);
    expect(labels(out)).toEqual(['ask.savedHistory', 'ask.visit', 'ask.visitHelp']);
    expect(out.at(-1)).toMatchObject({ k: 'user', area: 'pending' });
  });
});

describe('a turn of this visit that failed, and what came after it', () => {
  const MARK = '[response failed: auth]';
  const idOf = (n: number | string) => 'turn-4f1c2a9e0b7d3c51-' + n;
  type Way = { state?: L.Terminal['state']; code?: string; effects?: boolean; p?: Partial<C.UserMsg>; into?: { text: string; p?: Partial<C.UserMsg> }[]; decided?: boolean };
  const fresh: C.Conv = { ...C.emptyConv(SID), memory: true };
  /** Sends `text` as turn `n`; the agent answers `reply`, and it ends. `into`: messages sent into it while it ran, `reply` comes after them. */
  const send = (c: C.Conv, n: number, text: string, reply: string, o: Way = {}): C.Conv => {
    const uid = String(n), turnId = idOf(n), state = o.state ?? (reply === MARK ? 'failed' : 'completed');
    c = C.addUser(c, user(uid, text, { state: 'sending', ...o.p }));
    c = C.patchUser(C.addTurn(c, { turnId, user: uid, now: 1000 }), uid, { state: 'sent', turnId });
    if (o.into) c = C.onTurn(c, chunk('Starting.', turnId));
    if (o.decided) c = C.addDecided(c, { kind: 'answered', tool: '', text: 'Which colour?', answer: 'Blue' });
    o.into?.forEach((x, i) => { c = C.addUser(c, user(`${uid}f${i}`, x.text, { via: 'command', ...x.p })); });
    o.into?.forEach((_, i) => { c = C.commitIntoTurn(c, `${uid}f${i}`); });
    if (reply) c = C.onTurn(c, chunk(reply, turnId));
    return C.onTurn(c, { type: 'receipt', body: { turn_id: turnId, state, ...(state === 'failed' ? { error_code: o.code ?? 'auth' } : {}), ...(o.effects ? { effects_may_have_occurred: true } : {}) } }, 2000);
  };
  /** The record: each turn its id ('' unknown) and its messages, the person's first. The agent proves only the ones that completed. */
  type Turn = [id: number | string, ...messages: string[]];
  const record = (turns: Turn[], o: Record<string, unknown> = {}): Record<string, unknown> => {
    let at = -1;
    const ids = turns.map(([n]) => (n === '' ? '' : idOf(n)));
    return wire({ turns_total: turns.length, turns_returned: turns.length, turn_boundaries: turns.map(([, ...m]) => (at += m.length)), turn_boundary_ids: ids,
      saved_turns: Object.fromEntries(turns.flatMap(([, ...m], i) => (ids[i] && !m.at(-1)!.startsWith('[response') ? [[ids[i], REV]] : []))),
      messages: turns.flatMap(([, ...m]) => m.map((text, i) => said(text, i % 2 ? 'assistant' : 'user'))), ...o });
  };
  const older = { turn_boundary_ids: undefined, saved_turns: undefined, history: undefined };
  const read = (c: C.Conv, body: Record<string, unknown>): C.Conv => {
    const t = transcript(body, SID)!;
    return { ...c, saved: savedOf(t, 0, provenTurns(body, t), turnIds(body, t)) };
  };
  /** What is drawn, in order: the words, '<how it ended>', '(decided)', and '--' where "This visit" begins. */
  const drawn = (c: C.Conv): string[] => C.blocks(c, 5000).flatMap((b) => b.k === 'user' ? [b.msg.text] : b.k === 'reply' ? [b.text] : b.k === 'outcome' ? [`<${b.state}>`]
    : b.k === 'decided' ? ['(decided)'] : b.k === 'notice' && b.label === 'ask.visit' ? ['--'] : b.k === 'notice' && b.label === 'ask.effects' ? ['(may have run)'] : []);
  const retry = (c: C.Conv) => C.blocks(c, 5000).flatMap((b) => (b.k === 'outcome' ? [b.retry] : []));
  const again = send(send(fresh, 1, 'Hello!', MARK), 2, 'Hello!', ANSWER);
  const both: Turn[] = [[1, 'Hello!', MARK], [2, 'Hello!', ANSWER]];

  describe('the plain case: one message, no answer, and the record holds it with a later turn', () => {
    it('sent again and answered: the failure stands at its own saved message, and nothing below the answer', () => {
      const c = read(again, record(both));
      expect(drawn(c)).toEqual(['Hello!', MARK, '<failed>', 'Hello!', ANSWER]);
      expect(retry(c)).toEqual([null]);
      expect(C.blocks(c, 5000).every((b) => b.area === undefined)).toBe(true);
    });
    it('its steps may have run: that line goes with it', () => {
      const c = send(send(fresh, 1, 'Hello!', MARK, { effects: true }), 2, 'Hello!', ANSWER);
      expect(drawn(read(c, record(both)))).toEqual(['Hello!', MARK, '(may have run)', '<failed>', 'Hello!', ANSWER]);
    });
    it('two failures and then the answer: each at its own message, also when this page learned of the later one first', () => {
      const c = send(send(send(fresh, 1, 'one', MARK), 2, 'two', MARK), 3, 'three', ANSWER);
      const [f1, f2, a] = c.turns as [C.TurnBlock, C.TurnBlock, C.TurnBlock];
      const body = record([[1, 'one', MARK], [2, 'two', MARK], [3, 'three', ANSWER]]);
      for (const turns of [[f1, f2, a], [{ ...f2, afterTurn: idOf(1) }, f1, a]]) {
        expect(drawn(read({ ...c, turns }, body))).toEqual(['one', MARK, '<failed>', 'two', MARK, '<failed>', 'three', ANSWER]);
      }
    });
    it('the later turn has a file: it stands once, with its file, in the place of its saved copy, and the failure above it', () => {
      const c = send(send(fresh, 1, 'Read it', MARK), 2, 'Read it', 'Read.', { p: { files: [{ id: 'f', name: 'a.txt', text: 'x', lines: 1 }] as any } });
      const now = read(c, record([[1, 'Read it', MARK], [2, 'Read it', 'Read.']]));
      expect(drawn(now)).toEqual(['Read it', MARK, '<failed>', 'Read it', 'Read.']);
      expect(C.blocks(now, 5000).flatMap((b) => (b.k === 'user' ? [b.msg.files?.length ?? 0] : []))).toEqual([0, 1]);
    });
    it('a message sent after the answer still comes last', () => {
      const c = C.addUser(again, user('3', 'And now?', { state: 'sending' }));
      expect(drawn(read(c, record(both)))).toEqual(['Hello!', MARK, '<failed>', 'Hello!', ANSWER, '--', 'And now?']);
    });
  });

  describe('a completed turn that shows more than its saved copy: it stands once, whole, where the copy stood', () => {
    const imgs = [{ id: 'i', name: 'shot.png' }] as any;
    it('what the person decided stays, also with later turns that only the record draws', () => {
      const c = send(send(fresh, 1, 'Paint it', 'Painted.', { decided: true }), 2, 'Thanks', ANSWER);
      expect(drawn(read(c, record([[1, 'Paint it', 'Painted.'], [2, 'Thanks', ANSWER]])))).toEqual(['Paint it', '(decided)', 'Painted.', 'Thanks', ANSWER]);
    });
    it('a message with an image: the record names the image on a line of its own, this visit shows it', () => {
      for (const o of [{}, { saved_turns: {} }]) {
        const now = read(send(fresh, 1, 'What is this?', 'A cat.', { p: { imgs } }), record([[1, '[Image: shot.png]\n\nWhat is this?', 'A cat.']], o));
        expect(drawn(now)).toEqual(['What is this?', 'A cat.']);
        expect(C.blocks(now, 5000).find((b) => b.k === 'user')).toMatchObject({ msg: { imgs } });
      }
    });
    it('an approval that waited already when this page came: the saved question stays, what this visit saw stands under it once', () => {
      const turnId = idOf(1);
      let c = C.addTurn(fresh, { turnId, now: 1000 });
      c = C.onTurn(c, chunk('Let me look. ', turnId));
      c = C.addDecided(c, { kind: 'deny', tool: 'bash', text: 'Use the lock file' });
      c = C.onTurn(c, chunk('Okay, not then.', turnId));
      c = C.onTurn(c, { type: 'receipt', body: { turn_id: turnId, state: 'completed' } }, 2000);
      const out = drawn(read(c, record([[1, 'Clean up', 'Let me look. Okay, not then.']])));
      expect(out.filter((x) => x === 'Clean up')).toHaveLength(1);
      expect(out).toContain('(decided)');
      expect(out.join(' ').split('Okay, not then.')).toHaveLength(2);
      expect(out).not.toContain('--');
    });
    it('anything less than sure keeps both: other words of the agent, other words of the person unproven, no name for the turn', () => {
      const c = send(fresh, 1, 'What is this?', 'A cat.', { p: { imgs } });
      const two = (turn: Turn, o = {}) => drawn(read(c, record([turn], o)));
      expect(two([1, '[Image: shot.png]\n\nWhat is this?', 'A dog.'])).toContain('--');
      expect(two([1, '[Image: shot.png]\n\nWhat is that?', 'A cat.'], { saved_turns: {} })).toContain('--');
      expect(two(['', '[Image: shot.png]\n\nWhat is this?', 'A cat.'])).toContain('--');
    });
  });

  describe('the newest failure keeps its place, its line and Retry', () => {
    it.each<[string, Turn[], Record<string, unknown>]>([
      ['the record ends with it', [['x', 'Before', 'Yes.'], [1, 'Check it', MARK]], {}],
      ['somebody else was answered since', [[1, 'Check it', MARK], ['x', 'Any news?', 'None.']], {}],
      // The same words from another tab, which failed the same way.
      ['somebody else sent the same words before it, and an older agent names no turns', [['x', 'Check it', MARK], [1, 'Check it', MARK]], older],
      ['somebody else sent the same words before it', [['x', 'Check it', MARK], [1, 'Check it', MARK]], {}],
    ])('%s', (_why, turns, o) => {
      const c = send(read(fresh, wire({ turns_total: 0, turns_returned: 0, turn_boundaries: [], turn_boundary_ids: [], saved_turns: {}, messages: [] })), 1, 'Check it', MARK);
      const now = read(c, record(turns, o));
      expect(drawn(now)).toEqual([...turns.flatMap(([, ...m]) => m), '--', 'Check it', MARK, '<failed>']);
      expect(retry(now)).toEqual(['1']);
    });
  });

  describe('anything else stays as it is: nothing is lost, and nothing changes its order', () => {
    it('two messages into the running turn, the first with a long file: the second is still there to read', () => {
      const long = 'x'.repeat(9 * 1024), files = [{ id: 'f', kind: 'text', name: 'a.txt', text: long, bytes: long.length, lines: 1 }] as any;
      const from = (text: string) => `[Message from the user while you were working, sent 09:12 — it may change or replace what you are doing]\n${text}`;
      const one = [from('Use this\n\n```text title=a.txt\n' + long + '\n```'), from('Don’t publish.')].join('\n\n');
      for (const reply of ['Built.', MARK]) {
        const c = send(send(fresh, 1, 'Build it', reply, { into: [{ text: 'Use this', p: { files } }, { text: 'Don’t publish.' }] }), 2, 'Thanks', ANSWER);
        const rows = blocksOf(C.blocks(read(c, record([[1, 'Build it', 'Starting.', one, reply], [2, 'Thanks', ANSWER]])), 5000));
        const users = rows.flatMap((b) => (b.k === 'user' ? [b] : []));
        // That very message, not another one with its words.
        expect(users.find((b) => b.key === 'u1f1')?.text, reply).toBe('Don’t publish.');
        expect(users.find((b) => b.key === 'u1f0')?.files?.map((f) => f.name), reply).toEqual(['a.txt']);
        // The saved failure between them still separates the two messages with the same words.
        const later = send(send(send(fresh, 1, 'Build it', reply, { into: [{ text: 'Use this', p: { files } }, { text: 'Don’t publish.' }] }), 2, 'Status?', MARK), 3, 'Don’t publish.', MARK);
        const all = blocksOf(C.blocks(read(later, record([[1, 'Build it', 'Starting.', one, reply], [2, 'Status?', MARK], [3, 'Don’t publish.', MARK]])), 5000));
        expect(all.flatMap((b) => (b.k === 'user' && !b.key.startsWith('saved-') ? [b.key] : [])), reply).toEqual(['u1', 'u1f0', 'u1f1', 'u3']);
        expect(all.flatMap(b => b.k === 'user' ? [b.text] : []).slice(-4)).toEqual(['Use this', 'Don’t publish.', 'Status?', 'Don’t publish.']);
      }
    });
    it('folds both failures behind recovered activity while keeping an unproven one and the later answer', () => {
      const base = send(fresh, 1, 'earlier', MARK);
      const recovered = { ...base, turns: [{ ...base.turns[0]!, recovered: true as const }] };
      const c = send(send(send(send(recovered, 2, 'two', MARK), 3, 'three', MARK), 4, 'four', MARK), 5, 'five', ANSWER);
      const now = read(c, record([[1, 'earlier', MARK], [2, 'two', MARK], ['', 'three', MARK], [4, 'four', MARK], [5, 'five', ANSWER]]));
      expect(drawn(now)).toEqual(['earlier', MARK, '--', 'earlier', MARK, '<failed>', 'two', MARK, '<failed>',
        'three', MARK, 'three', MARK, '<failed>', 'four', MARK, '<failed>', 'five', ANSWER]);
      expect(labels(C.blocks(now, 5000))).toContain('ask.recovered');
    });
    it('a failure behind one that stays keeps its place: how they ended stands in the order it happened', () => {
      const files = [{ id: 'f', name: 'a.txt', text: 'x', lines: 1 }] as any;
      const c = send(send(send(send(fresh, 1, 'one', MARK), 2, 'two', MARK, { p: { files } }), 3, 'three', MARK, { code: 'network' }), 4, 'four', ANSWER);
      const bs = C.blocks(read(c, record([[1, 'one', MARK], [2, 'two', MARK], [3, 'three', MARK], [4, 'four', ANSWER]])), 5000);
      expect(bs.flatMap((b) => (b.k === 'user' ? [b.key.startsWith('saved-') ? 'saved' : b.key] : b.k === 'outcome' ? [b.code] : b.k === 'notice' && b.label === 'ask.visit' ? ['--'] : [])))
        .toEqual(['saved', 'auth', 'saved', '--', 'u2', 'auth', 'saved', 'network', 'saved']);
      // So the end of the chat asks for no sign-in: it was answered since.
      expect(signInKeyOf(blocksOf(bs))).toBeNull();
    });
    it('a message or decision stays ahead of the proven failure', () => {
      const first = { ...user('0', 'Not sent yet', { state: 'notSent' }), afterTurn: null };
      const plain = read(again, record(both));
      expect(drawn({ ...plain, users: { ...plain.users, 0: first }, loose: ['0'] })).toEqual(['--', 'Not sent yet', 'Hello!', MARK, '<failed>', 'Hello!', ANSWER]);
      expect(drawn({ ...plain, notices: [{ k: 'decided', key: 'decision-1', d: { kind: 'answered', tool: '', text: 'Which colour?', answer: 'Blue' } as any }] }))
        .toEqual(['--', '(decided)', 'Hello!', MARK, '<failed>', 'Hello!', ANSWER]);
    });
    it('two proven failures in reverse record order still read in visit order', () => {
      const c = send(send(send(fresh, 1, 'one', MARK), 2, 'two', MARK), 3, 'three', ANSWER);
      expect(drawn(read(c, record([[2, 'two', MARK], [1, 'one', MARK], [3, 'three', ANSWER]]))))
        .toEqual(['one', MARK, '<failed>', 'two', MARK, '<failed>', 'three', ANSWER]);
    });
    it('the same word sent twice into the running turn, and the record holds it once: both stand there', () => {
      const c = send(send(fresh, 1, 'Build it', 'Built.', { into: [{ text: 'work' }, { text: 'work' }] }), 2, 'Thanks', ANSWER);
      const one = '[Message from the user while you were working, sent 09:12 — it may change or replace what you are doing]\nwork';
      expect(drawn(read(c, record([[1, 'Build it', 'Starting.', one, 'Built.'], [2, 'Thanks', ANSWER]]))).filter((x) => x === 'work')).toHaveLength(2);
    });
    it('two failures the record does not hold, the later one learned of first: they keep their order', () => {
      const c = send(send(send(fresh, 1, 'one', MARK), 2, 'two', MARK), 3, 'three', ANSWER);
      const [f1, f2, a] = c.turns as [C.TurnBlock, C.TurnBlock, C.TurnBlock];
      expect(drawn(read({ ...c, turns: [{ ...f2, afterTurn: idOf(1) }, f1, a] }, record([[3, 'three', ANSWER]]))))
        .toEqual(['three', ANSWER, '--', 'one', MARK, '<failed>', 'two', MARK, '<failed>']);
    });
    it('an empty boundary in the record: a proven answer still stands once, and a failure stays in this visit', () => {
      const c = again, seen = { ...c, turns: [{ ...c.turns[1]!, users: [], noPrompt: true as const }] };
      const body = { ...record(both), turns_total: 3, turns_returned: 3, turn_boundaries: [-1, 1, 3], turn_boundary_ids: [idOf(0), idOf(1), idOf(2)] };
      expect(drawn(read(seen, body))).toEqual(['Hello!', MARK, 'Hello!', ANSWER]);
      expect(drawn(read(c, body))).toEqual(['Hello!', MARK, 'Hello!', ANSWER, '--', 'Hello!', MARK, '<failed>']);
    });
    it('an empty boundary, and two failures with the same words: neither goes to the other one\'s message', () => {
      const c = send(send(send(fresh, 1, 'Hello!', MARK), 2, 'Hello!', MARK), 3, 'Hello!', ANSWER);
      const body = { ...record([[1, 'Hello!', MARK], [2, 'Hello!', MARK], [3, 'Hello!', ANSWER]]), turns_total: 4, turns_returned: 4, turn_boundaries: [-1, 1, 3, 5], turn_boundary_ids: [0, 1, 2, 3].map(idOf) };
      expect(drawn(read(c, body))).toEqual(['Hello!', MARK, 'Hello!', MARK, 'Hello!', ANSWER, '--', 'Hello!', MARK, '<failed>', 'Hello!', MARK, '<failed>']);
    });
    it('this visit holds two turns with the same id: both stay', () => {
      const c = again, [f, a] = c.turns as [C.TurnBlock, C.TurnBlock];
      expect(drawn(read({ ...c, turns: [f, { ...f }, a] }, record(both)))).toEqual(['Hello!', MARK, 'Hello!', ANSWER, '--', 'Hello!', MARK, '<failed>', 'Hello!', MARK, '<failed>']);
    });
    it('a question answered before the next message went in stands before that message', () => {
      const c = send(send(fresh, 1, 'Paint it', 'Painted.', { decided: true, into: [{ text: 'And large' }] }), 2, 'Thanks', ANSWER);
      const all = drawn(read(c, record([[1, 'Paint it', 'Starting.', 'And large', 'Painted.'], [2, 'Thanks', ANSWER]])));
      const at = all.indexOf('(decided)');
      expect(all.filter((x) => x === '(decided)')).toHaveLength(1);
      expect(all.slice(at).filter((x) => x === 'And large')).toHaveLength(1);
      expect(all.slice(at)).toContain('Painted.');
    });
    it.each(['failed', 'cancelled'] as const)('half an answer the record lacks (%s): the message does not stand there twice without "This visit" between', (state) => {
      const c = send(send(fresh, 1, 'Build it', 'Half of it', { state }), 2, 'Thanks', ANSWER);
      const all = drawn(read(c, record([[1, 'Build it'], [2, 'Thanks', ANSWER]])));
      expect(all.slice(0, 5)).toEqual(['Build it', 'Thanks', ANSWER, '--', 'Build it']);
      expect(all.at(-1)).toBe(`<${state}>`);
      // The half itself is still there: as the reply, or (stopped, so nobody checked it) with the steps.
      // (The agent proves only the answered turn; were the stopped one proven, its record would settle that it has no answer.)
      const bs = C.blocks(read(c, record([[1, 'Build it'], [2, 'Thanks', ANSWER]], { saved_turns: { [idOf(2)]: REV } })), 5000);
      expect(bs.flatMap((b) => (b.k === 'reply' ? [b.text] : b.k === 'trail' ? b.rows.flatMap((x) => (x.k === 'note' ? [x.text] : [])) : []))).toContain('Half of it');
    });

    const failedOnce = (text: string, p: Partial<C.UserMsg> = {}, o: Way = {}) => send(send(fresh, 1, text, MARK, { p, ...o }), 2, 'Thanks', ANSWER);
    const LONG = 'y'.repeat(8001);
    /** It ended without the mark, on the page and in the record. */
    const unmarked = send(send(fresh, 1, 'Hello!', '', { state: 'failed' }), 2, 'Thanks', ANSWER);
    const step: L.Step = { id: 'x1', name: 'bash', summary: '$ ls', ok: true, n: 0, seg: 0 };
    const stepped = { ...unmarked, turns: unmarked.turns.map((t, i) => (i ? t : { ...t, s: { ...t.s, steps: [step], stepsTotal: 1 } })) };
    const picture = { role: 'user', blocks: [{ kind: 'text', text: 'Hello!' }, { kind: 'image', image_id: 'img1', media_type: 'image/png' }] };
    const ran = { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: 'x1', tool_name: 'bash', input: { command: 'ls' } }] };
    const rest = [said('Thanks', 'user'), said(ANSWER, 'assistant')];
    const halted = send(send(fresh, 1, 'Hello!', '', { state: 'cancelled' }), 2, 'Thanks', ANSWER);
    const haltedAfter = (steps: L.Step[]) => ({ ...halted, turns: halted.turns.map((t, i) => (i ? t : { ...t, s: { ...t.s, steps, stepsTotal: steps.length } })) });
    const asSaved = record([[1, 'Hello!', 'x'], [2, 'Thanks', ANSWER]], { messages: [said('Hello!', 'user'), ran, ...rest] });
    it('a turn stopped after a step stands once, with its line, above what was said after it', () => {
      const all = drawn(read(haltedAfter([step, { ...step, id: 'x2', n: 1 }]), asSaved));
      expect(all.filter((x) => x === 'Hello!')).toHaveLength(1);
      expect(all.filter((x) => x === '<cancelled>')).toHaveLength(1);
      expect(all.indexOf('Hello!')).toBeLessThan(all.indexOf('<cancelled>'));
      expect(all.indexOf('<cancelled>')).toBeLessThan(all.indexOf('Thanks'));
      expect(all).not.toContain('--');
    });
    const CANCELLED = '[response interrupted: cancelled by the user]';
    /** Stopped, and seen to its end frame. */
    const stoppedAt = (text: string, live: string): C.Conv => {
      const turnId = idOf(1);
      let c = C.addTurn(C.addUser(fresh, user('1', text, { state: 'sending' })), { turnId, user: '1', now: 1000 });
      c = C.patchUser(c, '1', { state: 'sent', turnId });
      if (live) c = C.onTurn(c, chunk(live, turnId));
      c = C.onTurn(c, chunk('\n\n' + CANCELLED, turnId));
      c = C.onTurn(c, { type: 'frame', name: 'agent_done', data: { seq: ++SEQ, incarnation: 'i1', turn_id: turnId, event: { type: 'event.agent_done', data: { outcome: 'cancelled' } } } });
      return C.onTurn(c, { type: 'receipt', body: { turn_id: turnId, state: 'cancelled' } }, 2000);
    };
    /** As drawn, without the agent's closing line (display.ts turns it into how the turn ended). */
    const shown = (c: C.Conv) => drawn(c).map((x) => x.replace(CANCELLED, '').trim()).filter((x) => x !== '');
    it.each<[string, string, string]>([['the record holds only that it was stopped', 'The lighthouse had', CANCELLED],
      ['the record holds its first words too', 'The lighthouse had', 'The light\n\n' + CANCELLED], ['nothing was written yet', '', CANCELLED]])(
      'an answer stopped before any step stands once, with its line: %s', (_why, live, kept) => {
        const c = stoppedAt('Tell me a story', live), told = ['Tell me a story', ...(live ? [live] : []), '<cancelled>'];
        for (const o of [{}, { saved_turns: { [idOf(1)]: REV } }]) expect(shown(read(c, record([[1, 'Tell me a story', kept]], o)))).toEqual(told);
        const later = send(c, 2, 'Thanks', ANSWER);
        expect(shown(read(later, record([[1, 'Tell me a story', kept], [2, 'Thanks', ANSWER]])))).toEqual([...told, 'Thanks', ANSWER]);
      });
    it('the review the agent keeps of a stopped turn, unknown to this visit: the turn still stands once, with that review under it', () => {
      const c = send(stoppedAt('Tell me a story', 'The lighthouse had'), 2, 'Thanks', ANSWER);
      const kept = { turnId: idOf(1), state: 'done' } as unknown as NonNullable<L.AskState['review']>;
      const both = { ...read(c, record([[1, 'Tell me a story', 'The light\n\n' + CANCELLED], [2, 'Thanks', ANSWER]])), savedReviews: new Map([[idOf(1), kept]]) };
      expect(shown(both)).toEqual(['Tell me a story', 'The lighthouse had', '<cancelled>', 'Thanks', ANSWER]);
      expect(C.blocks(both, 5000).flatMap((b) => (b.k === 'review' ? [b.review] : []))).toEqual([kept]);
    });
    it('its end frame never came: once, with the words the record holds, as soon as the record proves it', () => {
      const c = send(fresh, 1, 'Tell me a story', 'The lighthouse had', { state: 'cancelled' });
      const body = (o = {}) => record([[1, 'Tell me a story', 'The lighthouse\n\n' + CANCELLED]], o);
      const all = shown(read(c, body({ saved_turns: { [idOf(1)]: REV } })));
      expect(all.map((x) => x.replace(CANCELLED, '').trim())).toEqual(['Tell me a story', 'The lighthouse', '<cancelled>']);
      expect(shown(read(c, body({ saved_turns: {} })))).toContain('--');
    });
    it('words, a step, then the closing line in a part of its own: once, with what this page saw', () => {
      const looked = record([[1, 'Hello!', 'x']], { messages: [said('Hello!', 'user'), { role: 'assistant', blocks: [{ kind: 'text', text: 'Looking.' }, ...ran.blocks] }, said(CANCELLED, 'assistant')], turn_boundaries: [2] });
      const alone = stoppedAt('Hello!', 'Looking.');
      const c = { ...alone, turns: alone.turns.map((t) => ({ ...t, s: { ...t.s, segs: ['Looking.', 'It is'], steps: [{ ...step, seg: 1 }], stepsTotal: 1 } })) };
      const all = drawn(read(c, looked));
      expect(all.filter((x) => x === 'Hello!')).toHaveLength(1);
      expect(all).toContain('It is');
      expect(all).not.toContain('--');
    });
    const kept = 'The light\n\n' + CANCELLED, proven = { saved_turns: { [idOf(1)]: REV } };
    it('the words of the message went with a reload: the saved ones stay, above the answer that stands once', () => {
      const c = C.patchUser(stoppedAt('Tell me a story', 'The lighthouse had'), '1', { text: '' });
      for (const o of [{}, proven]) expect(shown(read(c, record([[1, 'Tell me a story', kept]], o)))).toContain('Tell me a story');
      expect(shown(read(c, record([[1, 'Tell me a story', kept]], proven)))).toEqual(['Tell me a story', 'The lighthouse had', '<cancelled>']);
    });
    it('the agent read it together with a message this page does not know: the saved words stay', () => {
      const alone = stoppedAt('Tell me a story', 'The lighthouse had');
      const c = { ...alone, turns: alone.turns.map((t) => ({ ...t, batch: ['cmd-1', 'cmd-2'] })) };
      expect(shown(read(c, record([[1, 'Tell me a story\n\nAnd a poem', kept]], proven)))).toContain('Tell me a story\n\nAnd a poem');
    });
    it('the same before this page heard which messages were read together', () => {
      const alone = stoppedAt('Tell me a story', 'The lighthouse had');
      const c = { ...alone, turns: alone.turns.map((t) => ({ ...t, batch: ['cmd-1'], awaitingBatch: true })) };
      expect(shown(read(c, record([[1, 'Tell me a story\n\nAnd a poem', kept]], proven)))).toContain('Tell me a story\n\nAnd a poem');
    });
    it('a picture only the record knows (sent from another tab) stays with its message', () => {
      const body = record([[1, 'Hello!', kept]], { ...proven, messages: [picture, said(kept, 'assistant')] });
      const all = C.blocks(read(stoppedAt('Hello!', 'The lighthouse had'), body), 9000);
      expect(all.some((b) => b.k === 'user' && b.msg.pics?.length === 1)).toBe(true);
    });
    it('keeps the number of the turn, for its menu', () => {
      const body = record([[1, 'Tell me a story', kept]], proven);
      const before = C.blocks(read({ ...C.emptyConv(SID), memory: true }, body), 9000).flatMap((b) => ('turn' in b && b.turn !== undefined ? [b.turn] : []));
      const all = C.blocks(read(stoppedAt('Tell me a story', 'The lighthouse had'), body), 9000);
      expect(before).toHaveLength(1);
      expect(all.flatMap((b) => ('turn' in b && b.turn !== undefined ? [b.turn] : []))).toEqual(before);
    });
    it('a turn that went to sleep was not stopped: both stay', () => {
      const alone = stoppedAt('Tell me a story', 'The lighthouse had');
      const c = { ...alone, turns: alone.turns.map((t) => ({ ...t, slept: true as const })) };
      expect(drawn(read(c, record([[1, 'Tell me a story', kept]], proven)))).toContain('--');
    });
    it('other words in the record than this page saw: both stay', () => {
      expect(drawn(read(stoppedAt('Tell me a story', 'The lighthouse'), record([[1, 'Tell me a story', 'A harbour\n\n' + CANCELLED]])))).toContain('--');
    });
    it('a stopped turn whose record holds a step this page did not see stays in both', () => {
      expect(drawn(read(haltedAfter([{ ...step, id: 'other' }]), asSaved))).toContain('--');
    });
    it.each<[string, C.Conv, Record<string, unknown>]>([
      ['a step ran, and the record holds only the message', stepped, record([[1, 'Hello!'], [2, 'Thanks', ANSWER]])],
      ['the record holds a step this page did not see', unmarked, record([[1, 'Hello!', 'x'], [2, 'Thanks', ANSWER]], { messages: [said('Hello!', 'user'), ran, ...rest] })],
      ['the record holds a picture with it', failedOnce('Hello!'), record([[1, 'Hello!', MARK], [2, 'Thanks', ANSWER]], { messages: [picture, said(MARK, 'assistant'), ...rest] })],
      ['other words in the record', failedOnce('Hello!'), record([[1, 'Hello', MARK], [2, 'Thanks', ANSWER]])],
      ['more words in the record', failedOnce('Hello!'), record([[1, 'Hello! And more', MARK], [2, 'Thanks', ANSWER]])],
      ['another mark in the record', failedOnce('Hello!'), record([[1, 'Hello!', '[response failed: network]'], [2, 'Thanks', ANSWER]])],
      ['no mark in the record', failedOnce('Hello!'), record([[1, 'Hello!'], [2, 'Thanks', ANSWER]])],
      ['a message too long to be drawn whole', failedOnce(LONG), record([[1, LONG, MARK], [2, 'Thanks', ANSWER]])],
      ['a file went with it', failedOnce('Hello!', { files: [{ id: 'f', name: 'a.txt', text: 'x', lines: 1 }] as any }), record([[1, 'Hello!', MARK], [2, 'Thanks', ANSWER]])],
      ['it may be what a review found', failedOnce('Hello!', { reason: 'ask.maybeReviewFix' }), record([[1, 'Hello!', MARK], [2, 'Thanks', ANSWER]])],
      ['it was stopped', failedOnce('Hello!', {}, { state: 'cancelled' }), record([[1, 'Hello!', MARK], [2, 'Thanks', ANSWER]])],
      ['the record does not name it', failedOnce('Hello!'), record([['', 'Hello!', MARK], [2, 'Thanks', ANSWER]])],
      ['an older agent, which names no turns', failedOnce('Hello!'), record([[1, 'Hello!', MARK], [2, 'Thanks', ANSWER]], older)],
      ['the record names it twice', failedOnce('Hello!'), record([[1, 'Hello!', MARK], [1, 'Hello!', MARK], [2, 'Thanks', ANSWER]])],
      ['the record is being rewritten', { ...failedOnce('Hello!'), rewritePending: true }, record([[1, 'Hello!', MARK], [2, 'Thanks', ANSWER]])],
    ])('%s: it stays in this visit, whole', (_why, c, body) => {
      const all = drawn(read(c, body)), visit = all.slice(all.indexOf('--') + 1);
      expect(all).toContain('--');
      expect(visit[0]).toBe(c.users['1']!.text);
      expect(visit.filter((x) => x === '<failed>' || x === '<cancelled>')).toHaveLength(1);
      expect(all.slice(0, all.indexOf('--')).some((x) => x.startsWith('<'))).toBe(false);
    });
  });
});

describe('a turn of this visit that saved history holds, without turn ids (by place, prompt and answer)', () => {
  const GOING = 'Going well — ready when you are. Got a task in mind, or just checking in?';
  const GOOD = 'All good here. What can I help you with?';
  const pairs: [string, string][] = [['Hello!', ANSWER], ['how is it going?', GOING], ['good', GOOD]];
  /** The record holding the first `n` of the exchanges, as an agent without turn ids answers it. */
  const record = (n: number, list = pairs) => wire({ turns_total: n, turns_returned: n, turn_boundaries: list.slice(0, n).map((_, i) => 2 * i + 1),
    turn_boundary_ids: undefined, saved_turns: undefined, history: undefined,
    messages: list.slice(0, n).flatMap(([q, a]) => [said(q, 'user'), said(a, 'assistant')]) });
  const install = (c: C.Conv, body: Record<string, unknown>): C.Conv => ({ ...c, saved: savedOf(transcript(body, SID)!, 0) });
  /** Sends `text` here and lets the agent answer `reply`, completed. */
  const exchange = (c: C.Conv, uid: string, text: string, reply: string, state: L.Terminal['state'] = 'completed'): C.Conv => {
    const turnId = 'turn-4f1c2a9e0b7d3c51-' + uid;
    c = C.addTurn(C.addUser(c, user(uid, text, { state: 'sending' })), { user: uid, now: 1000 });
    c = C.patchUser(c, uid, { state: 'sent', turnId });
    c = { ...c, turns: [...c.turns.slice(0, -1), { ...C.current(c)!, s: { ...C.current(c)!.s, turnId } }] };
    c = C.onTurn(c, chunk(reply, turnId));
    return C.onTurn(c, { type: 'receipt', body: { turn_id: turnId, state } }, 2000);
  };
  const open = (n: number): C.Conv => install({ ...C.emptyConv(SID), memory: true }, record(n));

  it('folds each turn sent here once saved history holds it (the reported chat: two messages after an earlier visit)', () => {
    let c = exchange(open(1), '2', 'how is it going?', GOING);
    c = install(c, record(2));
    c = exchange(c, '3', 'good', GOOD);
    // Saved history holds the first two; the turn just finished is shown for this visit until the record holds it.
    expect(texts(C.blocks(c, 3000))).toEqual(['Hello!', ANSWER, 'how is it going?', GOING, 'good', GOOD]);
    expect(C.blocks(c, 3000).filter(b => b.k === 'user' && !b.key.startsWith('saved-')).map(b => b.k === 'user' && b.msg.text)).toEqual(['good']);
    c = install(c, record(3));
    const out = C.blocks(c, 3000);
    expect(texts(out)).toEqual(['Hello!', ANSWER, 'how is it going?', GOING, 'good', GOOD]);
    expect(out.every(b => b.key.startsWith('saved-'))).toBe(true);
  });

  it('folds two turns that ended before saved history was read again, in order', () => {
    let c = exchange(open(1), '2', 'how is it going?', GOING);
    c = exchange(c, '3', 'good', GOOD);
    expect(c.turns.map(t => t.savedBase)).toEqual([1, 1]);
    expect(texts(C.blocks(install(c, record(3)), 3000))).toEqual(['Hello!', ANSWER, 'how is it going?', GOING, 'good', GOOD]);
    // Only the first is saved yet: the second stays in this visit.
    expect(texts(C.blocks(install(c, record(2)), 3000))).toEqual(['Hello!', ANSWER, 'how is it going?', GOING, 'good', GOOD]);
    expect(C.blocks(install(c, record(2)), 3000).filter(b => b.key.startsWith('saved-')).length).toBe(4);
  });

  it('folds the first turn of a new chat (nothing was saved before it)', () => {
    const c = exchange({ ...C.emptyConv(null), memory: true }, '1', 'Hello!', ANSWER);
    expect(C.current(c)!.savedBase).toBe(0);
    expect(texts(C.blocks(install(c, record(1)), 3000))).toEqual(['Hello!', ANSWER]);
  });

  it('never folds into a saved turn that was there before it started, even one with the same words', () => {
    const same: [string, string][] = [['good', GOOD], ['good', GOOD]];
    const c = exchange(install({ ...C.emptyConv(SID), memory: true }, record(1, same)), '2', 'good', GOOD);
    expect(texts(C.blocks(c, 3000))).toEqual(['good', GOOD, 'good', GOOD]);
    expect(texts(C.blocks(install(c, record(2, same)), 3000))).toEqual(['good', GOOD, 'good', GOOD]);
    expect(C.blocks(install(c, record(2, same)), 3000).filter(b => !b.key.startsWith('saved-') && b.k !== 'notice')).toEqual([]);
  });

  it('keeps both when the saved turn at its place says something else, or the place is not known', () => {
    const c = exchange(open(1), '2', 'how is it going?', GOING);
    const other: [string, string][] = [['Hello!', ANSWER], ['how is it going?', 'Fine.']];
    expect(texts(C.blocks(install(c, record(2, other)), 3000))).toEqual(['Hello!', ANSWER, 'how is it going?', 'Fine.', 'how is it going?', GOING]);
    const unknown = { ...c, turns: c.turns.map(t => ({ ...t, savedBase: undefined })) };
    expect(texts(C.blocks(install(unknown, record(2)), 3000))).toHaveLength(6);
  });

  it('keeps both while a rewrite or a shorter read is unsettled, and keeps a turn that did not complete', () => {
    const c = install(exchange(open(1), '2', 'how is it going?', GOING), record(2));
    for (const o of [{ rewritePending: true }, { shorter: true }, { trimUnknown: {} }]) expect(texts(C.blocks({ ...c, ...o }, 3000))).toHaveLength(6);
    const failed = install(exchange(open(1), '2', 'how is it going?', GOING, 'failed'), record(2));
    expect(texts(C.blocks(failed, 3000))).toHaveLength(6);
  });
});

describe('provenTurns: the transcript fields that prove a turn is saved', () => {
  it('reads the agent shape: saved_turns ids that turn_boundary_ids names', () => {
    expect([...proofOf(wire())]).toEqual([ID]);
    expect([...proofOf(wire({ turns_total: 2, turns_returned: 2, turn_boundaries: [1, 3], turn_boundary_ids: ['', ID],
      messages: [said('a', 'user'), said('b', 'assistant'), said('c', 'user'), said('d', 'assistant')] }))]).toEqual([ID]);
    // One turn may own two boundaries (its work and a note it ended with).
    expect([...proofOf(wire({ turns_total: 2, turns_returned: 2, turn_boundaries: [1, 3], turn_boundary_ids: [ID, ID],
      messages: [said('a', 'user'), said('b', 'assistant'), said('c', 'user'), said('d', 'assistant')] }))]).toEqual([ID]);
    expect([...proofOf(wire({ saved_turns: {} }))]).toEqual([]);
  });

  it.each([
    ['turn_boundary_ids missing', { turn_boundary_ids: undefined }],
    ['turn_boundary_ids not an array', { turn_boundary_ids: { 0: ID } }],
    ['turn_boundary_ids shorter than the boundaries', { turn_boundary_ids: [] }],
    ['turn_boundary_ids longer than the boundaries', { turn_boundary_ids: [ID, ''] }],
    ['turn_boundary_ids with a non-string', { turn_boundary_ids: [7] }],
    ['turn_boundary_ids with null', { turn_boundary_ids: [null] }],
    ['saved_turns missing', { saved_turns: undefined }],
    ['saved_turns null', { saved_turns: null }],
    ['saved_turns an array', { saved_turns: [ID] }],
    ['saved_turns a string', { saved_turns: ID }],
    ['a revision of 0', { saved_turns: { [ID]: 0 } }],
    ['a negative revision', { saved_turns: { [ID]: -REV } }],
    ['a fractional revision', { saved_turns: { [ID]: 1.5 } }],
    ['a revision as a string', { saved_turns: { [ID]: String(REV) } }],
    ['a revision past the safe integers', { saved_turns: { [ID]: 2 ** 53 } }],
    ['a revision that is null', { saved_turns: { [ID]: null } }],
    // Contradiction: the record says a turn is saved that none of its boundaries names.
    ['a saved turn no boundary names', { saved_turns: { [ID]: REV, other: REV } }],
    ['the saved turn named by no boundary', { turn_boundary_ids: [''] }],
  ])('proves nothing on %s', (_why, o) => {
    expect([...proofOf(wire(o))]).toEqual([]);
  });

  it('never proves an id that is not a turn id (an empty one, one this page could not name)', () => {
    expect([...proofOf(wire({ turn_boundary_ids: ['has space'], saved_turns: { 'has space': REV } }))]).toEqual([]);
    expect([...proofOf(wire({ turn_boundary_ids: [''], saved_turns: { '': REV } }))]).toEqual([]);
  });

  it('is never kept in the stored preview of the record', async () => {
    const { previewOf } = await import('./saved');
    const t = transcript(wire(), SID)!;
    expect(JSON.stringify(previewOf(t))).not.toContain(ID);
  });
});
