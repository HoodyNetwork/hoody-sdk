// Tiles and own data of a theme document: the step from catalogue version 2, the checks between a tile, its place and
// the data it reads (refused in a proposal, left out of a saved theme), the worked dashboards, and the small helpers
// the drawing uses (field names and values, state words, web links).
import { describe, expect, it } from 'vitest';
import { blockIds, blockOf, CURRENT, CV2 } from './catalogue';
import { DOCUMENT_CONTRACT } from './contract';
import { buildFull, buildSimple, fullPages } from './documents';
import { dashboard, dashboardExamples } from './examples';
import { canonicalText, normalize, readProposal, readStored, resolve, type ReadV3, type Served } from './read';
import { ACTION_IDS, ACTION_MEANINGS, ACTIONS, COMPUTER_NUMBERS, COMPUTER_READS, fieldOf, HUB_NUMBERS, isField, kindOf, OWN_IDS, OWN_SHAPES, SOURCE_MEANINGS, stateWord, TILE_IDS, TILE_KINDS, webLink, type ActionId, type OwnEntry, type OwnShape, type Tile, type TileKind } from './tiles';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const P = (d: unknown) => readProposal(JSON.stringify(d));
const S = (d: unknown) => readStored(JSON.stringify(d));
function ok(r: ReadV3) {
  if (!r.ok) throw new Error(`refused ${r.code} at ${r.path}`);
  return r as Extract<ReadV3, { ok: true }> & { value: O; canonical: O };
}
const cards = (d: O): O[] => d.layout.pages.home.views.main.dashboard.slots.cards;
const CARDS = '/layout/pages/home/views/main/dashboard/slots/cards';

const ORDERS: OwnEntry = { id: 'own-1', says: 'Orders of the shop', shape: 'values', every: 60, example: 'none' };
const SERVER: OwnEntry = { id: 'own-2', says: 'The shop server', shape: 'computer', every: 'default', example: 'none' };
const field = (name: string) => ({ from: 'own-1', field: name });
const written = { as: 'default', unit: '' } as const;
const NUMBER: Tile = { id: 'tile-1', title: 'Orders', number: { reads: field('orders'), ...written, before: 'none', better: 'none', line: 'none' } };
const CPU: Tile = { id: 'tile-2', title: 'Processor', meter: { reads: { computer: 'own-2', reads: 'cpu' }, ...written, most: 'default', warn: 80, danger: 95 } };
const doc = (tiles: Tile[], own: OwnEntry[]): O => dashboard({ name: 'Mine', reason: 'Test.', cards: tiles.map((t) => [t.id, 's']), tiles, own }) as O;
const TWO = doc([NUMBER, CPU], [ORDERS, SERVER]);

describe('from catalogue version 2 to 3', () => {
  it('version 3 is version 2 with a place on Home for each tile', () => {
    expect([...blockIds(CURRENT)].filter((id) => !blockIds(CV2).has(id))).toEqual(TILE_IDS.map((id) => `home.${id}`));
    expect(blockOf(CURRENT, 'home.tile-24')).toMatchObject({ tile: 'tile-24', at: ['main/dashboard'], slots: ['cards'], required: false });
  });
  it.each([['Full', buildFull], ['Simple', buildSimple]] as const)('%s written at version 2 reads as the one of today, without a tile', (_name, build) => {
    const old = build(CV2) as O;
    expect(old).not.toHaveProperty('tiles');
    for (const r of [ok(P(old)), ok(S(old))]) {
      expect(r.canonical).toEqual(build());
      expect(r.sourceCv).toBe(2);
      expect(r.skipped).toEqual([]);
    }
  });
  it('version 2 knows no tiles: they are refused there', () => {
    expect(P({ ...(buildFull(CV2) as O), tiles: [], own: [] })).toMatchObject({ ok: false, code: 'shape', path: '/tiles' });
  });
  it('neither the Full Hub nor a page left at "default" places a tile', () => {
    expect(JSON.stringify(fullPages(CURRENT))).not.toContain('tile-');
    expect(JSON.stringify(normalize({ ...(buildSimple() as O), layout: 'default' }, 2))).not.toContain('tile-');
  });
});

describe('the worked dashboards', () => {
  it.each(dashboardExamples().map((e) => [e.id, e.doc as O] as const))('%s is accepted, and its save reads back the same', (_id, d) => {
    const p = ok(P(d));
    expect(p.canonical).toEqual(d);
    const s = ok(readStored(canonicalText(p.canonical)));
    expect([s.canonical, s.skipped]).toEqual([p.canonical, []]);
  });
  it('between them they show Hub, computer and own data', () => {
    const text = JSON.stringify(dashboardExamples().map((e) => (e.doc as O).tiles));
    for (const key of ['"hub":', '"computer":', '"from":']) expect(text).toContain(key);
  });
  it('resolve hands the tiles and the own data on, sharing nothing with the document', () => {
    const served: Served = { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: blockIds(CURRENT) };
    const n = ok(P(TWO)).value;
    const r = resolve(n, normalize(buildFull(), CURRENT.cv), served, CURRENT, 'desktop', {});
    expect(r.tiles).toEqual([NUMBER, CPU]);
    expect(r.own).toEqual([ORDERS, SERVER]);
    r.tiles[0]!.title = 'Other';
    expect((n.tiles as O[])[0]!.title).toBe('Orders');
    expect(r.asFull).not.toContain('home');
  });
});

/** A tile with a row for each named computer; the words are the document's, so a test may write one that is refused. */
const computers = (rows: readonly (readonly [name: string, computer: string])[], reads: readonly string[]): O => ({ id: 'tile-1', title: 'My websites', computers: { rows: rows.map(([name, computer]) => ({ name, computer })), reads } });

/** A change to TWO, the refusal of a proposal, and the tiles a saved theme keeps. */
const FAULTS: readonly [name: string, change: (d: O) => void, code: string, path: string, kept: string[]][] = [
  ['a tile without a place', (d) => void cards(d).pop(), 'tile', '/tiles/1', ['tile-1']],
  ['a place without its tile', (d) => void d.tiles.pop(), 'tile', `${CARDS}/1/block`, ['tile-1']],
  ['a tile that reads an entry that is not there', (d) => void (d.tiles[0].number.reads.from = 'own-7'), 'source', '/tiles/0/number/reads/from', ['tile-2']],
  ['a value read from a computer', (d) => void (d.tiles[0].number.reads.from = 'own-2'), 'source', '/tiles/0/number/reads/from', ['tile-2']],
  ['a computer read from a script', (d) => void (d.tiles[1].meter.reads.computer = 'own-1'), 'source', '/tiles/1/meter/reads/computer', ['tile-1']],
  ['a field name with a space', (d) => void (d.tiles[0].number.reads.field = 'orders today'), 'field', '/tiles/0/number/reads/field', ['tile-2']],
  ['a fault in the second value a tile reads', (d) => void (d.tiles[0].number.line = { from: 'own-1', field: 'a..b' }), 'field', '/tiles/0/number/line/field', ['tile-2']],
  ['a chart without a series', (d) => void (d.tiles[0] = { id: 'tile-1', title: 'Week', chart: { form: 'line', series: [], labels: 'none', ...written } }), 'tile', '/tiles/0/chart/series', ['tile-2']],
  ['a frame of something that is no page', (d) => void (d.tiles[0] = { id: 'tile-1', title: 'Page', frame: { shows: 'own-1' } }), 'source', '/tiles/0/frame/shows', ['tile-2']],
  ['a tile of buttons without one', (d) => void (d.tiles[0] = { id: 'tile-1', title: 'Do', actions: { buttons: [] } }), 'tile', '/tiles/0/actions/buttons', ['tile-2']],
  ['a button for something of another shape', (d) => void (d.tiles[0] = { id: 'tile-1', title: 'Do', actions: { buttons: [{ do: 'computer.restart', on: 'own-2' }, { do: 'script.run', on: 'own-1' }] } }), 'source', '/tiles/0/actions/buttons/1/on', ['tile-2']],
  ['a link with a sign-in in front', (d) => void (d.tiles[0] = { id: 'tile-1', title: 'Links', links: { links: [{ name: 'Shop', to: { web: 'user@example.com' } }] } }), 'link', '/tiles/0/links/links/0/to/web', ['tile-2']],
  ['computers without a row', (d) => void (d.tiles[0] = computers([], ['state'])), 'tile', '/tiles/0/computers/rows', ['tile-2']],
  ['computers without a value', (d) => void (d.tiles[0] = computers([['Shop', 'own-2']], [])), 'tile', '/tiles/0/computers/reads', ['tile-2']],
  ['a row for an entry that is not there', (d) => void (d.tiles[0] = computers([['Shop', 'own-2'], ['Blog', 'own-7']], ['state'])), 'source', '/tiles/0/computers/rows/1/computer', ['tile-2']],
  ['a row for an entry that is no computer', (d) => void (d.tiles[0] = computers([['Shop', 'own-1']], ['state'])), 'source', '/tiles/0/computers/rows/0/computer', ['tile-2']],
];
describe('a tile, its place and its data agree', () => {
  it.each(FAULTS)('%s: refused in a proposal, left out of a saved theme with its place', (_name, change, code, path, kept) => {
    const d = clone(TWO);
    change(d);
    expect(P(d)).toEqual({ ok: false, code, path });
    const s = ok(S(d));
    expect(s.canonical.tiles.map((t: O) => t.id)).toEqual(kept);
    expect(cards(s.canonical).map((c) => c.block)).toEqual(kept.map((id) => `home.${id}`));
    expect(s.skipped.map((x) => x.why)).toEqual(['tile']);
    expect(ok(readStored(canonicalText(s.canonical))).skipped).toEqual([]);
  });
  // What the tile could only answer with words: refused while it is being written, kept in a theme a person has.
  const meter = (reads: Record<string, string>, as = 'default', most: unknown = 'default') => ({ id: 'tile-1', title: 'A', meter: { reads, as, unit: '', most, warn: 'none', danger: 'none' } });
  const number = (reads: Record<string, string>, as: string, unit: string) => ({ id: 'tile-1', title: 'A', number: { reads, as, unit, before: 'none', better: 'none', line: 'none' } });
  it.each([
    ['a meter on unread email without its own full length', meter({ hub: 'mail.unread' }), 'range', '/tiles/0/meter/most'],
    ['a meter on the balance without one', meter({ hub: 'account.balance' }), 'range', '/tiles/0/meter/most'],
    ['money in "euros"', number(field('sales'), 'money', 'euros'), 'text', '/tiles/0/number/unit'],
    ['money without a currency', number(field('sales'), 'money', ''), 'text', '/tiles/0/number/unit'],
    ['a money column in "$"', { id: 'tile-1', title: 'A', table: { rows: field('last'), columns: [{ head: 'Total', field: 'total', as: 'money', unit: '$' }], show: 5 } }, 'text', '/tiles/0/table/columns/0/unit'],
  ])('%s: refused in a proposal, kept in a saved theme', (_name, tile, code, path) => {
    const d = clone(TWO);
    d.tiles[0] = tile;
    if (!JSON.stringify(tile).includes('own-1')) d.own.shift();
    expect(P(d)).toEqual({ ok: false, code, path });
    const s = ok(S(d));
    expect([s.canonical.tiles[0], s.skipped]).toEqual([tile, []]);
  });
  it.each([
    ['a meter on unread email of 50', meter({ hub: 'mail.unread' }, 'default', 50)],
    ['a meter on the running computers', meter({ hub: 'computers.running' })],
    ['money in EUR', number(field('sales'), 'money', 'EUR')],
    ['the balance as money: the Hub knows its currency', number({ hub: 'account.balance' }, 'money', '')],
  ])('%s is accepted', (_name, tile) => {
    const d = clone(TWO);
    d.tiles[0] = tile;
    if (!JSON.stringify(tile).includes('own-1')) d.own.shift();
    expect(ok(P(d)).canonical.tiles[0]).toEqual(tile);
  });
  it('an entry no tile reads is refused in a proposal and only waits in a saved theme', () => {
    const d = doc([NUMBER], [ORDERS, SERVER]);
    expect(P(d)).toEqual({ ok: false, code: 'source', path: '/own/1' });
    expect(ok(S(d)).canonical.own).toEqual([ORDERS, SERVER]);
  });
  it('a source a later version took away costs its tile, not the theme; a proposal is told the id', () => {
    const d = clone(TWO);
    d.tiles[1].meter.reads.reads = 'temperature';
    expect(P(d)).toEqual({ ok: false, code: 'id', path: '/tiles/1/meter/reads/reads' });
    const s = ok(S(d));
    expect(s.canonical.tiles).toEqual([NUMBER]);
    expect(cards(s.canonical).map((c) => c.block)).toEqual(['home.tile-1']);
  });
  /** TWO with this in place of its first tile, and only the entry the rows name. */
  const named = (rows: Parameters<typeof computers>[0], reads: readonly string[]) => {
    const d = clone(TWO);
    d.tiles[0] = computers(rows, reads);
    d.own.shift();
    return d;
  };
  it('a row for each named computer: one to eight, two of them on the same entry, with one to three values in the order written', () => {
    const eight = Array.from({ length: 8 }, (_, i) => [`Site ${i + 1}`, 'own-2'] as const);
    for (const [rows, reads] of [[eight.slice(0, 1), ['disk']], [eight, ['programs.failed', 'state', 'cpu']]] as const) {
      const d = named(rows, reads);
      const p = ok(P(d));
      expect(p.canonical.tiles[0]).toEqual(d.tiles[0]);
      expect(ok(readStored(canonicalText(p.canonical))).skipped).toEqual([]);
    }
    for (const read of COMPUTER_READS) ok(P(named([['Shop', 'own-2']], [read])));
    const nine = named([...eight, ['Site 9', 'own-2']], ['state']);
    expect(P(nine)).toEqual({ ok: false, code: 'count', path: '/tiles/0/computers/rows' });
    expect(P(named([['Shop', 'own-2']], ['state', 'cpu', 'memory', 'disk']))).toEqual({ ok: false, code: 'count', path: '/tiles/0/computers/reads' });
  });
  it('a value twice or an unknown one is refused in a proposal; a saved theme loses that column alone', () => {
    for (const [reads, code] of [[['state', 'disk', 'state'], 'duplicate'], [['state', 'disk', 'temperature'], 'id']] as const) {
      const d = named([['Shop', 'own-2']], reads);
      expect(P(d)).toEqual({ ok: false, code, path: '/tiles/0/computers/reads/2' });
      const s = ok(S(d));
      expect(s.canonical.tiles[0].computers.reads).toEqual(['state', 'disk']);
      expect(s.skipped.map((x) => x.why)).toEqual([code]);
    }
    // With no value left there is nothing to show: the tile goes, the theme stays.
    expect(ok(S(named([['Shop', 'own-2']], ['temperature']))).canonical.tiles.map((t: O) => t.id)).toEqual(['tile-2']);
  });
  it('a row has a name, and the tile no word of its own about how it is written', () => {
    expect(P(named([['', 'own-2']], ['state']))).toEqual({ ok: false, code: 'text', path: '/tiles/0/computers/rows/0/name' });
    const d = named([['Shop', 'own-2']], ['disk']);
    d.tiles[0].computers.unit = 'GB';
    expect(P(d)).toMatchObject({ ok: false, code: 'shape' });
  });
  it('a tile twice in the list or in the cards is a duplicate', () => {
    const list = clone(TWO);
    list.tiles.push(clone(NUMBER));
    expect(P(list)).toEqual({ ok: false, code: 'duplicate', path: '/tiles/2' });
    const place = clone(TWO);
    cards(place).push(clone(cards(place)[0]!));
    expect(P(place)).toEqual({ ok: false, code: 'duplicate', path: `${CARDS}/2` });
  });
  it('tiles need a Home that is written out: with the account\'s layout they have no place', () => {
    for (const layout of ['account', 'default']) expect(P({ ...clone(TWO), layout })).toEqual({ ok: false, code: 'tile', path: '/tiles/0' });
  });
  it('every button of the Hub\'s list is accepted on an entry of its shape; any other word is not a button', () => {
    const shapes = [...new Set(Object.values(ACTIONS))];
    const own = shapes.map((shape, i): OwnEntry => ({ id: OWN_IDS[i]!, says: 'Mine', shape, every: 'default' }));
    const on = (id: ActionId) => own.find((o) => o.shape === ACTIONS[id])!.id;
    // Eight buttons to a tile at most.
    const tiles = [ACTION_IDS.slice(0, 8), ACTION_IDS.slice(8)].map((ids, i): Tile => ({ id: TILE_IDS[i]!, title: 'Do', actions: { buttons: ids.map((id) => ({ do: id, on: on(id) })) } }));
    expect(ok(P(doc(tiles, own))).canonical.tiles).toEqual(tiles);
    // An action's shape is the word before its dot, as the designer is told.
    for (const id of ACTION_IDS) expect(id.split('.')[0]).toBe(ACTIONS[id]);
    const d = clone(TWO);
    d.tiles[0] = { id: 'tile-1', title: 'Do', actions: { buttons: [{ do: 'computer.delete', on: 'own-2' }] } };
    d.tiles[1] = { ...clone(NUMBER), id: 'tile-2' };
    expect(P(d)).toEqual({ ok: false, code: 'id', path: '/tiles/0/actions/buttons/0/do' });
    // A button holds no text: the words are the Hub's.
    d.tiles[0].actions.buttons = [{ do: 'computer.restart', on: 'own-2', name: 'Open' }];
    expect(P(d)).toMatchObject({ ok: false, code: 'shape' });
  });
  // An own entry of the shape `script` does something: only a press may run it, so nothing that is read by itself (a
  // refresh, a preview, a check) may name one. Every place of every kind that reads own values, from the contract.
  type Node = { kind: string; keys?: Record<string, Node>; options?: Node[]; items?: Node };
  const contractTiles = (DOCUMENT_CONTRACT as unknown as { keys: { tiles: { items: { options: Node[] } } } }).keys.tiles.items.options;
  /** How many places of a contract node hold a reading of own values ({from, field}). */
  const readings = (n: Node): number => (n.keys && 'from' in n.keys ? 1 : 0) + [...Object.values(n.keys ?? {}), ...(n.options ?? []), ...(n.items ? [n.items] : [])].reduce((sum, x) => sum + readings(x), 0);
  const v = field('v');
  /** Each kind with every one of those places filled; null: the kind reads no own values. */
  const READING: Record<TileKind, Record<string, unknown> | null> = {
    number: { reads: v, ...written, before: v, better: 'up', line: v },
    meter: { reads: v, ...written, most: v, warn: 80, danger: 95 },
    chart: { form: 'line', series: [{ name: '', reads: v }], labels: v, ...written },
    table: { rows: v, columns: [{ head: 'No', field: 'no', as: 'text', unit: '' }], show: 5 },
    list: { rows: { from: 'own-1', field: 'v', name: 'n', small: 'none', state: 'none', link: 'none' }, show: 5 },
    state: { reads: v, says: v },
    computers: null, note: null, links: null, frame: null, actions: null,
  };
  /** The pointers of every {from} in a value. */
  const froms = (x: unknown, at: string): string[] =>
    typeof x !== 'object' || x === null ? [] : ['from' in x ? [`${at}/from`] : [], ...Object.entries(x).map(([key, y]) => froms(y, `${at}/${key}`))].flat();
  it.each(TILE_KINDS)('no place of a %s tile reads a script that is only run on a press', (kind) => {
    const body = READING[kind];
    const node = contractTiles.map((o) => o.keys![kind]).find(Boolean)!;
    const places = froms(body, `/tiles/0/${kind}`);
    expect(places).toHaveLength(readings(node)); // a place the contract gains must be filled above
    if (body === null) return;
    const deploy: OwnEntry = { id: 'own-2', says: 'Deploy', shape: 'script', every: 'default' };
    const press: Tile = { id: 'tile-2', title: 'Do', actions: { buttons: [{ do: 'script.run', on: 'own-2' }] } };
    const whole = doc([{ id: 'tile-1', title: 'Mine', [kind]: body } as unknown as Tile, press], [ORDERS, deploy]);
    ok(P(whole));
    for (const path of places) {
      const d = clone(whole);
      const steps = path.split('/').slice(1);
      const last = steps.pop()!;
      steps.reduce<O>((o, key) => o[key], d)[last] = 'own-2';
      expect(P(d), path).toEqual({ ok: false, code: 'source', path });
      const saved = ok(S(d)).canonical;
      expect(saved.tiles, path).toEqual([press]);
      expect(cards(saved).map((c) => c.block), path).toEqual(['home.tile-2']);
    }
  });
  it.each(OWN_SHAPES)('an entry of the shape %s has a time in `every` only when it is read by itself', (shape) => {
    const use: Record<OwnShape, Record<string, unknown>> = {
      values: { number: { reads: v, ...written, before: 'none', better: 'none', line: 'none' } },
      computer: { state: { reads: { computer: 'own-1', reads: 'state' }, says: 'none' } },
      page: { frame: { shows: 'own-1' } },
      program: { actions: { buttons: [{ do: 'program.start', on: 'own-1' }] } },
      bot: { actions: { buttons: [{ do: 'bot.write', on: 'own-1' }] } },
      script: { actions: { buttons: [{ do: 'script.run', on: 'own-1' }] } },
    };
    const at = (every: OwnEntry['every']) => doc([{ id: 'tile-1', title: 'Mine', ...use[shape] } as unknown as Tile], [{ ...ORDERS, shape, every }]);
    ok(P(at('default')));
    const timed = at(30);
    const saved = ok(S(timed));
    if (shape === 'values' || shape === 'computer') {
      expect(ok(P(timed)).canonical.own[0].every).toBe(30);
      expect(saved.canonical.own[0].every).toBe(30);
    } else {
      expect(P(timed)).toEqual({ ok: false, code: 'enum', path: '/own/0/every' });
      expect(saved.canonical.own[0].every).toBe('default');
      expect(saved.canonical.tiles).toHaveLength(1);
      expect(ok(P(saved.canonical)).canonical).toEqual(saved.canonical);
    }
  });
  it('the run button takes a script and nothing else', () => {
    for (const shape of OWN_SHAPES) {
      const d = doc([{ id: 'tile-1', title: 'Do', actions: { buttons: [{ do: 'script.run', on: 'own-1' }] } }], [{ ...ORDERS, shape, every: 'default' }]);
      expect(P(d), shape).toEqual(shape === 'script' ? expect.objectContaining({ ok: true }) : { ok: false, code: 'source', path: '/tiles/0/actions/buttons/0/on' });
    }
  });
  it('a script that is run and values that are read are never one entry', () => {
    const run: Tile = { id: 'tile-2', title: 'Do', actions: { buttons: [{ do: 'script.run', on: 'own-1' }] } };
    expect(P(doc([NUMBER, run], [ORDERS]))).toEqual({ ok: false, code: 'source', path: '/tiles/1/actions/buttons/0/on' });
    expect(P(doc([NUMBER, run], [{ ...ORDERS, shape: 'script' }]))).toEqual({ ok: false, code: 'source', path: '/tiles/0/number/reads/from' });
  });
  it('one tile cannot be two kinds, nor none', () => {
    const both = clone(TWO);
    both.tiles[0].note = { text: 'Hello' };
    expect(P(both)).toMatchObject({ ok: false, code: 'shape' });
    const none = clone(TWO);
    delete none.tiles[0].number;
    expect(P(none)).toMatchObject({ ok: false, code: 'shape' });
  });
  it('all 24 tiles fit beside every card of today\'s Home', () => {
    const tiles = TILE_IDS.map((id): Tile => ({ id, title: 'Note', note: { text: 'Hello' } }));
    const d = clone(buildFull()) as O;
    d.tiles = tiles;
    cards(d).push(...tiles.map((t) => ({ block: `home.${t.id}`, size: 'default', params: 'default' })));
    expect(cards(ok(P(d)).canonical).length).toBe(cards(buildFull() as O).length + 24);
  });
  it('a title is plain text: markup and links are refused like in every other text', () => {
    const d = clone(TWO);
    d.tiles[0].title = '<b>Orders';
    expect(P(d)).toEqual({ ok: false, code: 'code:markup', path: '/tiles/0/title' });
  });
});

describe('words and helpers', () => {
  it('every source has its line of meaning, every tile its kind', () => {
    expect(Object.keys(SOURCE_MEANINGS.hubNumber)).toEqual([...HUB_NUMBERS]);
    expect(Object.keys(SOURCE_MEANINGS.computerNumber)).toEqual([...COMPUTER_NUMBERS]);
    expect(kindOf(CPU)).toBe('meter');
    expect(Object.keys(ACTION_MEANINGS)).toEqual([...ACTION_IDS]);
    expect(TILE_KINDS).toHaveLength(11);
    expect([TILE_IDS.length, OWN_IDS.length]).toEqual([24, 8]);
  });
  const ANSWER = { orders: 42, week: [3, 1, 4], shop: { open: true }, days: [{ n: 3, at: 'Mon' }, { n: 5 }], größe: 'L' };
  it.each([
    ['orders', 42], ['shop.open', true], ['week', [3, 1, 4]], ['week.1', 1], ['days.*.n', [3, 5]], ['days.*.at', ['Mon', undefined]], ['größe', 'L'],
    ['nothing', undefined], ['shop.open.more', undefined], ['orders.*', undefined], ['toString', undefined], ['week.length', 3], ['a b', undefined], ['', undefined],
  ])('fieldOf %s', (name, want) => {
    expect(fieldOf(ANSWER, name)).toEqual(want);
  });
  it('a field name has at most five steps and one star', () => {
    expect(['a', 'a.b', 'rows.*.x', 'a_b-1', 'a.b.c.d.e'].map(isField)).toEqual([true, true, true, true, true]);
    expect(['', '.', 'a.', '.a', 'a b', 'a.*.*', 'a/b', 'a.b.c.d.e.f'].map(isField)).toEqual(Array<boolean>(8).fill(false));
  });
  it('stateWord: yes and no, the usual words in any case, and nothing for the rest', () => {
    expect([true, 'OK', ' Running '].map(stateWord)).toEqual(['fine', 'fine', 'fine']);
    expect(['warning', 'paused'].map(stateWord)).toEqual(['look', 'look']);
    expect([false, 'Failed'].map(stateWord)).toEqual(['down', 'down']);
    expect(['blue', 1, null, undefined, {}].map(stateWord)).toEqual([null, null, null, null, null]);
  });
  it('webLink: a public host and a path; never a scheme, a sign-in, a port, a query, an IP address or a computer', () => {
    expect(webLink('example.com')).toBe('https://example.com');
    expect(webLink('shop.example.co.uk/admin/orders')).toBe('https://shop.example.co.uk/admin/orders');
    for (const bad of ['', 'example', 'https://example.com', '//example.com', 'me@example.com', 'example.com:8080', 'example.com/?key=1', 'example.com/#a', '10.0.0.1', 'localhost', 'a b.com', 'example.com/a b', 'x.containers.example.com', 'x-80.node.computers.example.com/app']) expect(webLink(bad), bad).toBeNull();
  });
});
