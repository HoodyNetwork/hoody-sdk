// Vitest: what the three dots of a page offer for the menu. Only what the menu then really does: the Board has its fixed
// place (no pin), an area's own page has no row to hide.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { definePage, type PageManifest } from '@kit/page';
import { PagesProvider } from '../../shell/pageLinks';
import ToolsPage from './view';
import page from './page';
import strings from './strings.en.json';

const served = ['home', 'board', 'ai', 'bots', 'feed', 'computers', 'logs', 'apps', 'browsers', 'files', 'notes', 'mail', 'tunnels', 'domains'].map((id): PageManifest => definePage({
  id, path: `/${id}`, title: 'title', nav: { group: 'main', icon: 'info', order: 1 }, strings: { title: id }, load: () => Promise.resolve({ default: () => null }),
} as never));
const here = { ...page, load: () => Promise.resolve({ default: () => <PagesProvider pages={served}><ToolsPage /></PagesProvider> }) } as PageManifest;

/** The words in the menu of one page; none when it has no menu. */
async function offered(name: string): Promise<string[]> {
  const dots = screen.queryByRole('button', { name: strings.more.replace('{{name}}', name) });
  if (!dots) return [];
  await userEvent.click(dots);
  const words = (await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '');
  await userEvent.keyboard('{Escape}');
  return words;
}

describe('All tools: pin and hide', () => {
  it('links each area page once in its heading and counts it with the remaining row', async () => {
    await renderPage(here);
    // The first page is the overview of AI & Bots: one card for both, never one more row of the same name in it.
    await screen.findByRole('link', { name: 'AI & Bots' });
    expect(screen.queryByRole('link', { name: 'home' })).toBeNull();
    for (const name of ['AI & Bots', 'computers']) {
      const card = within(screen.getByRole('region', { name }));
      const heading = card.getByRole('heading', { name });
      expect(card.getByRole('link', { name })).toBe(within(heading).getByRole('link'));
      expect(card.getByText('2')).toBeInTheDocument();
      expect(card.getAllByRole('listitem')).toHaveLength(1);
      expect(await offered(name)).toContain(strings.pin);
    }
    expect(screen.getByText(strings['line.work'])).toBeInTheDocument();
    cleanup();
  }, 40_000);

  it('groups the five single pages under one short heading in menu order', async () => {
    await renderPage(here);
    const card = within(await screen.findByRole('region', { name: strings.everyday }));
    expect(card.getByText('5')).toBeInTheDocument();
    expect(card.getAllByRole('link').map((link) => link.textContent)).toEqual(['apps', 'browsers', 'files', 'notes', 'mail']);
    cleanup();
  });

  it('pins from the heading and can unpin the same page in search results', async () => {
    await renderPage(here);
    const name = strings.more.replace('{{name}}', 'AI & Bots');
    await userEvent.click(await screen.findByRole('button', { name }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings.pin }));
    expect(await screen.findByText(strings.pinned)).toBeInTheDocument();
    await userEvent.type(await screen.findByPlaceholderText(strings.search), 'bots');
    const results = within(await screen.findByRole('region', { name: strings.found }));
    expect(results.getByRole('link', { name: 'AI & Bots' })).toHaveAttribute('href', expect.stringMatching(/home$/));
    await userEvent.click(results.getByRole('button', { name }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings.unpin }));
    expect(await offered('AI & Bots')).toContain(strings.pin);
    cleanup();
  }, 40_000);

  it('a page with a row in the menu can be pinned and hidden, an area\'s own page only pinned, the Board neither', async () => {
    await renderPage(here);
    await screen.findByRole('link', { name: /tunnels/ });
    expect(await offered('tunnels')).toEqual(expect.arrayContaining([strings.pin, strings.hide]));
    const files = await offered('files');
    expect(files).toContain(strings.pin);
    expect(files).not.toContain(strings.hide);
    const board = await offered('board');
    expect(board).not.toContain(strings.pin);
    expect(board).not.toContain(strings.hide);
    cleanup();
  }, 40_000);
});
