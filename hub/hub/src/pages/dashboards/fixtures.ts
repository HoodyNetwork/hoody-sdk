// Sample dashboards for hub:dev, pictures and tests. Three are the worked example documents, whole (kit/theme/v3/examples.ts):
// a shop, a developer's two computers, a beginner's big letters. Beside them: one with every way a tile is fed and its
// buttons, one for a wall, and one nobody has connected yet. Names come from the fixture world.
import {
  answers, botsListRoute, computerStatsRoute, containersRoute, defineFixtures, fixtureWorld, mailSummaryRoute,
  notificationSummaryRoute, placedTiles, programRoutes, provideDashboards, reply, type Dashboard, type DashboardRead, type DashboardRow, type FixtureRule, type OwnConnection, type OwnConnections,
} from '@core';
import { scriptRoute as dashboardScriptRoute } from '@core/dashboardActions';
import { ownRoute as dashboardReadRoute } from '@core/ownData';
import type { OwnEntry, TileDoc } from '@kit';
import { dashboardExamples } from '@kit/theme/v3/examples';
import green from './sampleLook.json';

const atlas = fixtureWorld.computer('atlas').id;
const cedar = fixtureWorld.computer('cedar').id;

/** A worked example as the store hands it to the page: the document's own parts, and what stands behind its entries. */
function example(id: string, connections: OwnConnections): Dashboard {
  const x = dashboardExamples().find((e) => e.id === id)!;
  const doc = x.doc as unknown as { name: string; reason: string; look: Dashboard['look']; layout: { pages: { home: unknown } }; tiles: readonly TileDoc[]; own: readonly OwnEntry[] };
  return { id, name: doc.name, reason: doc.reason, place: x.place, look: doc.look, own: doc.own, connections, ...placedTiles(doc.layout.pages.home, doc.tiles) };
}
const shop = example('shop', { 'own-1': { shape: 'values', computer: atlas, folder: 1, path: '/shop/orders' }, 'own-2': { shape: 'computer', computer: atlas } });
const developer = example('developer', { 'own-1': { shape: 'computer', computer: atlas }, 'own-2': { shape: 'computer', computer: cedar } });
const beginner = example('beginner', {});
const pool: Dashboard = { ...example('wall', { 'own-1': { shape: 'values', computer: atlas, folder: 1, path: '/pool/now' } }), id: 'pool' };

const own = (field: string) => ({ from: 'own-1', field });
const plain = { as: 'default', unit: '' } as const;
const counter: Dashboard = {
  id: 'counter',
  name: 'Shop counter',
  place: 'beside',
  columns: 4,
  own: [
    { id: 'own-1', says: 'orders of the shop', shape: 'values', every: 60 },
    { id: 'own-2', says: 'the server of the shop', shape: 'computer', every: 'default' },
    { id: 'own-3', says: 'the restock script', shape: 'script', every: 'default' },
  ],
  connections: {
    'own-1': { shape: 'values', computer: atlas, folder: 1, path: '/shop/orders' },
    'own-2': { shape: 'computer', computer: atlas },
    'own-3': { shape: 'script', computer: atlas, folder: 1, path: '/shop/restock' },
  },
  tiles: [
    { size: 's', tile: { id: 'tile-1', title: 'Orders today', number: { reads: own('orders_today'), ...plain, before: own('orders_yesterday'), better: 'up', line: own('orders_week') } } },
    { size: 's', tile: { id: 'tile-2', title: 'Sales today', number: { reads: own('sales_today'), as: 'money', unit: 'EUR', before: 'none', better: 'up', line: 'none' } } },
    { size: 's', tile: { id: 'tile-3', title: 'Shop server', state: { reads: { computer: 'own-2', reads: 'state' }, says: 'none' } } },
    { size: 's', tile: { id: 'tile-4', title: 'Disk', meter: { reads: { computer: 'own-2', reads: 'disk' }, ...plain, most: 'default', warn: 75, danger: 90 } } },
    { size: 'l', tile: { id: 'tile-5', title: 'Orders this week', chart: { form: 'bars', series: [{ name: '', reads: own('orders_week') }], labels: own('week_days'), ...plain } } },
    { size: 's', tile: { id: 'tile-6', title: 'Do it now', actions: { buttons: [{ do: 'script.run', on: 'own-3' }, { do: 'computer.restart', on: 'own-2' }, { do: 'computer.files', on: 'own-2' }] } } },
    { size: 'm', tile: { id: 'tile-7', title: 'Latest orders', table: { rows: own('last_orders'), show: 5, columns: [
      { head: 'Order', field: 'no', as: 'text', unit: '' },
      { head: 'Total', field: 'total', as: 'money', unit: 'EUR' },
      { head: 'State', field: 'state', as: 'state', unit: '' },
    ] } } },
    { size: 'm', tile: { id: 'tile-8', title: 'Your Bots', list: { rows: { hub: 'bots' }, show: 5 } } },
  ],
};
// Its look (green, round, larger type) is data, as in a stored document: the pictures show a page that differs from the Hub.
const wall: Dashboard = { ...counter, id: 'wall', name: 'Shop wall', place: 'screen', look: green, tiles: counter.tiles.slice(0, 5) };
/** The shapes a page of its own gives its tiles: every kind of strip, and a number with its line as the lead of two small ones. */
const day: Dashboard = {
  ...counter,
  id: 'day',
  name: 'Shop day',
  tiles: [
    { size: 'full', tile: { id: 'tile-1', title: 'Bots waiting for you', number: { reads: { hub: 'bots.waiting' }, ...plain, before: 'none', better: 'none', line: 'none' } } },
    { size: 'l', tile: { id: 'tile-2', title: 'Orders today', number: { reads: own('orders_today'), ...plain, before: own('orders_yesterday'), better: 'up', line: own('orders_week') } } },
    { size: 's', tile: { id: 'tile-3', title: 'Sales today', number: { reads: own('sales_today'), as: 'money', unit: 'EUR', before: 'none', better: 'up', line: 'none' } } },
    { size: 's', tile: { id: 'tile-4', title: 'Disk', meter: { reads: { computer: 'own-2', reads: 'disk' }, ...plain, most: 'default', warn: 75, danger: 90 } } },
    { size: 'full', tile: { id: 'tile-5', title: 'Shop server', state: { reads: { computer: 'own-2', reads: 'state' }, says: 'none' } } },
    { size: 'full', tile: { id: 'tile-6', title: 'Do it now', actions: { buttons: [{ do: 'script.run', on: 'own-3' }, { do: 'computer.restart', on: 'own-2' }] } } },
    { size: 'full', tile: { id: 'tile-7', title: 'Closing', note: { text: 'Count the till, lock the back door, and leave the light in the window on.' } } },
  ],
};
const received: Dashboard = { ...counter, id: 'received', name: 'Shop of a friend', connections: {} };
/** The same before anything is connected, its maker's examples in the tiles. */
const examples: Dashboard = {
  ...received,
  id: 'examples',
  name: 'Shop with examples',
  own: [
    { ...received.own[0]!, example: {
      orders_today: 12, orders_yesterday: 9, sales_today: 240.5, orders_week: [8, 11, 7, 13, 10, 9, 12], week_days: ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
      last_orders: [{ no: 'A-12', total: 24.9, state: 'waiting' }, { no: 'A-11', total: 61, state: 'ok' }, { no: 'A-10', total: 9.5, state: 'ok' }],
    } },
    { ...received.own[1]!, example: { state: 'fine', disk: 40 } },
    received.own[2]!,
  ],
};
/** Two screens on a wall whose rows are what is read from afar: four names beside a figure, and a table of ten. */
const beside: Dashboard['tiles'][number] = { size: 'm', tile: { id: 'tile-2', title: 'Wait in minutes', number: { reads: own('wait_minutes'), ...plain, before: 'none', better: 'none', line: 'none' } } };
const waiting: Dashboard = {
  ...counter,
  id: 'waiting',
  name: 'Waiting room',
  place: 'screen',
  tiles: [{ size: 'm', tile: { id: 'tile-1', title: 'Next in line', list: { rows: { ...own('next'), name: 'pet', small: 'kind', state: 'none', link: 'none' }, show: 4 } } }, beside],
};
const ten: Dashboard = {
  ...waiting,
  id: 'ten',
  name: 'Orders on the wall',
  tiles: [{ size: 'm', tile: { id: 'tile-1', title: 'Latest orders', table: { rows: own('last_orders'), show: 10, columns: [{ head: 'Order', field: 'no', as: 'text', unit: '' }, { head: 'Total', field: 'total', as: 'money', unit: 'EUR' }, { head: 'State', field: 'state', as: 'state', unit: '' }] } } }, beside],
};
/** The same as one table: a row for each website, two of them on a computer nobody has chosen yet. */
const websites: Dashboard = {
  ...counter,
  id: 'websites',
  name: 'Websites',
  own: ['shop', 'blog', 'forum'].map((x, i) => ({ id: `own-${i + 1}`, says: `The computer the ${x} runs on`, shape: 'computer', every: 60 })),
  connections: { 'own-1': { shape: 'computer', computer: atlas }, 'own-2': { shape: 'computer', computer: cedar } },
  tiles: [{ size: 'l', tile: { id: 'tile-1', title: 'My websites', computers: { rows: [{ name: 'Shop', computer: 'own-1' }, { name: 'Blog', computer: 'own-2' }, { name: 'Forum', computer: 'own-3' }, { name: 'Wiki', computer: 'own-3' }], reads: ['state', 'programs.failed', 'disk'] } } }],
};
/** One row for each website: every computer is asked for by two tiles. */
const sites: Dashboard = {
  ...received,
  id: 'sites',
  name: 'My websites',
  own: ['shop', 'blog', 'forum', 'wiki'].map((x, i) => ({ id: `own-${i + 1}`, says: `The computer the ${x} runs on`, shape: 'computer', every: 60 })),
  tiles: ['Shop', 'Blog', 'Forum', 'Wiki'].flatMap((x, i): Dashboard['tiles'] => [
    { size: 'm', tile: { id: `tile-${2 * i + 1}`, title: `${x}: failed programs`, number: { reads: { computer: `own-${i + 1}`, reads: 'programs.failed' }, ...plain, before: 'none', better: 'down', line: 'none' } } },
    { size: 'm', tile: { id: `tile-${2 * i + 2}`, title: `${x}: disk`, meter: { reads: { computer: `own-${i + 1}`, reads: 'disk' }, ...plain, most: 'default', warn: 80, danger: 90 } } },
  ]),
};

/** What the shop's script answers: every field its dashboards read. The newest order is a few minutes old. */
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const orders = {
  days: ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
  wait_minutes: 25, next: [{ pet: 'Luna', kind: 'cat' }, { pet: 'Bruno', kind: 'dog' }, { pet: 'Pip', kind: 'budgie' }, { pet: 'Hazel', kind: 'rabbit' }],
  pool_open: 'Open', people_inside: 64, lockers_free: 118, water_degrees: 27.5,
  orders_today: 42, orders_yesterday: 37, sales_today: 1893.4, orders_week: [31, 28, 40, 35, 44, 37, 42], week_days: ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
  last_orders: [
    { no: '1043', total: 59.9, at: ago(4), state: 'ok' }, { no: '1042', total: 120, at: ago(11), state: 'waiting' }, { no: '1041', total: 18.5, at: ago(26), state: 'ok' },
    { no: '1040', total: 34, at: ago(41), state: 'ok' }, { no: '1039', total: 249.9, at: ago(58), state: 'ok' }, { no: '1038', total: 12.75, at: ago(73), state: 'ok' },
    { no: '1037', total: 86.2, at: ago(95), state: 'ok' }, { no: '1036', total: 45, at: ago(118), state: 'ok' }, { no: '1035', total: 7.5, at: ago(140), state: 'ok' },
    { no: '1034', total: 63.3, at: ago(171), state: 'ok' },
  ],
};
const GB = 1024 ** 3;
const use = (cpu: number, memory: number, disk: number) => ({ data: { cpu: { current_usage_percent: cpu }, memory: { usage: memory * GB, total: 8 * GB }, disk: { root: { usage: disk * GB, total: 80 * GB } } } });
const program = (id: number, name: string, status: 'running' | 'stopped' | 'fatal') => ({ id, name, status, states_known: true, boot: true, autorestart: 'always', hoody_kit: false, instances: [{ port: 3000 + id, status, ...(status === 'running' ? { uptime_s: 7200 } : {}) }] });
const PROGRAMS: Readonly<Record<string, readonly unknown[]>> = {
  [atlas]: [program(1, 'build-runner', 'running'), program(2, 'package-cache', 'running'), program(3, 'docs-preview', 'stopped'), program(4, 'web', 'running')],
  [cedar]: [program(1, 'web', 'running'), program(2, 'api', 'running'), program(3, 'worker', 'fatal'), program(4, 'database', 'running')],
};
const bot = (name: string, waits = false) => ({ id: name, name, realm: fixtureWorld.realm('Personal').id, pending_gate: waits ? { session_id: `session-${name}`, gate_id: `gate-${name}`, generation: 1, type: 'confirm', summary: 'Send the weekly mail?' } : null });
const BOTS: Readonly<Record<string, readonly unknown[]>> = { [atlas]: [bot('support-desk', true), bot('release-notes')], [cedar]: [bot('order-watch')] };
// Every computer of the realm runs here, so that nothing on these pages is off or left out.
const computers = fixtureWorld.computers.filter((c) => c.realm_ids.includes(fixtureWorld.realm('Personal').id)).map((c) => ({ ...c, status: 'running' }));

/** The sample store: a dashboard is there once it is opened, and a choice is kept until the page is loaded again. */
export function sampleDashboards(first: readonly Dashboard[] | null, failed = false): () => void {
  const list = first?.map(({ id, name, place, active }): DashboardRow => ({ id, name, place, ...(active ? { active } : {}) })) ?? null;
  let read: DashboardRead = { list, failed, open: {} };
  const listeners = new Set<() => void>();
  const put = (d: Dashboard) => { read = { ...read, open: { ...read.open, [d.id]: d } }; for (const l of [...listeners]) l(); };
  return provideDashboards({
    read: () => read,
    subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    open: (id) => { const d = first?.find((x) => x.id === id); if (d && !read.open[id]) put(d); },
    connect: (id: string, entry: string, to: OwnConnection) => {
      const d = read.open[id];
      if (d) put({ ...d, connections: { ...d.connections, [entry]: to } });
      return Promise.resolve(d !== undefined);
    },
    again: () => undefined,
  });
}
export const samples: readonly Dashboard[] = [shop, developer, beginner, counter, day, wall, pool, received, examples, waiting, ten, sites, websites];
sampleDashboards(samples);

const rules = (o: { read?: Parameters<typeof reply>[1]; run?: Parameters<typeof reply>[1] } = {}): FixtureRule[] => [
  reply(dashboardReadRoute, o.read ?? answers.ok(orders)),
  reply(dashboardScriptRoute, o.run ?? answers.ok({ ok: true })),
  reply(containersRoute, answers.ok({ data: { computers } })),
  reply(computerStatsRoute, (r) => answers.ok(r.path.includes(cedar) ? use(74.2, 5.6, 38) : use(31.5, 6.7, 61))),
  reply(programRoutes.overview, (r) => answers.ok({ programs: PROGRAMS[r.target?.container.id ?? ''] ?? [], features: [] })),
  reply(botsListRoute, (r) => { const items = BOTS[r.target?.container.id ?? ''] ?? []; return answers.ok({ items, suspended_count: 0, meta: { total: items.length } }); }),
  reply(mailSummaryRoute, answers.ok({ data: { mailboxes: [], unread_total: 3, sending_state: 'ok', forwarding_paused: false, domains_failing: 0, poll_seconds: 60 } })),
  reply(notificationSummaryRoute, answers.ok({ data: { unread_count: 2, is_capped: false, latest_id: null, latest_created_at: null, poll_interval_seconds: 300, bars: [] } })),
];

export default defineFixtures({
  default: 'ready',
  states: {
    ready: rules(),
    loading: rules({ read: () => new Promise<never>(() => undefined) }),
    error: rules({ read: answers.pending5xx(503) }),
    'script-fails': rules({ run: { status: 500, body: { error: 'no stock' } } }),
  },
});
