// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cardShapes, dashboardRows, homePair, type RowCard, type RowSize, type RowsInput } from './rows.pure';

const cards = (...sizes: (RowSize | [RowSize, string | null])[]): RowCard[] =>
  sizes.map((x, i) => (Array.isArray(x) ? { id: String(i + 1), size: x[0], kind: x[1] } : { id: String(i + 1), size: x, kind: 'chart' }));
/** Each row as "id:columns", a lead over two rows with "!", a left over card with "?". */
const drawn = (list: readonly RowCard[], input: RowsInput) =>
  dashboardRows(list, input).map((r) => r.map((c) => `${c.id}:${Math.round(c.columns * 100) / 100}${c.rows === 2 ? '!' : ''}${c.leftOver ? '?' : ''}`).join(' '));

describe('the rows of a dashboard', () => {
  it('fills four columns, then two, then one', () => {
    const list = cards('s', 's', 's', 's', 'm', 'm', 'full');
    expect(drawn(list, { columns: 4 })).toEqual(['1:1 2:1 3:1 4:1', '5:2 6:2', '7:4']);
    expect(drawn(list, { columns: 2 })).toEqual(['1:1 2:1', '3:1 4:1', '5:1 6:1', '7:2']);
    expect(drawn(list, { columns: 1 })).toEqual(['1:1', '2:1', '3:1', '4:1', '5:1', '6:1', '7:1']);
  });
  it('stands a lead over two rows with two small cards beside it, and over a row of its own in two columns', () => {
    const list = cards('s', 'l', 's', 's', 's');
    expect(cardShapes(list)).toEqual(['card', 'lead', 'beside', 'beside', 'card']);
    expect(drawn(list, { columns: 4 })).toEqual(['1:4?', '2:3! 3:1 4:1', '5:4?']);
    expect(drawn(list, { columns: 2 })).toEqual(['1:2?', '2:2', '3:1 4:1', '5:2?']);
  });
  it('makes no lead of an l with one small card, or with something between', () => {
    expect(cardShapes(cards('l', 's', 'm', 's'))).toEqual(['card', 'card', 'card', 'card']);
    expect(drawn(cards('l', 's', 'm', 'm'), { columns: 4 })).toEqual(['1:3 2:1', '3:2 4:2']);
  });
  it('makes a strip only of a tile that fits one line, at full', () => {
    expect(cardShapes(cards(['full', 'number'], ['full', 'table'], ['full', null], ['m', 'note'], ['full', 'actions']))).toEqual(['strip', 'card', 'card', 'card', 'strip']);
  });
  it('gives the room that is left to the last card, and says when it is alone with it', () => {
    expect(drawn(cards('l', 'm', 's'), { columns: 4 })).toEqual(['1:4?', '2:2 3:2']);
    expect(drawn(cards('m', 'm', 's'), { columns: 2 })).toEqual(['1:1 2:1', '3:2?']);
  });
  it('draws Home with the three columns of the Hub, without lead or strip, and fills gaps where asked', () => {
    const list = cards('l', 's', 's', ['full', 'number']);
    expect(drawn(list, { columns: 3, home: true })).toEqual(['1:3', '2:1 3:2', '4:3']);
    expect(dashboardRows(list, { columns: 3, home: true }).flat().every((c) => c.shape === 'card')).toBe(true);
    expect(drawn(cards('m', ['m', null], 's'), { columns: 3, home: true, dense: true })).toEqual(['1:2 3:1', '2:3?']);
    expect(drawn(cards('m', ['m', null], 's'), { columns: 3, home: true })).toEqual(['1:3?', '2:2 3:1']);
  });
  it('stands two own tiles of size m side by side from two columns on, on Home and on a page of their own', () => {
    for (const home of [true, false]) {
      for (const columns of [4, 3]) expect(drawn(cards('m', 'm'), { columns, home })).toEqual(['1:2 2:2']);
      expect(drawn(cards('m', 'm'), { columns: 2, home })).toEqual(['1:1 2:1']);
      expect(drawn(cards('m', 'm'), { columns: 1, home })).toEqual(['1:1', '2:1']);
      // A card of the Hub is no part of it.
      expect(homePair(cards('m', ['m', null], 'm', 'l'), home)).toEqual([undefined, undefined, undefined, undefined]);
    }
  });
  it('leaves no small value alone in a row where a neighbour can share it, and moves no tile past another', () => {
    const n: [RowSize, string] = ['m', 'number'];
    const l: [RowSize, string] = ['m', 'list'];
    const rows = (...list: [RowSize, string][]) => {
      const of = cards(...list);
      expect(drawn(of, { columns: 4, home: true })).toEqual(drawn(of, { columns: 4 }));
      expect(dashboardRows(of, { columns: 4 }).flat().map((c) => c.id)).toEqual(of.map((c) => c.id));
      return drawn(of, { columns: 4 });
    };
    expect(rows(['m', 'chart'], n, l)).toEqual(['1:2 2:2', '3:4?']);
    expect(rows(l, n, n)).toEqual(['1:4?', '2:2 3:2']);
    expect(rows(n, l, n)).toEqual(['1:4?', '2:2 3:2']);
    expect(rows(n, ['m', 'state'], ['m', 'meter'])).toEqual(['1:1.33 2:1.33 3:1.33']);
    expect(rows(n, n, n, n)).toEqual(['1:2 2:2', '3:2 4:2']);
    expect(rows(n, n, n, n, n)).toEqual(['1:1.33 2:1.33 3:1.33', '4:2 5:2']);
    expect(rows(l, l, n)).toEqual(['1:4?', '2:2 3:2']);
    expect(rows(l, n)).toEqual(['1:2 2:2']);
    expect(rows(n)).toEqual(['1:4?']);
    // The sizes l and full keep their row.
    expect(rows(['full', 'list'], n, n, n)).toEqual(['1:4', '2:1.33 3:1.33 4:1.33']);
    expect(rows(n, n, ['l', 'chart'])).toEqual(['1:2 2:2', '3:4?']);
  });
  it('keeps rows that are full without it', () => {
    const n: [RowSize, string] = ['m', 'number'];
    const s: [RowSize, string] = ['s', 'number'];
    expect(drawn(cards(s, s, n, n, s, s), { columns: 4 })).toEqual(['1:1 2:1 3:2', '4:2 5:1 6:1']);
    expect(drawn(cards(n, n, n, s, s), { columns: 4 })).toEqual(['1:2 2:2', '3:2 4:1 5:1']);
  });
});
