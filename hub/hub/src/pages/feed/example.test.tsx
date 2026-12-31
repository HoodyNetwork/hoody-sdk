// drawn: an answer has to change the drawn page, and the way back leads through the page itself
// What a Feed looks like, for whoever has none: the example stands on the page by its address, it can be answered more than once, and
// it starts nothing.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { links } from './links';
import page from './page';
import strings from './parts/Example.strings.en.json';

const LATE = { timeout: 5000 };
beforeEach(() => { resetFixtureServer(); dropDecks(); });
afterEach(() => { dropDecks(); });

describe('the example of a Feed', () => {
  it('says that it is one, its page changes with each answer, and it makes no Feed', async () => {
    await renderPage(page, { state: 'none', path: links.example });
    const card = within(await screen.findByRole('group', { name: strings.label }, LATE));
    const drawn = (): HTMLElement => card.getByRole('img', { name: /^The start page/ });
    expect(card.getByText(strings.tag)).toBeVisible();
    expect(card.getByRole('status')).toHaveTextContent(strings.tap);
    expect(drawn()).toHaveTextContent(strings['now.headline']);
    for (const [answer, headline] of [[strings.price, strings['price.headline']], [strings.what, strings['what.headline']]] as const) {
      await userEvent.click(card.getByRole('button', { name: answer }));
      expect(drawn()).toHaveTextContent(headline);
      expect(card.getByRole('status').textContent).toContain('shows you the draft');
    }
    // The second question changes the look and keeps the first answer; the keyboard stays on the one button that leads on and back.
    await userEvent.click(card.getByRole('button', { name: strings.second }));
    expect(card.getByRole('button', { name: strings.again })).toHaveFocus();
    await userEvent.click(card.getByRole('button', { name: strings.dark }));
    expect(drawn()).toHaveAttribute('data-look', 'dark');
    expect(drawn()).toHaveTextContent(strings['what.headline']);
    expect(card.getByRole('status')).toHaveTextContent(strings.grows);
    expect(engineOf('none')?.feeds ?? []).toEqual([]);
  }, 20_000);

  it('whoever starts a first Feed can look at it and comes back to the first question', async () => {
    const { router } = await renderPage(page, { state: 'none', path: links.list });
    await userEvent.click(await screen.findByRole('button', { name: strings.see }, LATE));
    await screen.findByRole('group', { name: strings.label }, LATE);
    await userEvent.click(screen.getByRole('button', { name: strings.start }));
    await expect.poll(() => router.state.location.href).not.toContain('example');
    expect(await screen.findByRole('button', { name: strings.see }, LATE)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: strings.see }));
    await userEvent.click(await screen.findByRole('button', { name: strings.toFeed }, LATE));
    await expect.poll(() => router.state.location.href).not.toContain('example');
  }, 20_000);

  it('the way there and back keeps the Bot and the goal, and the keyboard stands on the title', async () => {
    const { router } = await renderPage(page, { state: 'none', path: '/feed?begin=1&bot=chief&goal=Sell' });
    const onTitle = (): boolean => document.activeElement?.matches('h1[data-hub-title]') ?? false;
    const see = await screen.findByRole('button', { name: strings.see }, LATE);
    const left = router.state.location.search;
    await userEvent.click(see);
    const back = await screen.findByRole('button', { name: strings.toFeed }, LATE);
    await expect.poll(onTitle).toBe(true);
    await userEvent.click(back);
    await screen.findByRole('button', { name: strings.see }, LATE);
    expect(router.state.location.search).toEqual(left);
    await expect.poll(onTitle).toBe(true);
  }, 20_000);

  it('whoever has Feeds goes back to them', async () => {
    const { router } = await renderPage(page, { state: 'chief', path: links.example });
    await userEvent.click(await screen.findByRole('button', { name: strings.toFeeds }, LATE));
    await expect.poll(() => router.state.location.href).not.toContain('example');
    await expect.poll(() => document.querySelector('[data-now] [data-feed-card]'), LATE).not.toBeNull();
    expect(document.querySelector('[data-try-card]')).toBeNull();
  }, 20_000);
});
