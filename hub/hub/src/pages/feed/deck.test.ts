// The deck against the sample engine: what is on the screen, and what is sent.
import { describe, expect, it } from 'vitest';
import { MARK_MS, savedOf, type DeckState } from './deck';
import { forgetTyped, typedFor } from './own';
import { pageOf, placesOf } from './parse';
import { flush, pressFirst, rig, type Rig } from './testRig';

const decided = (r: Rig): number => pageOf(r.engine.cards(r.feed, 8, 0)).feed.counts.decided;
const onScreen = (s: DeckState): string => (s.shown === null ? 'nothing' : s.shown.type === 'card' ? s.shown.card.title : s.shown.own.kind);
const answers = (r: Rig): string[] => r.sent.filter((s) => s.type === 'answer').map((s) => s.key);

describe('going on', () => {
  it('50 skips leave "decided" at 0, and each one brings another card', async () => {
    const r = rig();
    for (let i = 0; i < 50; i++) {
      const before = r.deck.state().shown;
      r.deck.next();
      expect(r.deck.state().shown).not.toBe(before);
      await r.clock.pass(300);
      r.news();
    }
    expect(decided(r)).toBe(0);
    expect(r.sent.every((s) => s.kind === 'skip')).toBe(true);
  });

  it('60 cards at one per second never show an empty one', async () => {
    const r = rig();
    const shown: string[] = [];
    let before = '';
    for (let i = 0; i < 60; i++) {
      const s = r.deck.state();
      const now = onScreen(s);
      expect(now).not.toBe('nothing');
      // Never the same card of the page itself twice in a row.
      if (s.shown?.type === 'own') expect(`${now} ${JSON.stringify(s.shown.own)}`).not.toBe(before);
      before = s.shown?.type === 'own' ? `${now} ${JSON.stringify(s.shown.own)}` : '';
      shown.push(now);
      if (s.shown?.type === 'card') pressFirst(r);
      else r.deck.next();
      await r.clock.pass(1000);
      r.news();
    }
    expect(shown).toHaveLength(60);
    expect(shown).toContain('exists');
  });

  it('the next card is there in the same moment, with no connection too', () => {
    const r = rig();
    r.line.state = 'down';
    const first = r.current().id;
    pressFirst(r);
    expect(r.current().id).not.toBe(first);
  });

  it('a refusal never ends it: without any stock the page makes cards itself', async () => {
    const r = rig();
    r.line.state = 'down';
    const kinds: string[] = [];
    for (let i = 0; i < 14; i++) {
      const s = r.deck.state().shown;
      kinds.push(s?.type === 'own' ? s.own.kind : 'card');
      r.deck.next();
    }
    expect(kinds).not.toContain(undefined);
    expect(new Set(kinds.slice(-6))).toEqual(new Set(['whole', 'writing', 'open']));
  });

  it('a double press sends once', async () => {
    const r = rig();
    const c = r.current();
    expect(r.deck.press(c.id, { kind: 'choice', choice: 'a' })).toBe(true);
    expect(r.deck.press(c.id, { kind: 'choice', choice: 'a' })).toBe(false);
    await r.clock.pass(100);
    expect(r.sent).toHaveLength(1);
  });
});

describe('the outbox', () => {
  it('sends a lost answer again with the same key, and the engine counts it once', async () => {
    const r = rig();
    r.line.state = 'answer_lost';
    pressFirst(r);
    await r.clock.pass(100);
    expect(r.deck.state().connected).toBe(false);
    r.line.state = 'ok';
    await r.clock.pass(1000);
    expect(answers(r)).toEqual(['key-1', 'key-1']);
    expect(decided(r)).toBe(1);
    expect(r.deck.state().outbox).toHaveLength(0);
    expect(r.deck.state().connected).toBe(true);
  });

  it('waits 1, 2, 5, 15 and then 30 seconds', async () => {
    const r = rig();
    r.line.state = 'down';
    const times: number[] = [];
    pressFirst(r);
    let n = 0;
    for (let s = 0; s <= 90; s++) {
      if (r.sent.length > n) times.push(s);
      n = r.sent.length;
      await r.clock.pass(1000);
    }
    expect(times.map((t, i) => t - (times[i - 1] ?? 0)).slice(1)).toEqual([1, 2, 5, 15, 30, 30]);
  });

  it('sends the answers one after the other, in the order pressed', async () => {
    const r = rig();
    r.deck.setOnline(false);
    for (let i = 0; i < 3; i++) pressFirst(r);
    expect(r.sent).toHaveLength(0);
    r.deck.setOnline(true);
    await r.clock.pass(100);
    expect(answers(r)).toEqual(['key-1', 'key-2', 'key-3']);
  });

  it('offline, ten presses, back online: all ten arrive at once, in order', async () => {
    const r = rig();
    // Nine cards are the most a device holds (one on the screen, eight behind it): the tenth comes just before the line goes.
    const f = r.engine.feeds[0]!;
    for (const s of f.script.filter((x) => x.kind === 'question').slice(0, 10)) r.engine.put(f, s);
    r.engine.bump(f);
    const all = pageOf(r.engine.cards(r.feed, 20, 0));
    r.deck.receive(all);
    r.deck.setOnline(false);
    pressFirst(r);
    r.deck.receive(all);
    for (let i = 0; i < 9; i++) pressFirst(r);
    expect(r.deck.state().outbox).toHaveLength(10);
    expect(r.deck.state().connected).toBe(false);
    r.deck.setOnline(true);
    await r.clock.pass(10);
    expect(answers(r)).toEqual(Array.from({ length: 10 }, (_, i) => `key-${i + 1}`));
    expect(r.deck.state().outbox).toHaveLength(0);
  });

  it('a reload with open answers sends them with the keys they had', async () => {
    const r = rig();
    r.line.state = 'answer_lost';
    pressFirst(r);
    pressFirst(r);
    await r.clock.pass(100);
    const saved = savedOf(JSON.parse(JSON.stringify(r.saved.last)));
    r.deck.stop();
    r.line.state = 'ok';
    const after = r.again(saved);
    expect(onScreen(after.state())).toBe(onScreen(r.deck.state()));
    await r.clock.pass(100);
    expect(answers(r)).toEqual(['key-1', 'key-1', 'key-2']);
    expect(decided(r)).toBe(2);
    expect(after.state().outbox).toHaveLength(0);
  });

  it('starts empty from anything that was not saved whole', () => {
    expect(savedOf(null)).toBeNull();
    expect(savedOf({ v: 1, revision: 1, shown: null, stock: [{}], outbox: [] })).toBeNull();
    expect(savedOf({ v: 1, revision: 1, shown: null, stock: [], outbox: [{ type: 'answer', key: '', tries: 0 }] })).toBeNull();
    expect(savedOf({ v: 2, revision: 1, shown: null, stock: [], outbox: [] })).toBeNull();
  });

  it('drops an answer to a card a second device answered, with one quiet line', async () => {
    const r = rig();
    const c = r.current();
    r.engine.answer(r.feed, c.id, 'other-device', { kind: 'choice', choice: 'b' });
    pressFirst(r);
    await r.clock.pass(100);
    expect(r.deck.state().note).toEqual({ type: 'dropped', title: c.title, why: 'closed' });
    expect(r.deck.state().outbox).toHaveLength(0);
    expect(r.deck.state().line).toBeNull();
  });

  it('an answer to a question another device skipped counts', async () => {
    const r = rig();
    const c = r.current();
    r.engine.answer(r.feed, c.id, 'other-device', { kind: 'skip' });
    r.deck.press(c.id, { kind: 'own', text: 'Only beeswax' });
    await r.clock.pass(100);
    expect(r.deck.state().note).toBeNull();
    expect(r.engine.feeds[0]!.cards.find((x) => x.id === c.id)).toMatchObject({ state: 'answered', answer: { kind: 'own', text: 'Only beeswax' } });
  });

  it('and where it no longer fits it is not lost: its words and its place are kept for the Map', async () => {
    const r = rig();
    const c = r.current();
    r.engine.answer(r.feed, c.id, 'other-device', { kind: 'skip' });
    // What the question rests on does not hold any more, which this sample does not know of a question.
    r.engine['takesLater'] = () => false;
    r.deck.press(c.id, { kind: 'own', text: 'Only beeswax' });
    await r.clock.pass(100);
    expect(c.place).not.toBe('');
    expect(r.deck.state().note).toEqual({ type: 'dropped', title: c.title, why: 'closed', open: { place: c.place, said: 'Only beeswax' } });
  });

  it('nor is one to a question that was withdrawn before it arrived', async () => {
    const r = rig();
    const c = r.current();
    const f = r.engine.feeds.find((x) => x.wire.id === r.feed)!;
    r.engine['withdraw'](f, f.cards.find((x) => x.id === c.id)!);
    r.deck.press(c.id, { kind: 'own', text: 'Only beeswax' });
    await r.clock.pass(100);
    expect(r.deck.state().note).toEqual({ type: 'dropped', title: c.title, why: 'withdrawn', open: { place: c.place, said: 'Only beeswax' } });
  });

  it('a Feed that was deleted and made again under its id begins anew, and an older read of the first one changes nothing', async () => {
    const r = rig();
    pressFirst(r);
    await r.clock.pass(100);
    const first = pageOf(r.engine.cards(r.feed, 8, 0));
    const second = { ...first, revision: 1, cards: first.cards.slice(0, 1).map((c) => ({ ...c, id: 'card_new' })), feed: { ...first.feed, createdAt: first.feed.createdAt + 1000 } };
    expect(r.deck.receive(second)).toBe(true);
    expect(r.current().id).toBe('card_new');
    expect(r.deck.state()).toMatchObject({ seen: [], outbox: [], line: null, revision: 1 });
    expect(r.deck.receive(first)).toBe(false);
    expect(r.current().id).toBe('card_new');
  });

  it('brings a card back with the reason when the agent does not take the answer', async () => {
    const r = rig();
    const c = r.current();
    r.deck.press(c.id, { kind: 'own', text: ' ' });
    const next = r.current();
    await r.clock.pass(100);
    // The card on the screen stays; the refused one comes next.
    expect(r.current().id).toBe(next.id);
    expect(r.deck.state().note).toEqual({ type: 'comes_back', title: c.title });
    pressFirst(r);
    const s = r.deck.state().shown;
    expect(s?.type === 'card' && s.card.id).toBe(c.id);
    expect(s?.type === 'card' && s.refused).toBe('bad_request');
  });

  it('own words the agent does not take are in the field again when their card comes back', async () => {
    const r = rig();
    const c = r.current();
    r.deck.press(c.id, { kind: 'own', text: ' ' });
    await r.clock.pass(100);
    expect(r.deck.state().note).toMatchObject({ type: 'comes_back' });
    expect(typedFor(c.id)).toBe(' ');
    forgetTyped();
  });
});

describe('what comes back', () => {
  it('a page replaces the stock and leaves the card on the screen alone', () => {
    const r = rig();
    const here = r.current();
    const page = pageOf(r.engine.cards(r.feed, 8, 0));
    const turned = [...page.cards].reverse();
    r.deck.receive({ ...page, revision: page.revision + 1, cards: turned.slice(0, 2).map((c) => ({ ...c, title: `${c.title} again` })) });
    expect(r.current()).toEqual(here);
    expect(r.deck.state().stock.map((c) => c.id)).toEqual(turned.slice(0, 2).map((c) => c.id));
  });

  it('an older page after a newer one changes nothing', () => {
    const r = rig();
    const old = pageOf(r.engine.cards(r.feed, 8, 0));
    r.deck.receive({ ...old, revision: old.revision + 5, cards: old.cards.slice(0, 2) });
    const stock = r.deck.state().stock;
    expect(r.deck.receive(old)).toBe(false);
    expect(r.deck.state().stock).toBe(stock);
  });

  it('a card whose answer still waits does not come back with a page', () => {
    const r = rig();
    const page = pageOf(r.engine.cards(r.feed, 8, 0));
    r.deck.setOnline(false);
    const c = r.current();
    pressFirst(r);
    r.deck.receive(page);
    expect(r.deck.state().stock.map((x) => x.id)).not.toContain(c.id);
  });

  it('a card withdrawn while it is on the screen stays, takes no answer, and goes on', () => {
    const r = rig();
    const c = r.current();
    const page = pageOf(r.engine.cards(r.feed, 8, 0));
    r.deck.receive({ ...page, revision: page.revision + 1, cards: page.cards.filter((x) => x.id !== c.id), withdrawn: [c.id] });
    const s = r.deck.state().shown;
    expect(s?.type === 'card' && [s.card.id, s.settled]).toEqual([c.id, 'withdrawn']);
    expect(r.deck.press(c.id, { kind: 'choice', choice: 'a' })).toBe(false);
    r.deck.next();
    expect(r.current().id).not.toBe(c.id);
    expect(r.sent).toHaveLength(0);
  });

  it('a question answered on another device says so by itself, takes no press, and asks again when that is taken back', async () => {
    const r = rig();
    const c = r.current();
    const settled = () => { const s = r.deck.state().shown; return s?.type === 'card' && s.card.id === c.id ? s.settled : 'another card'; };
    r.engine.answer(r.feed, c.id, 'other-device', { kind: 'choice', choice: 'b' });
    r.news();
    expect(settled()).toBe('decided');
    expect(r.deck.press(c.id, { kind: 'choice', choice: 'a' })).toBe(false);
    r.engine.undo(r.feed, 'other-device');
    r.news();
    expect(settled()).toBeNull();
    r.engine.answer(r.feed, c.id, 'other-device-2', { kind: 'choice', choice: 'b' });
    r.news();
    // Next goes on without telling the agent anything.
    r.deck.next();
    await r.clock.pass(100);
    expect(r.current().id).not.toBe(c.id);
    expect(r.sent).toHaveLength(0);
  });

  it('words typed while another device decided: the page says that they came too late', async () => {
    const r = rig();
    const c = r.current();
    r.engine.answer(r.feed, c.id, 'other-device', { kind: 'choice', choice: 'b' });
    r.news();
    expect(r.deck.press(c.id, { kind: 'own', text: 'Only beeswax' })).toBe(true);
    await r.clock.pass(100);
    expect(r.deck.state().note).toEqual({ type: 'dropped', title: c.title, why: 'closed' });
    expect(placesOf(r.engine.map(r.feed)).find((p) => p.id === c.place)?.state).toBe('decided');
  });

  it('the own answer never counts as another device: taken back, its card asks again before the Map is read anew', async () => {
    const r = rig();
    const c = r.current();
    pressFirst(r);
    await r.clock.pass(100);
    const before = placesOf(r.engine.map(r.feed));
    expect(before.find((p) => p.id === c.place)?.state).toBe('decided');
    r.deck.undo();
    r.deck.setFacts({ places: before });
    const s = r.deck.state().shown;
    expect(s?.type === 'card' && [s.card.id, s.settled]).toEqual([c.id, null]);
  });

  it('a withdrawn card leaves the stock', () => {
    const r = rig();
    const page = pageOf(r.engine.cards(r.feed, 8, 0));
    const gone = r.deck.state().stock[0]!.id;
    r.deck.receive({ ...page, revision: page.revision + 1, withdrawn: [gone] });
    expect(r.deck.state().stock.map((x) => x.id)).not.toContain(gone);
  });
});

describe('the first page is empty', () => {
  const pages = (r: ReturnType<typeof rig>) => {
    const full = pageOf(r.engine.cards(r.feed, 8, 0));
    const writing = { kind: 'cards' as const, title: 'New questions', made: '', since: 0 };
    return { full: { ...full, revision: full.revision + 1 }, empty: { ...full, cards: [], feed: { ...full.feed, working: [writing] } }, still: { ...full, cards: [], feed: { ...full.feed, working: [] } } };
  };
  it('while the first questions are written no card stands there, and the first one comes by itself', () => {
    const r = rig();
    const { full, empty } = pages(r);
    const deck = r.again(null);
    deck.receive(empty);
    expect(deck.state().shown).toBeNull();
    deck.receive(full);
    expect(deck.state().shown).toMatchObject({ type: 'card', card: { id: full.cards[0]!.id } });
  });
  it('nothing is being written: the page\'s own card stands there, and the first question takes its place', () => {
    const r = rig();
    const { full, still } = pages(r);
    const deck = r.again(null);
    deck.receive(still);
    expect(deck.state().shown?.type).toBe('own');
    deck.receive(full);
    expect(deck.state().shown).toMatchObject({ type: 'card', card: { id: full.cards[0]!.id } });
  });
  it('nor does a card one has gone on to go away by itself', () => {
    const r = rig();
    const { full, still } = pages(r);
    const deck = r.again(null);
    deck.receive(still);
    deck.next();
    const own = deck.state().shown;
    expect(own?.type).toBe('own');
    deck.receive(full);
    expect(deck.state().shown).toBe(own);
  });
});

describe('Not sure', () => {
  it('shows the suggested answer on the same card, and decides nothing', async () => {
    const r = rig();
    const c = r.current();
    r.deck.askSuggestion(c.id);
    expect(r.deck.state().shown).toMatchObject({ advice: 'asking' });
    await r.clock.pass(10);
    // Taken, and the agent still looks: the page must not say that there is none.
    expect(r.deck.state().shown).toMatchObject({ advice: null, card: { id: c.id, unsure: true, suggesting: true, suggested: null } });
    await r.clock.pass(1500);
    r.news();
    expect(r.current()).toMatchObject({ id: c.id, unsure: true, suggesting: false, suggested: { choice: 'a' } });
    expect(decided(r)).toBe(0);
    expect(r.deck.press(c.id, { kind: 'choice', choice: 'b' })).toBe(true);
  });

  it('a search that ends without one says so on the card on the screen', async () => {
    const r = rig();
    r.engine.feed(r.feed).hints.clear();
    const c = r.current();
    r.deck.askSuggestion(c.id);
    await r.clock.pass(1510);
    expect(r.current()).toMatchObject({ suggesting: true });
    r.news();
    expect(r.current()).toMatchObject({ id: c.id, unsure: true, suggesting: false, suggested: null });
  });

  it('can be answered while the agent looks: what it finds is nobody’s any more', async () => {
    const r = rig();
    const c = r.current();
    r.deck.askSuggestion(c.id);
    await r.clock.pass(10);
    expect(r.deck.press(c.id, { kind: 'choice', choice: 'b' })).toBe(true);
    const next = r.current().id;
    await r.clock.pass(1500);
    r.news();
    expect(r.current().id).toBe(next);
    expect(r.current().suggested).toBeNull();
    expect(r.deck.state().stock.map((x) => x.id)).not.toContain(c.id);
  });

  it('news that overtakes the answer to "Not sure" is not set back by it', async () => {
    const r = rig();
    const c = r.current();
    r.deck.askSuggestion(c.id);
    const page = pageOf(r.engine.cards(r.feed, 8, 0));
    const now = page.cards.find((x) => x.id === c.id)!;
    r.deck.receive({ ...page, revision: page.revision + 5, cards: [{ ...now, unsure: true, suggesting: false, suggested: null }] });
    await r.clock.pass(10);
    expect(r.current()).toMatchObject({ unsure: true, suggesting: false });
  });

  it('without a connection says so, keeps the card, and sends nothing later', async () => {
    const r = rig();
    r.deck.setOnline(false);
    const c = r.current();
    r.deck.askSuggestion(c.id);
    expect(r.deck.state().shown).toMatchObject({ advice: 'offline' });
    expect(r.deck.press(c.id, { kind: 'choice', choice: 'a' })).toBe(true);
    expect(r.deck.state().outbox.map((o) => o.type === 'answer' && o.press.kind)).toEqual(['choice']);
  });

  it('that it needs a connection is no longer said once there is one', async () => {
    const r = rig();
    const c = r.current();
    r.deck.setOnline(false);
    r.deck.askSuggestion(c.id);
    r.deck.setOnline(true);
    expect(r.deck.state().shown).toMatchObject({ card: { id: c.id }, advice: null });
    // Only this one request was lost: the next news show that there is a connection.
    r.line.state = 'down';
    r.deck.askSuggestion(c.id);
    await r.clock.pass(100);
    expect(r.deck.state().shown).toMatchObject({ advice: 'offline' });
    r.line.state = 'ok';
    r.news();
    expect(r.deck.state().shown).toMatchObject({ card: { id: c.id }, advice: null });
  });
});

describe('Undo', () => {
  it('before sending: the answer never leaves, and its card is here again', async () => {
    const r = rig();
    r.deck.setOnline(false);
    const c = r.current();
    pressFirst(r);
    const after = r.current();
    expect(r.deck.undo()).toBe(true);
    expect(r.current().id).toBe(c.id);
    expect(r.deck.state().stock[0]?.id).toBe(after.id);
    r.deck.setOnline(true);
    await r.clock.pass(100);
    expect(r.sent).toHaveLength(0);
  });

  it('after sending: takes it back with its key, and it can be answered anew', async () => {
    const r = rig();
    const c = r.current();
    pressFirst(r);
    await r.clock.pass(100);
    expect(decided(r)).toBe(1);
    r.deck.undo();
    expect(r.current().id).toBe(c.id);
    await r.clock.pass(100);
    expect(r.sent.at(-1)).toMatchObject({ type: 'undo', key: 'key-1' });
    expect(decided(r)).toBe(0);
    pressFirst(r);
    await r.clock.pass(100);
    expect(decided(r)).toBe(1);
  });

  it('while the answer is lost: first the answer gets its result, then it is taken back', async () => {
    const r = rig();
    r.line.state = 'answer_lost';
    pressFirst(r);
    await r.clock.pass(100);
    r.deck.undo();
    r.line.state = 'ok';
    await r.clock.pass(2000);
    expect(r.sent.map((s) => `${s.type} ${s.key}`)).toEqual(['answer key-1', 'answer key-1', 'undo key-1']);
    expect(decided(r)).toBe(0);
  });

  it('after a refusal that passes: the refused answer never goes out again, and its card is here', async () => {
    const r = rig();
    const c = r.current();
    r.line.state = 'refused';
    pressFirst(r);
    await r.clock.pass(1500); // two tries, both refused
    expect(answers(r)).toEqual(['key-1', 'key-1']);
    expect(r.deck.undo()).toBe(true);
    expect(r.current().id).toBe(c.id);
    expect(r.deck.state()).toMatchObject({ outbox: [], marks: [], line: { type: 'undone' } });
    r.line.state = 'ok';
    await r.clock.pass(60_000);
    expect(r.sent.map((s) => `${s.type} ${s.key}`)).toEqual(['answer key-1', 'answer key-1']);
    expect(decided(r)).toBe(0);
    // It can be answered anew.
    pressFirst(r);
    await r.clock.pass(100);
    expect(decided(r)).toBe(1);
  });

  it('while such a refusal is still on its way: neither the answer nor the undo goes out after it', async () => {
    const r = rig();
    r.line.state = 'refused';
    pressFirst(r);
    r.deck.undo(); // the first try has left, and its refusal has not come yet
    await r.clock.pass(100);
    r.line.state = 'ok';
    await r.clock.pass(60_000);
    expect(r.sent.map((s) => `${s.type} ${s.key}`)).toEqual(['answer key-1']);
    expect(r.deck.state()).toMatchObject({ outbox: [], marks: [], line: { type: 'undone' } });
    expect(decided(r)).toBe(0);
  });

  it('a refusal after a lost try proves nothing: the answer gets its result first, also after a reload', async () => {
    const r = rig();
    r.line.state = 'answer_lost';
    pressFirst(r);
    await r.clock.pass(100);
    expect(decided(r)).toBe(1);
    r.line.state = 'refused';
    await r.clock.pass(1000);
    expect(savedOf(JSON.parse(JSON.stringify(r.saved.last)))?.outbox).toMatchObject([{ tries: 2, refused: 1 }]);
    r.deck.undo();
    r.line.state = 'ok';
    await r.clock.pass(60_000);
    expect(r.sent.at(-1)).toMatchObject({ type: 'undo', key: 'key-1' });
    expect(decided(r)).toBe(0);
  });

  it('in another tab: an answer this deck only read from the storage is dropped once it is gone there', async () => {
    const r = rig();
    r.line.state = 'down';
    pressFirst(r);
    await r.clock.pass(100);
    r.deck.stop();
    r.line.state = 'ok';
    r.sent.length = 0;
    const after = r.again(savedOf(r.saved.last), { mayGo: () => false });
    expect(after.state().marks).toHaveLength(1);
    await r.clock.pass(60_000);
    expect(r.sent).toEqual([]);
    expect(after.state()).toMatchObject({ outbox: [], marks: [] });
    expect(decided(r)).toBe(0);
  });

  it('an undo whose own answer was lost is not called too late', async () => {
    const r = rig();
    pressFirst(r);
    await r.clock.pass(100);
    r.line.state = 'answer_lost';
    r.deck.undo();
    await r.clock.pass(100);
    r.line.state = 'ok';
    await r.clock.pass(2000);
    expect(r.deck.state().shown).toMatchObject({ settled: null });
    expect(r.deck.state().outbox).toHaveLength(0);
  });

  it('"Not sure" pressed while the undo is on its way is asked for, also when the answer to that undo was lost', async () => {
    const r = rig();
    const c = r.current();
    pressFirst(r);
    await r.clock.pass(100);
    r.line.state = 'answer_lost';
    r.deck.undo();
    r.deck.askSuggestion(c.id);
    expect(r.deck.state().shown).toMatchObject({ advice: 'asking' });
    await r.clock.pass(100);
    r.line.state = 'ok';
    await r.clock.pass(2000);
    expect(r.deck.state().shown).toMatchObject({ advice: null, settled: null, card: { id: c.id, unsure: true } });
  });

  it('"Not sure" is not waited for any more when the undo is refused', async () => {
    const r = rig();
    const c = r.current();
    pressFirst(r);
    await r.clock.pass(100);
    const other = pageOf(r.engine.cards(r.feed, 8, 0)).cards[1]!;
    r.engine.answer(r.feed, other.id, 'other-device', { kind: 'skip' });
    r.deck.undo();
    r.deck.askSuggestion(c.id);
    await r.clock.pass(100);
    expect(r.deck.state().shown).toMatchObject({ settled: 'undo_late', advice: null });
  });

  it('says so when another device was faster', async () => {
    const r = rig();
    pressFirst(r);
    await r.clock.pass(100);
    const other = pageOf(r.engine.cards(r.feed, 8, 0)).cards[1]!;
    r.engine.answer(r.feed, other.id, 'other-device', { kind: 'skip' });
    r.deck.undo();
    await r.clock.pass(100);
    expect(r.deck.state().shown).toMatchObject({ settled: 'undo_late' });
  });

  describe('says what went with it', () => {
    /** Answers until the landing page is being written: the install command is its question. */
    const untilDraft = async (r: Rig): Promise<string> => {
      for (let i = 0; i < 6 && r.current().place !== 'install'; i++) pressFirst(r);
      expect(r.current().place).toBe('install');
      pressFirst(r);
      await r.clock.pass(100);
      expect(r.engine.feeds[0]!.jobs.some((j) => j.made === 'landing.html')).toBe(true);
      return r.deck.state().seen.at(-1)!.key!;
    };
    const line = (r: Rig) => r.deck.state().line;

    it('work that was still being written stops, and no draft comes of it', async () => {
      const r = rig();
      await untilDraft(r);
      r.deck.undo();
      // Until the agent has answered nothing is claimed about any work.
      expect(line(r)).toMatchObject({ type: 'undone', undone: null });
      await r.clock.pass(100);
      expect(line(r)).toMatchObject({ type: 'undone', undone: { what: 'stopped', title: 'Your landing page', count: 1 } });
      await r.clock.pass(60_000);
      r.news();
      expect(r.engine.feeds[0]!.made).toHaveLength(0);
    });

    it('a finished draft is gone with it', async () => {
      const r = rig();
      await untilDraft(r);
      await r.clock.pass(13_000);
      r.engine.cards(r.feed, 8, 0);
      expect(r.engine.feeds[0]!.made).toHaveLength(1);
      r.deck.undo();
      await r.clock.pass(100);
      expect(line(r)).toMatchObject({ undone: { what: 'discarded', title: 'Your landing page', count: 1 } });
      expect(r.engine.feeds[0]!.made).toHaveLength(0);
    });

    it('nothing had begun: only that it is taken back', async () => {
      const r = rig();
      pressFirst(r);
      await r.clock.pass(100);
      r.deck.undo();
      await r.clock.pass(100);
      expect(line(r)).toMatchObject({ type: 'undone', all: 0, undone: { what: 'nothing' } });
    });

    it('what was made from it lies in the folder: refused, and nothing says "Taken back"', async () => {
      const r = rig();
      await untilDraft(r);
      await r.clock.pass(13_000);
      r.engine.cards(r.feed, 8, 0);
      r.engine.putIn(r.feed, r.engine.feeds[0]!.made[0]!.id);
      r.deck.undo();
      await r.clock.pass(100);
      expect(r.deck.state()).toMatchObject({ line: null, shown: { settled: 'undo_put_in' } });
      expect(r.engine.feeds[0]!.places.find((p) => p.id === 'install')?.state).toBe('decided');
    });

    it('somebody has pressed on since: it is said below the new line', async () => {
      const r = rig();
      await untilDraft(r);
      r.deck.undo();
      pressFirst(r);
      await r.clock.pass(100);
      expect(line(r)).toMatchObject({ type: 'pressed' });
      expect(r.deck.state().note).toMatchObject({ type: 'undone', undone: { what: 'stopped' } });
    });

    it('a skip taken back says nothing', () => {
      const r = rig();
      r.deck.next();
      r.deck.undo();
      expect(line(r)).toBeNull();
    });
  });

  describe('the places it speaks of', () => {
    const marks = (r: Rig): (string | null)[] => r.deck.state().marks.map((m) => m.value);
    it('stand as pressed from the press on, and go once the agent has it and the Map was read again', async () => {
      const r = rig();
      const first = r.current().choices[0]!.text;
      pressFirst(r);
      const second = r.current().choices[0]!.text;
      pressFirst(r);
      expect(marks(r)).toEqual([first, second]);
      await r.clock.pass(100);
      expect(marks(r)).toEqual([first, second]);
      await r.clock.pass(MARK_MS);
      expect(marks(r)).toEqual([]);
    });
    it('an Undo opens them at once, not only when the agent has answered it', async () => {
      const r = rig();
      pressFirst(r);
      await r.clock.pass(100);
      r.deck.undo();
      expect(marks(r)).toEqual([null]);
      await r.clock.pass(100 + MARK_MS);
      expect(marks(r)).toEqual([]);
    });
    it('an answer that never left takes its mark along; one that was refused, or an Undo that was, leaves none', async () => {
      const r = rig();
      r.deck.setOnline(false);
      pressFirst(r);
      r.deck.undo();
      expect(marks(r)).toEqual([]);
      r.deck.setOnline(true);
      pressFirst(r);
      await r.clock.pass(100);
      const other = pageOf(r.engine.cards(r.feed, 8, 0)).cards[1]!;
      r.engine.answer(r.feed, other.id, 'other-device', { kind: 'skip' });
      r.deck.undo();
      await r.clock.pass(100);
      expect(r.deck.state().shown).toMatchObject({ settled: 'undo_late' });
      expect(marks(r)).toEqual([]);
    });
    it('are there again after a reload with answers nobody has confirmed', () => {
      const r = rig();
      r.deck.setOnline(false);
      const value = r.current().choices[0]!.text;
      pressFirst(r);
      expect(r.again(savedOf(r.saved.last)).state().marks).toMatchObject([{ value }]);
    });
  });

  it('takes back only the last press, and none twice', async () => {
    const r = rig();
    pressFirst(r);
    pressFirst(r);
    const second = r.deck.state().seen[1]!;
    expect(r.deck.canUndo(r.deck.state().seen[0]!.key)).toBe(false);
    expect(r.deck.canUndo(second.key)).toBe(true);
    expect(r.deck.undo()).toBe(true);
    expect(r.deck.undo()).toBe(false);
  });

  it('is not offered after an answer to a notice', async () => {
    const r = rig();
    const f = r.engine.feeds[0]!;
    const notice = f.script.find((s) => s.kind === 'notice')!;
    const c = r.engine.put(f, notice);
    f.cards = [c, ...f.cards.filter((x) => x !== c)];
    r.engine.bump(f);
    r.news();
    r.deck.next();
    expect(r.current().kind).toBe('notice');
    r.deck.press(r.current().id, { kind: 'repair' });
    expect(r.deck.state().line).toMatchObject({ type: 'pressed', undo: false });
    expect(r.deck.undo()).toBe(false);
    await flush();
    expect(r.sent.at(-1)?.kind).toBe('repair');
  });
});

describe('going back', () => {
  it('shows the card before with what was pressed, and leads forward again without sending', async () => {
    const r = rig();
    const c = r.current();
    pressFirst(r);
    await r.clock.pass(100);
    const now = r.current().id;
    expect(r.deck.goBack()).toBe(true);
    const s = r.deck.state();
    expect(s.back).toBe(1);
    expect(s.seen.at(-1)).toMatchObject({ press: { kind: 'choice', value: c.choices[0]!.text } });
    expect(r.deck.press(now, { kind: 'skip' })).toBe(false);
    expect(r.deck.goBack()).toBe(false);
    r.deck.next();
    expect(r.deck.state().back).toBe(0);
    expect(r.current().id).toBe(now);
    expect(r.sent).toHaveLength(1);
  });
});

describe('the cards of all Bots, and those of the open one asked for beside them', () => {
  /** What the page hears: the first cards of all, then more of the open Bot. */
  const both = () => {
    const r = rig();
    const page = pageOf(r.engine.cards(r.feed, 8, 0));
    const card = (id: string, bot: string) => ({ ...page.cards[0]!, id, bot });
    const [a1, a2, b1, a3] = [card('a1', 'a'), card('a2', 'a'), card('b1', 'b'), card('a3', 'a')];
    const revision = page.revision + 1;
    r.deck.receive({ ...page, revision, cards: [a1, a2, b1], withdrawn: page.cards.map((c) => c.id) });
    r.deck.receive({ ...page, revision, cards: [a1, a2, a3], withdrawn: [] }, 'a');
    expect(r.deck.state().order).toEqual(['a1', 'a2', 'b1', 'a3']);
    return { r, page, revision, cards: { a1, a2, b1, a3 } };
  };
  it('one that was answered on another device is not named any more: the older list of its Bot does not bring it back', () => {
    const { r, page, revision, cards: { a2, b1 } } = both();
    r.deck.receive({ ...page, revision: revision + 1, cards: [a2, b1], withdrawn: [] });
    expect(r.deck.state().order).toEqual(['a2', 'b1', 'a3']);
    r.deck.receive({ ...page, revision: revision + 2, cards: [a2, b1], withdrawn: [] });
    expect(r.deck.state().order).toEqual(['a2', 'b1', 'a3']);
  });
  it('one that was put away is named once, and stays away', () => {
    const { r, page, revision, cards: { a1, a2, b1 } } = both();
    r.deck.receive({ ...page, revision: revision + 1, cards: [a1, a2, b1], withdrawn: ['a3'] });
    r.deck.receive({ ...page, revision: revision + 2, cards: [a1, a2, b1], withdrawn: [] });
    expect(r.deck.state().order).toEqual(['a1', 'a2', 'b1']);
    expect(r.deck.state().gone).toContain('a3');
  });
  it('its own list was heard first, and the page of the same news has another order: a card of it that the page does not name still waits', () => {
    const { r, page, revision, cards: { a2, b1, a3 } } = both();
    r.deck.receive({ ...page, revision: revision + 1, cards: [a2, a3], withdrawn: [] }, 'a');
    r.deck.receive({ ...page, revision: revision + 1, cards: [b1, a3], withdrawn: [] });
    expect([...r.deck.state().order].sort()).toEqual(['a2', 'a3', 'b1']);
  });
  it('while the agent names fewer of all, those of the open Bot that stand further back stay', () => {
    const { r, page, revision, cards: { a1 } } = both();
    r.deck.receive({ ...page, revision: revision + 1, cards: [a1], withdrawn: [] });
    expect(r.deck.state().order).toEqual(['a1', 'a2', 'a3']);
  });
});
