// Playwright: a panel beside a Bot's conversation (the Feed, Details and each of its programs). Only the conversation and what stands
// in the panel scroll. The box around the two can not, not by a pixel, and the wheel moves nothing but what is under it.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';

const BOT = `/bots?sel=${encodeURIComponent('c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~support-desk')}`;
const PANELS = {
  feed: `${BOT}&details=${encodeURIComponent('feed~feed_000l')}`,
  ...Object.fromEntries(['about', 'terminal', 'browser', 'desktop', 'files', 'preview'].map((view) => [view, `${BOT}&details=1&side=${view}`])),
};
const panel = (page: Page) => page.locator('[data-feed-panel], [data-details-panel]').first();

/** Every box around the conversation that can scroll or has scrolled, with how far. */
const around = (page: Page) => page.locator('[data-activity] > [data-thread]').evaluate((thread) => {
  const found: string[] = [];
  for (let el = thread.parentElement; el; el = el.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(el);
    const root = el === document.scrollingElement;
    const x = root || overflowX !== 'visible' ? el.scrollWidth - el.clientWidth : 0;
    const y = root || overflowY !== 'visible' ? el.scrollHeight - el.clientHeight : 0;
    if (x > 0 || y > 0 || el.scrollLeft !== 0 || el.scrollTop !== 0) found.push(`${el.tagName} ${el.className}: ${x} x ${y}, at ${el.scrollLeft} x ${el.scrollTop}`);
  }
  return found;
});

for (const [w, h] of [[2284, 1300], [1720, 1000], [1440, 900]] as const) {
  for (const [name, path] of Object.entries(PANELS)) {
    test(`${w}x${h}: with ${name} beside the conversation nothing around the two scrolls`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(hubUrl(path, { state: 'beside' }));
      await expect(panel(page)).toBeVisible();
      await expect(page.locator('[data-say-dock] textarea')).toBeVisible();
      await expect.poll(() => around(page)).toEqual([]);
      for (const box of [page.locator('[data-activity] > [data-thread]'), panel(page)]) {
        await box.hover({ position: { x: 60, y: 200 }, force: true });
        for (const by of [900, 900, 900, -400]) await page.mouse.wheel(40, by);
        await page.waitForTimeout(300);
        expect(await around(page)).toEqual([]);
      }
    });
  }
}

test('844x390: a low window still scrolls as one, from the conversation too', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(hubUrl(BOT, { state: 'beside' }));
  const thread = page.locator('[data-activity] > [data-thread]');
  await expect(thread).toBeVisible();
  await expect(thread).toHaveCSS('overscroll-behavior-y', 'auto');
});
