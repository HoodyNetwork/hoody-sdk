// Vitest: the Computers page's blocks follow the theme's arrangement. FULL (no theme)
// draws the ten detail tabs in today's order and every block of the table screen; a theme that orders or leaves out
// tabs gets exactly its tabs, and one that leaves out the stat strip gets none, the table and the questions kept.
import { afterEach, describe, expect, it } from 'vitest';
import { arrangementTestSeam } from '@kit';
import kitStrings from '@kit/strings.en.json';
import { renderPage, screen, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import networkStrings from './parts/Network.strings.en.json';

const TAB_NAMES: Record<string, string> = {
  overview: strings['tab.overview'], connect: strings['tab.connect'], permissions: strings['tab.permissions'], ports: strings['tab.ports'],
  desktop: strings['tab.desktop'], network: networkStrings['network.tab'], run: strings['tab.run'], programs: strings['tab.programs'],
  backups: strings['tab.backups'], storage: strings['tab.storage'],
};
const TODAY = ['overview', 'connect', 'permissions', 'ports', 'desktop', 'network', 'run', 'programs', 'backups', 'storage'];
const item = (b: string) => ({ block: b, size: 'default', params: 'default' });
const arr = (slots: Record<string, string[]>, nested: Record<string, unknown> = {}) => ({
  variant: 'default', detail: 'default', columns: 'default', density: 'default',
  slots: Object.fromEntries(Object.entries(slots).map(([s, ids]) => [s, ids.map(item)])), nested,
});
const detailWith = (tabs: string[]) => arr({ header: ['computers.detail-header'], banner: [], notice: [], tabs: tabs.map((t) => `computers.tab-${t}`), main: [], aside: [], footer: [], faq: [] });
const theme = (views: Record<string, unknown>) => ({ computers: { view: 'default', views: { computers: 'default', servers: 'default', projects: 'default', ...views } } });
const ITEM_FULL_SLOTS = { header: ['computers.header'], banner: ['computers.held'], list: ['computers.list'], detailFooter: [], faq: ['computers.faq'] };

async function detailTabs(): Promise<string[]> {
  await screen.findByRole('tab', { name: TAB_NAMES.overview ?? '' }, { timeout: 20_000 }).catch(() => undefined);
  const names = new Map(Object.entries(TAB_NAMES).map(([id, n]) => [n, id]));
  return screen.getAllByRole('tab').map((el) => names.get(el.textContent?.trim() ?? '') ?? names.get(el.getAttribute('aria-label') ?? '')).filter((x): x is string => !!x);
}

afterEach(() => arrangementTestSeam.set(null));

describe('computers: the theme arrangement (T-A)', () => {
  it('FULL: the ten detail tabs in today\'s order', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('tab', { name: TAB_NAMES.run }, { timeout: 20_000 });
    expect(await detailTabs()).toEqual(TODAY);
  }, 60_000);

  it('a theme orders the detail tabs and leaves some out: exactly its tabs, in its order', async () => {
    arrangementTestSeam.set(theme({ computers: { table: 'default', item: arr(ITEM_FULL_SLOTS, { detail: detailWith(['run', 'overview', 'ports']) }) } }));
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('tab', { name: TAB_NAMES.run }, { timeout: 20_000 });
    await waitFor(async () => expect(await detailTabs()).toEqual(['run', 'overview', 'ports']));
  }, 60_000);

  it('FULL: the computers table screen draws its stat strip and its questions', async () => {
    await renderPage(page, { path: '/computers' });
    await screen.findByRole('heading', { name: kitStrings['faq.title'] }, { timeout: 20_000 });
    expect(await screen.findByLabelText(strings['strip.label'], {}, { timeout: 20_000 })).toBeInTheDocument();
  }, 60_000);

  it('a theme that leaves out the stat strip: none draws, the list and the questions stay', async () => {
    arrangementTestSeam.set(theme({ computers: { item: 'default', table: arr({ header: ['computers.header'], notice: ['computers.held'], stats: [], table: ['computers.table'], faq: ['computers.faq'] }) } }));
    await renderPage(page, { path: '/computers' });
    await screen.findByRole('heading', { name: kitStrings['faq.title'] }, { timeout: 20_000 });
    expect(screen.queryByLabelText(strings['strip.label'])).toBeNull();
  }, 60_000);

  // The page writes the questions as is (one FAQ root over the list and its detail) and names their block; the template
  // drops them when the arrangement leaves that block out.
  it('FULL: the servers view draws its cards and its questions', async () => {
    await renderPage(page, { path: '/computers/servers' });
    await screen.findByText('Vivid Hawk', { selector: 'strong' }, { timeout: 20_000 });
    expect(await screen.findByRole('heading', { name: kitStrings['faq.title'] }, { timeout: 20_000 })).toBeInTheDocument();
  }, 60_000);

  it('a theme that leaves out the servers view\'s questions: the cards draw, no questions', async () => {
    arrangementTestSeam.set(theme({ servers: { main: arr({ header: ['computers.header'], notice: [], stats: [], table: ['computers.servers-table'], faq: [] }) } }));
    await renderPage(page, { path: '/computers/servers' });
    await screen.findByText('Vivid Hawk', { selector: 'strong' }, { timeout: 20_000 });
    expect(screen.queryByRole('heading', { name: kitStrings['faq.title'] })).toBeNull();
  }, 60_000);

  it('a theme that leaves out the servers table: the questions draw, no cards', async () => {
    arrangementTestSeam.set(theme({ servers: { main: arr({ header: ['computers.header'], notice: [], stats: [], table: [], faq: ['computers.faq'] }) } }));
    await renderPage(page, { path: '/computers/servers' });
    await screen.findByRole('heading', { name: kitStrings['faq.title'] }, { timeout: 20_000 });
    expect(screen.queryByText('Vivid Hawk', { selector: 'strong' })).toBeNull();
  }, 60_000);
});
