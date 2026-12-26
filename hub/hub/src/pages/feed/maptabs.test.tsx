// The tabs of the right frame with the keyboard alone: the arrows go from tab to tab, also while words are kept on the Map.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { cardStands } from './testRig';

const start = () => { dropDecks(); resetFixtureServer(); };
let wide: ReturnType<typeof vi.spyOn>;
beforeEach(() => { start(); wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200); });
afterEach(() => { wide.mockRestore(); start(); });

const tab = (name: RegExp) => screen.getByRole('tab', { name });
const pause = () => act(async () => { await new Promise((ok) => { setTimeout(ok, 300); }); });
const open = async () => {
  await renderPage(page, { state: 'played', path: '/feed?sheet=map' });
  await expect.poll(() => document.querySelector('[data-feed-right]')).not.toBeNull();
  const side = within(document.querySelector<HTMLElement>('[data-feed-right]')!);
  const change = await side.findByRole('button', { name: 'Change Price' }, { timeout: 5000 });
  await cardStands();
  return change;
};
/** From Made, one arrow to the left: the Map. */
const arrowToMap = async () => {
  await userEvent.click(tab(/^Made/));
  await cardStands();
  act(() => { tab(/^Made/).focus(); });
  await userEvent.keyboard('{ArrowLeft}');
  await pause();
  expect(tab(/^Map/)).toHaveAttribute('aria-selected', 'true');
};

describe('beside the question', () => {
  it('the arrows scroll a draft that has the keyboard, and skip nothing', async () => {
    await renderPage(page, { state: 'played' });
    const question = () => document.querySelector('[data-feed-question]')?.textContent;
    // The text that scrolls, inside the part of the same name.
    const text = () => document.querySelector<HTMLElement>('[role="region"][tabindex="0"][aria-label="Three refills in a set"]');
    await expect.poll(text, { timeout: 5000 }).not.toBeNull();
    const draft = text()!;
    await cardStands();
    const first = question();
    act(() => { draft.focus(); });
    await userEvent.keyboard('{ArrowDown}');
    await pause();
    expect(question()).toBe(first);
    // On the card they go on as before.
    act(() => { document.querySelector<HTMLElement>('[data-feed-place]')!.focus(); });
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(question).not.toBe(first);
  });
  it('nothing in work, but a finished draft beside it: does not say that nothing is made', async () => {
    const r = await renderPage(page, { state: 'writing' });
    await screen.findByRole('button', { name: 'Next' }, { timeout: 5000 });
    const engine = engineOf('writing')!;
    const f = engine.feeds[0]!;
    f.jobs = [];
    f.script = [];
    engine.bump(f);
    r.unmount();
    dropDecks();
    await renderPage(page, { state: 'writing' });
    const kind = () => document.querySelector('[data-feed-card]')?.getAttribute('data-feed-card');
    for (let i = 0; i < 6 && kind() !== 'own-writing'; i++) {
      await userEvent.click(await screen.findByRole('button', { name: 'Next' }, { timeout: 5000 }));
      await cardStands();
    }
    expect(kind()).toBe('own-writing');
    await expect.poll(() => document.querySelector('[data-feed-right] [data-draft]')).not.toBeNull();
    expect(screen.queryByText('Nothing is made yet')).toBeNull();
  });
  it('Pause keeps the Feed that is shown, also while another one runs', async () => {
    await renderPage(page, { state: 'two' });
    const shop = await screen.findByRole('tab', { name: /^Candle shop/ }, { timeout: 5000 });
    expect(shop).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(await screen.findByRole('button', { name: 'Pause' }));
    expect((await screen.findAllByRole('button', { name: 'Go on' }, { timeout: 5000 })).length).toBeGreaterThan(0);
    expect(tab(/^Candle shop/)).toHaveAttribute('aria-selected', 'true');
  });
});

describe('the arrow keys on the tabs', () => {
  it('control: nothing is kept: the keyboard stays on the tabs', async () => {
    await open();
    await arrowToMap();
    expect(document.activeElement).toBe(tab(/^Map/));
  });

  it('with words kept on the Map: the keyboard stays on the tabs, and the next arrow goes to Now', async () => {
    await userEvent.click(await open());
    await screen.findByRole('textbox', { name: 'Your answer to: Price' }, { timeout: 5000 });
    await userEvent.keyboard('12 euros');
    await arrowToMap();
    expect(document.activeElement?.getAttribute('role') ?? document.activeElement?.tagName).toBe('tab');
    await userEvent.keyboard('{ArrowLeft}');
    await pause();
    expect(tab(/^Now/)).toHaveAttribute('aria-selected', 'true');
  });
});
