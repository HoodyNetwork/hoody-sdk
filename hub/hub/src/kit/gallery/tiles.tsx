// The dashboard tiles in the gallery: `/_kit?layout=tiles` draws every kind of tile with sample values on a dashboard's
// own grid, `/_kit?layout=tile-states` every way a tile can be without its value. `/_kit?layout=tile-board` draws some of them
// on the board of a dashboard, `/_kit?layout=home-tiles` the same among Home's cards. Sample answers only: nothing is read.
import { Fragment, useMemo, type ReactNode } from 'react';
import { DashboardPage, Widget } from '../layouts/Layouts';
import { WidgetFootprint, type CardFootprint } from '../layouts/footprint';
import { useStrings } from '../strings';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { ConnectLine } from '../tiles/ConnectLine';
import { Tile, type TileProps, type TileSources } from '../tiles/Tile';
import { HomeTileBoard, HomeTilePlace, TileBoard } from '../tiles/TileBoard';
import type { HubFigure, HubRow, Reading } from '../tiles/tile.read';
import { WidgetList, WidgetRow } from '../widgets/Widgets';
import strings from './tiles.strings.en.json';

/** The sample words. They stand in for what a person wrote on their own dashboard, so no language has them. */
const WORDS = {
  signups: 'Sign-ups today',
  signupsUnit: 'sign-ups',
  revenue: 'Revenue this month',
  disk: 'Disk of atlas',
  memory: 'Free memory',
  memoryUnit: 'GB',
  app: 'App',
  appSays: 'All 12 checks passed',
  week: 'Sign-ups by day',
  thisWeek: 'This week',
  lastWeek: 'Last week',
  plan: 'Plan',
  load: 'Load of atlas',
  latest: 'Latest sign-ups',
  'col.user': 'User ID',
  'col.account': 'Account',
  'col.fee': 'Fee',
  'col.when': 'When',
  'col.state': 'State',
  computers: 'Computers',
  computerName: 'atlas',
  issues: 'Open issues',
  issue1: 'The invoice shows the wrong date',
  issue2: 'Search is slow on phones',
  issue3: 'Add a dark logo',
  running: 'Running',
  stopped: 'Stopped',
  note: 'This week',
  noteText: 'The new version goes live on Monday.\nAsk Ada before changing the app’s start page.',
  links: 'Links',
  bots: 'Bots',
  docs: 'Hoody docs',
  page: 'App status',
  buttons: 'Quick actions',
  loading: 'Still loading',
  emptyList: 'Empty list',
  connect: 'Not connected',
  connectSays: 'sign-ups for the app',
  connectPage: 'Page not connected',
  asleep: 'Computer off',
  late: 'Last values kept',
  missing: 'Missing field',
  wrong: 'Wrong kind',
  refused: 'Script error',
  unreachable: 'Not reachable',
  large: 'Too large',
  part: 'One line missing',
  huge: 'A very large number',
  negative: 'Balance after costs',
  small: 'A small card',
  longTitle: 'A title that is much longer than it should ever be',
  longWord: 'Waiting for the last build to finish on the server',
} as const;
type T = (key: keyof typeof WORDS) => string;
const words: T = (key) => WORDS[key];
type Placed = { size: CardFootprint; tile: TileDoc };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const of = (from: string, field: string) => ({ from, field });
const plain = { as: 'default', unit: '' } as const;
/** A wave that looks like a day's load: the same on every draw. */
const wave = (n: number, base: number, reach: number) => Array.from({ length: n }, (_, i) => Math.round((base + reach * Math.sin(i / 9) + (reach / 3) * Math.sin(i * 1.7)) * 10) / 10);

function answers(t: T, now: number): Record<string, Reading<unknown>> {
  const ok = (v: unknown): Reading<unknown> => ({ s: 'ok', v, at: now });
  const signups = {
    today: 128, yesterday: 112, trend: [84, 91, 88, 102, 97, 112, 128], revenue: 48210.5, revenueBefore: 51800,
    days: Array.from({ length: 7 }, (_, i) => new Date(now - (6 - i) * DAY).toISOString().slice(0, 10)),
    thisWeek: [84, 91, 88, 102, 97, 112, 128], lastWeek: [72, 80, null, 95, 99, 90, 104], plan: [90, 90, 90, 100, 100, 110, 110],
    memory: 9, room: 120, state: true, says: t('appSays'),
    latest: [
      { id: '4812', who: 'Ada Lovelace', fee: 129.9, at: new Date(now - HOUR).toISOString(), state: 'ok' },
      { id: '4811', who: 'Acme client', fee: 2450, at: new Date(now - 3 * HOUR).toISOString(), state: 'pending' },
      { id: '4810', who: 'Grace Hopper', fee: 18.5, at: new Date(now - 5 * HOUR).toISOString(), state: 'failed' },
      { id: '4809', who: 'Alan Turing', fee: null, at: new Date(now - 26 * HOUR).toISOString(), state: 'ok' },
      { id: '4808', who: 'Ada Lovelace', fee: 64, at: new Date(now - 30 * HOUR).toISOString(), state: 'ok' },
    ],
    issues: [
      { title: t('issue1'), when: new Date(now - 2 * HOUR).toISOString(), state: 'failed', url: 'https://example.com/issues/12' },
      { title: t('issue2'), when: new Date(now - 9 * HOUR).toISOString(), state: 'pending', url: 'https://example.com/issues/11' },
      { title: t('issue3'), when: new Date(now - 3 * DAY).toISOString(), state: 'ok', url: 'https://example.com/issues/9' },
    ],
  };
  const odd = {
    huge: 1234567890123456, negative: -48210.55, before: -1200, text: 'soon', nothing: [], word: t('longWord'),
    a: [3, 5, 4, 8, 6, 9], names: ['A', 'B', 'C', 'D', 'E', 'F'],
  };
  return {
    'own-1': ok(signups),
    'own-2': ok({ times: Array.from({ length: 288 }, (_, i) => now - (287 - i) * 300_000), load: wave(288, 42, 24) }),
    'own-3': ok(odd),
    'own-4': { s: 'loading' },
    'own-5': { s: 'no', why: { w: 'connect', id: 'own-5', says: t('connectSays'), shape: 'values' } },
    'own-6': { s: 'no', why: { w: 'asleep', computer: 'atlas', to: '/computers' } },
    'own-7': { s: 'ok', v: signups, at: now - 2 * HOUR, late: { w: 'unreachable' } },
    'own-8': { s: 'no', why: { w: 'refused', status: 500 } },
    'own-9': { s: 'no', why: { w: 'unreachable' } },
    'own-10': { s: 'no', why: { w: 'tooLarge' } },
  };
}

function useSources(t: T): TileSources {
  const now = Date.now();
  const own = answers(t, now);
  const none = <V,>(): Reading<V> => ({ s: 'loading' });
  const number = (v: HubFigure): Reading<HubFigure> => ({ s: 'ok', v, at: now });
  const rows: readonly HubRow[] = [
    { id: 'atlas', name: 'atlas', state: 'fine', word: t('running'), to: '/computers' },
    { id: 'web-1', name: 'web-1', state: 'fine', word: t('running'), to: '/computers' },
    { id: 'db-1', name: 'db-1', word: t('stopped'), to: '/computers' },
  ];
  return {
    own: (id) => own[id] ?? none(),
    page: (id) => (id === 'own-20' ? { s: 'ok', v: { url: 'about:blank', name: t('page') }, at: now } : { s: 'no', why: { w: 'connect', id, says: t('connectSays'), shape: 'page' } }),
    number: () => number({ v: 3, form: { as: 'number', unit: '' }, most: 4 }),
    list: () => ({ s: 'ok', v: rows, at: now }),
    state: () => ({ s: 'ok', v: { state: 'fine' }, at: now }),
    computerNumber: () => number({ v: 41.2 * 1024 ** 3, form: { as: 'bytes', unit: '' }, most: 50 * 1024 ** 3 }),
    computerList: () => ({ s: 'ok', v: rows, at: now }),
    computerState: () => ({ s: 'ok', v: { state: 'fine' }, at: now }),
    button: (id, act) => {
      if (id === 'own-22') return { s: 'no', why: { w: 'connect', id, says: t('connectSays'), shape: 'script' } };
      if (act === 'script.run') return { s: 'ok', v: { name: 'my-app/backup', computer: 'atlas', can: true, last: 'done' } };
      if (act === 'computer.restart') return { s: 'ok', v: { name: 'atlas', can: true, last: 'failed' } };
      return { s: 'ok', v: { name: 'atlas', can: act !== 'computer.start', ...(act === 'computer.open' ? { to: '/computers' } : {}) } };
    },
    open: (d) => `/${d}`,
  };
}

const ready = (t: T): Placed[] => [
  { size: 's', tile: { id: 't1', title: t('signups'), number: { reads: of('own-1', 'today'), as: 'default', unit: t('signupsUnit'), before: of('own-1', 'yesterday'), better: 'up', line: of('own-1', 'trend') } } },
  { size: 's', tile: { id: 't2', title: t('revenue'), number: { reads: of('own-1', 'revenue'), as: 'money', unit: 'EUR', before: of('own-1', 'revenueBefore'), better: 'up', line: 'none' } } },
  { size: 's', tile: { id: 't3', title: t('disk'), meter: { reads: { computer: 'own-c', reads: 'disk' }, ...plain, most: 'default', warn: 75, danger: 90 } } },
  { size: 's', tile: { id: 't4', title: t('memory'), meter: { reads: of('own-1', 'memory'), as: 'number', unit: t('memoryUnit'), most: of('own-1', 'room'), warn: 25, danger: 10 } } },
  { size: 'm', tile: { id: 't5', title: t('week'), chart: { form: 'bars', series: [{ name: t('thisWeek'), reads: of('own-1', 'thisWeek') }, { name: t('lastWeek'), reads: of('own-1', 'lastWeek') }], labels: of('own-1', 'days'), ...plain } } },
  { size: 'm', tile: { id: 't6', title: t('load'), chart: { form: 'line', series: [{ name: '', reads: of('own-2', 'load') }], labels: of('own-2', 'times'), as: 'percent', unit: '' } } },
  { size: 'm', tile: { id: 't7', title: t('latest'), table: { rows: of('own-1', 'latest'), show: 4, columns: [
    { head: t('col.user'), field: 'id', as: 'text', unit: '' },
    { head: t('col.account'), field: 'who', as: 'text', unit: '' },
    { head: t('col.fee'), field: 'fee', as: 'money', unit: 'EUR' },
    { head: t('col.when'), field: 'at', as: 'time', unit: '' },
    { head: t('col.state'), field: 'state', as: 'state', unit: '' },
  ] } } },
  { size: 's', tile: { id: 't8', title: t('app'), state: { reads: of('own-1', 'state'), says: of('own-1', 'says') } } },
  { size: 's', tile: { id: 't9', title: t('note'), note: { text: t('noteText') } } },
  { size: 'm', tile: { id: 't10', title: t('issues'), list: { rows: { from: 'own-1', field: 'issues', name: 'title', small: 'when', state: 'state', link: 'url' }, show: 10 } } },
  { size: 's', tile: { id: 't11', title: t('computers'), list: { rows: { hub: 'computers' }, show: 5 } } },
  { size: 's', tile: { id: 't12', title: t('links'), links: { links: [{ name: t('bots'), to: { open: 'bots' } }, { name: t('docs'), to: { web: 'hoody.com/docs' } }] } } },
  { size: 'l', tile: { id: 't13', title: t('week'), chart: { form: 'line', series: [{ name: t('thisWeek'), reads: of('own-1', 'thisWeek') }, { name: t('lastWeek'), reads: of('own-1', 'lastWeek') }, { name: t('plan'), reads: of('own-1', 'plan') }], labels: of('own-1', 'days'), ...plain } } },
  { size: 's', tile: { id: 't14', title: t('page'), frame: { shows: 'own-20' } } },
  { size: 'm', tile: { id: 't15', title: t('buttons'), actions: { buttons: [{ do: 'computer.open', on: 'own-c' }, { do: 'computer.start', on: 'own-c' }, { do: 'computer.restart', on: 'own-c' }, { do: 'script.run', on: 'own-23' }, { do: 'script.run', on: 'own-22' }] } } },
];

const signupCount = (id: string, title: string, from: string, field = 'today'): TileDoc => ({ id, title, number: { reads: of(from, field), ...plain, before: 'none', better: 'none', line: 'none' } });
const states = (t: T): Placed[] => [
  { size: 's', tile: signupCount('s1', t('loading'), 'own-4') },
  { size: 's', tile: { id: 's2', title: t('emptyList'), list: { rows: { from: 'own-3', field: 'nothing', name: 'name', small: 'none', state: 'none', link: 'none' }, show: 5 } } },
  { size: 's', tile: signupCount('s3', t('connect'), 'own-5') },
  { size: 's', tile: { id: 's4', title: t('connectPage'), frame: { shows: 'own-21' } } },
  { size: 's', tile: signupCount('s5', t('asleep'), 'own-6') },
  { size: 's', tile: signupCount('s6', t('late'), 'own-7') },
  { size: 's', tile: signupCount('s7', t('missing'), 'own-1', 'signups.today') },
  { size: 's', tile: signupCount('s8', t('wrong'), 'own-3', 'text') },
  { size: 's', tile: signupCount('s9', t('refused'), 'own-8') },
  { size: 's', tile: signupCount('s10', t('unreachable'), 'own-9') },
  { size: 's', tile: signupCount('s11', t('large'), 'own-10') },
  { size: 's', tile: { id: 's12', title: t('part'), chart: { form: 'line', series: [{ name: t('thisWeek'), reads: of('own-3', 'a') }, { name: t('lastWeek'), reads: of('own-3', 'b') }], labels: of('own-3', 'names'), ...plain } } },
  { size: 's', tile: signupCount('s13', t('huge'), 'own-3', 'huge') },
  { size: 's', tile: { id: 's14', title: t('negative'), number: { reads: of('own-3', 'negative'), as: 'money', unit: 'USD', before: of('own-3', 'before'), better: 'up', line: 'none' } } },
  { size: 's', tile: { id: 's15', title: t('longTitle'), state: { reads: of('own-3', 'word'), says: 'none' } } },
  { size: 'xs', tile: { id: 's16', title: t('small'), number: { reads: of('own-1', 'today'), ...plain, before: of('own-1', 'yesterday'), better: 'up', line: 'none' } } },
  { size: 'xs', tile: signupCount('s17', t('connect'), 'own-5') },
  { size: 'xs', tile: signupCount('s18', t('unreachable'), 'own-9') },
];

/** Stands in for the host a dashboard's page has (pages/dashboards/host.tsx): it hands the board how a tile is drawn, and the
 *  one line over the tiles. */
function useSampleHost(docs: readonly TileDoc[]): { draw: (tile: TileDoc, shape?: TileProps['shape']) => ReactNode; drawId: (id: string) => ReactNode; line: ReactNode } {
  const sources = useSources(words);
  const draw = (tile: TileDoc, shape?: TileProps['shape']) => <Tile tile={tile} shape={shape} sources={sources} onAct={() => undefined} canAsk />;
  return { draw, drawId: (id) => draw(docs.find((x) => x.id === id)!), line: <ConnectLine text={words('connectSays')} onConnect={() => undefined} /> };
}

/** The board a dashboard is drawn with, one line over it; or, with `home`, its tiles in their places among Home's cards, one of
 *  the Hub's own cards between them. */
export function GalleryBoard({ home }: { home: boolean }) {
  const t = useStrings(strings);
  const tiles = useMemo(() => ready(words).filter((x) => BOARD.includes(x.tile.id)), []);
  const docs = useMemo(() => tiles.map((x) => x.tile), [tiles]);
  const host = useSampleHost(docs);
  const header = { title: t('title'), subtitle: t(home ? 'homeSubtitle' : 'boardSubtitle') };
  if (!home) return <TileBoard header={header} tiles={tiles} lead={host.line} draw={host.draw} />;
  const items = tiles.map((x) => ({ block: `home.${x.tile.id}`, size: x.size }));
  return (
    <DashboardPage header={header} flow="ordered" centered>
      {tiles.map(({ tile, size }, i) => (
        <Fragment key={tile.id}>
          {i === 3 && <Widget title={words('computers')} size="s" fit><WidgetList label={words('computers')}><WidgetRow label={words('computerName')} meta={words('running')} /></WidgetList></Widget>}
          <WidgetFootprint.Provider value={size}>
            <HomeTileBoard items={[...items.slice(0, 3), { block: 'home.computers', size: 's' }, ...items.slice(3)]} tiles={docs}>
              <HomeTilePlace id={tile.id} draw={host.drawId} line={{ at: docs[0]!.id, node: host.line }} />
            </HomeTileBoard>
          </WidgetFootprint.Provider>
        </Fragment>
      ))}
    </DashboardPage>
  );
}
/** Small numbers side by side, pairs of a size that share a row, and one over the whole width. */
const BOARD: readonly string[] = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't10', 't13'];

/** The tiles on a dashboard's grid: all kinds with values, or all the ways to have none. */
export function GalleryTiles({ what }: { what: 'ready' | 'states' }) {
  const t = useStrings(strings);
  const sources = useSources(words);
  return (
    <DashboardPage header={{ title: t(what === 'ready' ? 'title' : 'states'), subtitle: t(what === 'ready' ? 'subtitle' : 'statesSubtitle') }}>
      {(what === 'ready' ? ready(words) : states(words)).map(({ size, tile }) => (
        <WidgetFootprint.Provider value={size} key={tile.id}>
          <Tile tile={tile} sources={sources} onAct={() => undefined} canAsk />
        </WidgetFootprint.Provider>
      ))}
    </DashboardPage>
  );
}
