// The picture on a card is of the page the card names: another page opened in the browser brings a new picture by itself, and until
// it is there the old one is not shown as if it were the new page.
// drawn: which picture stands on which card comes out of the page's own reads, its clock and what is in sight, all together
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { answers, containersRoute, fixtureWorld, reply } from '@core';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { routes } from './data';
import page from './page';
import { stillRoute } from './stills';
import strings from './strings.en.json';

const LONG = { timeout: 20_000 };
const generation = 'gen_00000000000000aa';
const GOOGLE = 'https://www.google.com/', NEWS = 'https://news.ycombinator.com/';
let made = 0, tests = 0;

beforeEach(() => {
  made = 0;
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'], shouldAdvanceTime: true });
  // Everything is in sight, and a picture gets an address of its own.
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private told: (rows: { isIntersecting: boolean }[]) => void) {}
    observe() { this.told([{ isIntersecting: true }]); }
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  });
  URL.createObjectURL = () => 'blob:picture-' + ++made;
  URL.revokeObjectURL = () => undefined;
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
/** The clock goes on by this much at once, with everything that was due in between. */
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

/** One free browser, last used `unused` seconds ago; `state.url` is what is open in it. */
async function open(unused = 540) {
  // A computer of its own for each test: what the page knows of a browser stays while the Hub is open.
  const computer = { ...fixtureWorld.computers[tests++]!, status: 'running' };
  const state = { url: GOOGLE, refuse: '', wait: false, shots: 0 };
  await renderPage(page, {
    path: '/browsers',
    rules: [
      reply(containersRoute, answers.ok({ data: { computers: [computer] } })),
      // The sample answers for every number of a computer alike, so the page shows one.
      reply(routes.status, answers.ok({ state: 'running', routed: true, attached: false, instanceGeneration: generation, tabs: 1, browserName: 'chromium', uptimeSec: 9000, headless: false,
        handoff: null, cdpUrl: null, idle: { maxIdleMinutes: 60, held: false, cdpClients: 0, remainingSec: 3600 - unused } })),
      reply(routes.tabs, () => answers.ok([{ id: 1, url: state.url, isActive: true }])),
      reply(routes.history, () => answers.ok({ entries: [{ id: state.url, timestamp: '2026-12-30T09:00:00Z', url: state.url, title: '' }] })),
      reply(stillRoute, () => {
        state.shots++;
        return state.refuse ? answers.refused(409, state.refuse) : answers.bytes(new Uint8Array([1, 2, 3]), 'image/webp', state.wait ? 60_000 : 0);
      }),
    ],
  });
  return state;
}
const card = (site: string) => screen.getByText(site, { selector: 'strong' }).closest('li')!;
const picture = (site: string) => card(site).querySelector<HTMLImageElement>('img[src^="blob:"]');

it('another page opened in a browser brings its own picture by itself', async () => {
  const state = await open();
  await waitFor(() => expect(picture('www.google.com')?.src).toBe('blob:picture-1'), LONG);
  // It is asked for its page long enough to know where it stood.
  await pass(2500);
  expect(state.shots).toBe(1);
  state.url = NEWS;
  await waitFor(() => expect(picture('news.ycombinator.com')?.src).toBe('blob:picture-2'), { timeout: 6000 });
  expect(picture('news.ycombinator.com')).not.toHaveAttribute('data-old');
}, 60_000);

it('a forgotten browser gets no picture, which would keep it awake, until another page opens in it', async () => {
  const state = await open(1200);
  await waitFor(() => expect(card(strings.unusedName)).toBeTruthy(), LONG);
  await pass(4000);
  expect(state.shots).toBe(0);
  expect(picture(strings.unusedName)).toBeNull();
  state.url = NEWS;
  await waitFor(() => expect(picture('news.ycombinator.com')).toBeTruthy(), { timeout: 6000 });
}, 60_000);

it('a page that gives no picture is not asked for ever, which would keep its browser awake', async () => {
  const state = await open(1200);
  await waitFor(() => expect(card(strings.unusedName)).toBeTruthy(), LONG);
  await pass(2500);
  state.url = NEWS;
  await waitFor(() => expect(picture('news.ycombinator.com')).toBeTruthy(), { timeout: 6000 });
  // The next page hangs. It counts as used now, so only the clock moved past the ten minutes shows whether the tries end.
  Object.assign(state, { url: GOOGLE, refuse: 'TIMEOUT' });
  await waitFor(() => expect(card('www.google.com')).toBeTruthy(), { timeout: 6000 });
  const real = Date.now;
  vi.spyOn(Date, 'now').mockImplementation(() => real() + 11 * 60_000);
  window.dispatchEvent(new Event('pointermove'));
  // Its state is read every twenty seconds; until then it still counts as at work.
  await waitFor(() => expect(card('www.google.com')).toHaveTextContent(strings.free), { timeout: 30_000 });
  await pass(1500);
  const shots = state.shots;
  vi.mocked(Date.now).mockImplementation(() => real() + 12 * 60_000);
  window.dispatchEvent(new Event('pointermove'));
  await pass(3000);
  expect(state.shots).toBe(shots);
}, 90_000);

it('until the new picture is there the old one is marked as old, under words', async () => {
  const state = await open();
  await waitFor(() => expect(picture('www.google.com')).toBeTruthy(), LONG);
  await pass(2500);
  Object.assign(state, { url: NEWS, wait: true });
  await waitFor(() => expect(card('news.ycombinator.com')).toHaveTextContent(strings.stillWait), { timeout: 6000 });
  expect(picture('news.ycombinator.com')).toHaveAttribute('data-old');
}, 60_000);

it('a page the person had to themselves shows why there is no picture, never the one from before', async () => {
  const state = await open();
  await waitFor(() => expect(picture('www.google.com')).toBeTruthy(), LONG);
  await pass(2500);
  Object.assign(state, { url: NEWS, refuse: 'TAB_PROTECTED' });
  // The sample draws its own page where there is no picture; the button stands only beside the words that say why.
  await waitFor(() => expect(card('news.ycombinator.com')).toHaveTextContent(strings.stillAgain), { timeout: 6000 });
  expect(picture('news.ycombinator.com')).toBeNull();
}, 60_000);
