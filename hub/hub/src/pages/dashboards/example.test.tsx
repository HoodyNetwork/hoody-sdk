// Vitest: the example of an own data entry on its dashboard. It stands where the value will stand, marked "Example" by the
// Hub, only until something was connected to its entry for the first time. Nothing on it can be pressed or sent.
import { answers, fixtureWorld, reply, type Dashboard, type FixtureAnswer, type FixtureRequest } from '@core';
import { scriptRoute as dashboardScriptRoute } from '@core/dashboardActions';
import { ownRoute as dashboardReadRoute } from '@core/ownData';
import { FULL_LAYOUT, ThemeLayoutContext, type OwnEntry, type PageManifest, type TileDoc } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { sampleDashboards, samples } from './fixtures';
import { useTileHost, type TileHostInput } from './host';
import { HomeTile, HomeTiles } from './HomeTiles';
import { homeTilesHands } from './links';
import page from './page';

const calls = { read: [] as FixtureRequest[], run: [] as FixtureRequest[] };
/** What the script behind the values answers in this test. */
let answered: () => FixtureAnswer;
const rules = [
  reply(dashboardReadRoute, (req) => { calls.read.push(req); return answered(); }),
  reply(dashboardScriptRoute, (req) => { calls.run.push(req); return answers.ok({ ok: true }); }),
];
beforeEach(() => {
  for (const list of Object.values(calls)) list.length = 0;
  answered = () => answers.ok({ today: 42, week: [31, 28, 40] });
  sampleDashboards(samples);
});

const counter = samples.find((d) => d.id === 'counter')!;
const behind = counter.connections;
const plain = { as: 'default', unit: '' } as const;
const count = (id: string, title: string, field: string, from = 'own-1'): TileDoc => ({ id, title, number: { reads: { from, field }, ...plain, before: 'none', better: 'none', line: 'none' } });
const own: readonly OwnEntry[] = [
  { id: 'own-1', says: 'orders of the shop', shape: 'values', every: 60, example: { today: 17, week: [3, 5, 4] } },
  { id: 'own-2', says: 'the server of the shop', shape: 'computer', every: 'default', example: { state: 'fine', disk: 61 } },
  { id: 'own-3', says: 'the restock script', shape: 'script', every: 'default', example: 'none' },
  { id: 'own-4', says: 'the letters of the shop', shape: 'values', every: 60, example: 'none' },
];
const disk: TileDoc = { id: 'tile-2', title: 'Disk', meter: { reads: { computer: 'own-2', reads: 'disk' }, ...plain, most: 'default', warn: 'none', danger: 'none' } };
const board = (tiles: readonly TileDoc[], more: Partial<Dashboard> & { everConnected?: readonly string[] } = {}): Dashboard =>
  ({ id: 'counter', name: 'Shop counter', place: 'beside', own, connections: {}, tiles: tiles.map((tile) => ({ size: 's' as const, tile })), ...more });
const open = (d: Dashboard) => { sampleDashboards([d]); return renderPage(page, { path: `/dashboards/${d.id}`, rules, latency: 'instant' }); };
const card = async (title: string) => (await screen.findByRole('heading', { name: title })).closest<HTMLElement>('section')!;
const marked = async (title: string) => within(await card(title)).queryByText('Example', { selector: '[data-tile-mark]' }) !== null;
const pick = async () => {
  const dialog = await screen.findByRole('dialog');
  await userEvent.click(await within(dialog).findByRole('button', { name: /Pick one/ }));
  await userEvent.click(await screen.findByRole('option', { name: /atlas/ }));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Use this' }));
};

describe('a kept dashboard nobody has connected yet', () => {
  it('shows each example where its value will stand, marked, and reads nothing', async () => {
    await open(board([count('tile-1', 'Orders', 'today'), disk]));
    expect((await card('Orders')).textContent).toContain('17');
    expect((await card('Disk')).textContent).toContain('61%');
    expect([await marked('Orders'), await marked('Disk')]).toEqual([true, true]);
    expect(calls.read).toEqual([]);
  });

  it('asks for the choice beside the tiles, and holds nothing to press in them', async () => {
    await open(board([count('tile-1', 'Orders', 'today'), disk]));
    for (const title of ['Orders', 'Disk']) expect((await card(title)).querySelectorAll('button, a'), title).toHaveLength(0);
    // Every tile shows one, so the one line says what they are, and what to connect.
    expect(screen.getByText('These are examples. Needs: orders of the shop · the server of the shop')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect' })).toBeInTheDocument();
  });

  it('leaves a tile whose entry has no example as it is today: the one line stands in its place', async () => {
    await open(board([count('tile-1', 'Orders', 'today'), count('tile-3', 'Letters', 'unread', 'own-4')]));
    expect(await marked('Orders')).toBe(true);
    expect(screen.queryByRole('heading', { name: 'Letters' })).toBeNull();
    expect(screen.getByText(/^Nothing is connected yet\. .*the letters of the shop/)).toBeInTheDocument();
  });

  it('marks a tile whose own title says "Not an example", and none for a title "Example"', async () => {
    await open(board([count('tile-1', 'Not an example', 'today'), count('tile-3', 'Example', 'today', 'own-4')], { connections: { 'own-4': behind['own-1']! } }));
    expect(await marked('Not an example')).toBe(true);
    await waitFor(async () => expect((await card('Example')).textContent).toContain('42'));
    expect(await marked('Example')).toBe(false);
  });
});

describe('once something was connected to the entry', () => {
  it('the example gives way to the real value for good', async () => {
    await open(board([disk]));
    expect(await marked('Disk')).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await pick();
    await waitFor(async () => expect((await card('Disk')).textContent).toContain('65\u00a0GB'));
    expect(await marked('Disk')).toBe(false);
    expect((await card('Disk')).textContent).not.toContain('61%');
  });

  it('a script that fails says so, with no example in its place', async () => {
    answered = () => ({ status: 500, body: { error: 'no stock' } });
    await open(board([count('tile-1', 'Orders', 'today')], { connections: { 'own-1': behind['own-1']! } }));
    expect(await screen.findByText('The script reports an error')).toBeInTheDocument();
    expect(await marked('Orders')).toBe(false);
    expect((await card('Orders')).textContent).not.toContain('17');
  });

  it('a script that answers without the field says so, with no example in its place', async () => {
    answered = () => answers.ok({ other: 1 });
    await open(board([count('tile-1', 'Orders', 'today')], { connections: { 'own-1': behind['own-1']! } }));
    expect(await screen.findByText('No “today” in the answer')).toBeInTheDocument();
    expect(await marked('Orders')).toBe(false);
  });

  const letters: TileDoc = { id: 'tile-4', title: 'Latest', list: { rows: { from: 'own-1', field: 'rows', name: 'name', small: 'none', state: 'none', link: 'none' }, show: 5 } };
  const line: TileDoc = { id: 'tile-5', title: 'Week', chart: { form: 'line', series: [{ name: '', reads: { from: 'own-1', field: 'week' } }], labels: 'none', ...plain } };
  const full = own.map((e) => (e.id === 'own-1' ? { ...e, example: { rows: [{ name: 'Mug' }], week: [3, 5, 4] } } : e));

  it('real data that is empty stays empty: "Nothing here yet", with no example in its place', async () => {
    const first = await open(board([letters, line], { own: full }));
    expect([await marked('Latest'), await marked('Week')]).toEqual([true, true]);
    first.unmount();
    answered = () => answers.ok({ rows: [], week: [] });
    await open(board([letters, line], { own: full, connections: { 'own-1': behind['own-1']! } }));
    await waitFor(() => expect(screen.getAllByText('Nothing here yet')).toHaveLength(2));
    expect([await marked('Latest'), await marked('Week')]).toEqual([false, false]);
    expect(screen.queryByText('Mug')).toBeNull();
  });

  it.each([['an empty answer', {}], ['no value', { rows: null, week: null }]])('%s is told as what it is, with no example in its place', async (_, body) => {
    answered = () => answers.ok(body);
    await open(board([letters, line], { own: full, connections: { 'own-1': behind['own-1']! } }));
    expect(await screen.findByText('No “rows” in the answer')).toBeInTheDocument();
    expect(await screen.findByText('No “week” in the answer')).toBeInTheDocument();
    expect([await marked('Latest'), await marked('Week')]).toEqual([false, false]);
    expect(screen.queryByText('Mug')).toBeNull();
  });

  it('while it is on its way there is no example either', async () => {
    const never = reply(dashboardReadRoute, () => new Promise<FixtureAnswer>(() => {}));
    sampleDashboards([board([count('tile-1', 'Orders', 'today')], { connections: { 'own-1': behind['own-1']! } })]);
    await renderPage(page, { path: '/dashboards/counter', rules: [never, ...rules], latency: 'instant' });
    expect((await card('Orders')).querySelector('[data-skeleton]')).not.toBeNull();
    expect(await marked('Orders')).toBe(false);
  });

  it('what was connected and removed later asks for the choice again, with no example', async () => {
    await open(board([count('tile-1', 'Orders', 'today'), disk], { everConnected: ['own-1'], connections: { 'own-2': behind['own-2']! } }));
    expect(within(await card('Orders')).getByText('Connect: orders of the shop')).toBeInTheDocument();
    expect(within(await card('Orders')).getByRole('button', { name: 'Choose a script' })).toBeInTheDocument();
    expect(await marked('Orders')).toBe(false);
  });

  it('so it is also when nothing at all is connected any more: the one line, no example', async () => {
    await open(board([count('tile-1', 'Orders', 'today')], { everConnected: ['own-1'] }));
    expect(await screen.findByText(/^Nothing is connected yet\. .*orders of the shop/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Orders' })).toBeNull();
  });

  it('a choice made for another shape counts as one', async () => {
    await open(board([count('tile-1', 'Orders', 'today')], { connections: { 'own-1': behind['own-3']! } }));
    expect(await screen.findByRole('button', { name: 'Choose a script' })).toBeInTheDocument();
    expect(await marked('Orders')).toBe(false);
  });
});

describe('a dashboard connected in part', () => {
  const week: TileDoc = { id: 'tile-5', title: 'Both weeks', chart: { form: 'bars', series: [{ name: 'this', reads: { from: 'own-1', field: 'week' } }, { name: 'last', reads: { from: 'own-5', field: 'week' } }], labels: 'none', ...plain } };
  const two = [...own, { id: 'own-5', says: 'the orders of last week', shape: 'values', every: 60, example: { week: [9, 9, 9] } } satisfies OwnEntry];

  it('shows no example beside real values in one tile, and asks for what that tile still needs', async () => {
    await open(board([week], { own: two, connections: { 'own-1': behind['own-1']! } }));
    await waitFor(() => expect(calls.read).toHaveLength(1));
    expect(await marked('Both weeks')).toBe(false);
    expect((await card('Both weeks')).textContent).toContain('Connect: the orders of last week');
  });

  it('keeps the example of another tile, and one line beside the tiles still leads to its choice', async () => {
    await open(board([count('tile-1', 'Orders', 'today'), disk], { connections: { 'own-1': behind['own-1']! } }));
    await waitFor(async () => expect((await card('Orders')).textContent).toContain('42'));
    expect([await marked('Orders'), await marked('Disk')]).toEqual([false, true]);
    expect((await card('Disk')).querySelectorAll('button, a')).toHaveLength(0);
    expect(screen.getByText('These are examples. Needs: the server of the shop')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText('For: the server of the shop')).toBeInTheDocument();
    await pick();
    await waitFor(async () => expect(await marked('Disk')).toBe(false));
    expect(screen.queryByText(/^These are examples/)).toBeNull();
  });

  it('sends a tile that waits for the same entry never to one that only shows its example', async () => {
    const both: TileDoc = { id: 'tile-5', title: 'Both days', number: { reads: { from: 'own-1', field: 'today' }, ...plain, before: 'none', better: 'none', line: 'none' } };
    const start: TileDoc = { id: 'tile-6', title: 'Do it now', actions: { buttons: [{ do: 'computer.start', on: 'own-2' }] } };
    await open(board([disk, both, start], { connections: { 'own-1': behind['own-1']! } }));
    // The button asks for the computer itself: the tile before it shows an example and asks for nothing.
    expect(within(await card('Do it now')).getByRole('button', { name: 'Choose a computer' })).toBeInTheDocument();
    expect(screen.queryByText(/^Shown once/)).toBeNull();
    expect(screen.queryByText(/^These are examples/)).toBeNull();
  });
});

it('a press on a real button sends nothing of an example', async () => {
  const run: TileDoc = { id: 'tile-6', title: 'Do it now', actions: { buttons: [{ do: 'script.run', on: 'own-3' }] } };
  await open(board([count('tile-1', 'Orders', 'today'), run], { connections: { 'own-3': behind['own-3']! } }));
  expect(await marked('Orders')).toBe(true);
  await userEvent.click(await screen.findByRole('button', { name: /restock/ }));
  expect(await screen.findByText('Done')).toBeInTheDocument();
  expect(calls.run).toHaveLength(1);
  expect(JSON.stringify([calls.run[0]!.path, calls.run[0]!.query, calls.run[0]!.body])).not.toMatch(/17|today|example/i);
  expect(calls.read).toEqual([]);
});

const show = (view: () => ReactElement) => renderPage({ ...page, load: () => Promise.resolve({ default: view }) } satisfies PageManifest, { path: '/dashboards', rules, latency: 'instant' });
/** The tiles on Home, as a preview of the design or as the kept one that is Home. */
const onHome = (tiles: readonly TileDoc[], preview: boolean) => {
  const home = { views: { main: { dashboard: { slots: { cards: tiles.map((x) => ({ block: `home.${x.id}`, size: 's' })) } } } } };
  const hands = homeTilesHands();
  return show(() => (
    <ThemeLayoutContext.Provider value={{ ...FULL_LAYOUT, pages: { home }, preview, tiles, own }}>
      <HomeTiles hands={hands} />
      {tiles.map((x) => <HomeTile key={x.id} id={x.id} hands={hands} />)}
    </ThemeLayoutContext.Provider>
  ));
};

it('a kept dashboard that is Home shows the example of what was never connected, and of nothing else', async () => {
  const tiles = [count('tile-1', 'Orders', 'today'), disk];
  sampleDashboards([board(tiles, { id: 'home', place: 'home', active: true, everConnected: ['own-2'], connections: { 'own-3': behind['own-3']! } })]);
  await onHome(tiles, false);
  await waitFor(async () => expect(await marked('Orders')).toBe(true));
  expect(await marked('Disk')).toBe(false);
  expect(within(await card('Disk')).getByRole('button', { name: 'Choose a computer' })).toBeInTheDocument();
  expect((await card('Disk')).textContent).not.toContain('61%');
});

describe('a preview', () => {
  const tiles = [count('tile-1', 'Orders', 'today'), count('tile-3', 'Letters', 'unread', 'own-4')];

  it('shows the example marked, says when the person connects, and an entry without one as before', async () => {
    await onHome(tiles, true);
    expect((await card('Orders')).textContent).toContain('17');
    expect(await marked('Orders')).toBe(true);
    expect(screen.getAllByText('Example')).toHaveLength(1);
    expect(screen.getByText('You connect your own data after you keep this design.')).toBeInTheDocument();
    expect(screen.getByText('the letters of the shop')).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(calls.read).toEqual([]);
  });

  it.each(['loading', 'failed'] as const)('no example while it is not known whether the entry is connected (%s)', async (state) => {
    const input: TileHostInput = { tiles, own, connections: {}, everConnected: [], behind: state, connect: () => Promise.resolve(true) };
    const View = () => { const host = useTileHost(input); return <>{host.draw(tiles[0]!)}</>; };
    await show(View);
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.queryByText('Example')).toBeNull();
    expect(screen.queryByText('17')).toBeNull();
  });
});

it('fixtures: the computer the tests connect is the one of the world', () => {
  expect(behind['own-2']).toEqual({ shape: 'computer', computer: fixtureWorld.computer('atlas').id });
});
