// Every kind of dashboard tile in a terminal: its words and values are there, at 80 and at 40 columns, and a value that is
// missing is said, never drawn as 0.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box } from '../../term/prim';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { ConnectLine } from './ConnectLine';
import { Tile } from './Tile';
import type { Reading, TileSources } from './tile.read';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const AT = Date.UTC(2026, 11, 24, 12);
const ok = <V,>(v: V): Reading<V> => ({ s: 'ok', v, at: AT });
const answer = { today: 42, yesterday: 37, week: [31, 28, 40, 42], days: ['Mon', 'Tue', 'Wed', 'Thu'], state: 'ok', latest: [{ no: '1043', total: 59.9 }], issues: [{ title: 'Search is slow', url: 'https://example.com/1' }] };
const sources: TileSources = {
  own: (id) => (id === 'own-1' ? ok(answer) : id === 'own-2' ? { s: 'no', why: { w: 'connect', id, says: 'orders of the shop', shape: 'values' } } : { s: 'ok', v: answer, at: AT, late: { w: 'unreachable' } }),
  page: () => ok({ url: 'https://example.com/', name: 'Shop floor' }),
  number: () => ok({ v: 3, form: { as: 'number', unit: '' }, most: 4 }),
  list: () => ok([{ id: 'a', name: 'atlas', state: 'fine', word: 'Running' }]),
  state: () => ok({ state: 'fine' }),
  computerNumber: () => ok({ v: 45, form: { as: 'percent', unit: '' }, most: 100 }),
  computerList: () => ok([]),
  computerState: () => ok({ state: 'fine', word: 'Running' }),
  button: () => ok({ name: 'atlas', can: true }),
  open: (d) => `/${d}`,
};
const of = (field: string, from = 'own-1') => ({ from, field });
const plain = { as: 'default', unit: '' } as const;
const orders = (from: string, field = 'today'): TileDoc => ({ id: 't', title: 'Orders', number: { reads: of(field, from), ...plain, before: 'none', better: 'none', line: 'none' } });

const KINDS: readonly [string, TileDoc, readonly string[]][] = [
  ['number', { id: 't', title: 'Orders', number: { reads: of('today'), ...plain, before: of('yesterday'), better: 'up', line: of('week') } }, ['Orders', '42', '5 more']],
  ['meter', { id: 't', title: 'Memory', meter: { reads: { computer: 'own-3', reads: 'memory' }, ...plain, most: 'default', warn: 75, danger: 90 } }, ['Memory', '45%']],
  ['chart', { id: 't', title: 'Week', chart: { form: 'line', series: [{ name: 'Orders', reads: of('week') }], labels: of('days'), ...plain } }, ['Week', 'Orders 42', '▅▄▆▆', 'From Mon to Thu.']], // glyphs from 0 to the round 60, as the web's axis
  ['table', { id: 't', title: 'Latest', table: { rows: of('latest'), show: 5, columns: [{ head: 'Order', field: 'no', as: 'text', unit: '' }, { head: 'Total', field: 'total', as: 'money', unit: 'EUR' }] } }, ['Latest', '1043', 'Total', '59.90']],
  ['list', { id: 't', title: 'Issues', list: { rows: { from: 'own-1', field: 'issues', name: 'title', small: 'none', state: 'none', link: 'url' }, show: 5 } }, ['Issues', 'Search is slow']],
  ['state', { id: 't', title: 'Shop', state: { reads: of('state'), says: 'none' } }, ['Shop', 'Fine']], // a word the lists know is said in the Hub's own words
  ['note', { id: 't', title: 'This week', note: { text: 'New prices on Monday.' } }, ['This week', 'New prices on Monday.']],
  ['links', { id: 't', title: 'Links', links: { links: [{ name: 'Your Bots', to: { open: 'bots' } }] } }, ['Links', 'Your Bots']],
  ['frame', { id: 't', title: 'Floor', frame: { shows: 'own-3' } }, ['Floor']],
  ['actions', { id: 't', title: 'Do it', actions: { buttons: [{ do: 'computer.restart', on: 'own-3' }] } }, ['Do it', 'Restart atlas']],
];
const draw = async (tile: TileDoc, width: number): Promise<string> => {
  t = await drawTest(<Box dir="column" width={width}><Tile tile={tile} sources={sources} onAct={() => undefined} /></Box>, { width, height: 24 });
  return t.settle();
};

for (const [kind, tile, words] of KINDS) {
  for (const width of [80, 40]) {
    test(`${kind} at ${width} columns`, async () => {
      const frame = await draw(tile, width);
      for (const w of words) expect(frame, frame).toContain(w);
      for (const line of frame.split('\n')) expect(line.trimEnd().length, frame).toBeLessThanOrEqual(width);
    });
  }
}

test('in a preview a button does nothing and says why', async () => {
  const tile: TileDoc = { id: 't', title: 'Do it', actions: { buttons: [{ do: 'computer.restart', on: 'own-3' }] } };
  t = await drawTest(<Box dir="column" width={80}><Tile tile={tile} sources={sources} /></Box>, { width: 80, height: 24 });
  const frame = await t.settle();
  expect(frame, frame).toContain('Restart atlas');
  expect(frame, frame).toContain('Only a preview: buttons do nothing here.');
});

test('a stop whose answer was lost is said once, with the ways to settle it', async () => {
  const tile: TileDoc = { id: 't', title: 'Do it', actions: { buttons: [{ do: 'computer.stop', on: 'own-3' }, { do: 'computer.restart', on: 'own-3' }] } };
  const held = { id: 'h1', here: true, was: 'stop', check: true } as const;
  t = await drawTest(<Box dir="column" width={80}><Tile tile={tile} sources={{ ...sources, button: () => ok({ name: 'atlas', can: true, held }) }} onAct={() => undefined} /></Box>, { width: 80, height: 24 });
  const frame = await t.settle();
  expect(frame.split('Stop may have gone through').length, frame).toBe(2);
  expect(frame, frame).toContain('Check again');
  expect(frame, frame).toContain('Stop tracking');
});
test('a value of the Hub has the way to its page, but not in a preview, and own data has none', async () => {
  const mail: TileDoc = { id: 't', title: 'Unread email', number: { reads: { hub: 'mail.unread' }, ...plain, before: 'none', better: 'none', line: 'none' } };
  const shown = async (tile: TileDoc, live: boolean) => {
    t = await drawTest(<Box dir="column" width={80}><Tile tile={tile} sources={sources} {...(live ? { onAct: () => undefined } : {})} /></Box>, { width: 80, height: 24 });
    return t.settle();
  };
  expect(await shown(mail, true)).toContain('Open ›');
  expect(await shown(mail, false)).not.toContain('Open ›');
  expect(await shown(orders('own-1'), true)).not.toContain('Open ›');
});
test('a tile that waits for the choice another one asks for only says so', async () => {
  t = await drawTest(<Box dir="column" width={80}><Tile tile={orders('own-2')} sources={sources} onAct={() => undefined} canAsk waitsFor={() => 'Sales'} /></Box>, { width: 80, height: 24 });
  const frame = await t.settle();
  expect(frame, frame).toContain('Shown once “Sales” is connected');
  expect(frame, frame).not.toContain('Choose a script');
});

test('computers one below the other: values with their names, and in words what a row waits for', async () => {
  const connect = { s: 'no', why: { w: 'connect', id: 'own-2', says: 'the wiki', shape: 'computer' } } as const;
  const off = { s: 'no', why: { w: 'asleep', computer: 'cedar' } } as const;
  const src: TileSources = {
    ...sources,
    computerState: (id) => (id === 'own-2' ? connect : ok({ state: 'fine', word: 'Running' })),
    computerNumber: (id, what) => (id === 'own-2' ? connect : id === 'own-3' ? off : ok(what === 'disk' ? { v: 45, form: { as: 'percent', unit: '' } } : { v: 2, form: { as: 'number', unit: '' } })),
  };
  const tile: TileDoc = { id: 't', title: 'Sites', computers: { rows: [{ name: 'Shop', computer: 'own-1' }, { name: 'Blog', computer: 'own-3' }, { name: 'Wiki', computer: 'own-2' }, { name: 'Old wiki', computer: 'own-2' }], reads: ['state', 'programs.failed', 'disk'] } };
  for (const width of [80, 40]) {
    t = await drawTest(<Box dir="column" width={width}><Tile tile={tile} sources={src} onAct={() => undefined} /></Box>, { width, height: 40 });
    const frame = await t.settle();
    for (const word of ['Shop', 'Running', 'Failed programs', '45%', 'Blog', 'cedar is off', 'the wiki', 'Choose a computer']) expect(frame, frame).toContain(word);
    expect(frame.split('Choose a computer').length, frame).toBe(2);
    t.renderer.destroy();
    t = null;
  }
});

test('the one line for a whole dashboard says all it needs, on a narrow terminal too', async () => {
  for (const width of [80, 40]) {
    t = await drawTest(<Box dir="column" width={width}><ConnectLine text="Nothing is connected yet. This dashboard needs: orders, stock" onConnect={() => undefined} /></Box>, { width, height: 24 });
    const frame = await t.settle();
    for (const word of ['Nothing is connected yet.', 'orders,', 'stock', 'Connect']) expect(frame, frame).toContain(word);
    t.renderer.destroy();
    t = null;
  }
});

test('a tile nobody has connected says what it needs and offers the choice', async () => {
  const frame = await draw(orders('own-2'), 80);
  expect(frame, frame).toContain('Connect: orders of the shop');
  expect(frame, frame).toContain('Choose a script');
});
test('a missing field is named, not drawn as 0', async () => {
  const frame = await draw(orders('own-1', 'nothing'), 80);
  expect(frame, frame).toContain('No “nothing” in the answer');
});
test('the last values stay with the reason the newer read failed', async () => {
  const frame = await draw(orders('own-9'), 80);
  expect(frame, frame).toContain('42');
  expect(frame, frame).toContain('Not reachable now');
  expect(frame, frame).toContain('Try again');
});
