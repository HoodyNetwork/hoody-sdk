// The word BETA on the Feed's page: once wherever the page has its head, with a sentence that says what it means, and the same
// word in the menu.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

describe('the Feed is new', () => {
  it.each([
    ['a running Feed', 'running', 'January is empty. Shall we start with refills?'],
    ['the first questions', 'firstFeed', 'Which of these should get better?'],
    ['the start page', 'new', 'Shall we start?'],
  ] as const)('%s: says BETA once, and what it means', async (_, state, says) => {
    await renderPage(page, { state, path: '/feed' });
    await screen.findByText(says, undefined, { timeout: 5000 });
    await userEvent.click(screen.getByRole('button', { name: strings['nav.tag'] }));
    expect(await screen.findByText(strings['nav.tagTip'])).toBeVisible();
  });

  it('the menu has the same word', () => {
    expect(page.nav?.tag).toBe('nav.tag');
    expect(page.strings).toHaveProperty(['nav.tag'], 'BETA');
  });
});
