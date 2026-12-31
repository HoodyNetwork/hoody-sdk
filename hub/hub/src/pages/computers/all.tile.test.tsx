// Vitest: one computer among all computers (parts/inside/all/card), as the page draws it: its whole name, its state in
// words, the one press that brings a computer back that is off, the ways into one that runs, and its menu. (This took the
// place of cards.view.test.tsx: the card with frame, realms and lock is no longer drawn.)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureWorld, localSetting } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { interpolate } from '@kit';
import { menuOf } from './cards.testing';
import page from './page';
import quick from './quick/strings.en.json';
import strings from './strings.en.json';

const LONG = { timeout: 20000 };
const LIMIT = 60_000;
/** A computer's tile, by its name: the line over the page can name the computer too, with a link of its own. */
const tile = (name: string) => waitFor(() => {
  const at = screen.getAllByRole('link', { name }).map((x) => x.closest<HTMLElement>('[data-row-id]')).find((x) => x !== null);
  if (!at) throw new Error(`no tile of ${name}`);
  return at;
}, LONG);
const REVIVE = ['menu.restart', 'menu.start', 'menu.resume'] as const;
/** Every tile comes into sight at once: of many computers a tile is drawn whole only then, and here nothing is ever in sight by itself. */
const allInSight = () => vi.stubGlobal('IntersectionObserver', class {
  constructor(private readonly told: IntersectionObserverCallback) {}
  observe(el: Element) { this.told([{ isIntersecting: true, target: el } as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
});

describe('computers: one computer among all', () => {
  afterEach(() => { vi.unstubAllGlobals(); localSetting('hub.v3.table.present.computers-wall').set(null); });

  it('one tile per computer, the name whole with its title, the state in words', async () => {
    await renderPage(page, { path: '/computers' });
    for (const c of fixtureWorld.computers) expect(within(await tile(c.name)).getByTitle(c.name)).toHaveTextContent(c.name);
    expect(within(await tile('atlas')).getByText(strings['state.running'])).toBeInTheDocument();
    expect(within(await tile('ember')).getByText(strings['state.failed'])).toBeInTheDocument();
  }, LIMIT);

  it.each([['ember', 'menu.restart'], ['cedar', 'menu.start'], ['fjord', 'menu.resume'], ['atlas', null]] as const)('%s offers %s and none of the other two', async (name, own) => {
    await renderPage(page, { path: '/computers' });
    const at = within(await tile(name));
    for (const k of REVIVE) expect(at.queryAllByRole('button', { name: `${strings[k]} ${name}` })).toHaveLength(k === own ? 1 : 0);
    // Terminal, Desktop and Files only where they open.
    expect(at.queryAllByRole('group', { name: interpolate(strings['uses.title'], { name }) })).toHaveLength(own ? 0 : 1);
  }, LIMIT);

  it('Start acts on its own computer and opens none', async () => {
    const { router } = await renderPage(page, { path: '/computers' });
    await userEvent.click(within(await tile('cedar')).getByRole('button', { name: `${strings['menu.start']} cedar` }));
    await waitFor(async () => expect(within(await tile('cedar')).queryByRole('button', { name: `${strings['menu.start']} cedar` })).toBeNull(), LONG);
    expect(router.state.location.search).not.toHaveProperty('sel');
    // The others are as they were.
    expect(within(await tile('fjord')).getByRole('button', { name: `${strings['menu.resume']} fjord` })).toBeInTheDocument();
  }, LIMIT);

  it('its menu holds the way in, who can open it, and Delete', async () => {
    await renderPage(page, { path: '/computers' });
    const menu = within(await menuOf('atlas'));
    for (const label of [quick.terminal, quick.access, strings['menu.delete']]) expect(menu.getByRole('menuitem', { name: (n) => n.startsWith(label) })).toBeInTheDocument();
  }, LIMIT);

  it('long names stay whole; a state nobody knows and an ended server are said', async () => {
    await renderPage(page, { path: '/computers', state: 'cardsLongNames' });
    const name = 'my-app-frontend-staging-frankfurt-02';
    expect(within(await tile(name)).getByTitle(name)).toHaveTextContent(name);
    expect(await tile(name)).toHaveTextContent('State not known');
    expect(await tile('my-app-nightly-test-report-builder-eu')).toHaveTextContent('Expired');
  }, LIMIT);

  it('of many, the small card of one that failed has its Restart on the line of its state, not beside its name', async () => {
    allInSight();
    await renderPage(page, { path: '/computers', state: 'crowd' });
    await screen.findAllByRole('button', { name: /^Restart / }, LONG);
    const at = document.querySelector<HTMLElement>('li[data-row-id][data-light="bad"]')!;
    const name = at.querySelector('[data-front]')!.getAttribute('aria-label');
    const restart = within(at).getByRole('button', { name: `${strings['menu.restart']} ${name}` });
    // The press has a holder of its own (card/bits Back); that one stands on the line of the state.
    const line = restart.parentElement!.parentElement;
    expect(line).toHaveTextContent(strings['state.failed']);
    expect(line).not.toHaveTextContent(name!);
  }, LIMIT);

  it('of many, the small card of one that failed, without the right to restart it, says so with the reason', async () => {
    allInSight();
    await renderPage(page, { path: '/computers', state: 'crowdNoRestart' });
    await waitFor(() => expect(document.querySelector('li[data-row-id][data-light="bad"]')).not.toBeNull(), LONG);
    const off = within(document.querySelector<HTMLElement>('li[data-row-id][data-light="bad"]')!).getByRole('button', { name: strings['menu.restart'] });
    expect(off).toHaveAttribute('aria-disabled', 'true');
    expect(off).toHaveAccessibleDescription(strings['row.restart.noRight']);
  }, LIMIT);

  it('List draws rows, no tiles', async () => {
    await renderPage(page, { path: '/computers' });
    await tile('atlas');
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(await screen.findByRole('table', undefined, LONG)).toBeInTheDocument();
    expect(document.querySelector('li[data-row-id]')).toBeNull();
  }, LIMIT);

  it('of many, one out of sight is its link, its name and its state; in sight it is whole, and keeps the focus', async () => {
    const eyes = new Map<Element, IntersectionObserverCallback>();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private readonly told: IntersectionObserverCallback) {}
      observe(el: Element) { eyes.set(el, this.told); }
      unobserve(el: Element) { eyes.delete(el); }
      disconnect() { for (const [el, told] of eyes) if (told === this.told) eyes.delete(el); }
      takeRecords() { return []; }
    });
    await renderPage(page, { path: '/computers', state: 'crowd' });
    const lines = () => [...document.querySelectorAll<HTMLElement>('li[data-row-id]')];
    await waitFor(() => expect(lines().length).toBeGreaterThan(50), LONG);
    const rows = lines(), row = rows.find((r) => within(r).queryByRole('link', { name: 'atlas' }))!;
    const whole = () => rows.filter((r) => within(r).queryAllByRole('button').length > 0);
    expect(whole()).toEqual([]);
    expect(row).toHaveTextContent('atlas');
    expect(row).toHaveTextContent('Running');
    const link = within(row).getByRole('link', { name: 'atlas' });
    act(() => link.focus());
    await act(async () => { eyes.get(row)?.([{ isIntersecting: true, target: row } as unknown as IntersectionObserverEntry], {} as IntersectionObserver); });
    expect(whole()).toEqual([row]);
    expect(document.activeElement).toBe(link);
  }, LIMIT);
});
