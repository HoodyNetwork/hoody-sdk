// The example an own data entry may carry (example.ts), read through the reader as a document is: what is accepted, what a
// proposal is refused for and at which place, and that a saved theme never loses more than the example itself.
import { describe, expect, it } from 'vitest';
import { dashboard } from './examples';
import { canonicalText, readProposal, readStored, type ReadV3 } from './read';
import { completeDocument, plainTracks } from './short';
import type { OwnEntry, OwnShape, Tile } from './tiles';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const P = (d: unknown) => readProposal(JSON.stringify(d));
const S = (d: unknown) => readStored(JSON.stringify(d));
function ok(r: ReadV3) {
  if (!r.ok) throw new Error(`refused ${r.code} at ${r.path}`);
  return r as Extract<ReadV3, { ok: true }> & { value: O; canonical: O };
}

const from = (field: string) => ({ from: 'own-1', field });
const written = { as: 'default', unit: '' } as const;
const VALUES: Tile[] = [
  { id: 'tile-1', title: 'Orders', number: { reads: from('orders_today'), ...written, before: from('before.orders'), better: 'up', line: from('orders_week') } },
  { id: 'tile-2', title: 'Last orders', table: { rows: from('last_orders'), columns: [{ head: 'No', field: 'no', as: 'text', unit: '' }, { head: 'Total', field: 'total', as: 'money', unit: 'EUR' }], show: 5 } },
  { id: 'tile-3', title: 'Visitors', chart: { form: 'bars', series: [{ name: '', reads: from('days.*.visitors') }], labels: 'none', ...written } },
];
const ANSWER = {
  orders_today: 42, before: { orders: 38.5 }, orders_week: [31, 38, -2, 0], last_orders: [{ no: '1043', total: 18.5 }, { no: '1042', total: 7 }], days: [{ visitors: 120 }, { visitors: 98 }], open: true,
};
const COMPUTER: Tile[] = [
  { id: 'tile-1', title: 'Servers', computers: { rows: [{ name: 'Shop', computer: 'own-1' }], reads: ['state', 'cpu', 'programs.failed'] } },
  { id: 'tile-2', title: 'Programs', list: { rows: { computer: 'own-1', reads: 'programs' }, show: 5 } },
];
const STANDS = { state: 'look', cpu: 12.5, 'programs.failed': 1, programs: [{ name: 'Web shop', state: 'fine' }, { name: 'Backup', state: 'down' }] };

/** A document of these tiles whose one entry carries `example`; undefined: the key is not there. */
function doc(tiles: Tile[], shape: OwnShape, example: unknown): O {
  const own: OwnEntry = { id: 'own-1', says: 'The shop', shape, every: 'default' };
  const d = dashboard({ name: 'Mine', reason: 'Test.', cards: tiles.map((t) => [t.id, 's']), tiles, own: [own] }) as O;
  if (example === undefined) delete d.own[0].example;
  else d.own[0].example = example;
  return d;
}
const values = (example: unknown) => doc(VALUES, 'values', example);
const computer = (example: unknown) => doc(COMPUTER, 'computer', example);

describe('an example that reads', () => {
  it.each([['of a script', values(ANSWER), ANSWER], ['of a computer', computer(STANDS), STANDS]] as const)('%s is kept as written, in a proposal and in its save', (_, d, example) => {
    const p = ok(P(d));
    expect(p.canonical.own[0].example).toEqual(example);
    expect(p.value.own[0].example).toEqual(example);
    const s = ok(readStored(canonicalText(p.canonical)));
    expect([s.canonical, s.skipped]).toEqual([p.canonical, []]);
  });
  it('none at all is "none": in a proposal, in a theme saved before there were any, and in a short document', () => {
    for (const read of [P, S]) {
      const r = ok(read(values(undefined)));
      expect(r.canonical.own[0].example).toBe('none');
      expect(r.skipped).toEqual([]);
      expect(ok(read(values('none'))).canonical).toEqual(r.canonical);
    }
    const short = (more: O) => completeDocument({ name: 'Mine', reason: 'Test.', tiles: [VALUES[1]], own: [{ id: 'own-1', says: 'The shop', shape: 'values', ...more }] } as never) as O;
    expect(short({}).own[0].example).toBe('none');
    expect(short({ example: ANSWER }).own[0].example).toEqual(ANSWER);
  });
  it('its rows are never taken for rows of the frame, whatever their keys are', () => {
    const table: Tile = { id: 'tile-1', title: 'Films', table: { rows: from('rows'), columns: [{ head: 'Minutes', field: 'runtime', as: 'text', unit: '' }], show: 5 } };
    const whole = doc([table], 'values', { rows: [{ runtime: '96' }, { runtime: '120' }] });
    expect(completeDocument(plainTracks(whole as never))).toEqual(whole);
    ok(P(whole));
  });
  it('a saved theme without a dashboard gains nothing', () => {
    const d = values('none');
    d.tiles = [];
    d.own = [];
    d.layout.pages.home.views.main.dashboard.slots.cards = [];
    expect(ok(S(d)).canonical.own).toEqual([]);
  });
  it('the address a list row would open is not asked for: an example cannot hold one', () => {
    const list: Tile = { id: 'tile-1', title: 'Orders', list: { rows: { from: 'own-1', field: 'rows', name: 'no', small: 'none', state: 'state', link: 'url' }, show: 5 } };
    ok(P(doc([list], 'values', { rows: [{ no: '1043', state: 'paid' }] })));
    expect(P(doc([list], 'values', { rows: [{ no: '1043', state: 'paid', url: 'https://example.com' }] }))).toEqual({ ok: false, code: 'code:scheme', path: '/own/0/example/rows/0/url' });
  });
  it('four levels and 2,048 bytes are the most', () => {
    const one: Tile = { id: 'tile-1', title: 'A', number: { reads: from('a'), ...written, before: 'none', better: 'none', line: 'none' } };
    const at = (example: unknown) => P(doc([one], 'values', example));
    ok(at({ a: 1, b: [{ c: [1] }] }));
    expect(at({ a: 1, b: [{ c: [[1]] }] })).toEqual({ ok: false, code: 'size', path: '/own/0/example/b/0/c/0' });
    // {"a":1,"b":[1,1,…]}: 13 bytes around the list's own n * 2 - 1.
    const long = (n: number) => ({ a: 1, b: Array.from({ length: n }, () => 1) });
    const most = (2048 - JSON.stringify(long(1)).length) / 2 + 1;
    expect(JSON.stringify(long(Math.floor(most))).length).toBeLessThanOrEqual(2048);
    ok(at(long(Math.floor(most))));
    expect(at(long(Math.floor(most) + 1))).toEqual({ ok: false, code: 'size', path: '/own/0/example' });
  });
});

const without = (o: O, key: string): O => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
type Fault = readonly [what: string, d: O, code: string, at: string];
const FAULTS: Fault[] = [
  ['a text in its place', values('42 orders'), 'shape', ''],
  ['a list', values([ANSWER]), 'shape', ''],
  ['nothing', values(null), 'shape', ''],
  ['a value that is nothing', values({ ...ANSWER, note: null }), 'shape', '/note'],
  ['a text with markup', values({ ...ANSWER, note: '<b>42</b>' }), 'code:markup', '/note'],
  ['a text with an address', values({ ...ANSWER, last_orders: [{ no: 'https://example.com', total: 1 }] }), 'code:scheme', '/last_orders/0/no'],
  ['an empty text', values({ ...ANSWER, note: '' }), 'text', '/note'],
  ['a text of 81 characters', values({ ...ANSWER, note: 'a'.repeat(81) }), 'text', '/note'],
  ['a key with a dot', values({ ...ANSWER, 'a.b': 1 }), 'field', '/a.b'],
  ['a key that is a star', values({ ...ANSWER, '*': 1 }), 'field', '/*'],
  ['a key of 41 characters', values({ ...ANSWER, ['k'.repeat(41)]: 1 }), 'field', `/${'k'.repeat(41)}`],
  // Written "0.0000001" it is plain JSON; a save would write 1e-7, which no saved theme may hold.
  ['a number a save would write with an exponent', values({ ...ANSWER, tiny: 0.0000001 }), 'range', '/tiny'],
  ['no value for a tile', values(without(ANSWER, 'orders_today')), 'field', '/orders_today'],
  ['no value for a second one of a tile', values({ ...ANSWER, before: {} }), 'field', '/before.orders'],
  ['no rows for a table', values({ ...ANSWER, last_orders: [] }), 'shape', '/last_orders'],
  ['no row with a column of the table', values({ ...ANSWER, last_orders: [{ no: '1043' }] }), 'field', '/last_orders/total'],
  ['no item with the value of a chart', values({ ...ANSWER, days: [{ day: 'Mon' }] }), 'field', '/days.*.visitors'],
  ['a word that is no state', computer({ ...STANDS, state: 'running' }), 'enum', '/state'],
  ['more than all of the processor', computer({ ...STANDS, cpu: 101 }), 'range', '/cpu'],
  ['less than nothing', computer({ ...STANDS, cpu: -1 }), 'range', '/cpu'],
  ['half a program', computer({ ...STANDS, 'programs.failed': 0.5 }), 'range', '/programs.failed'],
  ['a number as a text', computer({ ...STANDS, cpu: '12' }), 'shape', '/cpu'],
  ['a word no tile has', computer({ ...STANDS, address: 'shop' }), 'field', '/address'],
  ['a program with more than its name and state', computer({ ...STANDS, programs: [{ name: 'Web', state: 'fine', port: 80 }] }), 'shape', '/programs/0'],
  ['21 programs', computer({ ...STANDS, programs: Array.from({ length: 21 }, (_, i) => ({ name: `P${i}`, state: 'fine' })) }), 'size', '/programs'],
  ['no value for a column of the computers', computer(without(STANDS, 'cpu')), 'field', '/cpu'],
  ['no programs for the list', computer(without(STANDS, 'programs')), 'field', '/programs'],
];
describe('an example with a fault', () => {
  it.each(FAULTS)('%s: a proposal is told the place, a saved theme loses the example alone', (_, d, code, at) => {
    const path = `/own/0/example${at}`;
    // JSON.stringify would write the small number with an exponent; a document can say it in full.
    const text = JSON.stringify(d).replace('1e-7', '0.0000001');
    expect(readProposal(text)).toEqual({ ok: false, code, path });
    const s = ok(readStored(text));
    expect(s.canonical.own[0].example).toBe('none');
    expect(s.canonical.tiles).toEqual(d.tiles);
    expect(s.skipped).toEqual([{ id: 'own-1', path: '/own/0/example', why: 'example' }]);
    expect(ok(readStored(canonicalText(s.canonical))).skipped).toEqual([]);
  });
  it.each(['page', 'program', 'bot', 'script'] as const)('an entry of the shape %s has none: nothing of it is drawn from an answer', (shape) => {
    const act = { program: 'program.start', bot: 'bot.write', script: 'script.run' } as const;
    const tile = (shape === 'page' ? { id: 'tile-1', title: 'A', frame: { shows: 'own-1' } } : { id: 'tile-1', title: 'A', actions: { buttons: [{ do: act[shape], on: 'own-1' }] } }) as Tile;
    ok(P(doc([tile], shape, 'none')));
    expect(P(doc([tile], shape, { a: 1 }))).toEqual({ ok: false, code: 'enum', path: '/own/0/example' });
    expect(ok(S(doc([tile], shape, { a: 1 }))).canonical.own[0].example).toBe('none');
  });
  it('a word of a computer is no field of a script, and the other way round', () => {
    expect(P(values(STANDS)).ok).toBe(false);
    expect(P(computer(ANSWER))).toEqual({ ok: false, code: 'field', path: '/own/0/example/orders_today' });
  });
});
