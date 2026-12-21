// A turn this visit saw end is drawn once when the saved record proves it holds that turn: the transcript's saved_turns
// (the agent's turn id with its confirmed saved revision) named by turn_boundary_ids. Without that proof it is drawn twice,
// in saved history and again under "This visit".
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import type * as L from './logic';
import { provenTurns, savedOf, transcript } from './saved';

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
