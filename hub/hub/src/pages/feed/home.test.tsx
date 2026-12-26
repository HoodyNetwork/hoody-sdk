// The Feed's rows for Home (widget.tsx): one quiet line per started Feed with an open card, and nothing at all otherwise.
// That Home really draws them, and draws no card for them, is in app/feedOnHome.test.tsx.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import FeedRows from './widget';

const Rows = () => <><h1>Home</h1><FeedRows /></>;
const home = { ...page, load: () => Promise.resolve({ default: Rows }) };
const row = () => screen.findByRole('button', { name: /Go on/ }, { timeout: 5000 });
const settle = () => new Promise((r) => setTimeout(r, 400));

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

describe("the Feed's rows for Home", () => {
  it('one row per Feed with an open card: its name, the question, Go on', async () => {
    await renderPage(home, { state: 'running', path: '/feed' });
    expect(await row()).toBeVisible();
    expect(screen.getByText('Candle shop: January is empty. Shall we start with refills?')).toBeVisible();
  });
  it('Go on opens the Feed at this card', async () => {
    const r = await renderPage(home, { state: 'running', path: '/feed' });
    await userEvent.click(await row());
    const id = String(engineOf('running')?.feeds[0]?.wire.id);
    await expect.poll(() => r.router.state.location.href).toContain(`feed=${id}`);
  });
  it('with All realms shown its row is there too, and leads to the same Feed', async () => {
    const r = await renderPage(home, { state: 'running', path: '/feed', realm: 'all' });
    expect(await row()).toBeVisible();
    await userEvent.click(await row());
    const id = String(engineOf('running')?.feeds[0]?.wire.id);
    await expect.poll(() => r.router.state.location.href).toContain(`feed=${id}`);
  });
  it.each(['off', 'old', 'none', 'new', 'failed'])('%s: nothing is there', async (state) => {
    await renderPage(home, { state, path: '/feed' });
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeVisible();
    await settle();
    expect(document.querySelector('[data-feed-row]')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
