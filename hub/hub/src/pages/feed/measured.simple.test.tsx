// drawn: the frame that looks a sheet over exists only on the page, and only its own message may count
// A finished sheet is looked over before its card comes. In a test nothing is laid out and no frame runs a script, so what the frame
// says is said for it here (`say`). What the script itself finds is a matter of real browsers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type * as Core from '@core';
import { answers, reply, type FixtureRequest, type FixtureRule } from '@core';
import { cryptIdleForTests } from '@core/cryptStore';
import { renderPage, screen, within } from '@app/testing';
import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createDeck, type Sent } from './deck';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { canMeasure, holdBack, isBare, mayGoBack, measuredOf, noteBare, notBefore } from './measured';
import page from './page';
import { cardOf, pageOf, workOf } from './parse';
import { measuredText } from './parts/DraftFrame';
import { closer, pictureOfSheet, toLookOver, whole, written } from './parts/paper';
import { Real } from './parts/Real';
import { routes } from './routes';
import { REPLY } from './sample/cards/fixtures';
import { notice, signHoursFirst, slip, slipFaulty } from './sample/sheets/fixtures';
import { endedOf, sayOf } from './work';
import FeedRows from './widget';

const standalone = vi.hoisted(() => ({ on: false }));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), isStandalone: () => standalone.on }));

const size = { w: 390, h: 844 };
beforeEach(() => {
  standalone.on = false;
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

type Wire = Record<string, unknown>;
const SOON = { timeout: 15_000 };
const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const frames = (): HTMLIFrameElement[] => [...document.querySelectorAll<HTMLIFrameElement>('[data-feed-measure]')];
const textOf = (f: Element | undefined): string => f?.getAttribute('srcdoc') ?? '';
/** The frame that looks over the sheet with these words. */
const over = (words: string): HTMLIFrameElement | undefined => frames().find((f) => textOf(f).includes(words));
const say = (f: HTMLIFrameElement | undefined, data: unknown, source: unknown = f?.contentWindow): void => {
  act(() => { window.dispatchEvent(new MessageEvent('message', { data, source: source as Window })); });
};
const found = (faults: unknown): unknown => ({ isBare: false, faults, gap: null, sizes: null });
const YARD = 'https://my-app.example/releases/2';
const SECOND = 'instructions for updating';

/** The sample's slip, with what goes out for it. `answer`: instead of the engine. */
async function open(state: string, answer?: (req: FixtureRequest) => ReturnType<typeof answers.ok> | ReturnType<typeof answers.lost>, more: FixtureRule[] = []) {
  const sent: { path: string; body: Wire }[] = [];
  const r = await renderPage(page, {
    state, path: '/feed', rules: [...more, reply(routes.measured, (req) => {
      const path = req.path.replace(/^.*\/feeds\/[^/]+/, '');
      sent.push({ path, body: req.body as Wire });
      const [, , id = '', , point = '', n = ''] = path.split('/');
      const engine = engineOf(state)!;
      return answer ? answer(req) : answers.ok(engine.measured(engine.feeds[0]!.wire.id, id, point, n, req.body as Wire));
    })],
  });
  await expect.poll(() => document.querySelector('[data-now]') !== null, SOON).toBe(true);
  return { ...r, sent };
}
/** Everything the page says while this goes on. */
async function watched(until: () => boolean): Promise<string> {
  const seen = new Set<string>();
  const from = Date.now();
  while (!until() && Date.now() - from < 15_000) {
    seen.add(document.body.textContent);
    await wait(20);
  }
  return [...seen].join('\n');
}

describe('the frame', () => {
  test.each([0, 50])('the lower edge fades by the measured page overflow of %i pixels', async (overflow) => {
    await open('outPage');
    const edge = (): HTMLElement | null | undefined => now().querySelector('[data-real] img[data-feed-page]')?.parentElement;
    const measuring = (): HTMLIFrameElement | null | undefined => edge()?.querySelector<HTMLIFrameElement>('[data-feed-measure]');
    await expect.poll(() => measuring() instanceof HTMLIFrameElement, SOON).toBe(true);
    const frame = measuring()!;
    const high = parseFloat(frame.style.blockSize);
    say(frame, { isBare: false, wide: parseFloat(frame.style.inlineSize), high: high + overflow });
    expect(measuring()).toBeNull();
    expect(edge()?.getAttribute('data-cut')).toBe(overflow ? 'below' : null);
  });
  test('may run a script and nothing else, and only ours: by a word that is new each time, from a file of its own', () => {
    const text = measuredText('<p>x', 'https://hub.example/assets/measure.js', 'word-1');
    expect(text).toMatch(/^<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; [^"]*; script-src 'nonce-word-1'">/);
    expect(text.match(/<script/g)).toHaveLength(1);
    expect(text).toContain('<script nonce="word-1" src="https://hub.example/assets/measure.js"></script><p>x');
    expect(text).not.toMatch(/script-src[^"]*unsafe/);
  });
  test('stands out of sight in the page, for the sheet with its own words', async () => {
    await open('cardGoesBack');
    await expect.poll(() => over(SECOND) !== undefined, SOON).toBe(true);
    const f = over(SECOND)!;
    expect([f.getAttribute('sandbox'), f.getAttribute('aria-hidden'), f.getAttribute('tabindex'), f.style.inlineSize, f.style.blockSize]).toEqual(['allow-scripts', 'true', '-1', '794px', '1123px']);
    // The two walls of every other frame stand as they did.
    for (const other of document.querySelectorAll('iframe:not([data-feed-measure])')) expect(other.getAttribute('sandbox')).toBe('');
  }, 30_000);
  test('what could lead it away, or load something, is taken out of the sheet', () => {
    const kept = toLookOver(slip.replace('<head>', '<head><meta http-equiv="refresh" content="1"><base href="/x"><link rel="stylesheet" href="/x"><script>1</script>'));
    expect(kept).not.toMatch(/http-equiv|<base|<link|<script/);
    expect(kept).toContain(YARD);
    expect(kept).toContain('data-sheet');
  });
  test('a style of its own goes along a second time: where it may not count, Firefox empties the first', () => {
    expect(toLookOver(slipFaulty)).toContain('<span style="white-space:nowrap" data-own-style="white-space:nowrap">');
  });
  test('an answer is numbers and text, at most 20 faults of 200 letters; anything else is none', () => {
    expect(measuredOf(found(Array.from({ length: 30 }, () => 'x'.repeat(300))))!.faults).toEqual(Array.from({ length: 20 }, () => 'x'.repeat(200)));
    expect(measuredOf(found([{ toString: () => 'x' }]))!.faults).toBeNull();
    expect(measuredOf(found('fine'))!.faults).toBeNull();
    expect(measuredOf(found(null))!.faults).toBeNull();
    expect([null, 'x', [], { faults: [] }].map(measuredOf)).toEqual([null, null, null, null]);
    expect(measuredOf({ isBare: true, faults: null, gap: 7, sizes: [0.5, 'x'] })).toEqual({ isBare: true, faults: null, gap: null, sizes: null });
  });
  test('only what comes from this very frame counts', async () => {
    const { sent } = await open('cardGoesBack');
    await expect.poll(() => over(SECOND) !== undefined, SOON).toBe(true);
    say(over(SECOND), found([]), window);
    say(over(SECOND), found([]), null);
    await wait(300);
    expect(sent).toEqual([]);
    say(over(SECOND), found([]));
    await expect.poll(() => sent.length, SOON).toBe(1);
  }, 30_000);
  test('the script is a file by itself, without a word of the page', () => {
    const script = readFileSync(join(import.meta.dirname, 'parts/measure.js'), 'utf8');
    expect(script).not.toMatch(/^\s*(import|export)\b/m);
  });
});

describe('a finished sheet with faults', () => {
  test('goes back before anybody has seen it as finished, and comes when it is right', async () => {
    const { sent } = await open('cardGoesBack');
    const FAULTS = ['"full list of changes" runs 210 px over the right edge of the sheet.'];
    const before = watched(() => sent.length > 0);
    await expect.poll(() => over(SECOND) !== undefined, SOON).toBe(true);
    say(over(SECOND), found(FAULTS));
    const between = watched(() => over(YARD) !== undefined && over(SECOND) === undefined);
    const words = (await before) + (await between);
    expect(sent).toEqual([{ path: '/cards/c56/files/7/0/measured', body: { sum: 'sum_slip_2', faults: FAULTS } }]);
    expect(words).not.toContain('Your summary is ready.');
    expect(words).not.toContain('Finished:');
    // Still the card with what is being made, and the line says the same.
    expect(words).toContain('Your summary');
    expect(line()).toContain('is making');
    say(over(YARD), found([]));
    await expect.poll(title, SOON).toBe('Your summary is ready.');
    expect(sent[1]).toEqual({ path: '/cards/c57/files/7/0/measured', body: { sum: 'sum_slip_3', faults: [] } });
    // What was found is for the agent alone.
    expect(document.body.textContent).not.toContain('runs 210 px');
  }, 40_000);
  test('nobody could say, or it took too long: after two seconds it comes as it is, and nothing is sent, then or later', async () => {
    const { sent, unmount } = await open('cardGoesBack');
    await expect.poll(() => over(SECOND) !== undefined, SOON).toBe(true);
    const from = Date.now();
    await expect.poll(title, { timeout: 3500 }).toBe('Your summary is ready.');
    expect(Date.now() - from).toBeGreaterThan(1500);
    say(over(SECOND), found(['late']));
    await wait(300);
    expect([sent, frames().filter((f) => textOf(f).includes(YARD))]).toEqual([[], []]);
    // Left and opened again.
    unmount();
    const again = await open('cardGoesBack');
    await expect.poll(title, SOON).toBe('Your summary is ready.');
    await wait(500);
    expect([again.sent, over(SECOND)]).toEqual([[], undefined]);
  }, 40_000);
  test('its text does not come at all: after two seconds the card comes all the same, and nothing is sent', async () => {
    const { sent } = await open('cardGoesBack', undefined, [reply(routes.file, () => new Promise(() => undefined))]);
    await expect.poll(() => engineOf('cardGoesBack')!.feeds[0]!.cards.some((c) => c.id === 'c56'), SOON).toBe(true);
    const from = Date.now();
    await expect.poll(title, { timeout: 5000 }).toBe('Your summary is ready.');
    expect(Date.now() - from).toBeGreaterThan(1500);
    expect(sent).toEqual([]);
  }, 30_000);
  test('a frame that cannot say it is "not measured", and never "faulty"', async () => {
    const { sent } = await open('cardGoesBack');
    await expect.poll(() => over(SECOND) !== undefined, SOON).toBe(true);
    say(over(SECOND), found(null));
    await expect.poll(title, SOON).toBe('Your summary is ready.');
    expect(sent).toEqual([]);
  }, 30_000);
  test('its answer is lost: the thing comes, and nothing is sent once more', async () => {
    const { sent } = await open('cardGoesBack', () => answers.lost());
    await expect.poll(() => over(SECOND) !== undefined, SOON).toBe(true);
    say(over(SECOND), found(['x']));
    await expect.poll(title, SOON).toBe('Your summary is ready.');
    await wait(500);
    expect(sent).toHaveLength(1);
  }, 40_000);
  test('several are looked over one after the other, the first one first', async () => {
    const cards = ['c1', 'c2'].map((id, i) => ({ ...card(id, outcome(i + 1, true)), feed: 'feed_0001' }));
    await renderPage(page, {
      state: 'cardChanged', path: '/feed', rules: [
        reply(routes.cards, async (req) => {
          if (Number(req.query.wait_seconds ?? 0) > 0) await wait(1000);
          return answers.ok({ revision: 9, feed: { ...(engineOf('cardChanged')!.list() as { feeds: Wire[] }).feeds[0], revision: 9 }, cards, withdrawn: [], for_you: [] });
        }),
        reply(routes.file, (req) => answers.ok({ path: 'x.html', kind: 'page', encoding: 'utf-8', content: `<html data-sheet><body>sheet of ${req.path.split('/').at(-4)}</body></html>`, same: true })),
      ],
    });
    await expect.poll(() => over('sheet of c1') !== undefined, SOON).toBe(true);
    expect([frames().length, over('sheet of c2')]).toEqual([1, undefined]);
    say(over('sheet of c1'), found(null));
    await expect.poll(() => over('sheet of c2') !== undefined, SOON).toBe(true);
    expect(over('sheet of c1')).toBeUndefined();
  }, 30_000);
  test('the list of Feeds is ahead, on the page: the line still says that it is being made', async () => {
    let isDone = false;
    await open('cardGoesBack', undefined, [reply(routes.list, () => {
      const all = engineOf('cardGoesBack')!.list() as { feeds: (Wire & { revision: number; work: { sent: { items: Wire[] }[] } })[] };
      const [f] = all.feeds;
      isDone = true;
      return answers.ok({ ...all, feeds: [{ ...f, revision: f!.revision + 5, work: { ...f!.work, making: undefined, on_the_way: 0, sent: f!.work.sent.map((n) => ({ ...n, items: n.items.map((i) => ({ ...i, state: 'done', card: 'c56' })) })) } }] });
    })]);
    await expect.poll(() => over(SECOND) !== undefined, SOON).toBe(true);
    expect(isDone).toBe(true);
    expect(line()).toContain('is making');
  }, 30_000);
  test('Home does not call it finished either', async () => {
    const card = { id: 'c1', feed: 'f1', bot: 'b', kind: 'outcome', state: 'waiting', title: 'Your summary is ready.', can: ['good'], outcomes: [outcome(7, true)] };
    const Rows = () => <><h1>Home</h1><FeedRows /></>;
    await renderPage({ ...page, load: () => Promise.resolve({ default: Rows }) }, {
      state: 'cardChanged', path: '/feed', rules: [reply(routes.cards, () => answers.ok({ revision: 1, feed: (engineOf('cardChanged')!.list() as { feeds: Wire[] }).feeds[0], cards: [card], withdrawn: [], for_you: [] }))],
    });
    const row = await screen.findByRole('link', { name: /has something for you/ }, SOON);
    expect(row).not.toHaveTextContent('Your summary is ready.');
    expect(within(row).getByText('Look at it')).toBeInTheDocument();
  }, 30_000);
});

// ── the rules, without a page ────────────────────────────────────────────────────

const outcome = (point: number, measure: boolean, kind = 'page'): Wire =>
  ({ point, state: 'done', question: 'Q', value: 'Yes', title: `Thing ${point}`, files: [{ path: `${point}.html`, change: 'new', kind, bytes: 9, sum: `s${point}`, ...(measure ? { measure: true, measured: '' } : { measure: false, measured: 'fine' }) }] });
const card = (id: string, ...outcomes: Wire[]): Wire => ({ id, feed: 'f1', bot: 'b', from: 'bot', kind: 'outcome', state: 'waiting', title: String(outcomes[0]!.title), can: ['good', 'not_for_me', 'skip'], outcomes, answers_point: 0 });
const item = (point: number, state: string, id = ''): Wire => ({ point, state, card: id, id: `p${point}`, what: 'decided', question: 'Q', value: 'Yes', before: '' });
const work = (items: Wire[], more: Wire = {}): Wire =>
  ({ state: 'idle', bot: 'b', sends_at: null, trouble: '', waiting: [], on_the_way: 0, sent: [{ id: 'd1', message: 'm', at: '2026-01-01T00:00:00Z', state: 'answered', reply: 3, text: 'Done.', items }], ...more });
const feedWire = engineFeed();
function engineFeed(): Wire {
  return { id: 'f1', name: 'Shop', goal: 'g', folder: '', bots: ['b'], state: 'running', created_at: '2026-01-01T00:00:00Z', counts: { waiting: 0, new: 0, open: 0, decided: 0 }, today: { usd: 0, price_known: true, limit_usd: null }, settings: {}, working: [], problem: null };
}
const said = (revision: number, cards: Wire[], more: Wire = {}, withdrawn: string[] = []) =>
  pageOf({ revision, feed: { ...feedWire, revision, ...more }, cards, withdrawn, for_you: [] });

/** A deck, and what goes out from it. */
function rig(answer: (faults: readonly string[]) => Promise<Sent> = () => Promise.resolve({ ok: true, card: null, page: null })) {
  const sent: [string, readonly string[]][] = [];
  const shown = new Set<string>();
  let key = 0;
  const deck = createDeck({
    now: () => 0, newKey: () => `k${++key}`, later: () => () => undefined,
    send: () => new Promise(() => undefined), ask: () => new Promise(() => undefined),
    measured: (file, faults) => { sent.push([`${file.card}/${file.point}/${file.n}/${file.sum}`, faults]); return answer(faults); },
    wasShown: (name) => shown.has(name), noteShown: (names) => { for (const n of names) shown.add(n); },
  });
  const names = (): string[] => { const { shown: s, stock } = deck.state(); return [...(s?.type === 'card' ? [s.card] : []), ...stock].map((c) => `${c.id}:${(c.outcomes ?? []).map((o) => o.point).join()}`); };
  return { deck, sent, shown, names, first: () => deck.state().toMeasure[0]?.name ?? '' };
}

describe('what is held back', () => {
  test('only a file the agent asks about, and nothing is sent for any other', () => {
    const r = rig();
    r.deck.receive(said(1, [card('c1', outcome(1, false)), card('c2', outcome(2, true, 'picture'))]));
    expect([r.names(), r.deck.state().toMeasure, r.sent]).toEqual([['c1:1', 'c2:2'], [], []]);
  });
  test('the first one first, and each once, also when all is well', () => {
    const r = rig();
    r.deck.receive(said(1, [card('c1', outcome(1, true)), card('c2', outcome(2, true))]));
    expect([r.names(), r.deck.state().toMeasure.map((f) => f.card)]).toEqual([[], ['c1', 'c2']]);
    const name = r.first();
    r.deck.measured(name, []);
    expect([r.names(), r.sent]).toEqual([['c1:1'], [['c1/1/0/s1', []]]]);
    r.deck.measured(name, ['late']);
    r.deck.receive(said(2, [card('c1', outcome(1, true)), card('c2', outcome(2, true))]));
    r.deck.measured(name, ['late']);
    expect([r.names(), r.sent.length]).toEqual([['c1:1'], 1]);
  });
  test('of several results only the one that was not looked over; the agent takes out what is faulty', async () => {
    const r = rig(() => Promise.resolve({ ok: true, card: null, page: said(2, [card('c1', outcome(1, false))]) }));
    r.deck.receive(said(1, [card('c1', outcome(1, false), outcome(2, true))]));
    expect(r.names()).toEqual(['c1:1']);
    r.deck.measured(r.first(), ['x']);
    await Promise.resolve();
    await Promise.resolve();
    expect([r.names(), r.deck.state().toMeasure]).toEqual([['c1:1'], []]);
  });
  test('while the faults are on their way its card stays away, however long that takes', async () => {
    let answer: (s: Sent) => void = () => undefined;
    const r = rig(() => new Promise((done) => { answer = done; }));
    r.deck.receive(said(1, [card('c1', outcome(1, true))]));
    r.deck.measured(r.first(), ['x']);
    r.deck.receive(said(1, [card('c1', outcome(1, true))]));
    expect([r.names(), r.deck.state().toMeasure]).toEqual([[], []]);
    answer({ ok: true, card: null, page: said(2, [], {}, ['c1']) });
    await wait(0);
    expect(r.names()).toEqual([]);
  });
  test('one that was shown without being looked over is not asked about again: that is kept', () => {
    const r = rig();
    r.deck.receive(said(1, [card('c1', outcome(1, true))]));
    r.deck.measured(r.first(), null);
    expect([r.names(), r.sent, r.shown.size]).toEqual([['c1:1'], [], 1]);
  });
  test('looked at again after that, nothing else changes: no connection stays no connection', () => {
    const r = rig();
    r.deck.receive(said(1, [card('c1', outcome(1, true))]));
    r.deck.lost();
    r.deck.measured(r.first(), null);
    expect([r.deck.state().connected, r.names()]).toEqual([false, ['c1:1']]);
  });
  test('the line takes it as still being worked on: nothing has ended, and no card is named', () => {
    const p = said(1, [card('c1', outcome(1, true))], { work: work([item(1, 'done', 'c1')]), ready: [{ card: 'c1', name: 'Thing', file: 0, ...outcome(1, true) }] });
    const open = holdBack(p, () => false, undefined);
    expect(endedOf(open.page.feed)).toEqual([]);
    expect(open.page.feed.work!.onTheWay).toBe(1);
    expect(open.page.feed.ready).toEqual([]);
    expect(sayOf({ given: {}, feed: open.page.feed }, undefined, { fresh: [], cardOf: () => undefined, isAhead: () => false })).toEqual({ is: 'working', since: 0 });
    // It waits, so nobody says that there is nothing more.
    expect([open.order, open.page.cards]).toEqual([['c1'], []]);
    const free = holdBack(p, () => true, undefined);
    expect([endedOf(free.page.feed).length, free.page]).toEqual([1, p]);
  });
  test('the list of Feeds is ahead of the cards: what has ended there is no news yet', () => {
    const [before, after] = [workOf(work([item(1, 'working')], { on_the_way: 1 })), workOf(work([item(1, 'done', 'c1')]))];
    expect(notBefore(after, before)!.sent[0]!.items[0]).toMatchObject({ state: 'working', card: '' });
    expect(notBefore(after, after)).toBe(after);
  });
  test('words to the Bot about a sheet are like words about what is being made: once it has replied nothing is said', () => {
    const feed = said(1, [], { work: work([{ ...item(9, 'said'), what: 'measured' }]) }).feed;
    expect(endedOf(feed)).toEqual([]);
    expect(sayOf({ given: {}, feed }, undefined, { fresh: [], cardOf: () => undefined, isAhead: () => false })).toEqual({ is: 'rest' });
  });
});

// ── the gap ──────────────────────────────────────────────────────────────────────

/** A picture until a frame has said that styles count there, and the frame from then on: both lie in the same place. */
const lies = (): string => now().querySelector('[data-real] [data-front]')?.parentElement?.style.transform ?? '';
const matrix = ({ scale, x, y }: { scale: number; x: number; y: number }): string => `matrix(${[scale, 0, 0, scale, x, y].join()})`;
const zoomOf = (html: string): number => Number(/zoom:([\d.]+)/.exec(new DOMParser().parseFromString(html, 'text/html').querySelector('mark')?.getAttribute('style') ?? '')?.[1]);
const zooms = (): number[] => [...document.querySelectorAll('[data-feed-stop="0"] [data-real] iframe:not([data-feed-measure])')].map((f) => zoomOf(textOf(f))).filter((x) => !Number.isNaN(x));

describe('the gap of a question', () => {
  test('is found where nobody says how far down it is, and the sheet comes closer to it', async () => {
    await open('cardFillAlone');
    await expect.poll(() => over('Time left on API v1') !== undefined, SOON).toBe(true);
    const f = over('Time left on API v1')!;
    expect(lies()).toBe(matrix(whole(size)));
    expect(JSON.parse(/data-words="([^"]*)"/.exec(textOf(f))![1]!.replace(/&quot;/g, '"'))).toEqual(['30 days', '3 months', 'Until May 31']);
    say(f, { isBare: false, faults: null, gap: 0.5, sizes: [0.6, 0.45, 0.3] });
    await expect.poll(lies, SOON).toBe(matrix(closer(size, 0.5)));
    // Each answer is loaded behind it as large as it fits, and nothing is asked twice.
    await expect.poll(zooms, SOON).toEqual([0.6, 0.45, 0.3]);
    expect(over('Time left on API v1')).toBeUndefined();
  }, 30_000);
  test('nobody could say: it stays whole, and the answers are as large as they were', async () => {
    await open('cardFillAlone');
    await expect.poll(() => over('Time left on API v1') !== undefined, SOON).toBe(true);
    say(over('Time left on API v1'), { isBare: false, faults: null, gap: null, sizes: null });
    await expect.poll(zooms, SOON).toEqual([4.2 / 7, 4.2 / 8, 4.2 / 12]);
    expect(lies()).toBe(matrix(whole(size)));
  }, 30_000);
  test('words are written as large as was measured', () => {
    expect(zoomOf(written(notice, { answer: 'Until May 31', size: 0.77 }))).toBe(0.77);
  });
});

// ── a picture is never needed ─────────────────────────────────────────────────────

describe('a card without a picture', () => {
  const card = (): Element => document.querySelector('[data-now] [data-feed-card]')!;
  test('nothing to show: words and answers, and no frame or drawing in its place', async () => {
    await open('cardWords');
    await expect.poll(title, SOON).toBe('Which night should the backup run?');
    for (const answer of ['Sunday', 'Monday', 'Wednesday']) expect(card().textContent).toContain(answer);
    expect(card().querySelector('[data-real], iframe, img, [data-art]')).toBeNull();
  }, 30_000);
  test('a finished text: the text itself, whole', async () => {
    await open('cardText');
    await expect.poll(() => card().querySelector('[data-real="text"]')?.textContent ?? '', SOON).toBe(REPLY);
    expect(card().querySelector('iframe, img')).toBeNull();
  }, 30_000);
  test.each([['', true], [' \n ', true], ['Words', false]])('a question that comes with the text %j', (text, isNothing) => {
    const wire = { id: 'q1', kind: 'question', state: 'waiting', title: 'Which night?', can: ['choice'], choices: [], show: { kind: 'text', text } };
    const got = cardOf(wire);
    expect(got?.title).toBe('Which night?');
    expect(got?.show === undefined).toBe(isNothing);
  });
  test('a picture that cannot be drawn takes its frame with it', () => {
    const at = render(<Real show={{ kind: 'picture', text: 'data:image/png;base64,AAAA' }} />);
    expect(at.container.querySelector('[data-real="picture"]')).not.toBeNull();
    fireEvent.error(at.container.querySelector('img')!);
    expect(at.container.querySelector('[data-real]')).toBeNull();
  });
});

// ── a Hub in whose frames no style counts ────────────────────────────────────────

describe('the Hub in one file', () => {
  const sheet = (): Element | null => document.querySelector('[data-feed-stop="0"] [data-real] [data-front]');
  test('shows a sheet as a picture, with its look; nothing is measured, and no card waits', async () => {
    standalone.on = true;
    expect(canMeasure()).toBe(false);
    const { sent } = await open('cardLook');
    await expect.poll(() => sheet()?.tagName, SOON).toBe('IMG');
    const src = decodeURIComponent(sheet()!.getAttribute('src')!);
    expect(src).toMatch(/^data:image\/svg\+xml;charset=utf-8,<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="794" height="1123"><foreignObject/);
    expect(src).toContain('Shared task lists');
    expect([frames(), sent]).toEqual([[], []]);
    expect(mayGoBack(cardOf(card('c1', outcome(1, true)))!)).toBe(false);
  }, 30_000);
  test('a finished one comes at once there', async () => {
    standalone.on = true;
    const { sent } = await open('cardGoesBack');
    await expect.poll(() => engineOf('cardGoesBack')!.feeds[0]!.cards.some((c) => c.id === 'c56'), SOON).toBe(true);
    // Sooner than the two seconds a card is held back for its sheet to be looked over.
    await expect.poll(title, { timeout: 1500 }).toBe('Your summary is ready.');
    expect([frames(), sent]).toEqual([[], []]);
  }, 30_000);
  test('a sheet with styles stands in no frame before one has said that they count there', async () => {
    await open('cardLook');
    await expect.poll(() => sheet()?.tagName, SOON).toBe('IMG');
    expect(isBare()).toBe(true);
    act(() => noteBare(false));
    await expect.poll(() => sheet()?.tagName, SOON).toBe('IFRAME');
    act(() => noteBare(true));
    await expect.poll(() => sheet()?.tagName, SOON).toBe('IMG');
  }, 30_000);
  test('a web page is a picture of itself, also where styles count: no frame ever gets its styles', async () => {
    await open('outPage');
    act(() => noteBare(false));
    await expect.poll(() => document.querySelector('[data-now] [data-real="page"]') !== null, SOON).toBe(true);
    expect(document.querySelector('[data-now] [data-real] iframe:not([data-feed-measure])')).toBeNull();
  }, 30_000);
  test('the frame itself says that styles count for nothing: the first one of a page finds it out with an empty sheet', async () => {
    await open('cardLook');
    await expect.poll(() => frames().length, SOON).toBe(1);
    expect(textOf(frames()[0])).toContain('data-words="[]"');
    say(frames()[0], { isBare: true, faults: null, gap: null, sizes: null });
    await expect.poll(() => sheet()?.tagName, SOON).toBe('IMG');
    expect(frames()).toEqual([]);
  }, 30_000);
  test('what stands for the whole page in its styles is the page there, and no script is left', () => {
    const src = decodeURIComponent(pictureOfSheet(signHoursFirst.replace('<style>', '<script>1</script><style>:root{--a:1}')));
    expect(src).toContain('html{--a:1}');
    expect(src).not.toContain('<script');
  });
});

test('the faulty slip of the sample is the slip with another last line', () => {
  expect(slipFaulty).toContain(SECOND);
  expect(slip).not.toContain(SECOND);
});
