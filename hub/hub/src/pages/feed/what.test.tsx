// What the page says about itself: the sentence at the top names the Bots of the Feed and leads to them. What the first screen
// shows is first.test.tsx's. (The widths and heights are feed.places.spec.ts's; here nothing is laid out.)
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import first from './parts/First.strings.en.json';
import tips from './parts/Tips.strings.en.json';
import { besidesOf } from './parts/What';
import what from './parts/What.strings.en.json';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

const line = async (): Promise<HTMLElement> => {
  await expect.poll(() => document.querySelector('[data-feed-what]')?.textContent?.trim() ?? '', { timeout: 5000 }).not.toBe('');
  return document.querySelector<HTMLElement>('[data-feed-what]')!;
};

describe('what a Feed does', () => {
  it('names the Bots of this Feed, and each name leads to its Bot, with the way back to this Feed', async () => {
    await renderPage(page, { state: 'running', path: '/feed' });
    const said = await line();
    expect(said.textContent).toMatch(/^Your Bots Support desk and Release notes ask, you tap/);
    const bots = within(said).getAllByRole('link');
    expect(bots.map((b) => b.textContent)).toEqual(['Support desk', 'Release notes']);
    const to = new URL(bots[0]!.getAttribute('href')!.replace(/^#/, ''), 'https://hub.invalid');
    expect(to.pathname).toBe('/bots');
    expect(to.searchParams.get('sel')).toMatch(/~support-desk$/);
    expect(to.searchParams.get('from')).toBe('feed');
    expect(to.searchParams.get('feed')).not.toBe('');
  });

  it('a Feed without Bots says the same without a name', async () => {
    await renderPage(page, { state: 'noBots', path: '/feed' });
    const said = await line();
    expect([what.nobody, what.shortNobody]).toContain(said.textContent?.trim());
    expect(within(said).queryAllByRole('link')).toEqual([]);
  });

  it('names three; of more the first two, and the others on request with the way to choose them', async () => {
    const { unmount } = await renderPage(page, { state: 'threeBots', path: '/feed' });
    expect(within(await line()).getAllByRole('link').map((b) => b.textContent)).toEqual(['Support desk', 'Release notes', 'Scout']);
    unmount();
    dropDecks();
    await renderPage(page, { state: 'manyBots', path: '/feed' });
    const said = await line();
    expect(said.textContent).toMatch(/^Your Bots Support desk, Release notes, and 6 more ask, you tap/);
    expect(within(said).getAllByRole('link').map((b) => b.textContent)).toEqual(['Support desk', 'Release notes']);
    await userEvent.click(within(said).getByRole('button', { name: /6 more/ }));
    expect(await screen.findByText('Scout, Order desk, Newsletter, Shop photos, Bookkeeping, Market days')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: strings['set.bots'] })).toHaveAttribute('href', expect.stringContaining('sheet=settings'));
  });

  it('the other names are whole ones, as many as a tip takes', () => {
    expect(besidesOf(['Scout', 'Order desk'])).toBe('Scout, Order desk');
    const many = besidesOf(Array.from({ length: 6 }, (_, i) => `${i}${'x'.repeat(59)}`));
    expect(many.length).toBeLessThanOrEqual(200);
    expect(many).toMatch(/x, …$/);
    expect(besidesOf(['y'.repeat(300)])).toHaveLength(191);
  });

  it('what a Feed is stands behind it, on request; what it promises stands in the sentence itself, on a phone too', async () => {
    await renderPage(page, { state: 'running', path: '/feed' });
    expect((await line()).textContent).toMatch(/Nothing goes out without your yes\.$/);
    expect(screen.queryByText(tips.feed)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: `About ${strings.title}` }));
    expect(await screen.findByText(tips.feed)).toBeInTheDocument();
  });

  it('a Feed that is not started has its draft in this place, which says where it goes', async () => {
    await renderPage(page, { state: 'new', path: '/feed' });
    expect(await screen.findByText(first.into, undefined, { timeout: 5000 })).toBeVisible();
    expect(document.querySelector('[data-feed-what]')).toBeNull();
  });

  it('the card alone has no sentence over it', async () => {
    await renderPage(page, { state: 'running', path: '/feed?view=card' });
    await screen.findByText('January is empty. Shall we start with refills?', undefined, { timeout: 5000 });
    expect(document.querySelector('[data-feed-what]')).toBeNull();
  });
});
