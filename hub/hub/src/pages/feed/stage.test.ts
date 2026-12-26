// What stands beside the question, and how many whole lines of it.
import { describe, expect, it } from 'vitest';
import { mapNow, openItems, type Mark, type Shown } from './deck';
import { belowTitle, fitAreas, fitRows, mapPartOf, newestMade, newestOf, progressOf, stageOf } from './stage';
import type { Card, Made, Place } from './types';

const place = (id: string, area: string, state: Place['state'] = 'open', value = ''): Place => ({ id, area, question: id, state, value, short: '', bot: '', card: '', at: 1 });
const made = (id: string, restsOn: string[], more: Partial<Made> = {}): Made => ({ id, title: id, kind: 'page', file: `${id}.html`, state: 'draft', version: 1, before: '', restsOn, open: [], stale: false, since: [], madeFor: '', why: '', seen: true, at: 1, putInPath: '', ...more });
const card = (more: Partial<Card> = {}): Card => ({
  id: 'c', feed: 'f', bot: '', kind: 'question', from: 'made', title: 'Which one?', body: '', why: '', topic: '', place: '', restsOn: [], made: '', can: ['choice'], choices: [], state: 'waiting',
  answer: null, unsure: false, suggesting: false, small: false, items: [], suggested: null, madeAt: 0, progress: null, ...more,
});
const mark = (place: string, value: string | null): Mark => ({ key: 'k', place, value });
const shown = (c: Card): Shown => ({ type: 'card', card: c, settled: null, refused: null, advice: null });
const MAP = [place('scent', 'Refills', 'decided', 'Vanilla'), place('price', 'Refills'), place('who', 'The shop')];

describe('beside a question', () => {
  it('a draft that rests on its place', () => {
    expect(stageOf(shown(card({ place: 'price' })), MAP, [made('page', ['scent', 'price'])], [])).toMatchObject({ type: 'draft', made: { id: 'page' } });
  });
  it('else its part of the Map, with its row marked', () => {
    const part = stageOf(shown(card({ place: 'price' })), MAP, [made('page', ['scent'])], []);
    expect(part).toMatchObject({ type: 'part', part: { area: 'Refills', decided: 1, rows: [{ id: 'scent', now: false }, { id: 'price', now: true }], others: [{ area: 'The shop', total: 1 }] } });
  });
  it('a place the Map does not hold yet is the last row of the area the agent names', () => {
    const part = mapPartOf(MAP, { place: 'new', title: 'Which one?', area: 'The shop' }, []);
    expect(part?.area).toBe('The shop');
    expect(part?.rows.at(-1)).toMatchObject({ id: '', question: 'Which one?', now: true });
    expect(part?.rows).toHaveLength(2);
  });
  it('a question without a place stands in no area: no row is marked, and nothing is guessed from what it rests on', () => {
    const part = stageOf(shown(card({ restsOn: ['who'] })), MAP, [], []);
    expect(part).toMatchObject({ type: 'part', part: { area: 'Refills', rows: [{ now: false }, { now: false }] } });
  });
  it('only what the person decided is counted as decided', () => {
    const map = [place('a', 'A', 'decided', '1'), place('b', 'A', 'made', '2'), place('c', 'A', 'for_you', '3'), place('d', 'B', 'made', '4')];
    expect(mapPartOf(map, { place: 'a', title: '', area: 'A' }, [])).toMatchObject({ decided: 1, others: [{ area: 'B', decided: 0, total: 1 }] });
  });
  it('a finished draft card shows that draft, also one that was turned down', () => {
    expect(stageOf(shown(card({ kind: 'result', made: 'page' })), MAP, [made('page', [], { state: 'rejected' })], [])).toMatchObject({ type: 'draft' });
  });
  it('nothing decided and nothing made: what is being written', () => {
    expect(stageOf(shown(card({ kind: 'idea' })), [place('a', 'A')], [], [])).toEqual({ type: 'writing' });
  });
});

describe('what came out of the answers last', () => {
  it('is the newest thing that can be read, of whatever kind', () => {
    const things = [made('page', [], { at: 1 }), made('card', [], { at: 3, kind: 'text' }), made('plan', [], { at: 2 })];
    expect(newestMade(things)?.id).toBe('card');
  });
  it('is never one that is being written, not finished, turned down or replaced', () => {
    const things = [made('old', [], { at: 1 }), made('new', [], { at: 2, before: 'old' }), made('writing', [], { at: 9, state: 'writing' }), made('half', [], { at: 8, state: 'not_finished' }), made('no', [], { at: 7, state: 'rejected' })];
    expect(newestMade(things)?.id).toBe('new');
    expect(newestMade(things.slice(2))).toBeUndefined();
    expect(newestMade(undefined)).toBeUndefined();
  });
});

describe('how far an area is', () => {
  it('is the number that stands beside the card, also when the card brought an older one', () => {
    const old = card({ progress: { area: 'Refills', done: 0, total: 9 }, place: 'price' });
    for (const [places, done] of [[MAP, 1], [mapNow(MAP, [mark('price', '9 €')]), 2]] as const) {
      const part = mapPartOf(places, { place: 'price', title: 'Price', area: 'Refills' }, [])!;
      expect(part.decided).toBe(done);
      expect(progressOf(old, places)).toEqual({ area: 'Refills', done, total: part.rows.length });
      expect(progressOf(card({ place: 'price' }), places)).toEqual(progressOf(old, places));
    }
  });
  it('a question the Map does not hold yet is one of its area, as beside it', () => {
    const part = mapPartOf(MAP, { place: 'new', title: 'New', area: 'Refills' }, [])!;
    expect(progressOf(card({ progress: { area: 'Refills', done: 0, total: 9 }, place: 'new' }), MAP)).toEqual({ area: 'Refills', done: part.decided, total: part.rows.length });
  });
  it('until the Map was read only the area', () => {
    expect(progressOf(card({ progress: { area: 'Refills', done: 3, total: 7 }, place: 'price' }), undefined)).toEqual({ area: 'Refills' });
  });
  it('without a place nothing', () => {
    expect(progressOf(card({ restsOn: ['price'] }), MAP)).toBeNull();
    expect(progressOf(card({ place: 'gone' }), MAP)).toBeNull();
  });
});

describe('what was pressed here, before the Map is read again', () => {
  it('stands in its open place, and never over what is decided', () => {
    expect(mapNow(MAP, [mark('price', '9 €')])[1]).toMatchObject({ state: 'decided', value: '9 €' });
    expect(mapNow(MAP, [mark('scent', 'Fig')])[0]).toMatchObject({ value: 'Vanilla' });
    expect(mapNow(MAP, [])).toBe(MAP);
  });
  it('several answers all count, the last one pressed is the newest', () => {
    const now = mapNow(MAP, [mark('who', 'Regular customers'), mark('price', '9 €')]);
    expect(newestOf(now).map((p) => p.id)).toEqual(['price', 'who', 'scent']);
  });
  it('an Undo opens its place again; the last press on a place counts', () => {
    expect(mapNow(MAP, [mark('scent', null)])[0]).toMatchObject({ state: 'open', value: '' });
    expect(mapNow(MAP, [mark('scent', null), mark('scent', 'Fig')])[0]).toMatchObject({ value: 'Vanilla' });
    expect(mapNow(MAP, [mark('price', '9 €'), mark('price', null)])[1]).toMatchObject({ state: 'open' });
  });
  it('"Take all" speaks of what is open by them, not by the older Map', () => {
    const items = ['scent', 'price', 'who'].map((id) => ({ card: id, place: id, question: id, value: 'x' }));
    const left = (...marks: Mark[]): string[] => openItems(items, MAP, marks).map((i) => i.place);
    expect(left()).toEqual(['price', 'who']);
    expect(left(mark('who', 'x'))).toEqual(['price']);
    // Taken back while the Map still says "decided": all of it is open again.
    expect(left(mark('scent', null))).toEqual(['scent', 'price', 'who']);
  });
});

describe('a text below its own title', () => {
  it('does not say the title once more, and loses nothing else', () => {
    expect(belowTitle('# Thank-you card\n\nDear owner,\n', 'Thank-you card')).toBe('\nDear owner,\n');
    expect(belowTitle('\n## thank-you card ##\r\nDear owner,', 'Thank-you card')).toBe('Dear owner,');
    expect(belowTitle('# Thank-you card', 'Thank-you card')).toBe('');
    for (const text of ['# Another heading\nDear owner,', 'Thank-you card\nDear owner,', 'Dear owner,\n# Thank-you card\n', '']) expect(belowTitle(text, 'Thank-you card')).toBe(text);
  });
});

describe('whole lines only', () => {
  it('all, when they have room', () => {
    expect(fitRows([44, 44, 60], 1, 148)).toEqual({ from: 0, to: 3, used: 148 });
  });
  it('else a run around the marked one, with room for the last line', () => {
    const fit = fitRows([44, 44, 60, 44, 44], 2, 200, 44);
    expect(fit).toEqual({ from: 1, to: 4, used: 192 });
  });
  it('the marked one always', () => {
    expect(fitRows([44, 44, 44], 2, 10)).toMatchObject({ from: 2, to: 3 });
  });
  it('the other areas with all their places, when they have room', () => {
    expect(fitAreas([100, 60, 140], 332, 16, 34)).toBe(3);
    expect(fitAreas([], 0, 16, 34)).toBe(0);
  });
  it('else the last ones keep only their number, one row each; none is cut', () => {
    // 100 + 16 + 60 + 16 and one row for the third.
    expect(fitAreas([100, 60, 140], 331, 16, 34)).toBe(2);
    expect(fitAreas([100, 60, 140], 226, 16, 34)).toBe(2);
    // 100 + 16 and two rows.
    expect(fitAreas([100, 60, 140], 225, 16, 34)).toBe(1);
    expect(fitAreas([100, 60, 140], 184, 16, 34)).toBe(1);
    // Three rows.
    expect(fitAreas([100, 60, 140], 183, 16, 34)).toBe(0);
    expect(fitAreas([100, 60, 140], 102, 16, 34)).toBe(0);
    expect(fitAreas([100, 60, 140], 101, 16, 34)).toBe(-1);
  });
});
