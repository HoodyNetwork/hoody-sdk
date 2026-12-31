// The word BETA on the Feed's page: once wherever the page has its head, with a sentence that says what it means, and the same
// word in the menu. A running Feed has its name over the cards only on a wide page; on a phone the word stands in the menu.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import run from './parts/Run.strings.en.json';
import strings from './strings.en.json';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { vi.restoreAllMocks(); dropDecks(); resetFixtureServer(); });

describe('the Feed is new', () => {
  it.each([
    ['a running Feed', 'running', 'Installs are flat. Start with a landing page?', 1200, `${run.what} ${strings['nav.betaNote']}`],
    ['the first questions', 'firstFeed', 'What should CLI helper work on?', 390, strings['nav.tagTip']],
    ['the start page', 'new', 'Shall we start?', 390, strings['nav.tagTip']],
  ] as const)('%s: says BETA once, and what it means', async (_, state, says, width, tip) => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
    await renderPage(page, { state, path: '/feed' });
    await screen.findByText(says, undefined, { timeout: 5000 });
    await userEvent.click(screen.getByRole('button', { name: strings['nav.tag'] }));
    expect(await screen.findByText(tip)).toBeVisible();
  });

  it('the menu has the same word', () => {
    expect(page.nav?.tag).toBe('nav.tag');
    expect(page.strings).toHaveProperty(['nav.tag'], 'BETA');
  });
});
