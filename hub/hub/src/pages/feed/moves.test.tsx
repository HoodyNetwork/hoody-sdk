// The Feed's page under the fingers: keys, the wheel, a lost connection, and what no key and no swipe may do.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { answers, reply } from '@core';
import { csvOf } from './csv';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { typedFor } from './own';
import { framedDraft } from './parts/DraftFrame';
import { routes } from './routes';
import { cardStands } from './testRig';

const open = (state: string, path = '/feed') => renderPage(page, { state, path });
const button = (name: string | RegExp) => screen.findByRole('button', { name }, { timeout: 5000 });
const text = (words: string | RegExp) => screen.findByText(words, undefined, { timeout: 5000 });
const card = (): HTMLElement => document.querySelector<HTMLElement>('[data-feed-card]')!;
const place = (): HTMLElement => document.querySelector<HTMLElement>('[data-feed-place]')!;
const cardsOf = (state: string) => engineOf(state)!.feeds[0]!.cards;
/** What was answered on the sample's agent, in the order of the presses. */
const sent = (state: string): string[] => cardsOf(state).flatMap((c) => (c.answer ? [`${c.title}: ${c.answer.kind}`] : []));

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
  it('go on working after ten presses, also when a button had the focus', async () => {
    await open('running');
    await text('January is empty. Shall we start with refills?');
    (await button('Skip')).focus();
    const titles = new Set([card().textContent]);
    for (let i = 0; i < 10; i++) {
      await cardStands();
      await userEvent.keyboard(i % 3 === 0 ? '{ArrowDown}' : '1');
      // An own card takes no number: the arrow goes on.
      if (titles.has(card().textContent)) await userEvent.keyboard('{ArrowDown}');
      titles.add(card().textContent);
      expect(place()).toHaveFocus();
    }
    expect(titles.size).toBe(11);
    // And back again.
    await userEvent.keyboard('{ArrowUp}');
    expect(await button('Back to the cards')).toBeVisible();
  });
  it('1 answers, u takes it back, and the card is there again', async () => {
    await open('running');
    await text('January is empty. Shall we start with refills?');
    await cardStands();
    await userEvent.keyboard('1');
    expect(await text(/^Refills\./)).toBeVisible();
    expect(screen.queryByText('January is empty. Shall we start with refills?')).toBeNull();
    await userEvent.keyboard('u');
    expect(await text('January is empty. Shall we start with refills?')).toBeVisible();
    await expect.poll(() => engineOf('running')!.feeds[0]!.places.find((p) => p.id === 'start')?.state).toBe('open');
  });
  it('are silent while somebody types and with Ctrl, Alt or Cmd', async () => {
    await open('running');
    await text('January is empty. Shall we start with refills?');
    for (const k of ['{Control>}1{/Control}', '{Alt>}1{/Alt}', '{Meta>}1{/Meta}']) await userEvent.keyboard(k);
    await cardStands();
    await userEvent.click(await button('In my words'));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), '12 mini candles');
    await cardStands();
    expect(screen.getByText('January is empty. Shall we start with refills?')).toBeVisible();
    await userEvent.keyboard('{Enter}');
    expect(await text(/^12 mini candles\./)).toBeVisible();
    await expect.poll(() => sent('running')).toEqual(['January is empty. Shall we start with refills?: own']);
  });
  it('are silent while a sheet is open, and work at once when it is closed', async () => {
    await open('running');
    await text('January is empty. Shall we start with refills?');
    await userEvent.keyboard('m');
    await screen.findByRole('dialog', { name: 'Map' }, { timeout: 5000 });
    await userEvent.keyboard('1{ArrowDown}');
    expect(sent('running')).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    await expect.poll(() => place() === document.activeElement).toBe(true);
    await cardStands();
    await userEvent.keyboard('2');
    await expect.poll(() => sent('running')).toEqual(['January is empty. Shall we start with refills?: choice']);
  });
});

describe('a second press right after the first', () => {
  // Each press by its own time after the first one, on a real clock: 40 ms of play for a slow computer.
  const at = async (from: number, ms: number): Promise<void> => { await new Promise((r) => { setTimeout(r, Math.max(0, from + ms - performance.now())); }); };
  const FIRST = 'January is empty. Shall we start with refills?';
  const bySkip = async (): Promise<void> => { fireEvent.click(screen.getByRole('button', { name: 'Skip' })); };
  const byKey = async (): Promise<void> => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' }); };
  it.each([['button', bySkip], ['key', byKey]])('Skip by the %s: a second one at 300 and 500 ms leaves the card, at 700 ms it goes on, and Undo is free', async (_, skip) => {
    await open('running');
    await text(FIRST);
    await cardStands();
    const from = performance.now();
    await skip();
    const second = card().textContent;
    expect(second).not.toContain(FIRST);
    await at(from, 300);
    await skip();
    expect(card().textContent).toBe(second);
    await at(from, 500);
    await skip();
    expect(card().textContent).toBe(second);
    await at(from, 700);
    await skip();
    expect(card().textContent).not.toBe(second);
    // A second one at once does not count, and Undo brings back the card the last one that counted has skipped.
    await skip();
    await userEvent.keyboard('u');
    expect(card().textContent).toBe(second);
  });
  it('Skip twice, the second did not count: Undo brings back the first card', async () => {
    await open('running');
    await text(FIRST);
    await cardStands();
    await byKey();
    await byKey();
    await userEvent.keyboard('u');
    expect(card()).toHaveTextContent(FIRST);
    await expect.poll(() => sent('running')).toEqual([]);
  });
  it('two answers 100 ms apart answer one card; 300 ms after it stands the next one counts', async () => {
    await open('running');
    await text(FIRST);
    await cardStands();
    const from = performance.now();
    await userEvent.keyboard('1');
    const second = card().textContent;
    await at(from, 100);
    await userEvent.keyboard('1');
    fireEvent.click(document.querySelector('[data-feed-answers] button')!);
    expect(card().textContent).toBe(second);
    await at(from, 330);
    await userEvent.keyboard('1');
    expect(card().textContent).not.toBe(second);
    await expect.poll(() => sent('running')).toHaveLength(2);
  });
  it('a key that is held down counts once', async () => {
    await open('running');
    await text(FIRST);
    await cardStands();
    await byKey();
    const second = card().textContent;
    const from = performance.now();
    for (let i = 1; i <= 9; i++) {
      await at(from, i * 100);
      fireEvent.keyDown(document.body, { key: 'ArrowDown', repeat: true });
    }
    expect(card().textContent).toBe(second);
    fireEvent.keyUp(document.body, { key: 'ArrowDown' });
    await byKey();
    expect(card().textContent).not.toBe(second);
  });
});

describe('nothing leaves the Feed by key or swipe', () => {
  it('a notice is only skipped: no key sends the repair', async () => {
    await open('notice');
    await text('Your Bot gets this message:');
    await cardStands();
    await userEvent.keyboard('1234{Enter}');
    expect(screen.getByText('Your Bot gets this message:')).toBeVisible();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => cardsOf('notice').find((c) => c.kind === 'notice')?.answer?.kind).toBe('skip');
  });
  it('no key puts a made thing in', async () => {
    await open('played', '/feed?sheet=made');
    await userEvent.click(await button('Open Your refill page'));
    await button('Put in');
    await userEvent.keyboard('1234uiomn{ArrowDown}{ArrowUp}');
    expect(engineOf('played')!.feeds[0]!.made.every((m) => m.put_in === null)).toBe(true);
  });
  it('the wheel over an answer goes on and answers nothing', async () => {
    await open('running');
    const answer = await button('Refills three people asked');
    await cardStands();
    fireEvent.wheel(answer, { deltaY: 100 });
    expect(await text('Skipped, still open on the Map.')).toBeVisible();
    await expect.poll(() => sent('running')).toEqual(['January is empty. Shall we start with refills?: skip']);
  });
});

describe('while somebody writes in their own words', () => {
  const FIRST = 'January is empty. Shall we start with refills?';
  const write = async () => {
    const { router } = await open('running');
    await text(FIRST);
    await cardStands();
    await userEvent.click(await button('In my words'));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), '12 mini candles');
    await cardStands();
    return router;
  };
  it('the wheel does not skip the question', async () => {
    await write();
    fireEvent.wheel(document.querySelector('[data-feed-question]')!, { deltaY: 100 });
    await new Promise((r) => { setTimeout(r, 100); });
    expect(card()).toHaveTextContent(FIRST);
    expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveValue('12 mini candles');
    expect(sent('running')).toEqual([]);
  });
  it('and the question is withdrawn: Use my words opens its place on the Map with the words', async () => {
    await write();
    const engine = engineOf('running')!;
    const f = engine.feeds[0]!;
    engine['withdraw'](f, f.cards.find((c) => c.title === FIRST)!);
    engine.bump(f);
    expect(await text('This no longer needs an answer.')).toBeVisible();
    await cardStands();
    await userEvent.click(await button('Use my words'));
    const map = await screen.findByRole('dialog', { name: 'Map' }, { timeout: 5000 });
    expect(await within(map).findByRole('textbox', { name: /^Your answer to: / }, { timeout: 5000 })).toHaveValue('12 mini candles');
    expect(card()).not.toHaveTextContent(FIRST);
    await userEvent.click(within(map).getByRole('button', { name: 'Use this' }));
    await expect.poll(() => f.places.find((p) => p.id === 'start')).toMatchObject({ state: 'decided', value: '12 mini candles' });
  });
  it('and on a wide page another tab is opened before they are used: they stand on the Map again', async () => {
    const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
    try {
      await write();
      const engine = engineOf('running')!;
      const f = engine.feeds[0]!;
      engine['withdraw'](f, f.cards.find((c) => c.title === FIRST)!);
      engine.bump(f);
      expect(await text('This no longer needs an answer.')).toBeVisible();
      await cardStands();
      await userEvent.click(await button('Use my words'));
      const field = () => screen.findByRole('textbox', { name: /^Your answer to: / }, { timeout: 5000 });
      expect(await field()).toHaveValue('12 mini candles');
      await userEvent.click(screen.getByRole('tab', { name: /^Made/ }));
      await expect.poll(() => screen.queryByRole('textbox', { name: /^Your answer to: / })).toBeNull();
      await userEvent.click(screen.getByRole('tab', { name: /^Map/ }));
      expect(await field()).toHaveValue('12 mini candles');
    } finally {
      wide.mockRestore();
    }
  });
  it('and on a wide page they are changed on the Map, then Back and Forward: the changed words stand there', async () => {
    const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
    try {
      const router = await write();
      const engine = engineOf('running')!;
      const f = engine.feeds[0]!;
      engine['withdraw'](f, f.cards.find((c) => c.title === FIRST)!);
      engine.bump(f);
      expect(await text('This no longer needs an answer.')).toBeVisible();
      await cardStands();
      await userEvent.click(await button('Use my words'));
      const field = () => screen.findByRole('textbox', { name: /^Your answer to: / }, { timeout: 5000 });
      expect(await field()).toHaveValue('12 mini candles');
      await userEvent.type(await field(), ', no wick');
      expect(await field()).toHaveValue('12 mini candles, no wick');
      act(() => { router.history.back(); });
      await expect.poll(() => screen.queryByRole('textbox', { name: /^Your answer to: / }), { timeout: 5000 }).toBeNull();
      act(() => { router.history.forward(); });
      expect(await field()).toHaveValue('12 mini candles, no wick');
    } finally {
      wide.mockRestore();
    }
  });
  it('and the window gets narrow while they are changed on the Map: the changed words stand on the phone’s Map', async () => {
    const looks: { el: Element; look: () => void }[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(private look: () => void) {}
      observe(el: Element) { looks.push({ el, look: this.look }); }
      unobserve() {}
      disconnect() {}
    });
    const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
    try {
      await write();
      const engine = engineOf('running')!;
      const f = engine.feeds[0]!;
      engine['withdraw'](f, f.cards.find((c) => c.title === FIRST)!);
      engine.bump(f);
      expect(await text('This no longer needs an answer.')).toBeVisible();
      await cardStands();
      await userEvent.click(await button('Use my words'));
      const field = () => screen.findByRole('textbox', { name: /^Your answer to: / }, { timeout: 5000 });
      expect(await field()).toHaveValue('12 mini candles');
      expect(screen.queryByRole('dialog', { name: 'Map' })).toBeNull();
      await userEvent.type(await field(), ', no wick');
      wide.mockReturnValue(390);
      // Only the Feed's own frame is measured again (parts/Frame.tsx), nothing of the kit's.
      const frame = document.querySelector('[data-feed-run]')!.closest('[data-wide]');
      const again = looks.filter((l) => l.el === frame);
      expect(again).not.toEqual([]);
      act(() => { for (const { look } of again) look(); });
      const map = await screen.findByRole('dialog', { name: 'Map' }, { timeout: 5000 });
      expect(await within(map).findByRole('textbox', { name: /^Your answer to: / }, { timeout: 5000 })).toHaveValue('12 mini candles, no wick');
    } finally {
      wide.mockRestore();
      vi.unstubAllGlobals();
    }
  });
  it('and its place is not on the Map: the words cannot be used there, and they stay', async () => {
    await write();
    const engine = engineOf('running')!;
    const f = engine.feeds[0]!;
    const mine = f.cards.find((c) => c.title === FIRST)!;
    f.places = f.places.filter((p) => p.id !== mine.place);
    engine['withdraw'](f, mine);
    engine.bump(f);
    await expect.poll(() => screen.getByRole('button', { name: 'Use my words' }).getAttribute('aria-disabled'), { timeout: 5000 }).toBe('true');
    await cardStands();
    await userEvent.type(screen.getByRole('textbox', { name: 'Your answer' }), '{Enter}');
    expect(typedFor(mine.id)).toBe('12 mini candles');
    expect(screen.queryByRole('dialog', { name: 'Map' })).toBeNull();
  });
});

it('on a low page the one line says that an answer was not taken, not what the press after it led to', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  let arrive = (): void => undefined;
  const onItsWay = new Promise<void>((done) => { arrive = done; });
  // The first answer is on its way until the second one is pressed; its question was withdrawn meanwhile.
  await renderPage(page, { state: 'running', path: '/feed', rules: [{ ...reply(routes.answer, async () => { await onItsWay; return answers.refused(409, 'card_withdrawn'); }), times: 1 }] });
  await text('January is empty. Shall we start with refills?');
  const answer = async (): Promise<void> => {
    await cardStands();
    await userEvent.click(document.querySelector('[data-feed-answers] button')!);
  };
  const lines = (): string[] => [...document.querySelectorAll('[data-feed-note] > *')].map((x) => x.textContent);
  await answer();
  await answer();
  await expect.poll(lines, { timeout: 5000 }).toHaveLength(1);
  expect(lines()[0]).not.toMatch(/came too late/);
  const engine = engineOf('running')!;
  engine['withdraw'](engine.feeds[0]!, cardsOf('running').find((c) => c.title === 'January is empty. Shall we start with refills?')!);
  arrive();
  expect(await text(/^Your answer to “January is empty\. Shall we start with refills\?” came too late for its card\./)).toBeVisible();
  expect(lines()).toHaveLength(1);
  await userEvent.click(await button('Answer it now'));
  expect(await screen.findByRole('dialog', { name: 'Map' }, { timeout: 5000 })).toBeVisible();
});

describe('a line that fails', () => {
  it('no connection: the cards stay, the next one is there at once, and the answers wait', async () => {
    await open('offline');
    // The answers lie in this tab's memory (keep.ts), so the line asks to keep the page open.
    expect(await text(/^No connection\. \d cards are here\. Keep this page open: your answers are sent when the connection is back\.$/)).toBeVisible();
    await cardStands();
    await userEvent.click(await button('Skip'));
    expect(card()).toBeVisible();
    expect(await text('No connection. 1 answer waits. Keep this page open: it is sent when the connection is back.')).toBeVisible();
  });
  it('three answers whose fate nobody knows wait, and the cards go on', async () => {
    await open('waiting');
    await text('January is empty. Shall we start with refills?');
    const seen = new Set<string | null>();
    for (let i = 0; i < 3; i++) {
      seen.add(card().textContent);
      await cardStands();
      await userEvent.keyboard('1');
    }
    seen.add(card().textContent);
    expect(seen.size).toBe(4);
    expect(await text(/3 answers wait\. Keep this page open: they are sent when the connection is back\.$/)).toBeVisible();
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
