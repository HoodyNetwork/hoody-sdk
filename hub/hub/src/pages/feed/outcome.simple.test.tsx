// What the Bot made of an answer, as the engine's field sheet writes it: the finished card, the state of each single answer, the
// question back, and the fields that come a little later. The examples of the sheet are the data here, letter by letter.
import { describe, expect, test } from 'vitest';
import type { DeckState, Given } from './deck';
import { linkOf, mayFrame, pictureOf, thingAt, whereOf } from './outcome';
import { cardOf, feedOf, fileContentOf, pageOf } from './parse';
import { SAMPLE_MODELS, SampleEngine } from './sampleEngine';
import type { Card, Feed, Outcome } from './types';
import { comingFrom, endedOf, onTheWay, sayOf, type Looks } from './work';

const HUB = 'https://hub.example.com';
type Wire = Record<string, unknown>;

/** 1. The finished card. */
const C51 = {
  id: 'c51', kind: 'outcome', from: 'bot', bot: 'chief', state: 'waiting', title: 'The refill costs $14 on the page now', body: '', choices: [], can: ['good', 'not_for_me', 'skip'], answers_point: 0,
  outcomes: [
    {
      point: 7, state: 'done', question: 'What should one refill cost?', value: '$14', title: 'The refill costs $14 on the page now', text: 'Price and basket show it.', needs: '',
      link: 'https://example.computers.hoody.com/shop', link_answers: 'yes', reply: 214, files: [{ path: 'shop/index.html', change: 'changed', kind: 'page', bytes: 5120, sum: '9f2c' }], files_more: 0,
    },
    {
      point: 8, state: 'not_done', question: 'Where are the refills sold?', value: 'Etsy', title: 'The Etsy page is not there yet', text: 'I have no access to an Etsy shop.', needs: 'The address of your shop',
      link: '', link_answers: '', reply: 214, files: [], files_more: 0,
    },
    { point: 9, state: 'said', question: 'How do you call the refills?', value: 'Refill No. 1', title: 'How do you call the refills?', text: 'I looked at the names and', needs: '', link: '', link_answers: '', reply: 214, files: [], files_more: 0 },
  ],
};
const FILE = { path: 'shop/index.html', kind: 'page', encoding: 'utf-8', content: '<!doctype html><h1>Refills</h1>', same: true };
/** 2. The question back. */
const C52 = {
  id: 'c52', kind: 'question', from: 'bot', bot: 'chief', state: 'waiting', title: 'Which shop is yours?', body: 'I found two with this name.',
  choices: [{ id: 'a', text: 'candle-home', sub: '' }, { id: 'b', text: 'candlehouse', sub: '' }], can: ['choice', 'own', 'skip', 'unsure'], answers_point: 8, outcomes: [],
};
/** 3. How far it is: one message, two answers. */
const D9 = {
  id: 'd9', message: 'msg_88', at: '2026-12-27T02:10:08Z', began_at: '2026-12-27T02:10:10Z', ended_at: null, state: 'working', turn: 'turn_44', reply: 0, text: '', helps: true, why: '',
  items: [
    { point: 7, state: 'done', card: 'c51', id: 'price', what: 'decided', question: 'What should one refill cost?', value: '$14', before: '' },
    { point: 8, state: 'working', card: '', id: 'shop', what: 'decided', question: 'Where are the refills sold?', value: 'Etsy', before: '' },
  ],
};
const WORK = { state: 'idle', bot: 'chief', sends_at: null, trouble: '', waiting: [], on_the_way: 1, sent: [D9] };
/** 4 to 8. */
const OVER = { id: 'd9', state: 'over', why: 'signed_out', reply: 0, text: '', helps: false };
const WORKING = [{ kind: 'cards', title: 'New questions', answers: ['key-of-the-answer'], since: '2026-12-27T02:10:04Z' }];
const FROM_ANSWER = { what: 'answer', place: 'scent', question: 'Which scent comes first?', value: 'Vanilla' };
const FROM_BOT = { what: 'bot', place: '', question: '', value: '' };
const PRICES = { choices: [{ id: 'a', text: '$14', sub: '' }, { id: 'b', text: '$18', sub: '' }], recommended: 'a' };
const NO_CARD = { answers: ['key-of-the-answer'], code: 'fell', message: 'No card fitted your last answer.', at: '2026-12-27T02:10:12Z' };

/** A Feed as the agent says it, with these fields. */
const feed = (more: Wire = {}): Feed => {
  const engine = new SampleEngine({ now: () => Date.parse('2026-12-27T02:10:00Z') });
  const { id } = engine.create({ name: 'Refills', goal: 'Sell more refills', bots: ['chief'], models: SAMPLE_MODELS.auto }) as { id: string };
  return feedOf({ ...engine.get(id), ...more });
};
const card = (raw: Wire): Card => cardOf(raw)!;
const results = (): Outcome[] => card(C51).outcomes!;

describe('the finished card', () => {
  test('the example, read: what was done, what was not, and what was only said stay apart', () => {
    expect(card(C51)).toMatchObject({ kind: 'outcome', from: 'bot', title: 'The refill costs $14 on the page now', can: ['good', 'not_for_me', 'skip'] });
    expect(results()).toEqual([
      { point: 7, state: 'done', question: 'What should one refill cost?', value: '$14', title: 'The refill costs $14 on the page now', text: 'Price and basket show it.', needs: '', link: 'https://example.computers.hoody.com/shop', linkAnswers: 'yes', reply: 214, files: [{ path: 'shop/index.html', change: 'changed', kind: 'page', bytes: 5120, sum: '9f2c' }] },
      { point: 8, state: 'not_done', question: 'Where are the refills sold?', value: 'Etsy', title: 'The Etsy page is not there yet', text: 'I have no access to an Etsy shop.', needs: 'The address of your shop', link: '', linkAnswers: null, reply: 214, files: [] },
      { point: 9, state: 'said', question: 'How do you call the refills?', value: 'Refill No. 1', title: 'How do you call the refills?', text: 'I looked at the names and', needs: '', link: '', linkAnswers: null, reply: 214, files: [] },
    ]);
    expect(card(C51)).not.toHaveProperty('answersPoint');
  });
  test('a result in a state this page does not know is left out, and never shown as done', () => {
    expect(card({ ...C51, outcomes: [{ ...C51.outcomes[0], state: 'perhaps' }, C51.outcomes[1]] }).outcomes!.map((o) => o.point)).toEqual([8]);
  });
  test('where it lies: two names and "…" for more, never a file that was deleted, and nothing beside an address', () => {
    const at = (paths: string[], more: Partial<Outcome> = {}): string => whereOf({ ...results()[0]!, link: '', files: paths.map((path) => ({ path, change: path === 'old.md' ? 'deleted' : 'new', kind: 'other', bytes: 1, sum: '' })), ...more });
    expect(at(['a.zip'])).toBe('a.zip');
    expect(at(['old.md', 'site/a.html', 'b.css'])).toBe('site/a.html, b.css');
    expect(at(['a', 'b', 'c'])).toBe('a, b, …');
    expect(at(['old.md'])).toBe('');
    expect(at(['a.zip'], { link: 'https://example.computers.hoody.com/shop' })).toBe('');
  });
  test('it shows the page at its address, then a page or a picture of its files, then a text, then nothing', () => {
    const [done, notDone] = results();
    const files = (...kinds: Outcome['files'][number]['kind'][]): Outcome => ({ ...done!, link: '', linkAnswers: null, files: kinds.map((kind, i) => ({ path: `${i}`, change: 'new', kind, bytes: 1, sum: '' })) });
    expect(thingAt(done!, HUB)).toEqual({ is: 'link', url: 'https://example.computers.hoody.com/shop' });
    expect(thingAt(files('other', 'text', 'picture', 'page'), HUB)).toMatchObject({ is: 'file', n: 2 });
    expect(thingAt(files('other', 'text'), HUB)).toMatchObject({ is: 'file', n: 1 });
    expect(thingAt(files('other'), HUB)).toBeNull();
    expect(thingAt(notDone!, HUB)).toBeNull();
    expect(thingAt({ ...files('page', 'text'), files: files('page', 'text').files.map((f, i) => ({ ...f, change: i === 0 ? 'deleted' : 'changed' })) }, HUB)).toMatchObject({ n: 1 });
  });
  test.each([
    ['yes', true, true], ['no_frame', false, true], ['not_checked', false, true], ['no', false, false], ['a word of later', false, true],
  ])('link_answers "%s": in a frame %s, as a link %s', (says, isFramed, isLinked) => {
    const o = card({ ...C51, outcomes: [{ ...C51.outcomes[0], link_answers: says, files: [] }] }).outcomes![0]!;
    expect(thingAt(o, HUB) !== null).toBe(isFramed);
    expect(linkOf(o) !== '').toBe(isLinked);
  });
  test('a frame never holds the Hub itself, nor an open address inside a protected page; what is no web address is no link', () => {
    expect(mayFrame(`${HUB}/shop`, HUB)).toBe(false);
    expect(mayFrame('http://shop.example.com', HUB)).toBe(false);
    expect(mayFrame('https://shop.example.com', HUB)).toBe(true);
    expect(mayFrame('http://localhost:3000', 'http://localhost:4600')).toBe(true);
    expect(card({ ...C51, outcomes: [{ ...C51.outcomes[0], link: 'javascript:1' }] }).outcomes![0]).toMatchObject({ link: '', linkAnswers: null });
  });
  test('a file: its words, a picture, and that it has changed again since', () => {
    expect(fileContentOf(FILE)).toEqual(FILE);
    expect(fileContentOf({ ...FILE, same: false }).same).toBe(false);
    expect(pictureOf(fileContentOf({ path: 'a/label.png', kind: 'picture', encoding: 'base64', content: 'aGk=\n', same: true }))).toBe('data:image/png;base64,aGk=');
    expect(pictureOf(fileContentOf({ path: 'label.tiff', kind: 'picture', encoding: 'base64', content: 'aGk=', same: true }))).toBe('');
    expect(() => fileContentOf({ path: 'x' })).toThrow();
  });
});

describe('the question back', () => {
  test('an ordinary question, with the Bot as its sender and the answer it is about', () => {
    expect(card(C52)).toMatchObject({ kind: 'question', from: 'bot', bot: 'chief', answersPoint: 8, choices: [{ id: 'a', text: 'candle-home' }, { id: 'b', text: 'candlehouse' }] });
    expect(card({ ...C52, answers_point: 0 })).not.toHaveProperty('answersPoint');
  });
});

describe('how far it is, by each single answer', () => {
  const known: Record<string, Card> = { c51: card(C51), c52: card(C52) };
  const looks = (more: Partial<Looks> = {}): Looks => ({ fresh: [], cardOf: (id) => known[id], isAhead: () => true, ...more });
  const state = (work: Wire, given: Given[] = []): Pick<DeckState, 'given' | 'feed'> => ({ feed: feed({ work }), given: Object.fromEntries(given.map((g) => [g.card.id, g])) });
  const answered = (place: string, value: string): Given => ({ key: `key-${place}`, card: { ...card(C52), id: `q-${place}`, place }, press: { kind: 'choice', value }, stands: 'taken' });
  const other = { ...card(C52), id: 'q-other' };
  const say = (work: Wire, here: Card = other, given: Given[] = [], more: Partial<Looks> = {}) => sayOf(state(work, given), here, looks(more));
  const alone = (item: Wire, message: Wire = {}): Wire => ({ ...WORK, sent: [{ ...D9, ...message, items: [{ ...D9.items[0], ...item }] }] });

  test('one message, two answers: one is done, the other is still being worked on by a helper', () => {
    const [price, shop] = [answered('price', '$14'), answered('shop', 'Etsy')];
    expect(say(WORK, price.card, [price, shop])).toEqual({ is: 'done', title: 'The refill costs $14 on the page now', card: 'c51', more: 0 });
    expect(say(WORK, shop.card, [price, shop])).toEqual({ is: 'helps' });
    // On any other card it is what is on its way, and the agent's own number of it.
    expect(say(WORK)).toEqual({ is: 'helps' });
    expect(onTheWay(state(WORK).feed!.work)).toBe(1);
  });
  test('what has just ended goes first: what asks for something, then what is done, with how many others', () => {
    const ended = endedOf(feed({ work: WORK }));
    expect(ended).toEqual(['d9/7/done']);
    expect(say(WORK, other, [], { fresh: ended })).toMatchObject({ is: 'done', card: 'c51' });
    // On the finished card itself the line does not repeat it.
    expect(say(WORK, card(C51), [], { fresh: ended })).toEqual({ is: 'helps' });
    const all = { ...WORK, sent: [{ ...D9, items: [D9.items[0], { ...D9.items[1], state: 'not_done', card: 'c51' }, { ...D9.items[1], point: 9, state: 'question', card: 'c52' }] }] };
    expect(say(all, other, [], { fresh: endedOf(feed({ work: all })) })).toEqual({ is: 'asks', title: 'Which shop is yours?', card: 'c52' });
    expect(say(all, other, [], { fresh: ['d9/7/done', 'd9/8/not_done'] })).toMatchObject({ is: 'done', more: 1 });
  });
  test('what the line says keeps its turn: a question that comes meanwhile is said after it, or at once where its card is on the screen', () => {
    const both = { ...WORK, sent: [{ ...D9, items: [D9.items[0], { ...D9.items[1], state: 'question', card: 'c52' }] }] };
    const [done, asks] = endedOf(feed({ work: both }));
    const fresh = [done!, asks!];
    expect(say(both, other, [], { fresh, first: [done!] })).toMatchObject({ is: 'done', card: 'c51', more: 0 });
    expect(say(both, card(C51), [], { fresh, first: [done!] })).toMatchObject({ is: 'asks', card: 'c52' });
    expect(say(both, other, [], { fresh: [asks!], first: [asks!] })).toMatchObject({ is: 'asks', card: 'c52' });
  });
  test.each([
    ['sent', {}, { is: 'sent', undo: null, until: null }],
    ['working', { helps: false }, { is: 'working', since: Date.parse('2026-12-27T02:10:10Z') }],
    ['done', {}, { is: 'done', title: 'The refill costs $14 on the page now', card: 'c51', more: 0 }],
    ['not_done', {}, { is: 'not_done', title: 'The refill costs $14 on the page now', card: 'c51', more: 0 }],
    ['question', {}, { is: 'asks', title: 'The refill costs $14 on the page now', card: 'c51' }],
    ['said', { state: 'answered', reply: 214, text: 'I looked at the names and' }, { is: 'answered', text: 'I looked at the names and', reply: 214 }],
    ['over', OVER, { is: 'over', why: 'signed_out', news: 'd9' }],
    ['over', { ...OVER, why: 'limit' }, { is: 'over', why: 'limit', news: 'd9' }],
    ['over', { ...OVER, why: '' }, { is: 'over', why: '', news: 'd9' }],
    // The value comes a little later: until then nothing is said of a reason.
    ['over', { ...OVER, why: undefined }, { is: 'over', why: '', news: 'd9' }],
  ])('an answer in the state "%s" %j', (is, message, says) => expect(say(alone({ state: is }, message))).toEqual(says));
  test('"answered" of the whole message is not "done": without a state of each answer only that is said', () => {
    const older = { ...WORK, on_the_way: undefined, sent: [{ ...D9, state: 'answered', reply: 214, text: 'I did it.', items: D9.items.map(({ point: _, state: __, card: ___, ...x }) => x) }] };
    expect(say(older)).toEqual({ is: 'answered', text: 'I did it.', reply: 214 });
  });
  test('what its card has shown is not said again', () => {
    expect(say(alone({}), other, [], { isAhead: () => false })).toEqual({ is: 'rest' });
  });
  test('without a sign-in nothing goes on, so that is said on every card, until something was sent again', () => {
    const work = alone({ state: 'over' }, OVER);
    const price = answered('price', '$14');
    expect(say(work, price.card, [price])).toMatchObject({ is: 'over', why: 'signed_out' });
    expect(say(work, other, [], { fresh: ['x'] })).toMatchObject({ is: 'over', why: 'signed_out' });
    expect(say({ ...work, sent: [{ ...D9, id: 'd10', items: [{ ...D9.items[1], point: 10 }] }, ...work.sent as Wire[]] })).toEqual({ is: 'helps' });
  });
});

describe('the fields that come a little later', () => {
  const given: Given = { key: 'key-of-the-answer', card: { ...card(C52), id: 'q1' }, press: { kind: 'choice', choice: 'a', value: 'Vanilla' }, stands: 'taken' };
  const with_ = (more: Wire, outbox: DeckState['outbox'] = []) => ({ feed: feed(more), outbox, given: { q1: given } });
  const out: DeckState['outbox'][number] = { type: 'answer', key: given.key, card: given.card, press: given.press, revision: 1, tries: 0, notBefore: 0 };

  test('a card is being made: it names the answer from the press on, and as long as the agent says so', () => {
    expect(comingFrom(with_({ no_card: null }, [out]))).toBe('Vanilla');
    expect(comingFrom(with_({ no_card: null, working: WORKING }))).toBe('Vanilla');
    // For the stock, or for an answer of another device: nothing is named.
    expect(comingFrom(with_({ no_card: null, working: [{ ...WORKING[0], answers: [] }] }))).toBeNull();
    expect(comingFrom(with_({ no_card: null, working: [{ ...WORKING[0], answers: ['another-key'] }] }))).toBeNull();
    expect(comingFrom(with_({ no_card: null }))).toBeNull();
  });
  test('taken back, it is not named any more', () => {
    expect(comingFrom(with_({ no_card: null }, [out, { type: 'undo', key: given.key, card: given.card, tries: 0, notBefore: 0 }]))).toBeNull();
  });
  test('an agent that does not send it yet: nothing is named, also not for a moment', () => {
    expect(comingFrom({ feed: feedOf(olderWire()), outbox: [out], given: { q1: given } })).toBeNull();
  });
  test('what a card goes on from: an answer, what the Bot wrote, or not said', () => {
    expect(card({ ...C52, goes_on_from: FROM_ANSWER }).goesOnFrom).toEqual(FROM_ANSWER);
    expect(card({ ...C52, goes_on_from: FROM_BOT }).goesOnFrom).toEqual(FROM_BOT);
    for (const missing of [null, undefined, '', { what: 'stars' }]) expect(card({ ...C52, goes_on_from: missing })).not.toHaveProperty('goesOnFrom');
  });
  test('the favourite of the Bot is one of the answers, or nothing', () => {
    expect(card({ ...C52, ...PRICES }).recommended).toBe('a');
    for (const missing of ['', undefined, null, 'z']) expect(card({ ...C52, ...PRICES, recommended: missing })).not.toHaveProperty('recommended');
  });
  test('no card came of an answer: news once, and then a quiet line as long as nothing else is to say', () => {
    const f = feed({ work: { ...WORK, on_the_way: 0, sent: [] }, no_card: NO_CARD });
    expect(f.noCard).toEqual({ answers: ['key-of-the-answer'], code: 'fell', message: 'No card fitted your last answer.', at: Date.parse('2026-12-27T02:10:12Z') });
    const here = card(C52);
    const looks: Looks = { fresh: [], cardOf: () => undefined, isAhead: () => false };
    expect(endedOf(f)).toHaveLength(1);
    expect(sayOf({ feed: f, given: {} }, here, looks)).toEqual({ is: 'no_card', code: 'fell', message: 'No card fitted your last answer.' });
    const busy = feed({ work: WORK, no_card: NO_CARD });
    expect(sayOf({ feed: busy, given: {} }, here, looks)).toEqual({ is: 'helps' });
    expect(sayOf({ feed: busy, given: {} }, here, { ...looks, fresh: endedOf(busy).slice(-1) })).toMatchObject({ is: 'no_card' });
  });
  test('the whole page of the agent, with every missing field: nothing is filled in', () => {
    const page = pageOf({ feed: olderWire(), revision: 3, cards: [{ ...C51, outcomes: undefined, answers_point: undefined }, { ...C52, answers_point: undefined, outcomes: undefined }], withdrawn: [] });
    expect(page.cards[0]!.outcomes).toEqual([]);
    expect(page.feed.noCard).toBeUndefined();
    for (const field of ['answersPoint', 'goesOnFrom', 'recommended']) for (const c of page.cards) expect(c).not.toHaveProperty(field);
  });
});

/** A Feed of an agent that knows none of the later fields. */
function olderWire(): Wire {
  const engine = new SampleEngine({ now: () => Date.parse('2026-12-27T02:10:00Z') });
  const { id } = engine.create({ name: 'Refills', goal: 'Sell more refills', bots: ['chief'], models: SAMPLE_MODELS.auto }) as { id: string };
  const { no_card: _, ...older } = engine.get(id);
  return older;
}
