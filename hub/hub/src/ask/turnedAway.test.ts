// A message the agent turned away with its turn (its model cannot be started): nothing of it is saved, so the chat says so, gives the
// agent's own reason with the way to another model, and hands the words and files back once. It is never sent again by itself. A turn the
// agent did take in, whatever became of it, keeps its own ways. Real journal over the fake storage.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { world, type World } from './accept/env';
import * as C from './conv';
import { ConversationStore } from './conversation';
import type { AskEngine } from './engine';
import type { Beat } from './fake';
import type * as L from './logic';
import { actionsOf } from './rowActions';
import { blocksOf } from './source';
import strings from './strings.en.json';

let w: World | null = null;
beforeEach(() => sessionStorage.clear());
afterEach(() => { w?.dispose(); w = null; });

const GONE = 'Hoody no longer offers opencode/big-pickle, because OpenCode\'s free models work only in OpenCode\'s own app. Choose another model in the Hub under Model.';
const REFUSE: Beat[] = [{ k: 'refuse', code: 'model_unavailable', message: GONE }];
const SWITCH = '/ai/c/s1?details=model';

/** A chat whose agent plays `script`, one list a turn, with these messages sent one after the other. */
async function chat(script: Beat[][], ...messages: string[]): Promise<AskEngine> {
  w = world({ script, namesTurns: true });
  const eng = await w.dock();
  for (const text of messages) { expect(eng.send(text)).toBe(true); await w.flush(3000); }
  return eng;
}
const drawn = (e: AskEngine) => blocksOf(C.blocks(e.getSnapshot().conv, 0), { switchHref: SWITCH }) as any[];
const rows = (e: AskEngine) => drawn(e).filter((b) => b.k === 'user');
const bad = (e: AskEngine) => drawn(e).filter((b) => b.k === 'line' && b.tone === 'bad');
const sent = () => w!.agent.log.filter(([m]) => m === 'turn' || m === 'command' || m === 'create').length;

describe('a message whose model cannot be started', () => {
  it('says that it was not taken, in the agent\'s words why, and offers this chat\'s model switch and Edit, no Retry', async () => {
    const eng = await chat([REFUSE], 'Keep these words');
    expect(rows(eng)).toMatchObject([{ text: 'Keep these words', turnedAway: true, note: { text: strings['ask.refused'], bad: true }, actions: ['takeBack'] }]);
    expect(bad(eng)).toMatchObject([{ text: GONE, ways: [{ label: strings['ask.switchModel'], href: SWITCH, model: true }] }]);
    expect(bad(eng)[0].link).toBeUndefined();
  });

  it('hands the words back once: the row and the reason stay, and nothing goes to the agent', async () => {
    const eng = await chat([REFUSE], 'Keep these words');
    const before = sent(), [u] = eng.turnedAway();
    expect(u).toMatchObject({ text: 'Keep these words', fits: true });
    expect(eng.takeBack(u!.id)).toBe('Keep these words');
    expect(eng.takeBack(u!.id), 'once').toBeNull();
    expect(eng.turnedAway()).toEqual([]);
    expect(rows(eng)).toMatchObject([{ text: 'Keep these words', note: { text: strings['ask.refused'] } }]);
    expect(rows(eng)[0].actions).toBeUndefined();
    expect(bad(eng)).toHaveLength(1);
    await w!.flush(3000);
    expect(sent()).toBe(before);
  });

  it('its files come back with it, all or none', async () => {
    const file = (id: string) => ({ id, kind: 'text' as const, name: id + '.txt', text: 'x', bytes: 1, lines: 1 });
    const eng = await chat([REFUSE]), draft = (ids: string[]) => { (eng as any).att = { ...(eng as any).att, items: ids.map(file) }; };
    draft(['a']);
    expect(eng.send('Read this')).toBe(true);
    await w!.flush(3000);
    const [u] = eng.turnedAway();
    expect(eng.getSnapshot().att.items).toEqual([]);
    draft(Array.from({ length: 40 }, (_, i) => 'full' + i));
    expect(eng.turnedAway()[0]!.fits).toBe(false);
    expect(eng.takeBack(u!.id), 'no room: the row keeps them').toBeNull();
    draft([]);
    expect(eng.takeBack(u!.id)).toBe('Read this');
    expect(eng.getSnapshot().att.items.map((x) => x.id)).toEqual(['a']);
    expect(rows(eng)[0].files).toHaveLength(1);
  });

  it('a later message beside an older answer: only that one is handed back', async () => {
    const eng = await chat([[{ k: 'text', text: 'Hello.' }], REFUSE], 'Say hello', 'And now this');
    expect(eng.turnedAway().map((u) => u.text)).toEqual(['And now this']);
    expect(rows(eng).at(-1)).toMatchObject({ text: 'And now this', turnedAway: true });
    expect(rows(eng).filter((b) => b.turnedAway)).toHaveLength(1);
  });

  const LATER: Beat[][] = [[{ k: 'text', text: 'Hello.' }], REFUSE, [{ k: 'text', text: 'Here it is.' }]];
  it('sent again and answered: that answer is the last word, and nothing says any more that it failed', async () => {
    const eng = await chat(LATER, 'Say hello', 'Keep these words');
    expect(eng.takeBack(eng.turnedAway()[0]!.id)).toBe('Keep these words');
    expect(eng.send('Keep these words')).toBe(true);
    await w!.flush(5000);
    expect(drawn(eng).findLast((b) => b.k === 'reply')).toMatchObject({ text: 'Here it is.' });
    expect(rows(eng).map((b) => b.text)).toEqual(['Say hello', 'Keep these words']);
    expect(bad(eng)).toEqual([]);
  });

  it('another message answered meanwhile: the one whose words are only in its row stays', async () => {
    const eng = await chat(LATER, 'Say hello', 'Keep these words', 'Something else');
    expect(rows(eng).filter((b) => b.turnedAway)).toMatchObject([{ text: 'Keep these words', actions: ['takeBack'] }]);
    expect(bad(eng)).toHaveLength(1);
  });

  it('a missing key: the same, with the agent\'s sentence, this chat\'s model switch and the page where a key is added', async () => {
    const key = 'No API key is stored for the provider xai, so xai/x-4.7 (X 4.7) cannot run.';
    const eng = await chat([[{ k: 'text', text: 'Hello.' }], [{ k: 'refuse', code: 'no_credentials', message: key + ' Store a key in the Hub or with PUT /api/v1/agent/providers/xai/auth/api-key.' }]], 'Say hello', 'Keep these words');
    expect(rows(eng).at(-1)).toMatchObject({ text: 'Keep these words', turnedAway: true, note: { text: strings['ask.refused'], bad: true }, actions: ['takeBack'] });
    expect(bad(eng)).toMatchObject([{ text: key, ways: [{ label: strings['ask.switchModel'], href: SWITCH, model: true }, { label: strings['ask.openModels'] }] }]);
    expect(eng.takeBack(eng.turnedAway()[0]!.id)).toBe('Keep these words');
  });

  it('two windows of the chat: only the one that sent it gets the words back', async () => {
    const sid = (await chat([[{ k: 'text', text: 'Hello.' }], REFUSE], 'Say hello')).getSnapshot().conv.sid!;
    const mine = w!.pinned(sid), other = w!.pinned(sid, 'B');
    for (const e of [mine, other]) e.open();
    await w!.flush(3000);
    expect(mine.send('Keep these words')).toBe(true);
    await w!.flush(5000);
    expect(mine.turnedAway().map((u) => u.text)).toEqual(['Keep these words']);
    expect(other.turnedAway()).toEqual([]);
    expect(rows(other).some((b) => b.turnedAway || b.actions?.length), JSON.stringify(rows(other))).toBe(false);
  });

  it('until its words are back at the box the conversation does not change hands', async () => {
    const eng = await chat([REFUSE], 'Keep these words');
    expect(eng.quiet()).toBe(false);
    eng.takeBack(eng.turnedAway()[0]!.id);
    expect(eng.quiet()).toBe(true);
  });

  it.each([
    ['and the agent plays the refusal once more: not taken', true, strings['ask.refused']],
    ['and only the receipt is left of it: the text is not kept', false, strings['ask.textNotKept']],
  ])('loaded again before the send was answered, %s, never that it will come, and why the turn failed', async (_what, plays, says) => {
    const sid = (await chat([[{ k: 'text', text: 'Hello.' }], REFUSE], 'Say hello')).getSnapshot().conv.sid!;
    const page = w!.pinned(sid);
    page.open();
    await w!.flush(3000);
    const agent = w!.agent as any, turn = agent.turn.bind(agent);
    agent.turn = (...x: unknown[]) => { void turn(...x); return new Promise(() => undefined); };
    expect(page.send('Keep these words')).toBe(true);
    await w!.flush(3000);
    page.end();
    if (!plays) agent.stream = () => null;
    const eng = w!.pinned(sid, 'B');
    eng.open();
    await w!.flush(5000);
    expect(rows(eng).slice(1).map((b) => [b.text, b.note?.text])).toEqual([['', says]]);
    expect(bad(eng)).toHaveLength(1);
    expect([GONE, strings['ask.noModel']]).toContain(bad(eng)[0].text);
    expect(bad(eng)[0].ways[0]).toMatchObject({ href: SWITCH, model: true });
    expect(eng.turnedAway(), 'the page has no words of it').toEqual([]);
  });
});

describe('a turn the agent took in', () => {
  it('failed on the provider: no word of a message that was not taken, and nothing to hand back', async () => {
    const eng = await chat([[{ k: 'fail', code: 'internal' }]], 'Try this');
    expect(rows(eng).at(-1)).toMatchObject({ text: 'Try this', actions: ['retry'] });
    expect(rows(eng).some((b) => b.note || b.turnedAway)).toBe(false);
    expect(eng.turnedAway()).toEqual([]);
  });

  /** Nothing says that the message was not taken, and its words do not come back: they would go out a second time. */
  const keeps = (eng: AskEngine) => {
    expect(eng.turnedAway()).toEqual([]);
    expect(rows(eng).some((b) => b.turnedAway || b.note?.text === strings['ask.refused'] || b.actions?.includes('takeBack')), JSON.stringify(rows(eng))).toBe(false);
  };
  const STEP: Beat = { k: 'tool', name: 'bash', summary: 'ls', output: 'a.txt' };

  it('failed after its first step, its model gone in between: even where the receipt says that nothing is saved', async () => {
    const eng = await chat([[STEP, ...REFUSE]], 'Try this');
    expect(eng.getSnapshot().conv.turns.at(-1)!.s.terminal).toMatchObject({ state: 'failed', nothingKept: true });
    expect(bad(eng)).toHaveLength(1);
    keeps(eng);
  });

  it('failed with the connection lost: this page saw no end of it, so the receipt alone proves nothing', async () => {
    const eng = await chat([[{ k: 'text', text: 'Hello.' }], REFUSE], 'Say hello'), sid = eng.getSnapshot().conv.sid!;
    const agent = w!.agent as any;
    agent.stream = () => null;
    agent.dropStreams(sid);
    expect(eng.send('Try this')).toBe(true);
    await w!.flush(60_000);
    expect(rows(eng).at(-1)).toMatchObject({ text: 'Try this' });
    keeps(eng);
  });

  it('with no answer to the send: nobody knows what became of it', async () => {
    const eng = await chat([[{ k: 'text', text: 'Hello.' }], REFUSE], 'Say hello');
    const agent = w!.agent as any, turn = agent.turn.bind(agent);
    agent.turn = (...x: unknown[]) => { void turn(...x); return new Promise(() => undefined); };
    expect(eng.send('Try this')).toBe(true);
    await w!.flush(3000);
    expect(rows(eng).at(-1)).toMatchObject({ text: 'Try this' });
    keeps(eng);
  });
});

const ID = 'turn-4f1c2a9e0b7d3c51-1';
/** One turn this page followed: `events` on its stream, then its receipt. */
function visit(events: { type: string; data: unknown }[], receipt: Record<string, unknown>, text = 'Build it'): C.Conv {
  const user: C.UserMsg = { id: '1', text, at: 1000, key: 'k1', via: 'turn', state: 'sending', turnId: null, commandId: null, reason: '' };
  let c: C.Conv = C.addUser({ ...C.emptyConv('s1'), memory: true }, user);
  c = C.patchUser(C.addTurn(c, { turnId: ID, user: '1', now: 1000 }), '1', { state: 'sent', turnId: ID });
  events.forEach((e, i) => { c = C.onTurn(c, { type: 'frame', name: e.type.slice(6), data: { seq: i + 1, incarnation: 'i1', turn_id: ID, event: e } } as L.Action); });
  return C.onTurn(c, { type: 'receipt', body: { turn_id: ID, ...receipt } }, 2000);
}
const row = (c: C.Conv) => C.blocks(c, 5000).flatMap((b) => (b.k === 'user' ? [b.msg] : []))[0]!;
const line = (c: C.Conv) => (blocksOf(C.blocks(c, 5000), { switchHref: SWITCH }) as any[]).find((b) => b.k === 'line' && b.tone === 'bad');

describe('what proves that the agent never took the message', () => {
  const none = { state: 'failed', error_code: 'model_unavailable', history_save: 'none' };
  const error = { type: 'event.error', data: { code: 'model_unavailable', message: GONE } };
  const end = { type: 'event.agent_done', data: { turns: 0, outcome: 'failed', error_code: 'model_unavailable', history_save: 'none' } };
  const step = { type: 'event.tool_call', data: { id: 'c1', name: 'bash', summary: 'ls', params: {} } };
  it('a failed turn with nothing saved, whose error and end this page saw and nothing else', () => {
    const c = visit([error, end], none);
    expect(row(c).over).toBe('away');
    expect(actionsOf(row(c), null)).toEqual(['takeBack']);
  });
  it('the same when its receipt came first: the error and the end that follow are seen too, with the agent\'s words', () => {
    const store = new ConversationStore('s1');
    store.merge({ kind: 'local', value: visit([], none) });
    const late = (e: { type: string; data: unknown }, seq: number) => store.merge({ kind: 'turn', id: ID, action: { type: 'frame', name: e.type.slice(6), data: { seq, incarnation: 'i1', turn_id: ID, event: e } } as L.Action });
    expect(row(store.view).over).toBeUndefined();
    late(error, 1);
    expect(row(store.view).over).toBeUndefined();
    late(end, 2);
    expect(row(store.view).over).toBe('away');
    expect(line(store.view).text).toBe(GONE);
  });
  /** The receipt came first; then these. */
  const after = (...then: ({ type: string; data: unknown } | 'break')[]) => {
    const store = new ConversationStore('s1');
    store.merge({ kind: 'local', value: visit([], none) });
    then.forEach((e, i) => {
      if (e === 'break') { store.merge({ kind: 'gap' }); return; }
      // (the agent's word that output is missing names no turn)
      const data = store.envelope({ seq: i + 1, incarnation: 'i1', ...(e.type === 'event.replay_gap' ? {} : { turn_id: ID }), event: e }) as { turn_id?: string };
      store.merge({ kind: 'turn', id: data.turn_id, action: { type: 'frame', name: e.type.slice(6), data } as L.Action });
    });
    return row(store.view).over;
  };
  it('the receipt first, then its error and its end, by the same road', () => expect(after(error, end)).toBe('away'));
  it.each([
    ['an answer the provider then refused, which takes its text away', [{ type: 'event.stream_chunk', data: { text: 'Working.' } }, { type: 'event.error', data: { code: 'refusal' } }, { type: 'event.stream_done', data: {} }, end]],
    ['a finished request without a word', [{ type: 'event.stream_done', data: {} }, error, end]],
    ['a question or an approval', [{ type: 'event.confirm_request', data: { gate_id: 1, tool_name: 'bash', params: {} } }, error, end]],
    ['a helper\'s error in place of its own', [{ type: 'event.error', data: { code: 'model_unavailable', helper_id: 'h1' } }, end]],
    ['a connection that broke before its end', ['break', error, end]],
    ['the agent\'s word that output is missing', [{ type: 'event.replay_gap', data: {} }, error, end]],
  ] as const)('not once the receipt came first and then %s', (_what, then) => {
    expect(after(...then)).not.toBe('away');
  });
  it.each([['a connection that broke', 'break'], ['the agent\'s word that output is missing', 'gap']] as const)('nor once a later message runs below it and then %s: it may have been the earlier one\'s', (_what, lost) => {
    for (const loses of [false, true]) {
      const store = new ConversationStore('s1');
      const first = visit([], none), c = C.addUser(first, { ...first.users['1']!, id: '2', key: 'k2', text: 'Another message', turnId: 't2' });
      store.merge({ kind: 'local', value: C.addTurn(c, { turnId: 't2', user: '2', now: 3000 }) });
      if (loses && lost === 'break') store.merge({ kind: 'gap' });
      if (loses && lost === 'gap') store.envelope({ seq: 1, incarnation: 'i1', event: { type: 'event.replay_gap', data: {} } });
      [error, end].forEach((event, i) => store.merge({ kind: 'turn', id: ID, action: { type: 'frame', name: event.type.slice(6), data: { seq: i + 2, incarnation: 'i1', turn_id: ID, event } } as L.Action }));
      expect(row(store.view).over === 'away').toBe(!loses);
    }
  });
  it.each([[false, 1], [true, 0]])('by the page\'s own stream, the receipt first, then a question: %s, its error and its end: %i handed back', async (asks, back) => {
    const eng = await chat([[{ k: 'text', text: 'Hello.' }], REFUSE], 'Say hello'), agent = w!.agent as any;
    const emit = agent.emit.bind(agent), held: any[][] = [];
    agent.emit = (...x: any[]) => { held.push(x); };
    expect(eng.send('Keep these words')).toBe(true);
    await w!.flush(120_000);
    const s = () => eng.getSnapshot().conv.turns.at(-1)!.s;
    expect([s().terminal?.nothingKept, s().done, s().error], 'the receipt alone').toEqual([true, null, null]);
    agent.emit = emit;
    for (const x of held) {
      if (asks && x[2] === 'event.error') emit(x[0], x[1], 'event.confirm_request', { gate_id: 1, tool_name: 'bash', params: {} }, { id: 1, type: 'confirm' });
      emit(...x);
    }
    await w!.flush(3000);
    expect(s().done?.outcome).toBe('failed');
    expect(eng.turnedAway()).toHaveLength(back);
  });
  it.each([
    ['a receipt alone', [], none],
    ['an error without its end', [error], none],
    ['an end without its error', [end], none],
    ['a save that went wrong', [error, end], { ...none, history_save: 'failed' }],
    ['an agent that says nothing of it', [error, end], { state: 'failed', error_code: 'model_unavailable' }],
    ['work that may stand', [error, end], { ...none, effects_may_have_occurred: true }],
    ['words of the turn', [{ type: 'event.stream_chunk', data: { text: 'Working.' } }, error, end], none],
    ['a step of it', [step, error, end], none],
    ['a stopped turn', [error, end], { ...none, state: 'cancelled' }],
    ['a finished turn', [error, end], { ...none, state: 'completed' }],
    ['a /compact', [error, end], none, '/compact'],
  ])('not %s', (_what, events, receipt, text?: string) => {
    const c = visit(events as never, receipt, text);
    expect(row(c).over).toBeUndefined();
    expect(actionsOf(row(c), null)).toEqual([]);
  });
  it.each([
    ['nothing of it saved: the text is not kept, and none is promised', { state: 'failed', history_save: 'none' }, 'ask.textNotKept'],
    ['stopped, its save went wrong: the same', { state: 'cancelled', history_save: 'failed' }, 'ask.textNotKept'],
    ['answered and saved: its text comes with the saved conversation', { state: 'completed', history_save: 'saved' }, 'ask.reachedAgent'],
  ] as const)('a row without its text, its turn over, %s', (_what, receipt, says) => {
    const c = visit([{ type: 'event.stream_chunk', data: { text: 'Working.' } }], receipt, '');
    const [r] = (blocksOf(C.blocks(c, 5000)) as any[]).filter((b) => b.k === 'user');
    expect(r.note).toEqual({ text: strings[says] });
  });
});

describe('the reason a chat\'s model cannot be used', () => {
  const error = (data: unknown) => visit([{ type: 'event.error', data }], { state: 'failed', error_code: (data as any).code, history_save: 'none' });
  it('no key: the agent\'s sentence without its address for programs, this chat\'s model switch and the models page', () => {
    const text = 'No API key is stored for the provider openrouter, so openrouter/x-4.1 (X 4.1) cannot run.';
    const more = ' Store a key in the Hub or with PUT /api/v1/agent/providers/openrouter/auth/api-key, or switch the session to a model from another provider.';
    expect(line(error({ code: 'no_credentials', message: text + more, diag: { provider: 'openrouter', model: 'x' } }))).toMatchObject({ text, ways: [{ href: SWITCH, model: true }, { label: strings['ask.openModels'] }] });
  });
  it('the models page is that of the chat\'s own computer', () => {
    const on = { id: 'c2', project_id: 'p1' }, c = error({ code: 'no_credentials' });
    const at = (blocksOf(C.blocks(c, 5000), { switchHref: SWITCH, on }) as any[]).find((b) => b.k === 'line' && b.tone === 'bad');
    expect(at.ways).toMatchObject([{ model: true }, { label: strings['ask.openModels'], on }]);
  });
  it.each([
    ['a provider\'s answer', { code: 'no_credentials', message: 'raw provider text', diag: { http_status: 401 } }],
    ['a helper\'s own failure', { code: 'model_unavailable', message: 'of the helper', helper_id: 'h1' }],
    ['a raw error of the program', { code: 'session_unconfigured', message: 'open /x: no such file' }],
    ['no sentence at all', { code: 'model_unavailable' }],
  ])('%s is not shown: the Hub\'s own sentence, which speaks of this chat', (_what, data) => {
    expect(line(error(data)).text).toBe(strings['ask.noModel']);
    expect(line(error(data)).ways[0]).toMatchObject({ href: SWITCH, model: true });
  });
});
