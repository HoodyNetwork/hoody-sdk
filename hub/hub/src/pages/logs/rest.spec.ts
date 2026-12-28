// Playwright: the Logs list comes to rest in a real browser. A row taller than the list's first guess (a failed POST with a
// long address, "Failed only") once made the list blink without end: its height made a scrollbar, the scrollbar made the
// rows narrower, and the new width threw the measured heights away. The list's height and its rows' width are read on
// every frame for three seconds; at most one change of each is allowed. list.rest.test.tsx counts the same in a made-up
// layout; here the browser's own scrollbar and line breaks decide.
import { type Page, expect } from '@playwright/test';
import { gotoHub, test } from '@app/e2e';
import strings from './strings.en.json';

// Headless Chromium hides scrollbars by default (--hide-scrollbars), and without one that takes room nothing blinks: every test
// about the blink was green on the broken list. Dropped, so the bar is the one a person has.
// A browser of its own, so each test takes its own page and not the shared one.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const FAILED_ONLY ='/logs?src=visits&sev=failed&win=1h';
const list = (page: Page) => page.getByRole('region', { name: strings.list });

/** How often the list's height and inner width changed in three seconds, read once per frame. */
const changesAtRest = (page: Page): Promise<{ height: number; width: number; frames: number }> =>
  list(page).evaluate((el) => new Promise((done) => {
    const from = performance.now();
    let last = { h: el.clientHeight, w: el.clientWidth };
    const seen = { height: 0, width: 0, frames: 0 };
    const look = () => {
      const now = { h: el.clientHeight, w: el.clientWidth };
      if (now.h !== last.h) seen.height += 1;
      if (now.w !== last.w) seen.width += 1;
      last = now;
      seen.frames += 1;
      if (performance.now() - from < 3000) requestAnimationFrame(look);
      else done(seen);
    };
    requestAnimationFrame(look);
  }));

async function expectRest(page: Page): Promise<void> {
  await expect(list(page).locator('button[data-key]').first()).toBeVisible(); // reason: any row says the list is drawn; the rows have no unique name
  const seen = await changesAtRest(page);
  expect(seen.frames, 'frames were drawn').toBeGreaterThan(30);
  expect(seen.height, 'changes of the height').toBeLessThanOrEqual(1);
  expect(seen.width, 'changes of the width').toBeLessThanOrEqual(1);
}

for (const [state, rows] of [['failedOne', 1], ['failedTwo', 2], ['failedThirty', 30]] as const) {
  for (const width of [390, 1024, 1440]) {
    test(`${rows} failed POST with a long address at ${width}px: nothing moves at rest`, async ({ page }) => {
      if (rows === 30) test.slow(); // reason: thirty long rows; on a busy computer the load alone took the usual limit
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, FAILED_ONLY, { state });
      await expect(list(page)).toHaveAttribute('data-rows', String(rows));
      await expectRest(page);
    });
  }
}

test('one failed POST in a content area of 960px: nothing moves, and the frame ends with its row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, FAILED_ONLY, { state: 'failedOne' });
  const beside = await page.locator('#hub-main').evaluate((el) => window.innerWidth - el.clientWidth);
  await page.setViewportSize({ width: 960 + beside, height: 900 });
  await expectRest(page);
  const fit = await list(page).evaluate((el) => ({ over: el.scrollHeight - el.clientHeight, row: el.querySelector('button[data-key]')!.getBoundingClientRect().height, box: el.getBoundingClientRect().height }));
  expect(fit.row, 'the row needs more than the first guess').toBeGreaterThan(52);
  expect(fit.over, 'nothing to scroll').toBeLessThanOrEqual(1);
  expect(Math.abs(fit.box - fit.row), 'the box is as tall as its row').toBeLessThanOrEqual(1);
});

/** The first row in view and where it stands in the pane. */
const place = (page: Page): Promise<{ key: string | undefined; at: number }> => list(page).evaluate((el) => {
  const top = el.getBoundingClientRect().top;
  const row = [...el.querySelectorAll<HTMLElement>('button[data-key]')].find((r) => r.getBoundingClientRect().bottom > top + 1);
  return { key: row?.dataset.key, at: Math.round((row?.getBoundingClientRect().top ?? 0) - top) };
});
/** How far the row that has the focus stands out of the pane, above or below (0: whole in it), and its place in it. */
const focused = (page: Page): Promise<{ key: string | undefined; out: number; at: number }> => list(page).evaluate((el) => {
  const pane = el.getBoundingClientRect();
  const row = document.activeElement as HTMLElement;
  const box = row.getBoundingClientRect();
  return { key: row.dataset.key, out: Math.round(Math.max(0, pane.top - box.top, box.bottom - pane.bottom)), at: Math.round(box.top - pane.top) };
});
const frames = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r())))));

// Lines that come in while somebody reads wait behind the pill, so none is drawn above the place here: what must not pull
// the list is that the rows are built anew with each of them, also with an active row further up. Rows that do come in
// above, and Show newer, are in list.rest.test.tsx.
for (const active of [false, true]) {
  test(`the reading place stays while live lines come in${active ? ', with an active row scrolled away from' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, '/logs?src=visits', { state: 'live' });
    const first = list(page).locator('button[data-key]').first(); // reason: any row says the list is drawn; the rows have no unique name
    await expect(first).toBeVisible();
    await page.getByRole('switch', { name: strings['act.live'] }).press('Space');
    if (active) {
      await first.focus();
      await page.keyboard.press('ArrowDown');
    }
    await list(page).evaluate((el) => el.scrollTo(0, 1500));
    await frames(page);
    const before = await place(page);
    expect(before.key).toBeTruthy();
    // Two live lines at least (one every 2.5 s) wait behind the pill.
    await expect(page.getByRole('button', { name: /Jump to newest/ })).toBeVisible();
    await page.waitForTimeout(3000);
    expect(await place(page)).toEqual(before);
  });
}

// The list keeps 2,000 rows: reading on past them drops the newest, and Show newer stands at the top.
test('a press on Show newer brings the newer lines into view, down to a mark and the line that was first', async ({ page }) => {
  test.slow(); // eleven reads of older rows
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/logs?src=visits', { state: 'pastWindow' });
  const newer = page.getByRole('button', { name: strings['act.newer'] });
  for (let i = 0; i < 14 && !(await newer.count()); i++) {
    const rows = await list(page).getAttribute('data-rows');
    await page.getByRole('button', { name: strings['act.older'] }).press('Enter');
    await expect.poll(async () => (await newer.count()) > 0 || (await list(page).getAttribute('data-rows')) !== rows).toBe(true);
  }
  await list(page).evaluate((el) => el.scrollTo(0, 0));
  await frames(page);
  const first = (await place(page)).key;
  await expect(newer).toBeVisible();
  await newer.press('Enter');
  const mark = list(page).getByText(strings['live.seen']);
  await expect(mark).toBeInViewport({ ratio: 1 });
  await frames(page);
  const seen = await list(page).evaluate((el) => {
    const pane = el.getBoundingClientRect();
    return [...el.querySelectorAll<HTMLElement>('button[data-key]')].filter((r) => r.getBoundingClientRect().bottom > pane.top + 1 && r.getBoundingClientRect().top < pane.bottom - 1).map((r) => r.dataset.key);
  });
  expect(seen.at(-1), 'the line that was first closes the view').toBe(first);
  expect(seen.length, 'newer lines above it').toBeGreaterThan(5);
  await expectRest(page);
  await expect(mark).toBeInViewport({ ratio: 1 });
});

// The second End comes from far up, to rows measured before: the focused row leaves while the rows are changed, and the browser
// must not cut the scroll position at that moment (Logs.module.css .window). The focus was lost there, and with it every key.
for (const width of [1440, 1024, 390]) test(`End, PageUp and Home at ${width}px: the row the keys reach stands whole in the pane and stays on its spot`, async ({ page }) => {
  test.slow(); // eight presses, each watched for three seconds
  await page.setViewportSize({ width, height: 900 });
  await gotoHub(page, '/logs?src=visits', { state: 'long' });
  const first = list(page).locator('button[data-key]').first(); // reason: any row says the list is drawn; the rows have no unique name
  await expect(first).toBeVisible();
  await first.focus();
  for (const key of ['End', 'PageUp', 'PageUp', 'PageUp', 'PageUp', 'PageDown', 'End', 'Home']) {
    const from = (await focused(page)).key;
    await page.keyboard.press(key);
    await expect.poll(async () => (await focused(page)).key, { message: `${key} moves the focus` }).not.toBe(from);
    await frames(page);
    const now = await focused(page);
    expect(now.out, `${key}: whole in the pane`).toBeLessThanOrEqual(1);
    await expectRest(page);
    expect((await focused(page)).at, `${key}: on its spot`).toBe(now.at);
  }
});

test('after the window was dragged through many widths the list is the one a new load draws there', async ({ page }) => {
  test.slow(); // fifteen widths, each watched for three seconds
  const shape = () => list(page).evaluate((el) => ({ width: el.clientWidth, height: el.clientHeight, content: el.scrollHeight, rows: [...el.querySelectorAll('button[data-key]')].map((r) => Math.round(r.getBoundingClientRect().height)) }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, FAILED_ONLY, { state: 'failedTwo' });
  await expectRest(page);
  const seen = new Map<number, Awaited<ReturnType<typeof shape>>>();
  for (const width of [1300, 1180, 1195, 1188, 1195, 1188, 1195, 820, 827, 820, 827, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await expectRest(page);
    seen.set(width, await shape());
  }
  for (const width of [1195, 827, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, FAILED_ONLY, { state: 'failedTwo' });
    await expectRest(page);
    expect(await shape(), `${width}px`).toEqual(seen.get(width));
  }
});
