// The Feed's rows for Home (widget.tsx): one row per started Feed with an open card, which is the way there, and nothing at all
// otherwise. That Home really draws them, and draws no card for them, is in app/feedOnHome.test.tsx.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { links } from './links';
import FeedRows from './widget';

const Rows = () => <><h1>Home</h1><FeedRows /></>;
const home = { ...page, load: () => Promise.resolve({ default: Rows }) };
const row = (name: RegExp) => screen.findByRole('link', { name }, { timeout: 5000 });
const rows = (): string[] => screen.getAllByRole('link').map((a) => a.textContent);
const settle = () => new Promise((r) => setTimeout(r, 400));
const idOf = (state: string): string => String(engineOf(state)?.feeds[0]?.wire.id);

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

describe("the Feed's rows for Home", () => {
  it('a question: whose it is, the question, and what the press opens; the whole row is the press', async () => {
    const r = await renderPage(home, { state: 'running', path: '/feed' });
    const link = await row(/^CLI launch asks/);
    expect(link).toHaveTextContent('CLI launch asks Installs are flat. Start with a landing page? Answer');
    // The question keeps its own direction, so its question mark stays at its end in a page that reads from right to left.
    expect(screen.getByText('Installs are flat. Start with a landing page?').tagName).toBe('BDI');
    // No second control beside it, and no line of "a: b: c", as it was.
    expect(screen.queryByRole('button')).toBeNull();
    expect(link.textContent).not.toContain(':');
    await userEvent.click(link);
    await expect.poll(() => r.router.state.location.href).toContain(links.item(idOf('running')));
  });
  it('a draft: named by its own title, once', async () => {
    await renderPage(home, { state: 'draftCard', path: '/feed' });
    expect(await row(/^CLI launch has a draft ready/)).toHaveTextContent('CLI launch has a draft ready Your landing page Look at the draft');
  });
  it('several Feeds: a row each, in one list', async () => {
    await renderPage(home, { state: 'two', path: '/feed' });
    await row(/^API docs/);
    expect(screen.getByRole('list', { name: 'Feed' })).toBeVisible();
    expect(rows()).toHaveLength(2);
  });
  it('more than three: three, then the way to all of them', async () => {
    await renderPage(home, { state: 'manyFeeds', path: '/feed' });
    await expect.poll(() => engineOf('manyFeeds')?.feeds.length ?? 0, { timeout: 5000 }).toBeGreaterThan(4);
    const engine = engineOf('manyFeeds')!;
    for (const f of engine.feeds.slice(1, 5)) engine.start(f.wire.id as string);
    dropDecks();
    await renderPage(home, { state: 'manyFeeds', path: '/feed' });
    const all = (await screen.findAllByRole('link', { name: 'All Feeds' }, { timeout: 5000 })).at(-1)!;
    expect(all.closest('ul')!.querySelectorAll('a')).toHaveLength(4);
    expect(all).toHaveAttribute('href', expect.stringContaining(links.list));
  });
  it('with All realms shown its row is there too, and leads to the same Feed', async () => {
    const r = await renderPage(home, { state: 'running', path: '/feed', realm: 'all' });
    await userEvent.click(await row(/^CLI launch/));
    await expect.poll(() => r.router.state.location.href).toContain(links.item(idOf('running')));
  });
  it.each(['off', 'old', 'none', 'new', 'failed'])('%s: nothing is there', async (state) => {
    await renderPage(home, { state, path: '/feed' });
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeVisible();
    await settle();
    expect(document.querySelector('[data-feed-rows]')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
