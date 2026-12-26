// Worked dashboards: whole documents the reader accepts, each with the wish it answers. For a designer (the panel's
// prompt, the agent's `examples`) and for tests and sample pictures. Built from the Full Hub's own Home (documents.ts
// fullPages), so every block the catalogue requires is there and a catalogue change cannot leave one stale.
// tiles.test.ts reads each one in both modes.
import { HOODY_SEEDS } from '../derive';
import { CURRENT, type SizeClass } from './catalogue';
import { fullPages } from './documents';
import { lookFromV1 } from './seeds';
import type { OwnEntry, Tile } from './tiles';
import { copyJson, type Json } from './walk';

export interface DashboardExample {
  id: string;
  /** Where the wish wants it: a page of its own, that page without the menu, or in Home's place. Kept beside a document, never in it. */
  place: 'beside' | 'screen' | 'home';
  /** Model-facing English, never shown to a person. */
  wish: string;
  /** The words it is found by, in place of those of its wish: for an example that shows a form and not its contents. */
  words?: string;
  doc: Json;
}

interface Parts {
  name: string;
  reason: string;
  /** The cards slot of Home in order: a tile id, or a card of the Hub as its block id. */
  cards: readonly (readonly [string, SizeClass])[];
  tiles: readonly Tile[];
  own: readonly OwnEntry[];
  columns?: 1 | 2 | 3 | 4;
  density?: 'normal' | 'compact';
  look?: Json;
  nav?: Json;
}

/** A theme whose Home is the given cards; the menu and the look are the account's own unless given, every other page is. Home keeps its
 *  lead (Needs you and the states that must always show) and leaves out the welcome, the greeting strip and the FAQ. */
export function dashboard(p: Parts): Json {
  const home = copyJson(fullPages(CURRENT).home!) as unknown as { views: { main: { dashboard: { variant: string; columns: Json; density: Json; slots: Record<string, Json[]> }; setup: Json } } };
  home.views.main.setup = 'default';
  const dash = home.views.main.dashboard;
  const out = ['home.start', 'home.welcome', 'home.ask'];
  dash.variant = 'ordered';
  dash.columns = p.columns ?? 'default';
  dash.density = p.density ?? 'default';
  dash.slots.lead = dash.slots.lead!.filter((x) => !out.includes((x as { block: string }).block));
  dash.slots.faq = [];
  dash.slots.cards = p.cards.map(([id, size]) => ({ block: id.includes('.') ? id : `home.${id}`, size, params: 'default' }));
  const pages: Record<string, Json> = Object.fromEntries(CURRENT.pageIds.map((id) => [id, 'default']));
  pages.home = home as unknown as Json;
  return {
    v: 3,
    cv: CURRENT.cv,
    name: p.name,
    reason: p.reason,
    look: p.look ?? 'account',
    nav: p.nav ?? 'account',
    layout: { shell: 'default', tokens: 'default', density: 'default', pages },
    tiles: p.tiles as unknown as Json,
    own: p.own.map((o) => ({ ...o, example: o.example ?? 'none' })) as unknown as Json,
  };
}

/** A tile; its title is the person's own words, as a designer writes them, in no language table. */
type Does<T> = T extends unknown ? Omit<T, 'id' | 'title'> : never;
const tile = (n: number, title: string, does: Does<Tile>) => ({ id: `tile-${n}`, title, ...does }) as Tile;

// Every own entry of the shapes that can have one carries an example: small plausible values with each field its tiles read, for
// the time before the person connects it (tiles.test.ts holds that).

/** A shop: one script feeds four tiles, the server is a computer the person picks, the Bots come from the Hub. The week
 *  leads as a chart that names its days (an `l` followed by two `s` stands beside them), the server is one line, the rest
 *  is below. */
const shop = (): Json =>
  dashboard({
    name: 'My shop',
    reason: 'Orders first, then the rest.',
    columns: 4,
    cards: [['tile-1', 'l'], ['tile-2', 's'], ['tile-3', 's'], ['tile-4', 'full'], ['tile-5', 'm'], ['tile-6', 'm']],
    tiles: [
      tile(1, 'Orders this week', { chart: { form: 'bars', series: [{ name: '', reads: { from: 'own-1', field: 'orders_week' } }], labels: { from: 'own-1', field: 'days' }, as: 'default', unit: '' } }),
      tile(2, 'Orders today', { number: { reads: { from: 'own-1', field: 'orders_today' }, as: 'number', unit: '', before: { from: 'own-1', field: 'orders_yesterday' }, better: 'up', line: 'none' } }),
      tile(3, 'Sales today', { number: { reads: { from: 'own-1', field: 'sales_today' }, as: 'money', unit: 'EUR', before: 'none', better: 'up', line: 'none' } }),
      tile(4, 'Shop server', { state: { reads: { computer: 'own-2', reads: 'state' }, says: 'none' } }),
      tile(5, 'Last orders', {
        table: {
          rows: { from: 'own-1', field: 'last_orders' },
          columns: [
            { head: 'Order', field: 'no', as: 'text', unit: '' },
            { head: 'Total', field: 'total', as: 'money', unit: 'EUR' },
            { head: 'Time', field: 'at', as: 'time', unit: '' },
          ],
          show: 10,
        },
      }),
      tile(6, 'My Bots', { list: { rows: { hub: 'bots' }, show: 5 } }),
    ],
    own: [
      {
        id: 'own-1', says: 'shop orders', shape: 'values', every: 60,
        example: { orders_today: 14, orders_yesterday: 11, orders_week: [9, 12, 8, 15, 10, 11, 14], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], sales_today: 512.4, last_orders: [{ no: 'A-14', total: 39.9, at: '10:42' }, { no: 'A-13', total: 18.5, at: '10:15' }] },
      },
      { id: 'own-2', says: 'shop computer', shape: 'computer', every: 'default', example: { state: 'fine' } },
    ],
  });

/** A developer: both computers in one tile, a row for each, so their values stand one under the other; the programs of each
 *  below; dense, dark by day too. */
const developer = (): Json =>
  dashboard({
    name: 'Machines',
    reason: 'Two computers, a row for each, dark: load, programs and what is unread.',
    columns: 4,
    density: 'compact',
    look: lookFromV1({ ...HOODY_SEEDS, colours: { light: HOODY_SEEDS.colours.dark, dark: HOODY_SEEDS.colours.dark } }),
    cards: [['tile-1', 'full'], ['tile-2', 'm'], ['tile-3', 'm'], ['tile-4', 'full']],
    tiles: [
      tile(1, 'My two computers', { computers: { rows: [{ name: 'Build', computer: 'own-1' }, { name: 'Live', computer: 'own-2' }], reads: ['cpu', 'memory', 'disk'] } }),
      tile(2, 'Programs on the build computer', { list: { rows: { computer: 'own-1', reads: 'programs' }, show: 8 } }),
      tile(3, 'Programs on the live computer', { list: { rows: { computer: 'own-2', reads: 'programs' }, show: 8 } }),
      tile(4, 'Unread notifications', { number: { reads: { hub: 'notifications.unread' }, as: 'default', unit: '', before: 'none', better: 'down', line: 'none' } }),
    ],
    own: [
      { id: 'own-1', says: 'build computer', shape: 'computer', every: 30, example: { cpu: 64, memory: 71, disk: 48, programs: [{ name: 'builder', state: 'fine' }, { name: 'tests', state: 'down' }] } },
      { id: 'own-2', says: 'live computer', shape: 'computer', every: 30, example: { cpu: 18, memory: 42, disk: 35, programs: [{ name: 'website', state: 'fine' }, { name: 'database', state: 'fine' }] } },
    ],
  });

/** Someone new to computers: the largest letters, a short menu, three large buttons, nothing to connect. It replaces Home. */
const beginner = (): Json => {
  const entry = (id: string) => ({ id, label: 'default', icon: 'default' });
  return dashboard({
    name: 'Easy Hub',
    reason: 'Big letters and only chat, email and help.',
    columns: 2,
    look: lookFromV1({ ...HOODY_SEEDS, type: { ...HOODY_SEEDS.type, scale: 1.25 }, density: 'roomy' }),
    nav: {
      groups: [{ label: 'default', entries: ['home', 'ai', 'mail', 'guide', 'account'].map(entry) }],
      more: 'drawer',
      drawerCols: 'auto',
      tabs: ['home', 'ai', 'mail', 'guide'],
      marks: { bots: 'row', counts: 'number' },
    },
    cards: [['tile-1', 'full']],
    tiles: [
      tile(1, 'Where do you want to go?', { links: { links: [{ name: 'Chat', to: { open: 'ai' } }, { name: 'Email', to: { open: 'mail' } }, { name: 'Help', to: { open: 'guide' } }] } }),
    ],
    own: [],
  });
};

/** A screen on a wall: no menu, the largest letters, four tiles of half a row each, all from one script. */
const wall = (): Json =>
  dashboard({
    name: 'Pool entrance',
    reason: 'What a guest at the door wants to know, in the largest letters.',
    columns: 4,
    look: lookFromV1({ ...HOODY_SEEDS, type: { ...HOODY_SEEDS.type, scale: 1.25 } }),
    cards: [['tile-1', 'm'], ['tile-2', 'm'], ['tile-3', 'm'], ['tile-4', 'm']],
    tiles: [
      tile(1, 'Pool', { state: { reads: { from: 'own-1', field: 'pool_open' }, says: 'none' } }),
      tile(2, 'People inside', { number: { reads: { from: 'own-1', field: 'people_inside' }, as: 'number', unit: '', before: 'none', better: 'none', line: 'none' } }),
      tile(3, 'Free lockers', { number: { reads: { from: 'own-1', field: 'lockers_free' }, as: 'number', unit: '', before: 'none', better: 'none', line: 'none' } }),
      tile(4, 'Water', { number: { reads: { from: 'own-1', field: 'water_degrees' }, as: 'number', unit: '°C', before: 'none', better: 'none', line: 'none' } }),
    ],
    own: [{ id: 'own-1', says: 'swimming pool', shape: 'values', every: 60, example: { pool_open: 'Open', people_inside: 38, lockers_free: 74, water_degrees: 26.5 } }],
  });

export function dashboardExamples(): DashboardExample[] {
  return [
    { id: 'shop', place: 'beside', wish: 'My shop: orders today and through the week, sales, how the server is, the last ten orders, and my Bots', doc: shop() },
    { id: 'developer', place: 'beside', wish: 'Processor, memory and disk of my two computers, a row for each, their programs and what is unread, dense and always dark', doc: developer() },
    { id: 'beginner', place: 'home', wish: 'My mother uses this. Big letters, only chat, mail and help', doc: beginner() },
    { id: 'wall', place: 'screen', wish: 'A screen on the wall at the entrance of a swimming pool, read from afar: whether it is open, people inside, free lockers, water temperature', words: 'wall screen tv television lobby afar metres meters', doc: wall() },
  ];
}
