// What the agent answers, read as its contract says it. A field that is missing or unknown never becomes a statement.
import { describe, expect, it } from 'vitest';
import { cardOf, feedOf, madeListOf, modelChoicesOf, pageOf, placesOf, refusedOf, switchedOf } from './parse';
import { firstModels, modelName } from './models';
import { waitsOf } from './bots';
import { waitsKey } from './words';
import { routes } from './routes';
import { SAMPLE_MODELS, SampleEngine } from './sampleEngine';

const feed = (more: Record<string, unknown> = {}) => {
  const e = new SampleEngine();
  return feedOf({ ...e.create({ name: 'A', goal: 'B', models: SAMPLE_MODELS.auto }), ...more });
};
const card = (more: Record<string, unknown> = {}) => cardOf({ id: 'c-ngfo7eokfwg5biwa', kind: 'question', title: 'T', state: 'waiting', can: ['choice'], ...more });

describe('routes', () => {
  it('the switch is the whole agent’s and names no realm; the Feeds are of a realm', () => {
    expect([routes.switch.realm, routes.setSwitch.realm, routes.list.realm]).toEqual(['none', 'none', 'bot']);
  });
  it('the switch: a settings file that cannot be read is not "off"; an older agent does not say it', () => {
    expect([{ enabled: true }, { enabled: false }, { enabled: false, unread: false }, { enabled: false, unread: true }].map(switchedOf)).toEqual(['on', 'off', 'off', 'unread']);
    expect(() => switchedOf({ unread: true })).toThrow();
  });
});

describe('a card', () => {
  it('has its progress, or null', () => {
    expect(card({ progress: { area: 'Refills', done: 3, total: 7 } })?.progress).toEqual({ area: 'Refills', done: 3, total: 7 });
    expect(card({ progress: null })?.progress).toBeNull();
    expect(card()?.progress).toBeNull();
  });
  it('says whether a suggested answer is still looked for; missing is no', () => {
    expect([card({ unsure: true, suggesting: true })?.suggesting, card({ unsure: true })?.suggesting]).toEqual([true, false]);
  });
  it('has no "Not sure" where a question names no answers: nothing could be suggested', () => {
    const can = ['own', 'skip', 'unsure'];
    const choices = [{ id: 'a', text: 'Red' }, { id: 'b', text: 'Blue' }];
    expect([card({ can, choices: [] })?.can, card({ can })?.can, card({ can, choices })?.can]).toEqual([['own', 'skip'], ['own', 'skip'], can]);
  });
  it('may have no Bot', () => {
    expect(card({ bot: '' })?.bot).toBe('');
  });
  it('what an answer led to: known parts, and nothing for a word this page does not know', () => {
    const part = (what: string) => ({ what, title: 'Page', count: 1 });
    const led = (more: object) => card({ answer: { kind: 'choice', said: 'x', ...more } })?.answer?.led;
    // An agent before `led_all` says only the first part.
    expect(led({ led: part('started') })).toEqual([part('started')]);
    expect(led({ led: part('something_new') })).toEqual([]);
    expect(led({ led: part('started'), led_all: [part('started'), part('something_new'), part('out_of_date')] })).toEqual([part('started'), part('out_of_date')]);
    expect(led({ led: null, led_all: [] })).toEqual([]);
    expect(card({ answer: { kind: 'choice', said: 'x' } })?.answer).toMatchObject({ said: 'x', led: [], onlySuggested: '' });
  });
  it('the note that answers of one topic are only suggested from now on; another note is none', () => {
    const note = (v: unknown) => card({ answer: { kind: 'choice', said: 'x', note: v } })?.answer?.onlySuggested;
    expect([note({ what: 'only_suggested', topic: 'look' }), note({ what: 'only_suggested' }), note({ what: 'something_new', topic: 'look' }), note(null)]).toEqual(['look', 'other', '', '']);
  });
});

describe('a Feed', () => {
  it('without Bots is a normal one', () => {
    expect(feed({ bots: [] }).bots).toEqual([]);
  });
  it('questions a day: no list is no part; null is no limit; what is not said is no row', () => {
    expect(feed({ attached: undefined }).attached).toBeNull();
    expect(feed({ attached: [{ bot: 'a', cards_day: null, cards_today: 2, waiting: 4 }, { bot: 'b', cards_day: 5 }, { bot: 'c' }] }).attached)
      .toEqual([{ bot: 'a', cardsDay: null, cardsToday: 2, waiting: 4 }, { bot: 'b', cardsDay: 5, cardsToday: 0, waiting: 0 }]);
  });
  it('today: what a key paid and whether every price is known; an agent that says neither claims neither', () => {
    expect(feed({ today: { usd: 0.6, key_usd: 0.2, price_known: false } }).today).toMatchObject({ usd: 0.6, keyUsd: 0.2, priceKnown: false });
    expect(feed({ today: { usd: 0.6 } }).today).toMatchObject({ keyUsd: null, priceKnown: true });
  });
  it('a problem: too_many is known, another word keeps the agent’s sentence', () => {
    expect(feed({ problem: { code: 'too_many', message: 'm' } }).problem?.code).toBe('too_many');
    expect(feed({ problem: { code: 'something_new', message: 'A new thing.' } }).problem).toMatchObject({ code: 'other', message: 'A new thing.' });
  });
});

describe('the Map and the sign-ins', () => {
  it('a value has its short form; an agent that gives none leaves it empty', () => {
    const [a, b] = placesOf({ places: [{ id: 'a', question: 'Q', state: 'decided', value: 'A long one', short: 'A long' }, { id: 'b', question: 'Q', state: 'open' }] });
    expect([a?.short, b?.short]).toEqual(['A long', '']);
  });
  it('are read from `choices`, one key per provider, with the word why one is not ready', () => {
    const rows = modelChoicesOf({ choices: [{ via: 'key', provider: 'openai', ready: false, code: 'not_available', why: 'W' }, { via: 'chatgpt', ready: false, why: 'Old.' }] });
    expect(rows.map((r) => [r.provider, r.code, r.why])).toEqual([['openai', 'not_available', 'W'], ['', '', 'Old.']]);
  });
  it('a new Feed gets the first ready sign-in, one that costs a key only where nothing else is ready, and none where none is', () => {
    const row = (via: string, pays: string, ready = true) => ({ via, provider: via === 'key' ? 'openai' : '', ready, pays, setups: { auto: { ...SAMPLE_MODELS.auto, questions: { model: `${via}/m`, via }, work: { model: `${via}/m`, via } } } });
    const first = (...choices: object[]) => firstModels(modelChoicesOf({ choices }))?.questions.via ?? null;
    expect(first(row('key', 'key'), row('chatgpt', 'plan'), row('hoody-ai', 'free'))).toBe('chatgpt');
    expect(first(row('chatgpt', 'plan', false), row('key', 'key'))).toBe('key');
    expect(first(row('chatgpt', 'plan', false))).toBeNull();
  });
  it('Claude’s models stand there with their names, others by the Hub’s own rule', () => {
    expect(['claude-code/claude-haiku-5-5', 'anthropic/claude-sonnet-5-5-20260930', 'claude-opus-5', 'hoody-ai/hoody-free'].map(modelName))
      .toEqual(['Claude Haiku 5.5', 'Claude Sonnet 5.5', 'Claude Opus 5', 'Hoody Free']);
    expect(modelName('openai/some-model')).toBe('openai/some-model');
  });
});

describe('a draft that is out of date', () => {
  it('names the answer it was made for, and none where the question was still open', () => {
    const row = { id: 'm', title: 'Page', kind: 'page', state: 'draft', stale: true };
    expect(madeListOf({ made: [{ ...row, made_for: '8 €' }, { ...row, made_for: 'open' }] }).map((m) => [m.stale, m.madeFor])).toEqual([[true, '8 €'], [true, '']]);
  });
});

describe('a refusal', () => {
  it('names the Bot, the file or how many answers it takes', () => {
    expect(refusedOf({ code: 'bot_has_visitors', details: { bot: 'scout', name: 'Scout' } })).toMatchObject({ bot: 'scout', name: 'Scout' });
    expect(refusedOf({ code: 'file_exists', details: { file: 'a.html', now: 'x' } })).toMatchObject({ file: 'a.html', now: 'x' });
    expect(refusedOf({ code: 'too_early', details: { of: 8, same: 5, needed: 10, needed_same: 7 } }).early).toEqual({ of: 8, same: 5, needed: 10, neededSame: 7 });
    expect(refusedOf({ code: 'too_early' }).early).toBeNull();
    expect(refusedOf({ code: 'nothing_to_undo', details: { reason: 'put_in', title: 'Page' } }).reason).toBe('put_in');
    expect(refusedOf({ code: 'nothing_to_undo' }).reason).toBe('');
    expect(refusedOf({ code: 'made_not_ready', details: { state: 'draft', stale: true } }).stale).toBe(true);
    expect(refusedOf({ code: 'made_not_ready', details: { state: 'writing' } }).stale).toBe(false);
  });
  it('lists what was decided since a draft was ordered, whole and in its order', () => {
    // As the agent wrote it for a real draft on 24 December.
    const since = [
      { id: 'refill-days-c79cb9aa', place: 'refill-days', question: 'Which packing days send refill orders?', value: 'Monday and Thursday', short: 'Monday and Thursday' },
      { id: 'refill-limit-f7fcff0d', place: 'refill-limit', question: 'Is there a limit on refills per customer?', value: 'No limit', short: 'No limit' },
    ];
    const read = since.map(({ id, place, question, value }) => ({ id, place, question, value }));
    expect(refusedOf({ code: 'decided_since', details: { since } }).since).toEqual(read);
    expect(refusedOf({ code: 'made_not_ready' }).since).toEqual([]);
    const row = { id: 'm', title: 'Page', kind: 'page', state: 'draft' };
    expect(madeListOf({ made: [{ ...row, since }, row] }).map((m) => m.since)).toEqual([read, []]);
  });
});

describe('a finished draft', () => {
  const row = { id: 'm', title: 'Page', kind: 'page', state: 'draft' };
  const waits = (o: object): string | null => waitsKey(madeListOf({ made: [{ ...row, ...o }] })[0]!);
  it('waits until somebody said what they think of it; to open it is not enough', () => {
    expect(waits({ judged: false, seen: false })).toBe('made.unseen');
    expect(waits({ judged: false, seen: true })).toBe('made.unsaid');
    expect(waits({ judged: true, seen: true })).toBeNull();
    // "Make it again" from the list: the version before was never opened, and it is dealt with all the same.
    expect(waits({ judged: true, seen: false })).toBeNull();
  });
  it('is "new" until it is opened where the agent does not say whether it was judged', () => {
    expect(waits({ seen: false })).toBe('made.new');
    expect(waits({ seen: true })).toBeNull();
    expect(waits({ judged: 'yes', seen: true })).toBeNull();
  });
  it('that is put in, not for them or still being written waits for nothing', () => {
    expect(waits({ state: 'put_in', judged: true, seen: true })).toBeNull();
    expect(waits({ state: 'rejected', judged: true, seen: true })).toBeNull();
    expect(waits({ state: 'writing', judged: false, seen: false })).toBeNull();
  });
});

describe('the answer of Undo', () => {
  const undone = (v?: unknown) => {
    const e = new SampleEngine();
    const id = String(e.create({ name: 'A', goal: 'B', models: SAMPLE_MODELS.auto }).id);
    return pageOf({ ...e.cards(id, 8, 0), ...(v === undefined ? {} : { undone: v }) }).undone;
  };
  it('names the work that went with it; missing, or a word this page does not know, claims nothing', () => {
    expect(undone({ what: 'stopped', title: 'Page', count: 1 })).toEqual({ what: 'stopped', title: 'Page', count: 1 });
    expect(undone({ what: 'nothing', title: '', count: 0 })).toEqual({ what: 'nothing', title: '', count: 0 });
    expect([undone(), undone(null), undone({ what: 'something_new', title: 'Page', count: 1 })]).toEqual([null, null, null]);
  });
});

describe('what waits at the Bots', () => {
  const gate = { pending_gate: { gate_id: 'g', tool: 'send_email' } };
  const list = (items: Record<string, unknown>[], hasMore = false) => ({ items, hasMore, bots: [] }) as unknown as Parameters<typeof waitsOf>[0];
  const row = (id: string, more: Record<string, unknown> = {}) => ({ id, name: id, realm: 'r', pending_gate: null, ...more });
  it('one approval of a Bot of this Feed is one', () => {
    expect(waitsOf(list([row('a', gate), row('b')]), ['a', 'b'], 'r')).toMatchObject({ count: 1, known: true, bots: [{ id: 'a', approval: true, tasks: 0 }] });
  });
  it('one of another Bot, or of another realm, is none', () => {
    expect(waitsOf(list([row('a'), row('x', gate)]), ['a'], 'r')).toMatchObject({ count: 0, known: true });
    expect(waitsOf(list([row('a'), { ...row('a', gate), realm: 'other' }]), ['a'], 'r').count).toBe(0);
  });
  it('a task that asks counts, and both together are two', () => {
    expect(waitsOf(list([row('a', { waiting_delegates: 1 })]), ['a'], 'r').count).toBe(1);
    expect(waitsOf(list([row('a', { ...gate, waiting_delegates: 1 })]), ['a'], 'r')).toMatchObject({ count: 2, bots: [{ approval: true, tasks: 1 }] });
  });
  it('a list that could not be read names no number', () => {
    expect(waitsOf(undefined, ['a'], 'r')).toMatchObject({ count: 0, known: false });
    expect(waitsOf(list([], true), ['a'], 'r').known).toBe(false);
    expect(waitsOf(undefined, [], 'r').known).toBe(true);
  });
});
