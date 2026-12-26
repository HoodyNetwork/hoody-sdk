// Vitest: a dashboard that is Home. Its tiles stand among Home's cards at the theme's place, are no part of Customize, and a
// preview of it can neither be pressed nor connected.
import { answers, computerLifecycleRoute, fixtureWorld, provideDashboards, reply, type Dashboard, type DashboardRead, type FixtureRequest } from '@core';
import { scriptRoute as dashboardScriptRoute } from '@core/dashboardActions';
import { ownRoute as dashboardReadRoute } from '@core/ownData';
import { ThemeLayoutContext, type ThemeLayout } from '@kit';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!.id;
const own: Dashboard['own'] = [
  { id: 'own-1', says: 'orders of the shop', shape: 'values', every: 60 },
  { id: 'own-2', says: 'the restock script', shape: 'script', every: 'default' },
];
const tiles: NonNullable<ThemeLayout['tiles']> = [
  { id: 'tile-1', title: 'Orders today', number: { reads: { from: 'own-1', field: 'today' }, as: 'default', unit: '', before: 'none', better: 'none', line: 'none' } },
  { id: 'tile-2', title: 'Do it now', actions: { buttons: [{ do: 'script.run', on: 'own-2' }] } },
];
const kept: Dashboard = {
  id: 'home-shop', name: 'My shop', place: 'home', active: true, tiles: tiles.map((tile) => ({ tile, size: 's' as const })), own,
  connections: { 'own-1': { shape: 'values', computer: atlas, folder: 1, path: '/shop/orders' }, 'own-2': { shape: 'script', computer: atlas, folder: 1, path: '/shop/restock' } },
};
const cards = [{ block: 'home.tile-1', size: 's', params: 'default' }, { block: 'home.keys', size: 'default', params: 'default' }, { block: 'home.tile-2', size: 's', params: 'default' }];
const pagesWith = (list: typeof cards): NonNullable<ThemeLayout['pages']> => ({
  home: { views: { main: { dashboard: { variant: 'default', columns: 'default', density: 'default', slots: { header: [{ block: 'home.header', size: 'default', params: 'default' }], notice: [], lead: [], cards: list, faq: [] } }, setup: 'default' } } },
});
const layout = (over: Partial<ThemeLayout> = {}): ThemeLayout => ({
  pages: pagesWith(cards),
  density: 'default', preview: false, tiles, own, ...over,
});

const calls = { read: [] as FixtureRequest[], run: [] as FixtureRequest[] };
const rules = [
  reply(dashboardReadRoute, (req) => { calls.read.push(req); return answers.ok({ today: 42 }); }),
  reply(dashboardScriptRoute, (req) => { calls.run.push(req); return answers.ok({ ok: true }); }),
  reply(computerLifecycleRoute, answers.ok({ data: {} })),
];
const open = (value: ThemeLayout, path = '/home') => renderPage({
  ...page,
  load: async () => {
    const { default: Home } = await page.load();
    return { default: () => <ThemeLayoutContext.Provider value={value}><Home /></ThemeLayoutContext.Provider> };
  },
}, { path, rules, latency: 'instant' });

let drop = () => undefined as void;
beforeEach(() => {
  calls.read.length = 0;
  calls.run.length = 0;
  const read = { list: [kept], failed: false, open: { [kept.id]: kept } };
  drop = provideDashboards({ read: () => read, subscribe: () => () => undefined, open: () => undefined, connect: () => Promise.resolve(true), again: () => undefined });
});
afterEach(() => drop());

describe('a dashboard that is Home', () => {
  it('draws its tiles among the cards, and one press sends one call', async () => {
    await open(layout());
    expect((await screen.findAllByText('42')).length).toBeGreaterThan(0);
    const button = await screen.findByRole('button', { name: /restock/ });
    expect(calls.run).toEqual([]);
    await userEvent.click(button);
    await waitFor(() => expect(calls.run.map((r) => [r.method, r.path])).toEqual([['POST', '/shop/restock']]));
  });

  it('waits for what stands behind its tiles, and never asks to connect what may be connected', async () => {
    const show = (read: DashboardRead, again = () => undefined as void) => {
      drop();
      drop = provideDashboards({ read: () => read, subscribe: () => () => undefined, open: () => undefined, connect: () => Promise.resolve(true), again });
      return open(layout());
    };
    // Neither the list nor the document is there yet.
    for (const read of [{ list: null, failed: false, open: {} }, { list: [kept], failed: false, open: {} }]) {
      const drawn = await show(read);
      await screen.findByText('Orders today');
      expect(screen.queryByText(/^Connect:/)).toBeNull();
      expect(screen.queryByRole('button', { name: /Choose/ })).toBeNull();
      drawn.unmount();
    }
    // The read failed: it says so, and the way on reads once more.
    let asked = 0;
    await show({ list: null, failed: true, open: {} }, () => { asked += 1; });
    expect((await screen.findAllByText("Couldn't read your choices")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Connect:/)).toBeNull();
    await userEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]!);
    expect(asked).toBe(1);
    expect([calls.read, calls.run]).toEqual([[], []]);
  });

  it('asks once for a choice two tiles wait for, and stands two boxes of size m side by side', async () => {
    const [first] = tiles;
    const two = [first!, { ...first!, id: 'tile-2', title: 'Orders this week' }];
    const m = two.map((x) => ({ block: `home.${x.id}`, size: 'm', params: 'default' }));
    const show = (connections: Dashboard['connections']) => {
      const one = { ...kept, connections };
      const read: DashboardRead = { list: [one], failed: false, open: { [one.id]: one } };
      drop();
      drop = provideDashboards({ read: () => read, subscribe: () => () => undefined, open: () => undefined, connect: () => Promise.resolve(true), again: () => undefined });
      return open(layout({ tiles: two, pages: pagesWith(m) }));
    };
    // While nothing at all is connected, one line stands in place of both tiles.
    const bare = await show({});
    expect(await screen.findByText('Nothing is connected yet. Needs: orders of the shop')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Connect' })).toHaveLength(1);
    expect(screen.queryByText('Orders today')).toBeNull();
    bare.unmount();
    // Once something is, the first tile that still waits asks, and the other one says so.
    await show({ 'own-2': kept.connections['own-2']! });
    expect(await screen.findByText('Connect: orders of the shop')).toBeInTheDocument();
    expect(screen.getByText('Shown once “Orders today” is connected')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Choose a script' })).toHaveLength(1);
    expect([...document.querySelectorAll('[data-shared]')].map((x) => x.getAttribute('data-shared'))).toEqual(['2']);
  });

  it('does not list a tile in Customize', async () => {
    await open(layout(), '/home?customize=1');
    await screen.findAllByText('Orders today');
    expect(screen.getAllByText('Orders today')).toHaveLength(1);
  });

  it('a preview calls nothing of the person’s and offers neither a press nor a choice', async () => {
    for (const preview of [true, false, true]) {
      calls.read.length = 0;
      const drawn = await open(layout({ preview }));
      await screen.findAllByText('Orders today');
      if (preview) {
        // What was connected belongs to the kept dashboard, not to a preview: each tile only names what it needs.
        expect(await screen.findByText('the restock script')).toBeInTheDocument();
        expect(screen.queryByText(/^Connect: /)).toBeNull();
        expect(screen.queryByRole('button', { name: /restock|Choose/ })).toBeNull();
        expect(screen.queryByText(/Choose the script/)).toBeNull();
        expect(calls.read).toEqual([]);
      } else await screen.findByRole('button', { name: /restock/ });
      drawn.unmount();
    }
    expect(calls.run).toEqual([]);
  });

  it('a value of the Hub leads to its page, only not in a preview', async () => {
    const mail = { id: 'tile-9', title: 'Unread email', number: { reads: { hub: 'mail.unread' }, as: 'default', unit: '', before: 'none', better: 'none', line: 'none' } } as const;
    for (const preview of [false, true]) {
      const drawn = await open(layout({ preview, tiles: [mail], pages: pagesWith([{ block: 'home.tile-9', size: 'm', params: 'default' }]) }));
      await screen.findByRole('heading', { name: 'Unread email' });
      expect(screen.queryAllByRole('link', { name: 'Unread email' })).toHaveLength(preview ? 0 : 1);
      drawn.unmount();
    }
  });

  it('without tiles Home is as it was', async () => {
    await open(layout({ tiles: undefined, own: undefined }));
    // The Hub's own card of the same arrangement is there, so the page did draw.
    await screen.findByRole('heading', { level: 2, name: strings['keys.title'] });
    expect(screen.queryByText('Orders today')).toBeNull();
    expect([calls.read, calls.run]).toEqual([[], []]);
  });
});
