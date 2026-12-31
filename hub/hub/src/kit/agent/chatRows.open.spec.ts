// Playwright: a long transcript whose far rows are skipped before their first layout (chatRows.ts). It opens at its end and stays
// there while the rows get their real heights; a reader who scrolls up at once sees the text move by what they scrolled, no more.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

// The first page of a cold server on a busy computer can take half a minute.
test.setTimeout(150_000);

/** `slow`: the browser of a busy computer. 'late': it says nothing of rows that come soon; 'noRest': it has no quiet moment. */
async function open(page: Page, ...slow: ('late' | 'noRest')[]) {
  await page.addInitScript((how) => {
    if (how.includes('noRest')) window.requestIdleCallback = () => 1;
    if (how.includes('late')) {
      const Real = window.IntersectionObserver;
      window.IntersectionObserver = class extends Real {
        constructor(tell: IntersectionObserverCallback, o?: IntersectionObserverInit) { super(o && 'scrollMargin' in o ? () => undefined : tell, o); }
      };
    }
  }, slow);
  await page.setViewportSize({ width: 1440, height: 900 });
  // The most rows ever seen skipped with a guessed height, from the page's start on.
  await page.addInitScript(() => {
    const w = window as unknown as { __most: number };
    w.__most = 0;
    new MutationObserver(() => { w.__most = Math.max(w.__most, document.querySelectorAll('[data-distant="guessed"]').length); })
      .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-distant'] });
  });
  await gotoHub(page, URL, { state: 'queuedGone' });
  await expect(page.locator('#hub-main [data-activity] ol > [data-chat-row]').first()).toBeAttached({ timeout: 60_000 });
  await page.evaluate(() => {
    const box = () => {
      // From a message: the first list in there is the outline, which scrolls by itself.
      let el: Element | null = document.querySelector('#hub-main [data-activity] ol > [data-chat-row]');
      while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
      return (el ?? document.scrollingElement) as HTMLElement;
    };
    const rows = () => [...document.querySelectorAll<HTMLElement>('#hub-main [data-activity] ol > [data-chat-row]')];
    Object.assign(window, {
      __log: {
        look: () => ({ left: box().scrollHeight - box().clientHeight - box().scrollTop, top: box().scrollTop, rows: rows().length, guessed: rows().filter((r) => r.dataset.distant === 'guessed').length }),
        middle: () => {
          const b = box().getBoundingClientRect(), y = b.top + b.height / 2;
          // At the end a card or the free space may stand in the middle: then the last row.
          const all = rows(), found = all.findIndex((r) => r.getBoundingClientRect().bottom > y), n = found < 0 ? all.length - 1 : found;
          return { n, at: all[n]?.getBoundingClientRect().top ?? 0 };
        },
        at: (n: number) => rows()[n]!.getBoundingClientRect().top,
        point: () => { const b = box().getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; },
      },
    });
  });
}
interface Log { look: () => { left: number; top: number; rows: number; guessed: number }; middle: () => { n: number; at: number }; at: (n: number) => number; point: () => { x: number; y: number } }
const look = (page: Page) => page.evaluate(() => (window as unknown as { __log: Log }).__log.look());
const middle = (page: Page) => page.evaluate(() => (window as unknown as { __log: Log }).__log.middle());
const at = (page: Page, n: number) => page.evaluate((i) => (window as unknown as { __log: Log }).__log.at(i), n);

test('opens at its end and stays there while the skipped rows get their heights', async ({ page }) => {
  await open(page);
  const first = await look(page);
  expect(first.rows, 'a transcript longer than what is drawn in full').toBeGreaterThan(25);
  await expect.poll(async () => (await look(page)).guessed, { timeout: 15_000 }).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __most: number }).__most), 'far rows were skipped at the opening').toBe(first.rows - 20);
  const last = await look(page);
  expect(last.left).toBeLessThanOrEqual(24);
});

// Late: rows come in sight while their heights are still guesses.
for (const slow of [[], ['late', 'noRest']] as const) test(`scrolled up at once, the text moves by what was scrolled and stands still in between${slow.length ? ', on a slow computer too' : ''}`, async ({ page }) => {
  await open(page, ...slow);
  const p = await page.evaluate(() => (window as unknown as { __log: Log }).__log.point());
  await page.mouse.move(p.x, p.y);
  const off: string[] = [], from = (await look(page)).top;
  for (let i = 0; i < 40; i++) {
    const before = await middle(page), stood = await look(page);
    if (stood.top <= 1) break;
    await page.mouse.wheel(0, -250);
    // A busy computer turns the wheel later than asked. One that never comes is told below.
    for (let ms = 0; ms < 3000 && (await at(page, before.n)) === before.at; ms += 50) await page.waitForTimeout(50);
    await page.waitForTimeout(120);
    const moved = (await at(page, before.n)) - before.at, want = Math.min(250, stood.top);
    // At the very top the way may be shorter or longer than it looked: only there.
    if (stood.top > 600 && Math.abs(moved - want) > 3) off.push(`step ${i}: moved ${Math.round(moved)} instead of ${Math.round(want)}`);
    const rest = await middle(page);
    await page.waitForTimeout(60);
    const drift = (await at(page, rest.n)) - rest.at;
    if (Math.abs(drift) > 2) off.push(`step ${i}: drifted ${Math.round(drift)} at rest`);
  }
  expect(off).toEqual([]);
  const to = (await look(page)).top;
  expect(from - to, `the way up was long: from ${from} to ${to}`).toBeGreaterThan(1500);
  expect(to, 'and led near the start').toBeLessThan(600);
});

test('at its end no row is seen to move while the heights above become real', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const w = window as unknown as { __moved: string[] };
    w.__moved = [];
    const list = document.querySelector('#hub-main [data-activity] ol')!;
    const watch = () => {
      for (const a of document.getAnimations()) {
        const el = (a.effect as KeyframeEffect | null)?.target;
        if (el instanceof HTMLElement && el.parentElement === list) w.__moved.push(`${el.dataset.seq ?? el.tagName}: ${getComputedStyle(el).transform}`);
      }
      requestAnimationFrame(watch);
    };
    watch();
  });
  await expect.poll(async () => (await look(page)).guessed, { timeout: 15_000 }).toBe(0);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __moved: string[] }).__moved.slice(0, 5))).toEqual([]);
});

test('words selected while heights are still guesses stay under the pointer', async ({ page }) => {
  await open(page, 'noRest');
  await page.waitForTimeout(1500);
  expect((await look(page)).guessed, 'some are guesses still').toBeGreaterThan(0);
  const { n, at: stood } = await middle(page);
  await page.evaluate((i) => {
    document.getSelection()!.selectAllChildren(document.querySelectorAll('#hub-main [data-activity] ol > [data-chat-row]')[i]!);
  }, n);
  await expect(page.locator('#hub-main [data-activity] ol[data-selecting]')).toBeAttached();
  await page.waitForTimeout(300);
  expect(Math.abs((await at(page, n)) - stood)).toBeLessThanOrEqual(1);
});

// Left at once: some rows still have guessed heights then. Left after a rest: all are real.
for (const rest of [0, 5000]) test(`left further up for another Bot after ${rest} ms, it opens again at the same words`, async ({ page }) => {
  await open(page);
  await page.waitForTimeout(rest);
  const go = (sel: string) => page.evaluate((h) => { location.hash = h; }, `#/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~${sel}`);
  const p = await page.evaluate(() => (window as unknown as { __log: Log }).__log.point());
  await page.mouse.move(p.x, p.y);
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, -250);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(150);
  const left = await middle(page), rows = (await look(page)).rows;
  expect((await look(page)).left, 'left well above the end').toBeGreaterThan(800);
  await go('support');
  await expect.poll(async () => page.locator('#hub-main [data-activity] ol > [data-chat-row]').count(), { timeout: 30_000 }).not.toBe(rows);
  await go('chief');
  await expect.poll(async () => page.locator('#hub-main [data-activity] ol > [data-chat-row]').count(), { timeout: 30_000 }).toBe(rows);
  for (const ms of [300, 3000]) {
    await page.waitForTimeout(ms);
    const now = await at(page, left.n);
    expect(Math.abs(now - left.at), `the row stands where it was left, ${ms} ms later: ${left.at} and ${now}`).toBeLessThanOrEqual(4);
  }
});
