// What a Feed says about itself and about its Bots: each card names the Bot that asks, one press leads to the first Bot's chat with
// the way back to this Feed. What the first screen shows is first.test.tsx's.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import first from './parts/First.strings.en.json';
import { moreButton, onScreen } from './testRig';

const SOON = { timeout: 5000 };
beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

const open = async (state: string, path = '/feed') => {
  const r = await renderPage(page, { state, path });
  await expect.poll(onScreen, SOON).not.toBeNull();
  return r;
};
const menu = async (): Promise<string[]> => {
  await userEvent.click(moreButton()!);
  return (await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '');
};

describe('the Bots of a Feed', () => {
  it('the card names the Bot that asks, and the menu leads to its chat, with the way back to this Feed', async () => {
    const { router } = await open('running');
    expect(within(onScreen()!).getByText('Support desk')).toBeVisible();
    // The names are read a moment after the cards.
    await expect.poll(async () => {
      const all = await menu();
      if (!all.includes('Open the chat with Support desk')) await userEvent.keyboard('{Escape}');
      return all;
    }, SOON).toContain('Open the chat with Support desk');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Open the chat with Support desk' }));
    await expect.poll(() => router.state.location.pathname, SOON).toBe('/bots');
    const to = new URLSearchParams(router.state.location.search);
    expect(to.get('sel')).toMatch(/~support-desk$/);
    expect(to.get('from')).toBe('feed');
    expect(to.get('feed')).toBeTruthy();
  });

  it('a card of another Bot has that Bot’s name', async () => {
    await open('fromBot');
    await expect.poll(() => onScreen()?.textContent, SOON).toContain('Release notes');
    expect(onScreen()).not.toHaveTextContent('Support desk');
  });

  it('a Feed without Bots names none, and its menu leads to no chat', async () => {
    await open('noBots');
    const all = await menu();
    expect(all).toContain('Earlier cards');
    expect(all.filter((x) => /chat|Bots/.test(x))).toEqual([]);
  });

  it.each([['threeBots', 3], ['manyBots', 8]])('%s: all of them stand in Settings', async (state, count) => {
    await open(state, '/feed?sheet=settings');
    const settings = await screen.findByRole('dialog', undefined, SOON);
    await userEvent.click(await within(settings).findByRole('button', { name: 'Choose Bots' }, SOON));
    await expect.poll(() => within(settings).queryAllByRole('checkbox', { checked: true }).length, SOON).toBe(count);
  });
});

it('a Feed that is not started has its draft in the place of the cards', async () => {
  await renderPage(page, { state: 'new', path: '/feed' });
  expect(await screen.findByRole('region', { name: first.sheet }, SOON)).toBeVisible();
  expect(document.querySelector('[data-feed-cards]')).toBeNull();
});
