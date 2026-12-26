// A turn whose pieces did not all reach this page (a window that stood still, a phone in the pocket): once the turn completed and the
// saved record proves it holds it, the text drawn is the saved one, whole, in the same place. With the agent's own word for it
// (event.replay_gap) the whole turn is the record's, its steps too; without, a part that misses pieces. While the turn runs nothing is
// said and nothing moves; a hole that nothing will fill is said in one line.
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import * as L from './logic';
import { provenTurns, savedOf, transcript, turnIds } from './saved';

const SID = '6b0e2f4c-9a51-4d3e-8c27-1f5a9d0b7e34';
const ID = 'turn-4f1c2a9e0b7d3c51-1';
const WHOLE = 'The build is green. All 41 tests passed, and the new page is live.';
const HOLED = 'The build is green. passed, and the new page is live.';
type Ev = readonly [string, Record<string, unknown>];
const text = (t: string): Ev => ['event.stream_chunk', { text: t }];
const step = (id: string): Ev[] => [['event.tool_call', { tool_id: id, name: 'bash', summary: id }], ['event.tool_result', { tool_id: id, is_error: false }]];
const MARK: Ev = ['event.replay_gap', {}];

const t = (x: string) => ({ kind: 'text', text: x });
const ran = (id: string) => [{ kind: 'tool_use', tool_id: id, tool_name: 'bash', input: {} }, { kind: 'tool_result', tool_id: id, is_error: false }];
/** The saved record after the turn, `blocks` being what the agent wrote in it. */
const record = (blocks: unknown[], o: Record<string, unknown> = {}) => {
  const body = { session_id: SID, after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1], turn_boundary_ids: [ID], saved_turns: { [ID]: 7 },
    messages: [{ role: 'user', blocks: [t('Check the build')] }, { role: 'assistant', blocks }], ...o };
  const r = transcript(body, SID)!;
  return savedOf(r, 0, provenTurns(body, r), turnIds(body, r));
};
/** The turn as this page saw it. A decision made in it keeps it in this visit (saved history does not show decisions). */
function visit(events: Ev[], o: { state?: L.Terminal['state'] | null; plain?: true } = {}): C.Conv {
  const user: C.UserMsg = { id: '1', text: 'Check the build', at: 1000, key: 'k1', via: 'create', state: 'sending', turnId: null, commandId: null, reason: '' };
  let c: C.Conv = { ...C.addUser(C.emptyConv(null), user), memory: true };
  c = C.addTurn(c, { turnId: ID, user: '1', now: 1000 });
  c = { ...C.patchUser(c, '1', { state: 'sent', turnId: ID }), sid: SID };
  if (!o.plain) c = { ...c, turns: [{ ...C.current(c)!, decided: [{ step: 0, kind: 'once', tool: 'bash', text: 'make' }] }] };
  let seq = 0;
  for (const [type, data] of events) c = C.onTurn(c, { type: 'frame', name: type.slice(6), data: { seq: ++seq, incarnation: 'i1', turn_id: ID, event: { type, data } } });
  const state = o.state === undefined ? 'completed' : o.state;
  return state ? C.onTurn(c, { type: 'receipt', body: { turn_id: ID, state } }, 2000) : c;
}
const mine = (c: C.Conv) => C.blocks(c, 3000).filter((b) => !b.key.startsWith('saved-'));
const reply = (c: C.Conv) => mine(c).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').at(-1);
const notes = (c: C.Conv) => mine(c).flatMap((b) => (b.k === 'trail' ? b.rows.flatMap((r) => (r.k === 'note' ? [r.text] : [])) : []));
const rows = (c: C.Conv) => mine(c).flatMap((b) => (b.k === 'trail' ? b.rows.flatMap((r) => (r.k === 'step' ? [r.step] : [])) : []));
const steps = (c: C.Conv) => rows(c).map((x) => x.id);
const says = (c: C.Conv, label: string) => C.blocks(c, 3000).some((b) => b.k === 'notice' && b.label === label);
const holed = (mark: boolean) => [text('The build is green. '), ...(mark ? [MARK] : []), text('passed, and the new page is live.')];

describe('an answer with a piece missing', () => {
  for (const mark of [true, false]) {
    it(`is the saved one once it is read, in the same place (${mark ? 'the agent said so' : 'nothing said so'})`, () => {
      const before = visit(holed(mark));
      expect(reply(before)?.text).toBe(HOLED);
      const after = { ...before, saved: record([t(WHOLE)]) };
      expect(reply(after)).toMatchObject({ text: WHOLE, key: reply(before)!.key, final: true, cut: false });
      expect(says(after, 'ask.missedPart')).toBe(false);
    });
  }

  it('a turn saved history can show whole is drawn once, from there', () => {
    const out = C.blocks({ ...visit(holed(true), { plain: true }), saved: record([t(WHOLE)]) }, 3000);
    expect(out.filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text)).toEqual([WHOLE]);
    expect(out.every((b) => b.key.startsWith('saved-'))).toBe(true);
  });

  it('the page cut the answer at its limit: the saved one is not cut', () => {
    const c = visit([text(WHOLE.slice(0, 20))]);
    const cut = { ...c, turns: [{ ...C.current(c)!, s: { ...C.current(c)!.s, cut: true } }] };
    expect(reply(cut)?.cut).toBe(true);
    expect(reply({ ...cut, saved: record([t(WHOLE)]) })).toMatchObject({ text: WHOLE, cut: false });
  });

  it('text between two steps is filled too', () => {
    const c = visit([text('First look: clean.'), ...step('a'), text('Done.')]);
    expect(notes(c)).toEqual(['First look: clean.']);
    const saved = record([t('First look: the tree is clean.'), ...ran('a'), t('Done.')]);
    expect(notes({ ...c, saved })).toEqual(['First look: the tree is clean.']);
    expect(reply({ ...c, saved })?.text).toBe('Done.');
  });

  it('a step lost with it left two parts in one: the whole turn is the saved one when the agent said that output is missing', () => {
    const saved = record([t('Let me look.'), ...ran('a'), t(WHOLE)]);
    const after = { ...visit([text('Let me look.'), MARK, text('and the new page is live.')]), saved };
    expect(reply(after)?.text).toBe(WHOLE);
    expect(notes(after)).toEqual(['Let me look.']);
    expect(steps(after)).toEqual(['a']);
    expect(says(after, 'ask.missedPart')).toBe(false);
    // Nothing said so: only text the saved answer holds entirely is replaced.
    expect(reply({ ...visit([text('Let me look.'), text('and the new page is live.')]), saved })?.text).toBe('Let me look.and the new page is live.');
  });

  it('a hole between two steps: no part keeps it, whatever the parts were called here', () => {
    const c = visit([text('First: '), MARK, ...step('b'), text('Second.'), ...step('c'), text('Done.')]);
    const saved = record([t('First: the tree is clean.'), ...ran('a'), t('A look at the tests.'), ...ran('b'), t('Second.'), ...ran('c'), t('Done.')]);
    expect(notes({ ...c, saved })).toEqual(['First: the tree is clean.', 'A look at the tests.', 'Second.']);
    expect(steps({ ...c, saved })).toEqual(['a', 'b', 'c']);
    expect(reply({ ...c, saved })?.text).toBe('Done.');
  });

  it('the steps this page saw keep their words and times', () => {
    const c = visit([['event.tool_call', { tool_id: 'a', name: 'bash', summary: 'make check' }], ['event.tool_result', { tool_id: 'a', is_error: false }], MARK, text('Done.')]);
    const own = rows(c)[0]!;
    expect(rows({ ...c, saved: record([...ran('a'), t('Done.')]) })).toEqual([own]);
  });
});

describe('what stays as this page saw it', () => {
  it('a whole answer, also where the page parts its paragraphs in another way than the record', () => {
    expect(reply({ ...visit([text('Alpha.\n\nBeta.')]), saved: record([t('Alpha.'), t('Beta.')]) })?.text).toBe('Alpha.\n\nBeta.');
  });
  it('an answer that says something else than the record, and one no read proves', () => {
    expect(reply({ ...visit([text('Another answer.')]), saved: record([t(WHOLE)]) })?.text).toBe('Another answer.');
    expect(reply({ ...visit(holed(false)), saved: record([t(WHOLE)], { saved_turns: {} }) })?.text).toBe(HOLED);
  });
  it('a turn that failed: its own words, and the line that something is missing when the agent said so', () => {
    const saved = record([t(WHOLE)]);
    const c = { ...visit(holed(true), { state: 'failed' }), saved };
    expect(reply(c)?.text).toBe(HOLED);
    expect(says(c, 'ask.missedPart')).toBe(true);
    expect(says({ ...visit(holed(false), { state: 'failed' }), saved }, 'ask.missedPart')).toBe(false);
  });
  it('a turn that took a message on its way: the answer is the saved one, and the line says that the rest may miss something', () => {
    const c = visit(holed(true)), turn = C.current(c)!;
    const joined = { ...c, turns: [{ ...turn, marks: [{ user: '', step: 0, seg: 0 }] }], saved: record([t(WHOLE)]) };
    expect(reply(joined)?.text).toBe(WHOLE);
    expect(says(joined, 'ask.missedPart')).toBe(true);
  });
});

describe('the agent says that output is missing', () => {
  it('nothing is said or moved while the turn runs, nor before the record was read', () => {
    const quiet = C.blocks(visit(holed(false), { state: null }), 3000);
    expect(C.blocks(visit(holed(true), { state: null }), 3000)).toEqual(quiet);
    expect(says(visit(holed(true)), 'ask.missedPart')).toBe(false);
  });
  it('a record read after the turn that does not prove it: the line says so', () => {
    for (const o of [{ turn_boundary_ids: undefined, saved_turns: undefined }, { turn_boundary_ids: [''] }]) {
      const c = { ...visit(holed(true)), saved: record([t(WHOLE)], o) };
      expect(reply(c)?.text).toBe(HOLED);
      expect(says(c, 'ask.missedPart')).toBe(true);
    }
  });
  for (const save of ['failed', 'unknown', 'none']) {
    it(`the agent did not save the turn (${save}): its own words, and the line at once, by the end frame or by the receipt`, () => {
      const done: Ev = ['event.agent_done', { outcome: 'completed', history_save: save }];
      const byFrame = visit([...holed(true), done], { state: null });
      const byReceipt = C.onTurn(visit(holed(true), { state: null }), { type: 'receipt', body: { turn_id: ID, state: 'completed', history_save: save } }, 2000);
      for (const c of [byFrame, byReceipt]) {
        expect(reply(c)?.text).toBe(HOLED);
        expect(says(c, 'ask.missedPart')).toBe(true);
      }
      expect(says(visit([...holed(false), done], { state: null }), 'ask.missedPart')).toBe(false);
    });
  }
  it('it is this turn\'s alone: the next one starts whole', () => {
    const c = visit(holed(true));
    expect(C.current(c)!.s.hole).toBe(true);
    expect(L.nextTurn(C.current(c)!.s, {}).hole).toBe(false);
  });
});
