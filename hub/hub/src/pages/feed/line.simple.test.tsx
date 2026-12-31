// The line of cards and what the Bot is told, on the told sample: what was seen stays, every answer brings a card that knows it,
// going past is "later" and no answer, the last answer can be taken back until the agent sends it, and the sample never runs
// dry. No browser: how it scrolls is measured in one.
import { describe, expect, test } from 'vitest';
import { ASK_AHEAD, createDeck, type Deck, type DeckPorts, type Outgoing, type Sent } from './deck';
import { arrange, createLine, type Line } from './line';
import { typedFor } from './own';
import { answeredOf, pageOf } from './parse';
import { Chief } from './sample/chief/fixtures';
import { EngineError, SAMPLE_MODELS, SampleEngine } from './sampleEngine';
import { Clock, flush, rig, type Rig } from './testRig';
import type { Card, Outcome, Work } from './types';

interface Told {
  clock: Clock; engine: SampleEngine; feed: string; deck: Deck; line: Line; net: { down: boolean };
  /** What went out, in order: "choice Your page is up…", "undo Your page is up…". */
  sent: string[];
  news: () => void; titles: () => string[]; work: () => Work;
  /** Lets time go by as with the page open: the news come every 200 ms. */
  pass: (ms: number) => Promise<void>;
}

/** `isSecondDay`: as the sample shows it, with some answers given the day before. */
function told(isSecondDay = false): Told {
  const clock = new Clock();
  const engine = new SampleEngine({ now: clock.now });
  const feed = String(engine.create({ name: 'my-cli', goal: 'More people use my-cli', bots: ['chief'], models: SAMPLE_MODELS.auto }).id);
  engine.start(feed);
  engine.tell(engine.feed(feed), new Chief(), isSecondDay);
  const sent: string[] = [];
  const net = { down: false };
  let keys = 0;
  const ports: DeckPorts = {
    now: clock.now, later: clock.later, newKey: () => `key-${++keys}`,
    send: async (out: Outgoing): Promise<Sent> => {
      if (net.down) return { ok: false, lost: true };
      try {
        if (out.type === 'undo') {
          const page = pageOf(engine.undo(feed, out.key));
          sent.push(`undo ${out.card.title}`);
          return { ok: true, card: null, page };
        }
        const raw = engine.answer(feed, out.card.id, out.key, { kind: out.press.kind, choice: out.press.choice, text: out.press.text, reason: out.press.reason });
        sent.push(`${out.press.kind} ${out.card.title}`);
        return { ok: true, ...answeredOf(raw) };
      } catch (e) {
        if (!(e instanceof EngineError)) throw e;
        return { ok: false, lost: false, status: e.status, code: e.code };
      }
    },
    ask: async () => ({ ok: false, lost: true }),
  };
  const deck = createDeck(ports);
  const news = (): void => { deck.receive(pageOf(engine.cards(feed, ASK_AHEAD, deck.state().revision))); };
  news();
  const line = createLine(deck);
  line.open();
  line.sees(0);
  line.settles();
  const pass = async (ms: number): Promise<void> => {
    for (let t = 0; t < ms; t += 200) {
      await clock.pass(200);
      if (!net.down) news();
      await flush();
    }
  };
  return { clock, engine, feed, deck, line, sent, net, news, pass, titles: () => line.state().stops.map((x) => x.card.title), work: () => deck.state().feed!.work! };
}
const cardAt = (r: Told, i: number): Card => r.line.state().stops[i]!.card;
const rest = async (r: Told, i: number): Promise<void> => { r.line.sees(i); r.line.rests(i); await flush(); };
const first = (c: Card) => (c.can.includes('choice') ? { kind: 'choice' as const, choice: c.choices[0]!.id, value: c.choices[0]!.text } : { kind: 'good' as const, value: 'Good' });
const PAGE = 'Your page is up. What should visitors see first?';
const OUTCOME: Outcome = { point: 0, state: 'done', question: 'What should visitors see first?', value: 'The demo', title: 'The demo is at the top now', text: '', needs: '', link: '', linkAnswers: null, reply: 214, files: [] };

describe('the order', () => {
  const card = (id: string): Card => ({ id, title: id }) as Card;
  const stops = (...ids: string[]) => ids.map((id) => ({ key: `${id}/0`, card: card(id) }));
  const names = (all: readonly { card: Card }[]): string => all.map((x) => x.card.id).join(' ');

  const how = (more: Partial<Parameters<typeof arrange>[2]> = {}) => ({ fixed: 2, isDue: () => false, drops: () => false, ...more });

  test('what was seen stays, what nobody has seen follows the agent, and what it did not name stands behind that', () => {
    expect(names(arrange(stops('a', 'b', 'c', 'd'), ['new', 'c', 'e'].map(card), how()))).toBe('a b new c e d');
  });
  test('only what is put away or answered goes, and what was seen not even then', () => {
    expect(names(arrange(stops('a', 'b', 'c', 'd'), [], how()))).toBe('a b c d');
    expect(names(arrange(stops('a', 'b', 'c', 'd'), [], how({ drops: (id) => id === 'b' || id === 'c' })))).toBe('a b d');
  });
  test('the same card stands there twice only after it came back', () => {
    expect(names(arrange(stops('a', 'b'), ['a', 'c'].map(card), how()))).toBe('a b c');
    expect(names(arrange(stops('a', 'b'), ['a', 'c'].map(card), how({ isDue: (id, been) => id === 'a' && been === 1 })))).toBe('a b a c');
  });
});

describe('what the agent names, and what it puts away', () => {
  /** The next page of the agent, with these of the cards that lie there. */
  const page = (r: Told, cards: readonly Card[], withdrawn: readonly string[] = []): void => {
    r.deck.receive({ ...pageOf(r.engine.cards(r.feed, 5, 0)), revision: r.deck.state().revision + 1, cards: [...cards], withdrawn: [...withdrawn] });
  };
  const all = (r: Told): Card[] => r.line.state().stops.map((x) => x.card);

  test('it names the first two alone for a moment: none of the others goes', () => {
    const r = told();
    const [a, b, ...others] = all(r);
    expect(others).toHaveLength(3);
    page(r, [a!, b!]);
    expect(all(r)).toEqual([a, b, ...others]);
  });
  test('put away behind the edge: it goes. Under the same name it comes back later, once', () => {
    const r = told();
    const [a, b, c, d, e] = all(r);
    page(r, [a!, b!, d!, e!], [c!.id]);
    expect(all(r)).toEqual([a, b, d, e]);
    page(r, [a!, b!, d!, e!, c!]);
    expect(all(r)).toEqual([a, b, d, e, c]);
  });
  test('the edge of the next card stays while cards are put before it, and goes when it is put away', () => {
    const r = told();
    const [a, b, c, d, e] = all(r);
    const fresh = { ...e!, id: 'card_new', title: 'New' };
    page(r, [a!, fresh, b!, c!]);
    expect(all(r).slice(0, 3)).toEqual([a, b, fresh]);
    page(r, [a!, fresh, c!, d!], [b!.id]);
    expect(all(r).slice(0, 3)).toEqual([a, fresh, c]);
  });
  test('what the Bot has finished takes the place of the edge, once, and takes in what is finished meanwhile, also while it is on the screen', async () => {
    const r = told();
    const [a, b, c, d, e] = all(r);
    const done = (...points: number[]): Card => ({ ...b!, id: 'c51', kind: 'outcome', from: 'bot', can: ['good', 'not_for_me', 'skip'], outcomes: points.map((point) => ({ ...OUTCOME, point })) });
    const points = (): number[] => all(r).find((x) => x.id === 'c51')!.outcomes!.map((o) => o.point);
    page(r, [a!, done(7), b!, c!, d!]);
    expect(all(r).map((x) => x.id)).toEqual([a, { id: 'c51' }, b, c, d, e].map((x) => x!.id));
    page(r, [a!, done(7, 8), b!, c!, d!]);
    expect(points()).toEqual([7, 8]);
    await rest(r, 1);
    page(r, [done(7, 8, 9), b!, c!, d!]);
    expect(points()).toEqual([7, 8, 9]);
    expect(all(r).map((x) => x.id)).toEqual([a, { id: 'c51' }, b, c, d, e].map((x) => x!.id));
    // Gone past, it was seen: it stays as it was, and does not come again.
    await rest(r, 2);
    page(r, [b!, c!, d!, e!]);
    expect(all(r).filter((x) => x.id === 'c51')).toHaveLength(1);
  });
  test('put away while it is on the screen: it stays there and takes no answer; gone past and back, it is asked again', async () => {
    const r = told();
    await rest(r, 1);
    const [a, b, c, d, e] = all(r);
    page(r, [c!, d!, e!], [b!.id]);
    expect(all(r).slice(0, 5)).toEqual([a, b, c, d, e]);
    expect(r.deck.post(b!, first(b!))).toBeNull();
    await rest(r, 2);
    expect(r.sent).toEqual([`skip ${a!.title}`]);
    page(r, [c!, d!, e!, b!]);
    expect(all(r).filter((x) => x.id === b!.id)).toHaveLength(2);
    expect(r.deck.post(b!, first(b!))).not.toBeNull();
  });
  test('left for later, back, put off before anybody saw it, and back again: it stands there once more, and not behind itself', async () => {
    const r = told();
    await rest(r, 1);
    await rest(r, 2);
    const [, b, c, d, e] = all(r);
    expect(r.sent).toHaveLength(2);
    const stands = (): number => all(r).filter((x) => x.id === b!.id).length;
    page(r, [c!, d!, e!, b!]);
    expect(stands()).toBe(2);
    page(r, [c!, d!, e!], [b!.id]);
    expect(stands()).toBe(1);
    page(r, [c!, d!, e!, b!]);
    expect(stands()).toBe(2);
    const place = all(r).findLastIndex((x) => x.id === b!.id);
    for (let i = 3; i <= place; i++) await rest(r, i);
    page(r, [b!]);
    page(r, [b!]);
    expect(stands()).toBe(2);
    expect(r.deck.post(b!, first(b!))).not.toBeNull();
  });
  test('answered in the moment it was put off: the agent refuses, and when it is back it takes the answer, with the words in the field', async () => {
    const r = told();
    const [a, b, c, d, e] = all(r);
    const card = r.engine.feed(r.feed).cards.find((x) => x.id === a!.id)!;
    card.state = 'withdrawn';
    r.deck.post(a!, { kind: 'own', text: 'A film of 10 seconds', value: 'A film of 10 seconds' });
    await rest(r, 1);
    expect(r.deck.state().given[a!.id]?.stands).toBe('refused');
    page(r, [b!, c!, d!, e!], [a!.id]);
    expect(all(r).filter((x) => x.id === a!.id)).toHaveLength(1);
    card.state = 'waiting';
    page(r, [b!, c!, d!, e!, a!]);
    expect(all(r).filter((x) => x.id === a!.id)).toHaveLength(2);
    expect(r.deck.state().given[a!.id]).toBeUndefined();
    expect(typedFor(a!.id)).toBe('A film of 10 seconds');
    expect(r.deck.post(a!, first(a!))).not.toBeNull();
    await flush();
    expect(r.deck.state().given[a!.id]?.stands).toBe('taken');
  });
  test('while the agent has a card that waits there is no end, whatever became of the card here', async () => {
    const r = told();
    const cards = all(r);
    for (let i = 1; i < 5; i++) await rest(r, i);
    // An agent that takes no "later" for them, and has no others.
    const odd = createDeck({ now: r.clock.now, later: r.clock.later, newKey: () => `odd-${Math.random()}`, ask: async () => ({ ok: false, lost: true }), send: async () => ({ ok: false, lost: false, status: 409, code: 'answer_not_allowed' }) });
    const say = (revision: number): void => { odd.receive({ ...pageOf(r.engine.cards(r.feed, 5, 0)), revision, cards: cards.slice(0, 2), withdrawn: [] }); };
    say(1000);
    const line = createLine(odd);
    line.open();
    line.settles();
    for (let i = 0; i < 9; i++) {
      expect(line.state().stops[i], `card ${i}`).toBeDefined();
      line.sees(i);
      line.rests(i);
      await flush();
      say(1001 + i);
    }
  });
  test('the Feed was deleted and made again: a new line begins', () => {
    const r = told();
    const now = pageOf(r.engine.cards(r.feed, 5, 0));
    const [one] = now.cards;
    r.deck.receive({ ...now, feed: { ...now.feed, createdAt: now.feed.createdAt + 1000 }, revision: 1, cards: [{ ...one!, id: 'card_other' }], withdrawn: [] });
    expect(all(r).map((c) => c.id)).toEqual(['card_other']);
  });
});

describe('every answer brings a card that knows it', () => {
  const fourth = async (press: Parameters<Deck['post']>[1]): Promise<string[]> => {
    const r = told();
    for (let i = 1; i <= 3; i++) await rest(r, i);
    expect(cardAt(r, 3).title).toMatch(/^The README says Node 20/);
    r.deck.post(cardAt(r, 3), press);
    await rest(r, 4);
    await r.pass(1000);
    return r.titles().slice(4, 7);
  };
  test('one card, answered in two ways: two different cards stand third after it', async () => {
    const a = await fourth({ kind: 'choice', choice: 'a', value: 'Node 22' });
    const b = await fourth({ kind: 'choice', choice: 'b', value: 'Node 20' });
    expect(a[2]).toBe('So Node 22 it is. Should the tool say so by itself when it meets an older one?');
    expect(b[2]).toBe('If Node 20 is right: how long do you want to keep it?');
    // The one on the screen and the one whose edge is seen are the same.
    expect(a.slice(0, 2)).toEqual(b.slice(0, 2));
  });

  test('each of 80 answers in a row: one new card, the third of the Feed’s own, and it names the answer; also when eight cards wait', async () => {
    const r = told();
    const waits = (): number => r.engine.feed(r.feed).cards.filter((c) => c.state === 'waiting').length;
    /** What the Bot has finished, or asks back, comes in between, right behind the card on the screen. */
    const isBots = (c: Card): boolean => c.kind === 'outcome' || c.from === 'bot';
    const asked = (from: number): Card[] => r.line.state().stops.slice(from).map((x) => x.card).filter((c) => !isBots(c));
    let full = 0;
    let third = 0;
    let together = 0;
    let mine = 0;
    const answered: string[] = [];
    for (let i = 0; i < 80; i++) {
      const before = new Set(r.engine.feed(r.feed).cards.map((c) => c.id));
      const [one, two] = asked(i + 1);
      if (waits() === 8) full++;
      const card = cardAt(r, i);
      // Each answer of a card gets its turn, and a "no" now and then.
      const press = card.can.includes('choice') ? { kind: 'choice' as const, choice: card.choices[i % card.choices.length]!.id, value: card.choices[i % card.choices.length]!.text }
        : i % 3 === 0 && card.can.includes('not_for_me') ? { kind: 'not_for_me' as const, value: 'Not for me' } : { kind: 'good' as const, value: 'Good' };
      r.deck.post(card, press);
      await rest(r, i + 1);
      // The card is made in less than a second; for a moment after the Bot has answered only the first two are named.
      await r.pass(2200);
      // What somebody says to a card of the Bot leads to the next finished thing.
      if (isBots(card)) continue;
      answered.push(card.title);
      const now = asked(i + 1);
      const fresh = now.find((c) => !before.has(c.id));
      // Three with a promised place stand there still: then one card comes for this answer and the next.
      if (!fresh) {
        together++;
        continue;
      }
      // This answer, or the earlier one that its chapter of the story goes on from.
      expect(fresh.goesOnFrom, `a new one after card ${i}, “${card.title}”`).toMatchObject({ what: 'answer', question: expect.toBeOneOf(answered) });
      if (fresh.goesOnFrom!.question === card.title) mine++;
      expect(now.indexOf(fresh), `soon after card ${i}`).toBeLessThanOrEqual(4);
      expect(waits()).toBeLessThanOrEqual(8);
      // Where the Bot had nothing in between, the two that were there stay, and most of the time it is the third.
      if (r.line.state().stops.slice(i + 1, i + 4).some((x) => isBots(x.card))) continue;
      expect(now.slice(0, 2).map((c) => c.id), `the first two after card ${i}`).toEqual([one?.id, two?.id]);
      if (now.indexOf(fresh) === 2) third++;
    }
    expect(together).toBeLessThan(8);
    expect(mine).toBeGreaterThan(30);
    expect(full).toBeGreaterThan(10);
    expect(third).toBeGreaterThan(20);
  });

  test('quick answers together bring one card, which goes on from the last; that one taken back, it goes on from the other', async () => {
    const r = told();
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    await r.clock.pass(300);
    const second = cardAt(r, 1);
    const before = new Set(r.engine.feed(r.feed).cards.map((c) => c.id));
    const key = r.deck.post(second, first(second))!;
    await rest(r, 2);
    await r.pass(1200);
    const goesOn = (): unknown[] => r.line.state().stops.map((x) => x.card).filter((c) => !before.has(c.id) && c.goesOnFrom).map((c) => c.goesOnFrom);
    expect(goesOn()).toEqual([{ what: 'answer', place: second.place, question: second.title, value: second.choices[0]!.text }]);
    r.deck.takeBack(key);
    await r.pass(1200);
    expect(r.titles().some((t) => t.startsWith('The demo comes first'))).toBe(true);
    expect(goesOn()).toEqual([{ what: 'answer', place: cardAt(r, 0).place, question: PAGE, value: 'The demo' }]);
  });

  test('what is finished comes up, also for somebody who answers every card, and stands before what it leads to', async () => {
    const r = told();
    let finished = 0;
    for (let i = 0; i < 40; i++) {
      const card = cardAt(r, i);
      if (card.kind === 'outcome') finished++;
      r.deck.post(card, first(card));
      await rest(r, i + 1);
      await r.pass(3000);
    }
    expect(finished).toBeGreaterThanOrEqual(6);
    // However many things the Bot finishes at once.
    const written = r.line.state().stops.findIndex((x) => x.card.outcomes?.some((o) => o.title.startsWith('The reply is written')));
    expect(written).toBeGreaterThan(0);
    expect(r.titles().findIndex((t) => t.startsWith('While the 17 replies wait'))).toBeGreaterThan(written);
  });

  test.each([['answers every card', true], ['only goes on after ten answers', false]])('a question always stands between two finished things, for somebody who %s', async (_, isAnswering) => {
    const r = told();
    for (let i = 0; i < 70; i++) {
      const card = cardAt(r, i);
      if (isAnswering || i < 10) r.deck.post(card, first(card));
      await rest(r, i + 1);
      await r.pass(i % 4 === 0 ? 3000 : 700);
    }
    const kinds = r.line.state().stops.slice(0, 70).map((x) => x.card.kind);
    // Whoever only goes on finds all of it on one card, for what is finished meanwhile is added to the one that waits.
    expect(kinds.filter((k) => k === 'outcome').length).toBeGreaterThan(isAnswering ? 3 : 0);
    expect(kinds.filter((k, i) => k === 'outcome' && kinds[i + 1] === 'outcome')).toEqual([]);
  });

  test('one that comes much later stands behind the edge that is seen by then', async () => {
    const r = told();
    r.net.down = true;
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    await rest(r, 1);
    await rest(r, 2);
    const seen = r.titles().slice(0, 4);
    r.net.down = false;
    await r.pass(3000);
    expect(r.titles().slice(0, 4)).toEqual(seen);
    expect(r.titles()[4]).toBe('The demo comes first, and it takes 11 seconds. Is that right for the top?');
  });
});

describe('what the Bot is told', () => {
  test('waits, sent, working, answered; quick answers go in one message', async () => {
    const r = told();
    expect(r.work()).toMatchObject({ state: 'idle', bot: 'chief', sendsAt: null, waiting: [], sent: [] });
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    await rest(r, 1);
    expect(r.sent).toEqual([`choice ${PAGE}`]);
    expect(r.work()).toMatchObject({ state: 'waits', waiting: [{ what: 'decided', question: PAGE, value: 'The demo', before: '' }], sent: [] });
    expect(r.work().sendsAt).toBeGreaterThan(r.clock.now());
    r.deck.post(cardAt(r, 1), first(cardAt(r, 1)));
    await rest(r, 2);
    const seen: string[] = [];
    for (let i = 0; i < 110; i++) {
      await r.pass(200);
      const { state, sent } = r.work();
      const now = sent[0] ? sent[0].state : state;
      if (seen.at(-1) !== now) seen.push(now);
    }
    expect(seen).toEqual(['waits', 'sending', 'sent', 'working', 'answered']);
    const [news] = r.work().sent;
    expect(r.work().sent).toHaveLength(1);
    expect(news!.items.map((i) => i.value)).toEqual(['The demo', cardAt(r, 1).choices[0]!.text]);
    expect(news!.text).toMatch(/^The demo is at the top now\./);
    expect(news!.reply).toBeGreaterThan(0);
    expect(r.work().state).toBe('idle');
  });

  test('"Good" on an idea goes to the Bot, and the answer of the card says so', async () => {
    const r = told();
    const idea = cardAt(r, 2);
    expect(idea.kind).toBe('idea');
    const { card } = answeredOf(r.engine.answer(r.feed, idea.id, 'by-hand', { kind: 'good' }));
    expect(card?.answer).toMatchObject({ kind: 'good', said: 'Good. Your Bot hears of it.', led: [{ what: 'bot' }] });
    r.news();
    expect(r.work()).toMatchObject({ state: 'waits', waiting: [{ what: 'wanted', question: idea.title }] });
  });

  test('while the Bot does the work the Feed writes no drafts: what is finished comes from the Bot', async () => {
    const r = told();
    const kinds: string[] = [];
    for (let i = 0; i < 40; i++) {
      const card = cardAt(r, i);
      if (card.kind === 'outcome' || card.kind === 'result') kinds.push(card.from);
      r.deck.post(card, first(card));
      await rest(r, i + 1);
      await r.pass(3000);
      expect(r.deck.state().feed?.working).toEqual([]);
    }
    expect(new Set(kinds)).toEqual(new Set(['bot']));
  });

  test('"Good" to a finished thing stays with the Feed', async () => {
    const r = told();
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    await rest(r, 1);
    for (let i = 0; i < 60 && cardAt(r, 2)?.kind !== 'outcome'; i++) await r.pass(300);
    await rest(r, 2);
    r.deck.post(cardAt(r, 2), { kind: 'good', value: 'Good' });
    await flush();
    expect(r.work()).toMatchObject({ state: 'idle', waiting: [] });
    expect(r.deck.state().takeable).not.toBeNull();
    await r.pass(5200);
    expect(r.deck.state().takeable).toBeNull();
  });

  test('what costs money is not done: its result says why, and that it needs a yes in the chat', async () => {
    const r = told();
    const results: Card['outcomes'] = [];
    for (let i = 0; i < 120; i++) {
      const card = cardAt(r, i);
      results.push(...card.outcomes ?? []);
      r.deck.post(card, first(card));
      await rest(r, i + 1);
      await r.pass(800);
    }
    expect(results.filter((o) => o.state === 'not_done')).toMatchObject([{ title: 'my-cli.dev is not bought yet.', needs: 'your yes in the chat', files: [] }]);
    expect(results.filter((o) => /is out\.|is yours|were sent/.test(o.title))).toEqual([]);
  });

  test('"Not like this" goes to the Bot with its reason and the number of that result; "Good" and going past do not', async () => {
    const r = told();
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    await rest(r, 1);
    for (let i = 0; i < 60 && cardAt(r, 2)?.kind !== 'outcome'; i++) await r.pass(300);
    const done = cardAt(r, 2);
    expect(done).toMatchObject({ kind: 'outcome', from: 'bot', outcomes: [{ point: 1, state: 'done', title: 'The demo is at the top now.' }] });
    await rest(r, 2);
    r.deck.post(done, { kind: 'not_for_me', choice: '1', reason: 'bigger', value: 'bigger' });
    await flush();
    expect(r.work().waiting).toMatchObject([{ id: `outcome:${done.id}:1`, value: 'bigger' }]);
    for (let i = 0; i < 80 && !r.titles().includes('The page is done again, with your words.'); i++) await r.pass(300);
    expect(r.titles()).toContain('The page is done again, with your words.');
    // Whoever goes past a finished card has seen it: it does not come back.
    const again = r.titles().indexOf('The page is done again, with your words.');
    for (let i = 3; i < again + 20; i++) await rest(r, i);
    expect(r.titles().filter((t) => t === 'The page is done again, with your words.')).toHaveLength(1);
  });

  test('"Not like this" without a reason: the Bot asks back, and the answer to that is the reason', async () => {
    const r = told();
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    await rest(r, 1);
    for (let i = 0; i < 60 && cardAt(r, 2)?.kind !== 'outcome'; i++) await r.pass(300);
    await rest(r, 2);
    r.deck.post(cardAt(r, 2), { kind: 'not_for_me', choice: '1', value: 'Not like this' });
    const asks = (): Card | undefined => r.line.state().stops.map((x) => x.card).find((c) => c.answersPoint);
    for (let i = 0; i < 60 && !asks(); i++) await r.pass(300);
    expect(asks()).toMatchObject({ kind: 'question', from: 'bot', title: 'What should be different about “The demo is at the top now”?', answersPoint: 2 });
  });
});

describe('Undo', () => {
  test('while it waits: the card is open again, and the Bot never hears of it', async () => {
    const r = told();
    const key = r.deck.post(cardAt(r, 0), first(cardAt(r, 0)))!;
    await rest(r, 1);
    await r.pass(1000);
    const knew = 'The demo comes first, and it takes 11 seconds. Is that right for the top?';
    expect(r.titles()).toContain(knew);
    expect(r.deck.takeBack(key)).toBe(true);
    expect(r.deck.state().given[cardAt(r, 0).id]).toBeUndefined();
    await rest(r, 0);
    await r.pass(20_000);
    expect(r.sent).toEqual([`choice ${PAGE}`, `undo ${PAGE}`]);
    expect(r.work().sent).toEqual([]);
    // The card that knew it is gone with it.
    expect(r.titles()).not.toContain(knew);
    expect(r.deck.post(cardAt(r, 0), { kind: 'choice', choice: 'b', value: 'The price' })).not.toBeNull();
    await r.pass(20_000);
    expect(r.work().sent[0]!.items[0]!.value).toBe('The price');
  });

  test('a card gone past after it does not spoil it: the agent takes back only the last press, so it hears of that card later', async () => {
    const r = told();
    const later = cardAt(r, 1);
    const key = r.deck.post(cardAt(r, 0), first(cardAt(r, 0)))!;
    await rest(r, 1);
    await rest(r, 2);
    expect(r.sent).toEqual([`choice ${PAGE}`]);
    expect(r.deck.takeBack(key)).toBe(true);
    await r.pass(1000);
    expect(r.sent).toEqual([`choice ${PAGE}`, `undo ${PAGE}`, `skip ${later.title}`]);
    expect(r.deck.state().given[cardAt(r, 0).id]).toBeUndefined();
  });

  test('the next answer ends it for the one before: cards gone past in between are told first, and none of them comes again', async () => {
    const r = told();
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    for (let i = 1; i <= 3; i++) await rest(r, i);
    const past = r.titles().slice(1, 3);
    expect(r.sent).toHaveLength(1);
    const key = r.deck.post(cardAt(r, 3), first(cardAt(r, 3)))!;
    await flush();
    await flush();
    expect(r.sent.slice(1)).toEqual([`skip ${past[0]}`, `skip ${past[1]}`, expect.stringContaining(cardAt(r, 3).title)]);
    expect(r.titles().slice(4)).not.toEqual(expect.arrayContaining([past[0]]));
    expect(r.titles().slice(4)).not.toEqual(expect.arrayContaining([past[1]]));
    expect(r.deck.takeBack(key)).toBe(true);
  });

  test.each(['repair', 'already', 'never', 'quiet'] as const)('"%s" on a notice has none and ends the one before: what stood aside for that goes out first', async (kind) => {
    const r = told();
    const before = r.deck.post(cardAt(r, 0), first(cardAt(r, 0)))!;
    await rest(r, 1);
    await rest(r, 2);
    const past = r.titles()[1];
    // The card gone past stands aside for the Undo.
    expect(r.sent).toHaveLength(1);
    expect(r.deck.state().takeable?.key).toBe(before);
    const notice: Card = { ...cardAt(r, 2), id: 'notice-1', kind: 'notice', place: '', can: ['repair', 'already', 'never', 'quiet', 'skip'] };
    const key = r.deck.post(notice, { kind })!;
    expect(r.deck.state().given[notice.id]?.key).toBe(key);
    expect(r.deck.state().takeable).toBeNull();
    expect(r.deck.takeBack(key)).toBe(false);
    expect(r.deck.takeBack(before)).toBe(false);
    await flush();
    await flush();
    expect(r.sent[1]).toBe(`skip ${past}`);
  });

  test('it ends when the agent sends, and then the card gone past is told', async () => {
    const r = told();
    const key = r.deck.post(cardAt(r, 0), first(cardAt(r, 0)))!;
    await rest(r, 1);
    await rest(r, 2);
    await r.pass(3000);
    expect(r.deck.state().takeable).not.toBeNull();
    await r.pass(2000);
    expect(r.deck.state().takeable).toBeNull();
    expect(r.deck.takeBack(key)).toBe(false);
    expect(r.sent.at(-1)).toMatch(/^skip /);
  });

  test('too late after all: the answer stands there again, and its card says so', async () => {
    const r = told();
    const card = cardAt(r, 0);
    const key = r.deck.post(card, first(card))!;
    await rest(r, 1);
    // Another device has pressed since.
    r.engine.answer(r.feed, cardAt(r, 3).id, 'elsewhere', { kind: 'skip' });
    r.deck.takeBack(key);
    await flush();
    expect(r.deck.state().given[card.id]).toMatchObject({ stands: 'late', press: { value: 'The demo' } });
  });

  test('without a connection it is only taken off the pile', async () => {
    const r = told();
    r.deck.setOnline(false);
    const key = r.deck.post(cardAt(r, 0), first(cardAt(r, 0)))!;
    expect(r.deck.takeBack(key)).toBe(true);
    r.deck.setOnline(true);
    await r.pass(1000);
    expect(r.sent).toEqual([]);
  });

  test('few cards left: the next ones matter more, and it ends early', async () => {
    const r = told();
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    for (let i = 1; i <= 7; i++) await rest(r, i);
    expect(r.sent.filter((x) => x.startsWith('skip')).length).toBeGreaterThan(3);
    expect(r.line.state().stops.length).toBeGreaterThan(9);
    expect(r.deck.state().takeable).toBeNull();
  });

  /** Only the card on the screen and so many behind it wait at the agent, and it makes no new ones. */
  const few = (behind: number): { r: Told; a: Card; stands: () => number[]; names: (back?: readonly string[]) => void } => {
    const r = told();
    const cards = r.line.state().stops.map((x) => x.card);
    const kept = cards.slice(0, behind + 1);
    const a = kept[0]!;
    let revision = 1000;
    /** The next page of the agent: what waits there, `back` as often as it was left for later. */
    const names = (back: readonly string[] = []): void => {
      const { given } = r.deck.state();
      const waits = kept.filter((c) => given[c.id] === undefined || back.includes(c.id));
      r.deck.receive({ ...pageOf(r.engine.cards(r.feed, 5, 0)), revision: ++revision, cards: waits, withdrawn: cards.filter((c) => !kept.includes(c)).map((c) => c.id) });
    };
    names();
    expect(r.titles()).toHaveLength(behind + 1);
    return { r, a, names, stands: () => r.line.state().stops.flatMap((x, i) => (x.card.id === a.id ? [i] : [])) };
  };

  test.each([0, 1, 3])('%i cards behind it: the card is open in its old place and in no other, however soon it was pressed', async (behind) => {
    for (const isSoon of [true, false]) {
      const { r, a, names, stands } = few(behind);
      r.deck.setOnline(false);
      const key = r.deck.post(a, first(a))!;
      await rest(r, 1);
      if (!isSoon) names();
      expect(r.deck.takeBack(key)).toBe(true);
      expect(stands()).toEqual([0]);
      names();
      await rest(r, 0);
      names();
      expect(stands()).toEqual([0]);
      expect(r.deck.state().given[a.id]).toBeUndefined();
      expect(r.deck.post(a, first(a))).not.toBeNull();
    }
  });

  test.each([0, 1, 3])('%i cards behind it: gone on from without an answer it is left for later, once, and comes again', async (behind) => {
    const { r, a, names, stands } = few(behind);
    r.deck.setOnline(false);
    const key = r.deck.post(a, first(a))!;
    await rest(r, 1);
    r.deck.takeBack(key);
    names();
    // On the way back over the edge of the next card, nothing is left for later.
    r.line.sees(0);
    r.line.passes(1);
    expect(r.deck.state().given[a.id]).toBeUndefined();
    await rest(r, 0);
    await rest(r, 1);
    expect(r.deck.state().given[a.id]?.press.kind).toBe('skip');
    expect(r.deck.state().outbox.filter((o) => o.card.id === a.id)).toHaveLength(1);
    expect(stands()).toEqual([0]);
    // The agent hears that it was left for later, and brings it once more.
    r.deck.setOnline(true);
    await flush();
    expect(r.sent).toEqual([`skip ${a.title}`]);
    names([a.id]);
    names([a.id]);
    expect(stands()).toHaveLength(2);
    expect(r.deck.state().given[a.id]).toBeUndefined();
  });

  test('of an answer to an ignored card: it is ignored again', async () => {
    const r = told();
    const card = cardAt(r, 0);
    r.deck.post(card, { kind: 'ignore', value: 'Ignore' });
    await r.pass(400);
    const key = r.deck.post(card, first(card))!;
    expect(r.deck.state().given[card.id]?.press.kind).toBe('choice');
    expect(r.deck.takeBack(key)).toBe(true);
    expect(r.deck.state().given[card.id]?.press.kind).toBe('ignore');
  });
});

describe('an answer that does not come through', () => {
  const answer = (r: Rig): string => r.deck.post(r.current(), first(r.current()))!;

  test('refused for now and then taken back: it never goes out again', async () => {
    const r = rig();
    r.line.state = 'refused';
    const key = answer(r);
    await flush();
    expect(r.sent).toHaveLength(1);
    expect(r.deck.takeBack(key)).toBe(true);
    r.line.state = 'ok';
    await r.clock.pass(120_000);
    expect(r.sent).toHaveLength(1);
    expect(r.deck.state().outbox).toEqual([]);
  });

  test('one of another tab that was taken back there is not sent from here', async () => {
    const r = rig();
    r.line.state = 'down';
    answer(r);
    await flush();
    const tries = r.sent.length;
    r.line.state = 'ok';
    const other = r.again(r.saved.last, { mayGo: () => false });
    await r.clock.pass(1000);
    expect(other.state().outbox).toEqual([]);
    expect(r.sent.slice(tries).filter((x) => x.type === 'answer' && x.key !== 'key-1')).toEqual([]);
  });

  test('the Undo of it was lost, and somebody answered elsewhere since: the card says that the answer stands', async () => {
    const r = rig();
    const card = r.current();
    const key = answer(r);
    await flush();
    r.line.state = 'answer_lost';
    expect(r.deck.takeBack(key)).toBe(true);
    await flush();
    r.engine.answer(r.feed, card.id, 'elsewhere', { kind: 'choice', choice: card.choices[0]!.id });
    r.line.state = 'ok';
    await r.clock.pass(120_000);
    r.news();
    expect(r.deck.state().given[card.id]?.stands).toBe('late');
    expect(r.deck.post(card, first(card))).toBeNull();
  });

  test('while sending is being switched off nothing leaves; refused after all, it goes out', async () => {
    const r = rig();
    r.deck.hold(true);
    answer(r);
    await r.clock.pass(60_000);
    expect(r.sent).toEqual([]);
    r.deck.hold(false);
    await flush();
    expect(r.sent).toHaveLength(1);
  });

  test('refused for good: there is no Undo of it', async () => {
    const r = told();
    const card = cardAt(r, 0);
    r.engine.feed(r.feed).cards.find((x) => x.id === card.id)!.state = 'withdrawn';
    r.deck.post(card, first(card));
    await flush();
    expect(r.deck.state().given[card.id]?.stands).toBe('refused');
    expect(r.deck.state().takeable).toBeNull();
  });

  test('after a reload the ones that still wait are there', async () => {
    const r = rig();
    const card = r.current();
    r.line.state = 'down';
    const key = answer(r);
    await flush();
    const later = r.again(structuredClone(r.saved.last));
    expect(later.state().given[card.id]).toMatchObject({ key, press: { kind: 'choice' } });
  });
});

describe('answers', () => {
  test('a second press on the same card is no second answer', async () => {
    const r = told();
    const card = cardAt(r, 0);
    r.deck.post(card, first(card));
    expect(r.deck.post(card, { kind: 'choice', choice: 'c', value: '' })).toBeNull();
    await r.pass(1000);
    expect(r.sent).toHaveLength(1);
  });
  test('without a connection they wait, and go out in the order pressed when it is back', async () => {
    const r = told();
    const titles = r.titles().slice(0, 3);
    r.net.down = true;
    for (let i = 0; i < 3; i++) {
      r.deck.post(cardAt(r, i), first(cardAt(r, i)));
      await rest(r, i + 1);
    }
    await r.pass(3000);
    expect(r.deck.state().connected).toBe(false);
    r.net.down = false;
    await r.pass(40_000);
    expect(r.sent.map((x) => x.replace(/^\w+ /, ''))).toEqual(titles);
  });
});

describe('later', () => {
  test('a card gone past is told as skipped at once, and can still be answered', async () => {
    const r = told();
    const later = cardAt(r, 0);
    await rest(r, 1);
    expect(r.sent).toEqual([`skip ${later.title}`]);
    expect(cardAt(r, 0).id).toBe(later.id);
    r.deck.post(later, first(later));
    await flush();
    expect(r.sent.at(-1)).toBe(`choice ${later.title}`);
    expect(r.deck.state().given[later.id]?.stands).toBe('taken');
  });

  test('led past it by "Show it", the open question is not put off; rested on again and gone past, it is', async () => {
    const r = told();
    const open = cardAt(r, 0);
    r.line.leads(2);
    r.line.passes(1);
    await rest(r, 2);
    expect(r.sent).toEqual([]);
    expect(r.deck.state().given[open.id]).toBeUndefined();
    // It stands there once more, close behind, and is gone past like any other then.
    const again = r.line.state().stops.findLastIndex((x) => x.card.id === open.id);
    expect(again).toBeGreaterThan(2);
    expect(again).toBeLessThanOrEqual(4);
    for (let i = 3; i <= again; i++) await rest(r, i);
    expect(r.sent).not.toContain(`skip ${open.title}`);
    await rest(r, again + 1);
    expect(r.sent.filter((x) => x === `skip ${open.title}`)).toHaveLength(1);
  });

  test('led to the very last card: the open question stands behind it at once, and not the end', async () => {
    const r = told();
    const open = cardAt(r, 0);
    const last = r.line.state().stops.length - 1;
    expect(last).toBeGreaterThan(0);
    r.line.leads(last);
    await rest(r, last);
    expect(r.sent).toEqual([]);
    expect(cardAt(r, last + 1).id).toBe(open.id);
  });

  test('and it comes once more, also when others keep coming', async () => {
    const r = told();
    const open = cardAt(r, 0);
    r.line.leads(1);
    for (let i = 1; i < 6; i++) {
      expect(r.line.state().stops[i], `card ${i}`).toBeDefined();
      await rest(r, i);
    }
    expect(r.line.state().stops.slice(1).some((x) => x.card.id === open.id)).toBe(true);
  });

  test('going back to the first card puts off nothing nobody has seen', async () => {
    const r = told();
    await rest(r, 1);
    const before = r.titles();
    r.line.passes(-1);
    r.line.passes(0);
    await flush();
    expect(r.sent).toEqual([`skip ${before[0]}`]);
    expect(r.titles().slice(0, 5)).toEqual(before.slice(0, 5));
  });

  test('whoever only goes past sees the whole story, then what was left for later in its order, and never an end; an answer brings new ones', async () => {
    const r = told();
    for (let i = 0; i < 130; i++) {
      expect(r.line.state().stops[i], `card ${i}`).toBeDefined();
      await rest(r, i);
    }
    const ids = r.line.state().stops.slice(0, 130).map((x) => x.card.id);
    const all = new Set(ids).size;
    expect(all).toBeGreaterThanOrEqual(43);
    expect(new Set(ids.slice(0, all + 3)).size).toBe(all);
    // From there on the same ones in the same order, again and again.
    expect(ids.slice(130 - all)).toEqual(ids.slice(130 - 2 * all, 130 - all));
    // One that came back takes an answer, and it is the only one that is sent.
    const card = cardAt(r, 129);
    r.deck.post(card, first(card));
    expect(r.deck.state().given[card.id]?.press.kind).not.toBe('skip');
    for (let i = 130; i < 150; i++) {
      await rest(r, i);
      await r.pass(1000);
    }
    expect(new Set(r.line.state().stops.slice(130, 150).map((x) => x.card.id).filter((id) => !ids.includes(id))).size).toBeGreaterThanOrEqual(8);
  });

  test('with an answer since, it comes back after some others, and once', async () => {
    const r = told();
    const later = cardAt(r, 0);
    await rest(r, 1);
    for (let i = 1; i < 30; i++) {
      r.deck.post(cardAt(r, i), first(cardAt(r, i)));
      await rest(r, i + 1);
      await r.pass(2200);
      if (cardAt(r, i + 1).title !== later.title) continue;
      expect(i).toBeGreaterThanOrEqual(6);
      return;
    }
    expect.unreachable('it did not come back');
  });
});

describe('Ignore', () => {
  const IGNORE = { kind: 'ignore', value: 'Ignore' } as const;
  /** Goes past all of them, up to this place. */
  const past = async (r: Told, from: number, to: number): Promise<Card[]> => {
    for (let i = from; i < to; i++) await rest(r, i);
    return r.line.state().stops.slice(from, to).map((x) => x.card);
  };

  test('it never comes back, however long somebody goes on; one that was only gone past does', async () => {
    const r = told();
    const [ignored, later] = [cardAt(r, 0), cardAt(r, 1)];
    expect(r.deck.post(ignored, IGNORE)).not.toBeNull();
    const seen = await past(r, 1, 130);
    expect(seen.filter((c) => c.id === ignored.id || c.title === ignored.title)).toEqual([]);
    expect(seen.filter((c) => c.id === later.id).length).toBeGreaterThan(1);
  });
  test('the Bot hears nothing, nothing is decided, and no card goes on from it', async () => {
    const r = told();
    const ids = r.engine.feed(r.feed).cards.map((c) => c.id);
    r.deck.post(cardAt(r, 0), IGNORE);
    await rest(r, 1);
    await r.pass(12_000);
    expect(r.sent).toEqual([`ignore ${PAGE}`]);
    expect(r.work()).toMatchObject({ state: 'idle', waiting: [], sent: [], onTheWay: 0 });
    expect(r.engine.feed(r.feed).cards.filter((c) => !ids.includes(c.id))).toEqual([]);
    expect(r.engine.feed(r.feed).places.filter((p) => p.state === 'decided')).toEqual([]);
  });
  test('taken back, it is open again; afterwards it is as if it had only been gone past', async () => {
    const r = told();
    const card = cardAt(r, 0);
    const key = r.deck.post(card, IGNORE)!;
    await rest(r, 1);
    expect(r.deck.takeBack(key)).toBe(true);
    await rest(r, 0);
    await r.pass(400);
    expect(r.deck.state().given[card.id]).toBeUndefined();
    expect(r.engine.feed(r.feed).cards.filter((c) => c.state === 'waiting')[0]!.id).toBe(card.id);
    const seen = await past(r, 1, 40);
    expect(seen.filter((c) => c.id === card.id)).toHaveLength(1);
  });
  test('it still takes an answer, whenever somebody goes back to it, and that goes to the Bot', async () => {
    const r = told();
    const card = cardAt(r, 0);
    r.deck.post(card, IGNORE);
    await rest(r, 1);
    await r.pass(8000);
    expect(r.deck.post(card, IGNORE)).toBeNull();
    expect(r.deck.post(card, { kind: 'skip' })).toBeNull();
    expect(r.deck.post(card, first(card))).not.toBeNull();
    await flush();
    expect(r.deck.state().given[card.id]).toMatchObject({ press: { kind: 'choice' }, stands: 'taken' });
    expect(r.work()).toMatchObject({ state: 'waits', waiting: [{ value: 'The demo' }] });
  });
  test('one that was left for later can be ignored when it is back, and then it is gone for good', async () => {
    const r = told();
    await past(r, 0, 17);
    const back = r.line.state().stops.findLastIndex((x) => x.card.title === PAGE);
    expect(back).toBeGreaterThanOrEqual(17);
    const card = cardAt(r, back);
    for (let i = 17; i <= back; i++) await rest(r, i);
    expect(r.deck.post(card, IGNORE)).not.toBeNull();
    const seen = await past(r, back + 1, back + 120);
    expect(seen.filter((c) => c.id === card.id)).toEqual([]);
  });
  test('an agent that names it once more: the page does not show it again', async () => {
    const r = told();
    const card = cardAt(r, 0);
    r.deck.post(card, IGNORE);
    await rest(r, 1);
    const now = pageOf(r.engine.cards(r.feed, 5, 0));
    r.deck.receive({ ...now, revision: now.revision + 1, cards: [card, ...now.cards], withdrawn: [] });
    expect(r.line.state().stops.filter((x) => x.card.id === card.id)).toHaveLength(1);
    expect(r.line.state().stops[0]!.card.id).toBe(card.id);
  });
  test('two ideas ignored: the other ideas come last', async () => {
    const ideas = async (isIgnoring: boolean): Promise<number> => {
      const r = told();
      let n = 0;
      for (let i = 0; i < 30; i++) {
        const card = cardAt(r, i);
        if (card.kind === 'idea') {
          n++;
          if (isIgnoring) r.deck.post(card, IGNORE);
        }
        await rest(r, i + 1);
      }
      return n;
    };
    expect(await ideas(false)).toBeGreaterThanOrEqual(5);
    expect(await ideas(true)).toBe(2);
  });
});

describe('coming back', () => {
  /** Answers the first card, looks at the second and leaves; the Bot finishes meanwhile. */
  const away = async (): Promise<Told> => {
    const r = told();
    r.deck.post(cardAt(r, 0), first(cardAt(r, 0)));
    await rest(r, 1);
    r.deck.flush();
    // Nobody asks for news now; the Bot goes on.
    for (let i = 0; i < 110; i++) { await r.clock.pass(200); r.engine.feed(r.feed); }
    r.line.open();
    r.line.sees(1);
    return r;
  };
  test('what was finished since stands among the first cards, also when the news of it comes a moment after the page', async () => {
    const r = await away();
    r.news();
    expect(r.titles().slice(1, 5)).toContain('The demo is at the top now.');
    expect(cardAt(r, 0).title).toBe(PAGE);
  });
  test('once somebody has begun, the card on the screen stays', async () => {
    const begun = await away();
    const card = cardAt(begun, 1);
    begun.deck.post(card, first(card));
    begun.news();
    expect(cardAt(begun, 1).id).toBe(card.id);
  });
});

describe('the told sample', () => {
  test('200 cards in a row, all answered: there is always a next one, every answer arrives once, and no question comes twice', async () => {
    const r = told();
    const pressed: string[] = [];
    for (let i = 0; i < 200; i++) {
      const card = cardAt(r, i);
      expect(card, `card ${i}`).toBeDefined();
      // Put away by the agent in the moment it came on the screen: it says so there, and takes no answer.
      if (r.deck.post(card, first(card)) !== null) pressed.push(card.title);
      await rest(r, i + 1);
      await r.pass(800);
    }
    expect(r.sent.map((x) => x.replace(/^\w+ /, ''))).toEqual(pressed);
    expect(pressed.length).toBeGreaterThanOrEqual(197);
    expect(new Set(pressed).size).toBe(pressed.length);
  });

  test('swiping for minutes without an answer: 46 cards that differ, three finished things among them, ideas, and two that were left for later', async () => {
    const r = told(true);
    for (let i = 0; i < 48; i++) {
      await rest(r, i);
      await r.pass(1400);
    }
    const stops = r.line.state().stops.slice(0, 48);
    const cards = stops.map((x) => x.card);
    expect(new Set(cards.map((c) => c.title)).size).toBe(46);
    expect(stops.flatMap((x, i) => (x.key.endsWith('/0') ? [] : [i]))).toHaveLength(2);
    expect(cards.flatMap((c) => c.outcomes?.map((o) => [o.state, o.files[0]?.kind, o.value]) ?? [])).toEqual([['done', 'picture', 'A small picture'], ['done', 'text', 'Every night'], ['done', 'page', 'All versions, in one place']]);
    expect(cards.filter((c) => c.kind === 'idea').length).toBeGreaterThanOrEqual(9);
    // Nothing was pressed: nothing is with the Bot, and no card says that it goes on from an answer.
    expect(r.sent.filter((x) => !x.startsWith('skip'))).toEqual([]);
    expect(cards.filter((c) => c.goesOnFrom)).toEqual([]);
  });

  test('later cards refer to what was answered before, each in its own way', async () => {
    /** The cards somebody sees who takes this answer to all of them, by the first words of the title. */
    const story = async (which: number): Promise<Card[]> => {
      const r = told(true);
      for (let i = 0; i < 90; i++) {
        const card = cardAt(r, i);
        r.deck.post(card, card.can.includes('choice') ? { kind: 'choice', choice: card.choices[which % card.choices.length]!.id, value: card.choices[which % card.choices.length]!.text } : { kind: 'good', value: 'Good' });
        await rest(r, i + 1);
        await r.pass(3000);
      }
      return r.line.state().stops.slice(0, 90).map((x) => x.card);
    };
    const [loud, calm] = [await story(0), await story(1)];
    const find = (all: readonly Card[], begins: string): Card => all.find((c) => c.title.startsWith(begins))!;
    expect(find(loud, 'People will now want').goesOnFrom).toMatchObject({ question: PAGE, value: 'The demo' });
    expect(find(calm, 'People will now want').goesOnFrom).toMatchObject({ question: PAGE, value: 'The price' });
    // The line that was chosen for the page is offered for the README, and the errors keep the tone they got.
    expect(find(loud, 'Your README begins').choices[0]).toMatchObject({ text: 'One command. Your app is online.', sub: 'the line you chose for the page' });
    expect(find(calm, 'Your README begins').choices[0]).toMatchObject({ text: 'From your laptop to the web.' });
    expect(find(loud, 'Without a network').title).toMatch(/Short, like your other errors\?$/);
    expect(find(calm, 'Without a network').title).toMatch(/Friendly, like your other errors\?$/);
    expect(find(loud, 'Once 1.5.0 is out').goesOnFrom).toMatchObject({ value: 'Yes, all three' });
    expect(find(calm, 'Once 1.4.3 is out').goesOnFrom).toMatchObject({ value: 'Only the crash' });
    for (const all of [loud, calm]) {
      expect(new Set(all.map((c) => c.title)).size).toBe(90);
      expect(new Set(all.flatMap((c) => c.outcomes?.map((o) => o.files[0]?.kind) ?? []))).toEqual(expect.objectContaining(new Set(['picture', 'page', 'text'])));
      // The story is still going on: none of the cards that only fill the time after it.
      expect(all.filter((c) => /^(What should the docs of|Two help texts for|How much should)/.test(c.title))).toEqual([]);
    }
  });

  test('taken back, an answer is not referred to: its chapter is told again without it', async () => {
    const r = told();
    const waits = (): string[] => r.engine.feed(r.feed).cards.filter((c) => c.state === 'waiting' && c.goes_on_from).map((c) => c.title);
    const key = r.deck.post(cardAt(r, 0), first(cardAt(r, 0)))!;
    await r.pass(200);
    expect(waits()).toEqual(['People will now want to know how to install it. One command, or three options?']);
    r.deck.takeBack(key);
    await r.pass(400);
    expect(waits()).toEqual([]);
    for (let i = 0; i < 12; i++) await rest(r, i);
    const install = r.line.state().stops.filter((x) => x.card.title.startsWith('People will now want'));
    expect(install.map((x) => x.card.goesOnFrom)).toEqual([undefined]);
  });
});
