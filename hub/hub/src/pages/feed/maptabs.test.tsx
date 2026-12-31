// The views over the cards with the keyboard alone: the arrows scroll what is open and move no card behind it, and words that are
// half written on the Map are not lost with the view. And Pause, which must not lead to another Feed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { moreButton, onScreen } from './testRig';

const SOON = { timeout: 5000 };
const start = () => { dropDecks(); resetFixtureServer(); };
let wide: ReturnType<typeof vi.spyOn>;
beforeEach(() => { start(); wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200); });
afterEach(() => { wide.mockRestore(); start(); });

const pause = () => act(async () => { await new Promise((ok) => { setTimeout(ok, 300); }); });
/** Which card is on the screen. */
const question = () => document.querySelector('[data-now]')?.getAttribute('data-feed-stop');

describe('over the cards', () => {
  it('while a draft is open the arrows are its own, and move no card', async () => {
    await renderPage(page, { state: 'played', path: '/feed?sheet=made' });
    await expect.poll(onScreen, SOON).not.toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Open A plan for small teams' }, SOON));
    const draft = await screen.findByRole('dialog', { name: 'A plan for small teams' }, SOON);
    const first = question();
    await expect.poll(() => draft.contains(document.activeElement), SOON).toBe(true);
    await userEvent.keyboard('{ArrowDown}{PageDown}i');
    await pause();
    expect(question()).toBe(first);
    expect(engineOf('played')!.feeds[0]!.cards.filter((c) => c.answer?.kind === 'not_for_me')).toEqual([]);
    // Closed, they go to the next card as before.
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(question).not.toBe(first);
  });
  it('Pause keeps the Feed that is shown, also while another one runs', async () => {
    await renderPage(page, { state: 'two' });
    await expect.poll(moreButton, SOON).not.toBeNull();
    const menu = async (): Promise<string[]> => {
      await userEvent.click(moreButton()!);
      return (await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '');
    };
    const current = () => screen.getByRole('button', { name: 'CLI launch' });
    await userEvent.click(current());
    expect(await screen.findByRole('menuitem', { name: 'API docs' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    expect(await menu()).toContain('Pause');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Pause' }));
    expect(await screen.findByRole('button', { name: 'Go on' }, SOON)).toBeVisible();
    const after = await menu();
    await userEvent.keyboard('{Escape}');
    expect(current()).toBeVisible();
    expect(after).toContain('Go on');
    expect(after).not.toContain('Pause');
    expect(engineOf('two')!.feeds.map((f) => [f.wire.name, f.wire.state])).toEqual(expect.arrayContaining([['CLI launch', 'paused'], ['API docs', 'running']]));
  });
});

describe('words that are half written on the Map', () => {
  it('Escape asks before they go, and "Keep editing" leaves them in their field',async () => {
    await renderPage(page, { state: 'played', path: '/feed?sheet=map' });
    const map = within(await screen.findByRole('dialog', { name: 'Map' }, SOON));
    await userEvent.click(await map.findByRole('button', { name: 'Change Price' }, SOON));
    await screen.findByRole('textbox', { name: 'Your answer to: Price' }, SOON);
    await userEvent.keyboard('12 euros');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: 'Keep editing' }, SOON));
    await expect.poll(() => screen.queryByRole('button', { name: 'Keep editing' }), SOON).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Your answer to: Price' })).toHaveValue('12 euros');
    expect(engineOf('played')!.feeds[0]!.places.find((p) => p.id === 'price')?.value).not.toBe('12 euros');
  });
});
