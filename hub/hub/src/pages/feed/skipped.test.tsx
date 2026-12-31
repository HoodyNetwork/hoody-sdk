// A question that was left for later and comes back by itself: it can be answered where it stands. The sample engine (fixtures.ts)
// answers.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';

const FIRST = 'Installs are flat. Start with a landing page?';
const STATE = 'running';
const SOON = { timeout: 8000 };
const feed = () => engineOf(STATE)!.feeds[0]!;
const card = () => feed().cards.find((c) => c.title === FIRST)!;
const place = () => feed().places.find((p) => p.id === card().place)!;
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const press = (name: string | RegExp) => userEvent.click(within(now()).getByRole('button', { name }));

/** Goes on from the first question until it is there again, answering nothing: through what the open Bot asks, then on to the next one. */
const back = async (): Promise<void> => {
  await renderPage(page, { state: STATE, path: '/feed' });
  await expect.poll(() => document.querySelector('[data-now]')?.getAttribute('aria-label'), SOON).toBe(FIRST);
  const on = (): HTMLElement | null => within(now()).queryByRole('button', { name: /^(Later|Next)$/ }) ?? screen.queryByRole('button', { name: /^Go to / });
  const at = (): string => `${title()} ${now().getAttribute('data-feed-stop')}`;
  for (let i = 0; i < 40; i++) {
    const was = at();
    await expect.poll(on, SOON).not.toBeNull();
    await userEvent.click(on()!);
    await expect.poll(at, SOON).not.toBe(was);
    if (title() === FIRST) return;
  }
  expect.unreachable('it did not come back');
};

const start = () => {
  dropDecks();
  resetFixtureServer();
};
beforeEach(start);
afterEach(start);

describe('a question that was left for later and comes back', () => {
  it('stands there in its own words, says why, and has all its answers', async () => {
    await back();
    expect(now()).toHaveTextContent('You left this for later');
    for (const c of card().choices) expect(within(now()).getByRole('button', { name: new RegExp(`^${c.text}`) })).toBeEnabled();
    expect(within(now()).getByRole('button', { name: 'In my words' })).toBeEnabled();
  }, 40_000);

  it('an answer is on the Map, the next card comes, and the line above gives this answer back', async () => {
    await back();
    const said = card().choices[0]!.text;
    await userEvent.click(within(now()).getByRole('button', { name: new RegExp(`^${said}`) }));
    await expect.poll(title, SOON).not.toBe(FIRST);
    expect(await screen.findByRole('button', { name: `Undo: ${said}` }, SOON)).toBeVisible();
    await expect.poll(() => [place().state, place().value], SOON).toEqual(['decided', said]);
  }, 40_000);

  it('one’s own words are written on the card itself, and stand on the Map', async () => {
    await back();
    await press('In my words');
    await userEvent.type(within(now()).getByRole('textbox', { name: 'In your words' }), 'Only on Mondays');
    await press('Send these words');
    await expect.poll(() => [place().state, place().value], SOON).toEqual(['decided', 'Only on Mondays']);
  }, 40_000);

  it('answered on the Map meanwhile: no press on the card writes over it', async () => {
    await back();
    engineOf(STATE)!.decide(feed().wire.id, place().id, 'Only on Mondays');
    // The page goes on by itself, as after an answer from another device.
    await expect.poll(title, SOON).not.toBe(FIRST);
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe(FIRST);
    expect(now().querySelectorAll('[data-feed-answers] button:enabled')).toHaveLength(0);
    expect(place().value).toBe('Only on Mondays');
  }, 40_000);
});
