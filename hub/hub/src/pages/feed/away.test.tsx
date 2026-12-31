// Coming back after a while: the question stands there as it was left, words that were being typed too, and a draft that was
// finished meanwhile has a card of its own from the agent and a number in the menu until somebody opens it. First how a day is
// named (away.ts), then the page over the sample engine.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { dayName, dayOf } from './away';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { lineSays, moreButton, onScreen } from './testRig';

const HOUR = 3_600_000;
const SOON = { timeout: 8000 };
/** A Friday, at noon by the clock of this computer. */
const FRIDAY = new Date(2026, 11, 25, 12).getTime();

it('a day of this week has its name, an older one its date', () => {
  const at = (day: number, hour = 12): number => new Date(2026, 11, day, hour).getTime();
  expect(dayOf(at(25, 0), at(25, 13))).toBe('today');
  expect(dayOf(at(24, 23), FRIDAY)).toBe('yesterday');
  expect(dayName(at(19), dayOf(at(19), FRIDAY), FRIDAY, 'en')).toBe('Saturday');
  // A week ago has the name of today.
  expect(dayName(at(18), dayOf(at(18), FRIDAY), FRIDAY, 'en')).toBe('December 18');
  expect(dayName(new Date(2025, 11, 18).getTime(), 'date', FRIDAY, 'en')).toBe('December 18, 2025');
  // Two weeks ago, and in another year all the same.
  const january = new Date(2027, 0, 8, 12).getTime();
  expect(dayName(at(25), dayOf(at(25), january), january, 'en')).toBe('December 25, 2026');
});

describe('the page', () => {
  const start = (): void => { dropDecks(); resetFixtureServer(); };
  beforeEach(start);
  afterEach(() => {
    vi.restoreAllMocks();
    start();
  });
  const open = async (state: string, path = '/feed') => {
    const r = await renderPage(page, { state, path });
    await expect.poll(onScreen, SOON).not.toBeNull();
    return r;
  };
  const kind = (): string | null | undefined => onScreen()?.getAttribute('data-feed-card');
  const now = () => within(document.querySelector<HTMLElement>('[data-now]')!);
  const menu = async (): Promise<string[]> => {
    await userEvent.click(moreButton()!);
    return (await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '');
  };
  const pageOf = (state: string) => engineOf(state)!.feeds[0]!.made.find((m) => m.file === 'landing.html')!;

  it('a draft nobody has opened: the menu counts it, and it counts as new until it is opened', async () => {
    await open('away');
    expect(kind()).toBe('question');
    expect(pageOf('away').seen).toBe(false);
    const entry = (await menu()).find((x) => x.startsWith('Made'));
    expect(entry).toMatch(/1 new/);
    await userEvent.click(screen.getByRole('menuitem', { name: entry! }));
    // The page shows it beside the question too: here it is the one in the window.
    await userEvent.click(await within(await screen.findByRole('dialog', undefined, SOON)).findByRole('button', { name: 'Open Your landing page' }, SOON));
    await expect.poll(() => pageOf('away').seen, SOON).toBe(true);
  }, 30_000);

  it('what the draft leaves open is answered on the Map, which is on the way there', async () => {
    await open('away', '/feed?sheet=map');
    await userEvent.click(await screen.findByRole('button', { name: /^(Answer|Change) Demo$/ }, SOON));
    const field = await screen.findByRole('textbox', { name: 'Your answer to: Demo' }, SOON);
    await userEvent.type(field, 'The config file');
    await userEvent.click(screen.getByRole('button', { name: 'Use this' }));
    await expect.poll(() => engineOf('away')!.feeds[0]!.places.find((p) => p.id === 'demo')?.value, SOON).toBe('The config file');
  }, 30_000);

  it('a tab that lay hidden over night: the typed words are still there, and the new draft comes as a card', async () => {
    const real = Date.now;
    let later = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + later);
    const look = vi.spyOn(document, 'visibilityState', 'get');
    const see = async (how: 'hidden' | 'visible'): Promise<void> => {
      look.mockReturnValue(how);
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    };
    await open('played');
    const stood = document.querySelector('[data-now]')!.getAttribute('aria-label');
    await userEvent.click(now().getByRole('button', { name: 'In my words' }));
    await userEvent.type(now().getByRole('textbox', { name: 'In your words' }), 'The regulars');
    await see('hidden');
    later = 14 * HOUR;
    const engine = engineOf('played')!;
    const f = engine.feeds[0]!;
    engine.finish(f, { title: 'Your January plan', made: 'plan.md' });
    engine.bump(f);
    await see('visible');
    await act(async () => { await new Promise((r) => { setTimeout(r, 1500); }); });
    expect(document.querySelector('[data-now]')).toHaveAttribute('aria-label', stood);
    expect(now().getByRole('textbox', { name: 'In your words' })).toHaveValue('The regulars');
    await userEvent.click(now().getByRole('button', { name: 'Cancel' }));
    // Another Bot made it: its place says so, and a press on it opens the card.
    const its = screen.getByRole('button', { name: /^Release notes.*Your January plan/ });
    expect(its).toHaveTextContent('New draft');
    await userEvent.click(its);
    await expect.poll(onScreen, SOON).toHaveTextContent('Your January plan');
  }, 30_000);

  it('nothing new: the question stands first, and nothing counts as new', async () => {
    await open('awayNothing');
    expect(kind()).toBe('question');
    // No news: only whose question stands there.
    expect(lineSays()).toBe('Support desk is waiting for your answer.');
    expect((await menu()).filter((x) => / new\b/.test(x))).toEqual([]);
  }, 30_000);
});
