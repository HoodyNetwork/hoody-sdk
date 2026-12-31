// The Feed's page under the fingers: keys, a lost connection, and what no key may do. How a swipe and a wheel move the cards is
// swipe.simple.test.ts's, and that a double press answers one card alone is measured in a browser (feed.places.spec.ts): here
// nothing is laid out, and a card stands at once.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, reply } from '@core';
import { csvOf } from './csv';
import { dropDecks } from './data';
import { NOTED_MS } from './deck';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { typedFor } from './own';
import { framedDraft } from './parts/DraftFrame';
import { routes } from './routes';
import { lineOffers, lineSays, moreButton, onScreen } from './testRig';

const SOON = { timeout: 5000 };
const FIRST = 'Installs are flat. Start with a landing page?';
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => document.querySelector('[data-now]')?.getAttribute('aria-label') ?? '';
const stop = (): string | null => now().getAttribute('data-feed-stop');
const press = (name: string | RegExp) => userEvent.click(within(now()).getByRole('button', { name }));
const field = () => within(now()).getByRole('textbox', { name: 'In your words' });
const open = async (state: string, path = '/feed') => {
  const r = await renderPage(page, { state, path });
  await expect.poll(onScreen, { timeout: 12_000 }).not.toBeNull();
  return r;
};
const cardsOf = (state: string) => engineOf(state)!.feeds[0]!.cards;
/** What was answered on the sample's agent. */
const sent = (state: string): string[] => cardsOf(state).flatMap((c) => (c.answer ? [`${c.title}: ${c.answer.kind}`] : []));
const pause = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

const start = () => {
  dropDecks();
  resetFixtureServer();
};
beforeEach(start);
afterEach(() => {
  start();
  vi.restoreAllMocks();
});

describe('keys', () => {
  it('go on working through all that the open Bot asks, also when a button had the focus, and lead back again', async () => {
    await open('running');
    within(now()).getByRole('button', { name: 'Later' }).focus();
    const seen = [stop()];
    // Four questions, and the end that leads to the next Bot.
    for (let i = 0; i < 4; i++) {
      await userEvent.keyboard(i % 2 === 0 ? '{ArrowDown}' : '{PageDown}');
      expect(seen).not.toContain(stop());
      seen.push(stop());
      // The keyboard is on the card on the screen, never on a button that has gone.
      expect(now().contains(document.activeElement)).toBe(true);
    }
    await userEvent.keyboard('{ArrowUp}');
    expect(stop()).toBe(seen.at(-2));
    await userEvent.keyboard('{PageUp}');
    expect(stop()).toBe(seen.at(-3));
  });
  it('an answer brings the next card, and its Undo the same one again, open', async () => {
    await open('running');
    // Undo is there for five seconds. On a busy computer finding it takes longer, so that one clock is held.
    const real = globalThis.setTimeout;
    const held = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => real(run, ms === NOTED_MS ? 60_000 : ms)) as typeof setTimeout);
    await press(/^Landing page/);
    held.mockRestore();
    await expect.poll(title, SOON).not.toBe(FIRST);
    await userEvent.click(await screen.findByRole('button', { name: 'Undo: Landing page' }, SOON));
    await expect.poll(title, SOON).toBe(FIRST);
    expect(within(now()).getByRole('button', { name: /^Landing page/ })).toBeEnabled();
    await expect.poll(() => engineOf('running')!.feeds[0]!.places.find((p) => p.id === 'start')?.state).toBe('open');
  });
  it('are silent while somebody types and with Ctrl, Alt, Shift or Cmd', async () => {
    await open('running');
    for (const k of ['Control', 'Alt', 'Meta', 'Shift']) await userEvent.keyboard(`{${k}>}{ArrowDown}{/${k}}`);
    expect(title()).toBe(FIRST);
    await press('In my words');
    await userEvent.type(field(), '12 mini candles');
    await userEvent.keyboard('{ArrowDown}{PageDown}{ArrowUp}');
    expect(title()).toBe(FIRST);
    expect(field()).toHaveValue('12 mini candles');
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => sent('running'), SOON).toEqual([`${FIRST}: own`]);
  });
  it('are silent while a view is open, and work at once when it is closed', async () => {
    await open('running');
    await userEvent.click(moreButton()!);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Earlier cards' }));
    await screen.findByRole('dialog', undefined, SOON);
    await userEvent.keyboard('i{ArrowDown}');
    expect(title()).toBe(FIRST);
    expect(sent('running')).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(title, SOON).not.toBe(FIRST);
  });
});

describe('nothing leaves the Feed by a key', () => {
  it.each(['running', 'notice', 'idea', 'draftCard', 'take', 'forYou'])('%s: no digit, letter or Enter answers a card', async (state) => {
    await open(state);
    const first = title();
    // Some of these Feeds were answered for a while before.
    const before = sent(state);
    await userEvent.keyboard('1234uymn{Enter}');
    await pause(300);
    expect(title()).toBe(first);
    expect(sent(state)).toEqual(before);
  });
  it('to go past a notice sends no repair', async () => {
    await open('notice');
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => cardsOf('notice').find((c) => c.kind === 'notice')?.answer?.kind, SOON).toBe('skip');
  });
  it('no key puts a made thing in', async () => {
    await open('played', '/feed?sheet=made');
    await userEvent.click(await screen.findByRole('button', { name: 'Open Your landing page' }, SOON));
    await screen.findByRole('button', { name: 'Put in' }, SOON);
    await userEvent.keyboard('1234uiomn{ArrowDown}{ArrowUp}');
    expect(engineOf('played')!.feeds[0]!.made.every((m) => m.put_in === null)).toBe(true);
  });
});

describe('while somebody writes in their own words, and the question is withdrawn', () => {
  const withdrawn = async () => {
    await open('running');
    await press('In my words');
    await userEvent.type(field(), '12 mini candles');
    const engine = engineOf('running')!;
    const f = engine.feeds[0]!;
    const card = f.cards.find((c) => c.title === FIRST)!;
    engine['withdraw'](f, card);
    engine.bump(f);
    await expect.poll(() => now().textContent, SOON).toContain('Not sent');
    return { f, card };
  };
  it('the words stay to be read, are not sent, and no Enter sends them', async () => {
    const { card } = await withdrawn();
    expect(title()).toBe(FIRST);
    expect(now()).toHaveTextContent('12 mini candlesNot sent');
    await userEvent.keyboard('{Enter}');
    await pause(300);
    expect(sent('running')).toEqual([]);
    expect(typedFor(card.id)).toBe('12 mini candles');
  });
  it('its place is still answered on the Map', async () => {
    const { f } = await withdrawn();
    await userEvent.click(moreButton()!);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Earlier cards' }));
    await userEvent.click(within(await screen.findByRole('dialog', undefined, SOON)).getByRole('button', { name: 'Map' }));
    const map = within(await screen.findByRole('dialog', { name: 'Map' }, SOON));
    const { question } = f.places.find((p) => p.id === 'start')!;
    await userEvent.click(await map.findByRole('button', { name: `Answer ${question}` }, SOON));
    await userEvent.type(await map.findByRole('textbox', { name: `Your answer to: ${question}` }, SOON), '12 mini candles');
    await userEvent.click(map.getByRole('button', { name: 'Use this' }));
    await expect.poll(() => f.places.find((p) => p.id === 'start'), SOON).toMatchObject({ state: 'decided', value: '12 mini candles' });
  });
});

it('an answer that came too late says so also after the answer that followed it, and leads back to its card', async () => {
  let arrive = (): void => undefined;
  const onItsWay = new Promise<void>((done) => { arrive = done; });
  // The first answer is on its way until the second one is pressed; its question was withdrawn meanwhile.
  await renderPage(page, { state: 'running', path: '/feed', rules: [{ ...reply(routes.answer, async () => { await onItsWay; return answers.refused(409, 'card_withdrawn'); }), times: 1 }] });
  await expect.poll(title, SOON).toBe(FIRST);
  const answer = () => userEvent.click(now().querySelector('[data-feed-answers] button')!);
  await answer();
  await expect.poll(title, SOON).not.toBe(FIRST);
  await answer();
  engineOf('running')!['withdraw'](engineOf('running')!.feeds[0]!, cardsOf('running').find((c) => c.title === FIRST)!);
  arrive();
  await expect.poll(lineSays, { timeout: 15_000 }).toMatch(/did not need this any more\.$/);
  expect(document.querySelectorAll('[data-feed-line]')).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: 'Show it' }));
  await expect.poll(title, SOON).toBe(FIRST);
}, 30_000);

describe('a line that fails', () => {
  it('no connection: the cards stay, going past needs none, and an answer waits here with its Undo', async () => {
    await open('offline');
    await expect.poll(lineSays, SOON).toBe('No connection. It goes on by itself.');
    const first = title();
    await press('Later');
    await expect.poll(title, SOON).not.toBe(first);
    expect(onScreen()).toBeVisible();
    // What was only gone past is no answer that waits.
    expect(lineSays()).toBe('No connection. It goes on by itself.');
    await userEvent.click(now().querySelector('[data-feed-answers] button')!);
    await expect.poll(lineSays, SOON).toBe('No connection. Your answer is kept here and goes out later.');
    expect(lineOffers()).toEqual(['Undo']);
  });
  it('three answers whose fate nobody knows wait, and the cards go on', async () => {
    await open('unsent');
    const seen = new Set<string | null>();
    for (let i = 0; i < 3; i++) {
      seen.add(stop());
      await userEvent.click(now().querySelector('[data-feed-answers] button')!);
      await expect.poll(() => seen.has(stop()), SOON).toBe(false);
    }
    await expect.poll(lineSays, SOON).toBe('No connection. 3 answers are kept here and go out later.');
  });
});

describe('what a model wrote', () => {
  it('the policy stands before anything of a page draft', () => {
    const html = framedDraft('<title>x</title><p>Hello</p>');
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<title>'));
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/script-src|'unsafe-eval'/);
  });
  it('a table is read cell by cell, also with commas and quotes in a cell', () => {
    expect(csvOf('Scent,Note\r\nFig,"warm, ""green"""\nCedar\n')).toEqual({ head: ['Scent', 'Note'], rows: [['Fig', 'warm, "green"'], ['Cedar', '']], more: 0 });
  });
});
