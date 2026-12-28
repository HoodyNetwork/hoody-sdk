// The panel's session over the dashboard agent (agentSession.ts, agentTalk.ts), against a fake chat: a start, an agent
// that is too old, a question, a second wish, a reload, an answer without a design, and the outcomes nobody can confirm.
import { describe, expect, it, vi } from 'vitest';
import type { StartAt, StartOpts, StartPhase, StartState } from '../../agent/conversationsActive';
import type { ConvBlock, ConvSnapshot, SendOutcome } from '../../agent/source';
import { dashboardExamples } from '../v3/examples';
import type { Json } from '../v3/walk';
import { HUB_DESIGNER, THEME_TOOL, turnText, wishOf, type DraftOfSession } from './agentDrafts';
import { createAgentSession, type AgentDeps, type NewestChat } from './agentSession';
import { plainWords, talkOf } from './agentTalk';
import type { ComputerChoice, MessageOutcome } from './session';

type O = Record<string, unknown>;
const [SHOP, OTHER] = dashboardExamples().map((e) => e.doc as O) as [O, O];
const PC: ComputerChoice = { id: 'a'.repeat(24), name: 'atlas', running: true };
const AT: StartAt = { computer: { project: 'p1', id: PC.id, name: PC.name }, realm: 'global' };
const SPEC = 'acme/small';

let nr = 0;
const say = (text: string): O => ({ role: 'user', blocks: [{ kind: 'text', text }] });
const answer = (text: string): O => ({ role: 'assistant', blocks: [{ kind: 'text', text }] });
const made = (input: O): O[] => {
  const id = `t${++nr}`;
  return [
    { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: id, tool_name: THEME_TOOL, input: { action: 'draft', ...input } }] },
    { role: 'user', blocks: [{ kind: 'tool_result', tool_id: id, output: '{"ok":true}' }] },
  ];
};
const named = (name: string): O => ({ changes: [{ path: 'name', value: name }] });

function world() {
  const w = {
    pc: PC as ComputerChoice | null, at: AT as StartAt | null, capable: true as boolean | 'silent', gen: 0,
    record: [] as O[], reads: 0,
    facts: { state: 'idle', turn: false, gate: 'none', reach: 'ok' } as O,
    blocks: [] as ConvBlock[],
    starter: { door: { ok: true }, phase: { k: 'none' } } as StartState,
    starts: [] as Array<{ text: string; o: StartOpts }>, sends: [] as string[], stops: 0, checks: 0, opens: [] as string[], released: 0,
    /** What a start and a send come to. */
    onStart: { k: 'opened', ref: { computer: 'atlas.aaaa', realm: 'global', sid: 's1' }, from: 'designer' } as StartPhase,
    onSend: { k: 'done' } as SendOutcome,
    onCheck: null as StartPhase | null,
    newest: null as NewestChat | null,
    /** The levels a chat was set to, and whether it takes them. */
    levels: [] as string[], takes: true,
    /** What the agent does with a message: it writes into the record. */
    agent: (() => {}) as (text: string) => void,
  };
  const subs = new Set<() => void>();
  const watchers = new Set<() => void>();
  const tell = () => { for (const l of [...subs]) l(); };
  const on = (l: () => void) => { subs.add(l); return () => { subs.delete(l); }; };
  const phase = (p: StartPhase) => { w.starter = { ...w.starter, phase: p }; tell(); };
  const show = vi.fn((d: DraftOfSession) => ({ ok: true as const, card: { doc: { design: d }, name: String((d.document as O).name), reason: '', summary: [], notes: [] } }));
  const deps: AgentDeps<{ gen: number }> = {
    captureCtx: () => ({ gen: w.gen }),
    alive: (c) => c.gen === w.gen,
    identityEpoch: () => 0,
    watch: (f) => { watchers.add(f); return () => { watchers.delete(f); }; },
    nowComputer: () => w.pc,
    where: () => w.at,
    account: () => 'me',
    handle: () => 'atlas.aaaa',
    provider: () => ({
      open: (_account, ref) => {
        w.opens.push(ref.sid);
        return {
          source: {
            ref, snapshot: () => ({ facts: w.facts, blocks: w.blocks, title: null, gates: [] }) as unknown as ConvSnapshot, subscribe: on, watch: () => undefined,
            send: async (d: { text: string }) => { w.sends.push(d.text); if (w.onSend.k !== 'refused') w.agent(d.text); return w.onSend; },
            stop: async () => { w.stops += 1; return { k: 'done' }; },
          } as never,
          release: () => { w.released += 1; },
        };
      },
      starter: () => ({
        state: () => w.starter,
        subscribe: on,
        start: (text, o) => {
          w.starts.push({ text, o });
          phase({ k: 'starting' });
          queueMicrotask(() => { if (w.onStart.k === 'opened') w.agent(text); phase(w.onStart); });
          return true;
        },
        check: () => { w.checks += 1; if (w.onCheck) phase(w.onCheck); },
        settle: (p) => { if (w.starter.phase !== p) return false; w.starter = { ...w.starter, phase: { k: 'none' } }; return true; },
        release: () => undefined,
      }),
    }),
    capable: async () => { if (w.capable === 'silent') throw new Error('no answer'); return w.capable; },
    models: async () => [{ spec: SPEC, label: 'Small', price: null }],
    runsWith: (spec) => ({ model: spec }),
    newest: async () => w.newest,
    setLevel: async (_at, sid, level) => { w.levels.push(`${sid} ${level}`); return w.takes; },
    record: async () => { w.reads += 1; return { messages: structuredClone(w.record) }; },
    language: () => 'fr',
    show,
    // The short waits pass at once; a wait for something to get ready never runs out here.
    wait: (ms) => (ms > 5000 ? new Promise(() => undefined) : Promise.resolve()),
  };
  const s = createAgentSession(deps);
  return { w, s, deps, show, tell, facts: (f: O) => { w.facts = { ...w.facts, ...f }; tell(); }, scope: () => { w.gen += 1; for (const f of [...watchers]) f(); } };
}
/** An agent that answers every message with one design named after the wish. */
const answers = (w: ReturnType<typeof world>['w'], design: (wish: string) => O = () => ({ document: SHOP })) => {
  w.agent = (text) => { w.record.push(say(text), ...made(design(wishOf(text))), answer(`RESULT {"ok":true}\nDone: ${wishOf(text)}.`)); };
};
const card = (o: MessageOutcome) => { if (o.k !== 'card') throw new Error(`no card: ${JSON.stringify(o)}`); return o; };
const dataOf = (text: string): O => JSON.parse(text.split('\n')[0]!.slice(4)) as O;

describe('a wish', () => {
  it('starts the dashboard agent, which asks before it acts, and brings its design', async () => {
    const { w, s } = world();
    answers(w);
    const out = card(await s.send('my shop', SPEC));
    expect(w.starts).toHaveLength(1);
    expect(w.starts[0]!.o).toEqual({ model: SPEC, agent: HUB_DESIGNER, strict: false, askFirst: true, from: 'designer' });
    expect(dataOf(w.starts[0]!.text)).toMatchObject({ turn: 1, language: 'fr', computer: PC.id, current: null });
    expect(wishOf(w.starts[0]!.text)).toBe('my shop');
    expect(out).toMatchObject({ name: SHOP.name, show: true, answer: 'Done: my shop.' });
    expect(s.chat?.()).toMatchObject({ place: { sid: 's1', id: PC.id, realm: 'global' }, waits: null });
  });
  it('an agent without the designer, or one that does not answer, starts nothing', async () => {
    const { w, s } = world();
    w.capable = false;
    expect(await s.send('a', SPEC)).toMatchObject({ k: 'end', why: 'oldAgent' });
    w.capable = 'silent';
    expect(await s.send('a', SPEC)).toMatchObject({ k: 'end', why: 'agentUnread' });
    expect(w.starts).toEqual([]);
  });
  it('without a running computer, or with several realms open, starts nothing', async () => {
    const { w, s } = world();
    w.at = null;
    expect(await s.send('a', SPEC)).toMatchObject({ why: 'oneRealm' });
    w.pc = { ...PC, running: false };
    expect(await s.send('a', SPEC)).toMatchObject({ why: 'noComputer' });
    expect(w.starts).toEqual([]);
  });
  it('says so when the agent waits for the person, and goes on once it was answered in the chat', async () => {
    const { w, s, facts } = world();
    w.agent = (text) => { w.record.push(say(text)); w.facts = { ...w.facts, state: 'running', turn: true, gate: 'question' }; };
    const heard = vi.fn();
    s.onChat?.(heard);
    const sent = s.send('my shop', SPEC);
    await vi.waitFor(() => expect(s.chat?.()?.waits).toBe('question'));
    expect(heard).toHaveBeenCalled();
    const same = s.chat?.();
    facts({});
    expect(s.chat?.()).toBe(same);
    facts({ gate: 'confirm' });
    expect(s.chat?.()?.waits).toBe('approval');
    w.record.push(...made({ document: SHOP }), answer('Here it is.'));
    facts({ gate: 'none', turn: false, state: 'idle' });
    expect(card(await sent).name).toBe(SHOP.name);
    expect(s.chat?.()?.waits).toBeNull();
  });
  it('without a design at the end says that, with the agent\'s words and never a line for programs', async () => {
    const { w, s } = world();
    w.agent = (text) => { w.record.push(say(text), answer('HUB {"x":1}\nWhich shop do you mean?\nRESULT {"ok":false}')); };
    expect(await s.send('my shop', SPEC)).toMatchObject({ k: 'end', why: 'noDesign', answer: 'Which shop do you mean?' });
  });
  it('a change to a design that is not there is a gap, and a design the Hub refuses is not shown', async () => {
    const a = world();
    a.w.agent = (text) => { a.w.record.push(say(text), ...made(named('x')), answer('Done.')); };
    expect(await a.s.send('shorter', SPEC)).toMatchObject({ k: 'end', why: 'gap' });
    a.w.agent = (text) => { a.w.record.push(say(text), ...made({ document: SHOP }), ...made({ changes: [{ path: 'tiles.tile-99.title', value: 'x' }] }), answer('Done.')); };
    expect(await a.s.send('again', SPEC)).toMatchObject({ k: 'end', why: 'gap', answer: 'Done.' });
    const b = world();
    answers(b.w);
    b.show.mockImplementation((() => ({ ok: false, detail: { key: 'refusal.word' } })) as never);
    expect(await b.s.send('my shop', SPEC)).toMatchObject({ k: 'end', why: 'notShown', detail: { key: 'refusal.word' } });
  });
  it('a turn that was stopped or failed says which', async () => {
    const { w, s } = world();
    w.agent = (text) => { w.record.push(say(text)); w.blocks = [{ k: 'line', id: 'l', text: 'The model is over its limit.', tone: 'bad' } as unknown as ConvBlock]; };
    expect(await s.send('a', SPEC)).toMatchObject({ k: 'end', why: 'agentFailed', answer: 'The model is over its limit.' });
  });
  it('two dashboards of one wish are two cards; the next wish changes the one looked at', async () => {
    const { w, s } = world();
    w.agent = (text) => { w.record.push(say(text), ...made({ document: SHOP }), ...made({ document: OTHER, nr: 2 }), answer('Two.')); };
    const out = card(await s.send('two', SPEC));
    expect(out.others?.map((c) => c.name)).toEqual([OTHER.name]);
    s.look?.(out.others![0]!.doc);
    await s.send('bigger', SPEC);
    expect((dataOf(w.sends[0]!).current as O).name).toBe(OTHER.name);
  });
  it('each design of a wish says what it lacks itself', async () => {
    const { w, s } = world();
    w.agent = (text) => { w.record.push(say(text), ...made({ document: SHOP, cannot: ['No map.'] }), ...made({ document: OTHER, nr: 2, cannot: ['No form.', 'No button that deletes.'] }), answer('Two.')); };
    const out = card(await s.send('two', SPEC));
    const all = [out, ...out.others!];
    expect(all.map((c) => [c.name, c.cannot])).toEqual(expect.arrayContaining([[SHOP.name, ['No map.']], [OTHER.name, ['No form.', 'No button that deletes.']]]));
    expect(all.map((c) => typeof c.open)).toEqual(['number', 'number']);
  });
});

describe('the next wish', () => {
  it('goes to the same chat with the design on screen, counted on', async () => {
    const { w, s } = world();
    answers(w);
    await s.send('my shop', SPEC);
    answers(w, () => named('Blue shop'));
    const out = card(await s.send('call it blue', SPEC));
    expect(w.starts).toHaveLength(1);
    expect(dataOf(w.sends[0]!)).toMatchObject({ turn: 2, place: 'beside' });
    expect(out.name).toBe('Blue shop');
  });
  it('another model is another chat with the design open; start over begins with none', async () => {
    const { w, s } = world();
    answers(w);
    await s.send('my shop', SPEC);
    w.record = [];
    await s.send('bigger', 'acme/large');
    expect(w.starts[1]!.o.model).toBe('acme/large');
    expect((dataOf(w.starts[1]!.text).current as O).name).toBe(SHOP.name);
    s.startOver();
    expect(s.chat?.()).toBeNull();
    w.record = [];
    await s.send('something else', 'acme/large');
    expect(dataOf(w.starts[2]!.text)).toMatchObject({ turn: 1, current: null });
    expect(w.released).toBe(2);
  });
  it('a thinking level goes with the start; another one is set in the chat before the wish, and only when it changed', async () => {
    const { w, s } = world();
    answers(w);
    await s.send('my shop', SPEC, 'high');
    expect(w.starts[0]!.o.effort).toBe('high');
    await s.send('bigger', SPEC, 'high');
    await s.send('smaller', SPEC);
    expect(w.levels).toEqual([]);
    await s.send('calmer', SPEC, '');
    expect([w.levels, w.sends.length, w.starts.length]).toEqual([['s1 '], 3, 1]);
  });
  it('a chat that does not take the level is left: the wish goes to a new one that has it, with the design open', async () => {
    const { w, s } = world();
    answers(w);
    await s.send('my shop', SPEC);
    w.takes = false;
    w.record = [];
    await s.send('bigger', SPEC, 'max');
    expect([w.levels, w.sends]).toEqual([['s1 max'], []]);
    expect(w.starts[1]!.o).toMatchObject({ model: SPEC, effort: 'max' });
    expect((dataOf(w.starts[1]!.text).current as O).name).toBe(SHOP.name);
  });
  it('a design too long for one message: the agent changes its own last one, another one is refused', async () => {
    const { w, s } = world();
    const ids = Array.from({ length: 16 }, (_, i) => `tile-${i + 1}`);
    const long: Json = {
      name: 'Long', reason: 'Many notes.', tiles: ids.map((id) => ({ id, title: 'Note', note: { text: 'word '.repeat(70).trim() } })),
      layout: { pages: { home: { views: { main: { dashboard: { slots: { cards: ids.map((block) => ({ block, size: 'm' })) } } } } } } },
    };
    answers(w, () => ({ document: long }));
    await s.send('my shop', SPEC);
    answers(w, () => named('Short'));
    expect(card(await s.send('shorter', SPEC)).name).toBe('Short');
    expect(w.sends).toEqual(['shorter']);
    expect(await s.send('again', 'acme/large')).toMatchObject({ k: 'end', why: 'designTooLong' });
    expect(w.starts).toHaveLength(1);
  });
  it('a refused message is not sent; one that cannot be confirmed is said to be so and never repeated', async () => {
    const { w, s } = world();
    answers(w);
    await s.send('my shop', SPEC);
    w.onSend = { k: 'refused', code: 'BUSY' };
    expect(await s.send('bigger', SPEC)).toMatchObject({ why: 'notSent' });
    w.onSend = { k: 'unknown' };
    w.agent = () => undefined;
    expect(await s.send('bigger', SPEC)).toMatchObject({ why: 'sendUnknown' });
    expect(w.sends).toHaveLength(2);
    // It did arrive: its design is shown.
    answers(w, () => named('Late'));
    expect(card(await s.send('bigger', SPEC)).name).toBe('Late');
  });
});

describe('a start nobody can confirm', () => {
  it('is looked up at the next try and not made a second time', async () => {
    const { w, s } = world();
    const opened = w.onStart;
    w.onStart = { k: 'unknown' };
    expect(await s.send('my shop', SPEC)).toMatchObject({ why: 'startUnknown' });
    w.record.push(say(w.starts[0]!.text), ...made({ document: SHOP }), answer('Done.'));
    w.onCheck = opened;
    expect(card(await s.send('my shop', SPEC)).name).toBe(SHOP.name);
    expect(w.checks).toBe(1);
    expect(w.starts).toHaveLength(1);
    expect(w.sends).toEqual([]);
  });
  it('a chat New chat made in the same place is left alone', async () => {
    const { w, s } = world();
    answers(w);
    w.starter = { ...w.starter, phase: { k: 'unknown' } };
    w.onCheck = { k: 'opened', ref: { computer: 'atlas.aaaa', realm: 'global', sid: 'theirs' }, from: '' };
    await s.send('my shop', SPEC);
    expect(w.starts).toHaveLength(1);
    expect(w.opens).toEqual(['s1']);
  });
  it('a start that was not made says why', async () => {
    const { w, s } = world();
    w.onStart = { k: 'notSent', why: 'Nothing was sent.' };
    expect(await s.send('my shop', SPEC)).toMatchObject({ why: 'notStarted', answer: 'Nothing was sent.' });
  });
});

describe('cancel, close and another scope', () => {
  it('cancel stops the agent and drops the answer; the count goes on', async () => {
    const { w, s, facts } = world();
    w.agent = (text) => { w.record.push(say(text)); w.facts = { ...w.facts, turn: true, state: 'running' }; };
    const sent = s.send('my shop', SPEC);
    await vi.waitFor(() => expect(s.chat?.()?.running).toBe(true));
    s.cancel();
    expect(await sent).toEqual({ k: 'stale' });
    expect(w.stops).toBe(1);
    facts({ turn: false, state: 'idle' });
    answers(w);
    await s.send('again', SPEC);
    expect(dataOf(w.sends[0]!).turn).toBe(2);
  });
  it('close lets go of the chat and does not stop it', async () => {
    const { w, s } = world();
    w.agent = (text) => { w.record.push(say(text)); w.facts = { ...w.facts, turn: true, state: 'running' }; };
    const sent = s.send('my shop', SPEC);
    await vi.waitFor(() => expect(s.chat?.()?.running).toBe(true));
    s.close();
    expect(await sent).toEqual({ k: 'stale' });
    expect([w.stops, w.released]).toEqual([0, 1]);
    expect(await s.send('a', SPEC)).toEqual({ k: 'stale' });
  });
  it('another computer, realm or account drops the chat and its design', async () => {
    const { w, s, scope } = world();
    answers(w);
    await s.send('my shop', SPEC);
    const heard = vi.fn();
    s.onScope?.(heard);
    scope();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(s.chat?.()).toBeNull();
    w.record = [];
    await s.send('a', SPEC);
    expect(dataOf(w.starts[1]!.text).current).toBeNull();
  });
});

describe('after a reload', () => {
  const kept = (w: ReturnType<typeof world>['w']) => {
    w.newest = { sid: 's9', spec: SPEC, level: 'low' };
    w.record = [
      say(turnText({ wish: 'my shop', turn: 1, language: 'en', computer: PC.id, open: null })), ...made({ document: SHOP }), answer('One.'),
      say(turnText({ wish: 'call it blue', turn: 2, language: 'en', computer: PC.id, open: { document: SHOP as Record<string, Json>, place: 'home', bindings: [] } })), ...made(named('Blue')), answer('Two.'),
    ];
  };
  it('takes up the last chat with its design, and counts on', async () => {
    const { w, s } = world();
    kept(w);
    const r = await s.resume?.();
    expect(r).toMatchObject({ wish: 'call it blue', spec: SPEC, level: 'low', running: false });
    const out = card(await r!.outcome);
    expect([out.name, out.show]).toEqual(['Blue', undefined]);
    answers(w, () => named('Green'));
    await s.send('green', SPEC);
    expect(dataOf(w.sends[0]!)).toMatchObject({ turn: 3, place: 'home' });
    expect(w.starts).toEqual([]);
  });
  it('a finished chat found there and started over: the next wish starts exactly one new chat', async () => {
    const { w, s } = world();
    kept(w);
    await (await s.resume?.())!.outcome;
    s.startOver();
    w.record = [];
    answers(w);
    expect(card(await s.send('my café', SPEC)).answer).toBe('Done: my café.');
    expect(w.starts).toHaveLength(1);
    expect(dataOf(w.starts[0]!.text)).toMatchObject({ turn: 1, current: null });
    expect(w.sends).toEqual([]);
    expect(s.chat?.()?.place.sid).toBe('s1');
  });
  it('follows an agent that is still at work', async () => {
    const { w, s, facts } = world();
    kept(w);
    const rest = w.record.splice(-3);
    w.facts = { ...w.facts, turn: true, state: 'running' };
    const r = await s.resume?.();
    expect(r).toMatchObject({ running: true });
    w.record.push(...rest);
    facts({ turn: false, state: 'idle' });
    expect(card(await r!.outcome).name).toBe('Blue');
  });
  it('a chat without a design, none at all, or a wish sent meanwhile: nothing is taken up', async () => {
    const a = world();
    expect(await a.s.resume?.()).toBeNull();
    a.w.newest = { sid: 's9', spec: null, level: null };
    a.w.record = [say('hello'), answer('Hi.')];
    expect(await a.s.resume?.()).toBeNull();
    expect(a.s.chat?.()).toBeNull();
    expect(a.w.released).toBe(1);
    const b = world();
    kept(b.w);
    const r = b.s.resume?.();
    b.w.record = [];
    answers(b.w);
    const sent = b.s.send('new', SPEC);
    expect(await r).toBeNull();
    expect(card(await sent).name).toBe(SHOP.name);
    expect(b.w.starts).toHaveLength(1);
  });
});

describe('the record as the panel reads it', () => {
  it('is no record: null; a plain message counts as a wish, a tool\'s answer does not', () => {
    expect(talkOf(null)).toBeNull();
    const t = talkOf({ messages: [say(turnText({ wish: 'a', turn: 4, language: 'en', computer: PC.id, open: null })), ...made({ document: SHOP }), answer('x'), say('bigger')] })!;
    expect(t).toMatchObject({ turn: 4, asks: 2, wish: 'bigger', answered: false, fresh: [] });
    expect(t.drafts).toHaveLength(1);
  });
  it('plain words carry no line for a program and end somewhere', () => {
    expect(plainWords('RESULT {}\n  HUB {}\nHello\nHUBBUB')).toBe('Hello\nHUBBUB');
    expect(plainWords('x'.repeat(9000))).toHaveLength(1501);
  });
});
