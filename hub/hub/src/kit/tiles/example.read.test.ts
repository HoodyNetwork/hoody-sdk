// Vitest: when a tile shows the example of its own data, and what it draws then. The rules all of these hold: an example
// fills a whole tile or none of it, it stands never beside a real value, and it never holds anything to press.
import { describe, expect, it } from 'vitest';
import type { Tile } from '../theme/v3/tiles';
import { shownOf } from './example.read';
import { choicesOf, drawOf, type HubFigure, type Reading, type TileSources } from './tile.read';

type Answer = NonNullable<ReturnType<NonNullable<TileSources['example']>>>;
const connect = (id: string): Reading<never> => ({ s: 'no', why: { w: 'connect', id, says: 'the shop', shape: 'values' } });
const ok = <V,>(v: V): Reading<V> => ({ s: 'ok', v });
const figure = (v: number): Reading<HubFigure> => ok({ v, form: { as: 'number', unit: '' } });
/** Nothing is connected; `examples`: what the entries say meanwhile. */
const sources = (examples: Record<string, Answer>, more: Partial<TileSources> = {}): TileSources => ({
  own: connect,
  page: connect,
  number: () => figure(3),
  list: () => ok([{ id: 'a', name: 'Ada', to: '/bots?sel=a' }]),
  state: () => ok({ state: 'fine' }),
  computerNumber: connect,
  computerList: connect,
  computerState: connect,
  button: connect,
  open: (d) => `/${d}`,
  example: (id) => examples[id] ?? null,
  ...more,
});
const f = (field: string, from = 'own-1') => ({ from, field });
const plain = { as: 'default', unit: '' } as const;
const number = (over: object = {}): Tile => ({ id: 'tile-1', title: 'Orders', number: { reads: f('n'), ...plain, before: 'none', better: 'none', line: 'none', ...over } });
const meter = (over: object = {}): Tile => ({ id: 'tile-1', title: 'Disk', meter: { reads: { computer: 'own-1', reads: 'disk' }, ...plain, most: 'default', warn: 75, danger: 90, ...over } });

const shop = { n: 42, was: 37, week: [3, 5, 4], days: ['Mon', 'Tue', 'Wed'], open: 'ok', rows: [{ name: 'Mug', total: 12.5, state: 'waiting' }, { name: 'Cup', total: 8, state: 'ok' }] };
const server = { state: 'fine', cpu: 20, memory: 40, disk: 80, 'programs.running': 4, 'programs.failed': 1, programs: [{ name: 'web', state: 'fine' }, { name: 'mail', state: 'down' }] };

describe('an example fills the tile', () => {
  const both = sources({ 'own-1': shop, 'own-2': server });
  it.each<[string, Tile, object]>([
    ['a number with its change and line', number({ before: f('was'), better: 'up', line: f('week') }), { b: 'number', v: 42, change: { by: 5, good: true }, line: [3, 5, 4] }],
    ['a level', { id: 'tile-1', title: 'Stock', meter: { reads: f('n'), ...plain, most: 84, warn: 'none', danger: 'none' } }, { b: 'meter', v: 42, most: 84, pct: 50 }],
    ['a chart', { id: 'tile-1', title: 'Week', chart: { form: 'bars', series: [{ name: '', reads: f('week') }], labels: f('days'), ...plain } }, { b: 'chart', series: [{ values: [3, 5, 4] }], labels: ['Mon', 'Tue', 'Wed'] }],
    ['a table', { id: 'tile-1', title: 'Latest', table: { rows: f('rows'), show: 5, columns: [{ head: 'Name', field: 'name', as: 'text', unit: '' }, { head: 'Total', field: 'total', as: 'money', unit: 'EUR' }] } }, { b: 'table', rows: [[{ text: 'Mug' }, { v: 12.5 }], [{ text: 'Cup' }, { v: 8 }]] }],
    ['a list', { id: 'tile-1', title: 'Latest', list: { rows: { from: 'own-1', field: 'rows', name: 'name', small: 'none', state: 'state', link: 'none' }, show: 5 } }, { b: 'list', rows: [{ name: 'Mug', state: 'look' }, { name: 'Cup', state: 'fine' }] }],
    ['a state', { id: 'tile-1', title: 'Shop', state: { reads: f('open'), says: 'none' } }, { b: 'state', tone: 'fine' }],
    ['the programs of a computer', { id: 'tile-1', title: 'Programs', list: { rows: { computer: 'own-2', reads: 'programs' }, show: 5 } }, { b: 'list', rows: [{ name: 'web', state: 'fine' }, { name: 'mail', state: 'down' }] }],
    ['the state of a computer', { id: 'tile-1', title: 'Server', state: { reads: { computer: 'own-2', reads: 'state' }, says: 'none' } }, { b: 'state', tone: 'fine' }],
    ['computers in rows', { id: 'tile-1', title: 'Sites', computers: { rows: [{ name: 'Shop', computer: 'own-2' }], reads: ['state', 'programs.failed', 'disk'] } }, { b: 'computers', rows: [{ name: 'Shop', cells: [{ as: 'state', tone: 'fine' }, { v: 1, look: true }, { v: 80, form: { as: 'percent' } }] }] }],
  ])('%s', (_, tile, body) => {
    const got = shownOf(tile, both);
    expect(got.example).toBe(true);
    expect(got.draw).toMatchObject({ s: 'draw', body });
    // What the person has to choose is still known.
    expect(choicesOf(tile, both)).not.toEqual([]);
  });

  it('and what a computer uses is a share in it, whatever the document writes it as', () => {
    const src = sources({ 'own-1': server, 'own-2': shop });
    const share = { b: 'meter', v: 80, most: 100, pct: 80, form: { as: 'percent', unit: '' }, tone: 'warn' };
    expect(shownOf(meter(), src).draw).toMatchObject({ body: share });
    expect(shownOf(meter({ as: 'bytes', most: 5e11 }), src).draw).toMatchObject({ body: share });
    const disk = shownOf(number({ reads: { computer: 'own-1', reads: 'disk' }, as: 'bytes', before: f('was', 'own-2') }), src);
    expect(disk.draw).toMatchObject({ body: { v: 80, form: { as: 'percent', unit: '' } } });
    // The value before is one of bytes: no change is told between the two.
    expect(disk.draw).not.toHaveProperty('body.change');
  });
});

describe('an example never stands beside a real value', () => {
  const real = (id: string): Reading<unknown> => (id === 'own-2' ? ok({ n: 7, week: [1, 2, 3] }) : connect(id));
  const mixed = sources({ 'own-1': shop }, { own: real });
  it.each<[string, Tile]>([
    ['a chart with one connected line', { id: 'tile-1', title: 'Week', chart: { form: 'line', series: [{ name: 'a', reads: f('week') }, { name: 'b', reads: f('week', 'own-2') }], labels: 'none', ...plain } }],
    ['a number whose value before is an example', number({ reads: f('n', 'own-2'), before: f('was') })],
    ['a number of the Hub', number({ reads: { hub: 'bots.all' }, before: f('was'), line: f('week') })],
    ['computers of which one is connected', { id: 'tile-1', title: 'Sites', computers: { rows: [{ name: 'Shop', computer: 'own-1' }, { name: 'Blog', computer: 'own-2' }], reads: ['state'] } }],
  ])('%s', (_, tile) => {
    expect(shownOf(tile, mixed)).toEqual({ draw: drawOf(tile, mixed), example: false });
  });
});

describe('everything else is drawn as without examples', () => {
  const src = sources({ 'own-1': shop });
  const bare: TileSources = { ...src };
  delete bare.example;
  it.each<[string, Tile, TileSources]>([
    ['an entry without one', number({ reads: f('n', 'own-9') }), src],
    ['sources that know of none', number(), bare],
    ['a button', { id: 'tile-1', title: 'Do', actions: { buttons: [{ do: 'computer.start', on: 'own-1' }] } }, src],
    ['a page', { id: 'tile-1', title: 'Page', frame: { shows: 'own-1' } }, src],
    ['a note', { id: 'tile-1', title: 'Note', note: { text: 'Example' } }, src],
    ['links', { id: 'tile-1', title: 'Links', links: { links: [{ name: 'Bots', to: { open: 'bots' } }] } }, src],
    ['a value of the Hub', number({ reads: { hub: 'bots.all' } }), src],
    ['an example without the field', number({ reads: f('other') }), src],
    ['an example that fills only a part', number({ before: f('open') }), src],
    ['a level whose full length the example does not say', meter({ reads: f('n') }), src],
  ])('%s', (_, tile, from) => {
    expect(shownOf(tile, from)).toEqual({ draw: drawOf(tile, from), example: false });
  });
});

it('holds no address, inside the Hub or outside', () => {
  const src = sources({ 'own-1': { rows: [{ name: 'Mug', url: 'https://example.com/a' }] }, 'own-2': server }, { button: () => ok({ name: 'atlas', to: '/computers?sel=atlas', can: true }) });
  const list: Tile = { id: 'tile-1', title: 'Latest', list: { rows: { from: 'own-1', field: 'rows', name: 'name', small: 'none', state: 'none', link: 'url' }, show: 5 } };
  const rows: Tile = { id: 'tile-1', title: 'Sites', computers: { rows: [{ name: 'Shop', computer: 'own-2' }], reads: ['state'] } };
  for (const tile of [list, rows]) {
    const got = shownOf(tile, src);
    expect(got.example).toBe(true);
    expect(JSON.stringify(got.draw)).not.toMatch(/https:|\/computers/);
  }
});
