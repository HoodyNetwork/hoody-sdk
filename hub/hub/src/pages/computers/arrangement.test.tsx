// Vitest: the Computers page's blocks follow the theme's arrangement in the browser. FULL (no theme) draws an opened
// computer's places in their order and every block of the table screen; a theme that leaves out the counts gets none, the
// computers and the questions kept; one that leaves out the questions or the servers keeps the other.
// The questions stand behind the "?" of the page's head, so its button says whether the page has them.
import { afterEach, describe, expect, it } from 'vitest';
import { arrangementTestSeam } from '@kit';
import kitStrings from '@kit/strings.en.json';
import { renderPage, screen } from '@app/testing';
import { cardOf } from './cards.testing';
import page from './page';
import strings from './strings.en.json';

const item = (b: string) => ({ block: b, size: 'default', params: 'default' });
const arr = (slots: Record<string, string[]>) => ({
  variant: 'default', detail: 'default', columns: 'default', density: 'default',
  slots: Object.fromEntries(Object.entries(slots).map(([s, ids]) => [s, ids.map(item)])), nested: {},
});
const theme = (views: Record<string, unknown>) => ({ computers: { view: 'default', views: { computers: 'default', servers: 'default', projects: 'default', ...views } } });
const LONG = { timeout: 20_000 };
const LIMIT = 60_000;
const questions = { name: kitStrings['faq.title'] };
/** The name of a server on its plate: the way to its own window. */
const SERVER = { name: 'Vivid Hawk' };

afterEach(() => arrangementTestSeam.set(null));

describe('computers: the theme arrangement (T-A)', () => {
  it('FULL: an opened computer has its places in their order, the desktop after the Overview', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('tab', { name: strings['tab.overview'] }, LONG);
    expect(screen.getAllByRole('tab').map((x) => x.textContent?.trim())).toEqual([
      strings['tab.overview'], strings['tab.desktop'], strings['place.programs'], strings['place.access'], strings['place.storage'], strings['place.settings'],
    ]);
  }, LIMIT);

  it('FULL: the computers screen draws its counts and its questions', async () => {
    await renderPage(page, { path: '/computers' });
    expect(await screen.findByRole('group', { name: strings['strip.label'] }, LONG)).toBeInTheDocument();
    expect(await screen.findByRole('button', questions, LONG)).toBeInTheDocument();
  }, LIMIT);

  it('a theme that leaves out the counts: none draws, the computers and the questions stay', async () => {
    arrangementTestSeam.set(theme({ computers: { item: 'default', table: arr({ header: ['computers.header'], notice: ['computers.held'], stats: [], table: ['computers.table'], faq: ['computers.faq'] }) } }));
    await renderPage(page, { path: '/computers' });
    await cardOf('atlas');
    expect(await screen.findByRole('button', questions, LONG)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: strings['strip.label'] })).toBeNull();
  }, LIMIT);

  it('FULL: the servers view draws its servers and its questions', async () => {
    await renderPage(page, { path: '/computers/servers' });
    expect(await screen.findByRole('link', SERVER, LONG)).toBeInTheDocument();
    expect(await screen.findByRole('button', questions, LONG)).toBeInTheDocument();
  }, LIMIT);

  it('a theme that leaves out the servers view\'s questions: the servers draw, no questions', async () => {
    arrangementTestSeam.set(theme({ servers: { main: arr({ header: ['computers.header'], notice: [], stats: [], table: ['computers.servers-table'], faq: [] }) } }));
    await renderPage(page, { path: '/computers/servers' });
    expect(await screen.findByRole('link', SERVER, LONG)).toBeInTheDocument();
    expect(screen.queryByRole('button', questions)).toBeNull();
  }, LIMIT);

  it('a theme that leaves out the servers: the questions draw, no servers', async () => {
    arrangementTestSeam.set(theme({ servers: { main: arr({ header: ['computers.header'], notice: [], stats: [], table: [], faq: ['computers.faq'] }) } }));
    await renderPage(page, { path: '/computers/servers' });
    await screen.findByRole('button', questions, LONG);
    expect(screen.queryByRole('link', SERVER)).toBeNull();
  }, LIMIT);
});
