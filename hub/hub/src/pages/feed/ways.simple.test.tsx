// drawn: addresses, the keyboard's way and the card that makes room exist only on the page as a whole
// No way of the page ends nowhere: each address opens its view, a refusal leads back to its card, a card settled elsewhere makes room,
// the keyboard goes only through the card on the screen, and what is started is started where somebody pressed.
import { cryptIdleForTests } from '@core/cryptStore';
import { setRealm } from '@core/ctx';
import { answers, reply, type FixtureRule } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { dropDecks, isAt, keyOut, type At } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { placesOf } from './parse';
import { routes } from './routes';
import { mapPartOf } from './stage';
import { useSettled } from './useSettled';
import type { Deck, DeckState } from './deck';
import { cardOf } from './parse';

/** How large each place is: nothing is laid out in a test. */
let size = { w: 0, h: 0 };
beforeEach(() => {
  size = { w: 390, h: 844 };
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.w);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.h);
  dropDecks();
  resetFixtureServer();
});
afterEach(async () => {
  vi.restoreAllMocks();
  dropDecks();
  resetFixtureServer();
  await cryptIdleForTests();
});

const SOON = { timeout: 15_000 };
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const press = (name: string): Promise<void> => userEvent.click(within(now()).getByRole('button', { name }));
const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });
const engine = (state: string) => engineOf(state)!;
const feedIn = (state: string) => engine(state).feeds[0]!;
async function open(state: string, path = '/feed', rules: FixtureRule[] = []): Promise<Awaited<ReturnType<typeof renderPage>>> {
  const r = await renderPage(page, { state, path, rules });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-card]') !== null, SOON).toBe(true);
  return r;
}
const more = async (name: string, role = 'menuitem'): Promise<void> => {
  await userEvent.click(screen.getByRole('button', { name: 'More' }));
  await userEvent.click(await screen.findByRole(role, { name }));
};

describe('each address opens its view', () => {
  test.each([['map', 'Map'], ['made', 'Made'], ['learned', 'Learned'], ['improve', 'Improve this Feed'], ['settings', 'Settings'], ['earlier', 'Earlier cards']])('%s', async (sheet, name) => {
    await open('played', `/feed?sheet=${sheet}`);
    expect(await screen.findByRole('dialog', { name }, SOON)).toBeVisible();
  }, 20_000);

  test('from the earlier cards it is one press to everything that was decided', async () => {
    await open('played');
    await more('Earlier cards');
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Earlier cards' }, SOON)).getByRole('button', { name: 'Map' }));
    expect(await screen.findByRole('dialog', { name: 'Map' }, SOON)).toBeVisible();
  }, 20_000);
});

test('a waiting article names the Bot and the question, with no picture, answer or tab stop until it comes to the top', async () => {
  await open('cards');
  const isInert = (): boolean[] => [...document.querySelectorAll('[data-feed-stop]')].map((x) => x.querySelector('[data-feed-card]')).filter((x) => x !== null).map((x) => x.hasAttribute('inert'));
  const question = 'How long will API v1 work?';
  const row = await screen.findByRole('article', { name: question }, SOON);
  await expect.poll(() => row.textContent, SOON).toBe(`Chief${question}`);
  expect(row.querySelector('[data-feed-row-name]')).toBeNull();
  expect(row.querySelector('svg')).not.toBeNull();
  expect(row.tabIndex).toBe(-1);
  expect(row.querySelector('[data-feed-answers], [data-real], a, button, input, textarea, select, [tabindex], [contenteditable]')).toBeNull();
  expect(isInert()).toEqual([false]);
  await press('Later');
  await expect.poll(title, SOON).toBe(question);
  expect(now()).toBe(row);
  expect(isInert()).toEqual([true, false]);
  const answer = within(row).getByRole('button', { name: '3 months' });
  expect(answer).toBeEnabled();
  answer.focus();
  await userEvent.keyboard('{ArrowUp}');
  expect(now()).toHaveFocus();
  expect(row.querySelector('button')).toBeNull();
}, 20_000);

test('pressing the second waiting question brings that card without choosing an answer on it', async () => {
  await open('running');
  const row = await screen.findByRole('article', { name: 'What should the paid plan cost?' }, SOON);
  expect(row.querySelector('button')).toBeNull();
  await userEvent.click(within(row).getByText('What should the paid plan cost?'));
  expect(now()).toBe(row);
  expect(within(row).getByRole('button', { name: '$9' })).toBeEnabled();
  expect(row.querySelector('[data-picked]')).toBeNull();
}, 20_000);

test('Ignore brings the next question, folded until it comes', async () => {
  await open('cards');
  const row = await screen.findByRole('article', { name: 'How long will API v1 work?' }, SOON);
  expect(row.querySelector('[data-feed-answers]')).toBeNull();
  await press('Ignore');
  expect(now()).toBe(row);
}, 20_000);

test('the introduction waits behind BETA before the first answer, after it and after Undo', async () => {
  await open('running', '/feed', [reply(routes.answer, () => answers.lost())]);
  const intro = () => document.querySelector('[data-feed-what]');
  const words = 'Tap an answer and it carries on.';
  await screen.findByRole('button', { name: 'BETA' }, SOON);
  expect(intro()).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'BETA' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent(words);
  await userEvent.keyboard('{Escape}');
  await userEvent.click(within(now()).getByRole('button', { name: /^Landing page/ }));
  expect(intro()).toBeNull();
  await userEvent.click(await screen.findByRole('button', { name: 'Undo: Landing page' }, SOON));
  await expect.poll(() => within(now()).queryByRole('button', { name: /^Landing page/ }), SOON).not.toBeNull();
  expect(intro()).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'BETA' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent(words);
}, 20_000);

test.each(['played', 'chief', 'outPage', 'outSignedOut', 'goesOn', 'cardChanged', 'cardFilled'])('%s has its earlier answers on the Map and keeps the introduction behind BETA', async (state) => {
  await open(state);
  expect(feedIn(state).places.some((p) => p.state === 'decided')).toBe(true);
  expect(document.querySelector('[data-feed-what]')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'BETA' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent('Tap an answer and it carries on.');
}, 20_000);

test('an answer that was refused is not called sent: the line says it and leads back to the card', async () => {
  // Somebody answered it in the chat a moment before.
  const refuses = reply(routes.answer, () => {
    feedIn('cards').cards[0]!.state = 'answered';
    engine('cards').bump(feedIn('cards'));
    return answers.refused(409, 'card_closed');
  });
  await open('cards', '/feed', [refuses]);
  const first = title();
  await press('Plans first');
  await expect.poll(title, SOON).not.toBe(first);
  await expect.poll(line, SOON).toMatch(/^Chief did not need this any more\./);
  expect(line()).not.toContain('Undo');
  await userEvent.click(screen.getByRole('button', { name: 'Show it' }));
  await expect.poll(title, SOON).toBe(first);
  expect(now()).toHaveTextContent('Chief did not need this any more.');
}, 30_000);

test('while sending is being switched off an answer stays here, and it goes out when that was refused', async () => {
  let letGo = (): void => undefined;
  const gate = new Promise<void>((done) => { letGo = done; });
  const sent: unknown[] = [];
  await open('cardLook', '/feed', [
    reply(routes.update, async () => { await gate; return answers.refused(400, 'bad_request'); }),
    reply(routes.answer, (req) => { sent.push(req.body); return answers.ok(engine('cardLook').answer(feedIn('cardLook').wire.id, 'c50', keyOut('c50')!, req.body as Record<string, unknown>)); }),
  ]);
  await more('Send my answers to the Bot', 'menuitemcheckbox');
  await press('Plans first');
  await wait(1500);
  expect(sent).toEqual([]);
  letGo();
  await expect.poll(() => sent.length, SOON).toBe(1);
}, 30_000);

describe('a card that was settled elsewhere', () => {
  const card = (id: string) => cardOf({ id, feed: 'f', kind: 'question', state: 'waiting', title: id, can: ['choice', 'skip'], choices: [{ id: 'a', text: 'A', sub: '' }] })!;
  const state = (more: Partial<DeckState>): DeckState => ({ given: {}, gone: [], connected: true, outbox: [], takeable: null, order: [], feed: { work: null }, ...more }) as DeckState;
  /** Whether the page goes on from the card by itself. */
  const goesOn = async (s: DeckState, stays = false): Promise<boolean> => {
    const [putAway, go] = [vi.fn(), vi.fn()];
    const { unmount } = renderHook(() => { useSettled({ putAway } as unknown as Deck, s, [{ key: 'a/0', card: card('a') }], 0, true, () => stays, go); });
    await act(() => wait(500));
    unmount();
    return go.mock.calls.length > 0 && putAway.mock.calls.length > 0;
  };
  test('makes room also when it was the last one, when nothing is known of the Bot, and while something can be taken back', async () => {
    expect(await goesOn(state({}))).toBe(true);
    expect(await goesOn(state({ order: ['b'], takeable: { key: 'k', untilSent: true } }))).toBe(true);
  });
  test('stays while it says something itself, as that it lies in the folder now, with Undo', async () => {
    expect(await goesOn(state({}), true)).toBe(false);
  });
  test('stays while the page cannot be sure', async () => {
    expect(await goesOn(state({ order: ['a'] }))).toBe(false);
    expect(await goesOn(state({ connected: false }))).toBe(false);
    expect(await goesOn(state({ feed: null }))).toBe(false);
    expect(await goesOn(state({ outbox: [{} as DeckState['outbox'][number]] }))).toBe(false);
  });
});

describe('a Feed that is not started', () => {
  const SECOND = 'API docs';
  const second = (): { id: string; name: string } => engine('manyFeeds').feeds[1]!.wire;

  test('on a phone the way back leads to a Feed that runs, and never to the same one', async () => {
    await renderPage(page, { state: 'manyFeeds', path: '/feed' });
    await expect.poll(() => engineOf('manyFeeds')?.feeds.length ?? 0, SOON).toBeGreaterThan(1);
    expect(second().name).toBe(SECOND);
    const { router } = await renderPage(page, { state: 'manyFeeds', path: `/feed?feed=${encodeURIComponent(second().id)}` });
    await userEvent.click((await screen.findAllByRole('button', { name: 'Show my Feeds' }, SOON)).at(-1)!);
    await expect.poll(() => new URLSearchParams(router.state.location.search).get('feed'), SOON).toBe(feedIn('manyFeeds').wire.id);
  }, 20_000);

  test('whoever goes elsewhere while it is saved starts nothing there', async () => {
    const seen: string[] = [];
    await renderPage(page, {
      state: 'new', path: '/feed?tone=warm', rules: [
        reply(routes.update, (req) => { seen.push('save'); setRealm('global'); return answers.ok(engine('new').patch(feedIn('new').wire.id, req.body as Record<string, unknown>)); }),
        reply(routes.start, () => { seen.push('start'); return answers.ok({}); }),
      ],
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }, SOON));
    await expect.poll(() => seen, SOON).toContain('save');
    await wait(1000);
    expect(seen).toEqual(['save']);
  }, 20_000);

  test('a place is its computer and its realm', () => {
    const at = (computer: string, realm: string): At => ({ target: { project: { id: 'p' }, container: { id: computer } }, realm, key: '' }) as At;
    expect(isAt(at('nowhere', 'global'))).toBe(false);
  });
});

test('an ignored question stands on the Map as ignored, and in no count of what is decided or open', async () => {
  await open('played');
  const place = feedIn('played').places.find((p) => p.state === 'decided')!;
  Object.assign(place, { state: 'ignored', value: '' });
  const places = placesOf(engine('played').map(feedIn('played').wire.id));
  expect(places.find((p) => p.id === place.id)?.state).toBe('ignored');
  expect(mapPartOf(places, { place: '', title: '', area: place.area }, [])?.rows.map((x) => x.id) ?? []).not.toContain(place.id);
  await more('Earlier cards');
  await userEvent.click(within(await screen.findByRole('dialog', undefined, SOON)).getByRole('button', { name: 'Map' }));
  const map = await screen.findByRole('dialog', { name: 'Map' }, SOON);
  const row = (await within(map).findByText(place.question, undefined, SOON)).closest('li')!;
  expect(row).toHaveTextContent('ignored');
  expect(within(row).getByRole('button', { name: `Change ${place.question}` })).toBeEnabled();
}, 20_000);
