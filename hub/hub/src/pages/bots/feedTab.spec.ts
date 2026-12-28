// Playwright: the tab "Feed" of a Bot, in the whole Hub (both pages' samples together, state `beside`). Things only a browser can tell:
//   - on a phone the tab and its number stand in sight without a scroll, and the first card reaches the page's edges;
//   - the sentence at the top is not cut, and what can be pressed there stands on its line;
//   - the Feed scrolls inside of the tab: the Bot's header and the tabs stay where they are;
//   - from the tab to the Feed's page and back leads to the same tab at the same Feed, as do the addresses of before the tab;
//   - a press whose button goes with it leaves the keyboard in the tab.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import kit from '@kit/strings.en.json';
import strings from './parts/InFeed.strings.en.json';

const key = (bot: string) => encodeURIComponent(`c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~${bot}`);
const BOT = `/bots?sel=${key('support-desk')}`;
const PANE = '[data-bot-pane]';
const feedTab = (page: Page) => page.locator(PANE).getByRole('tab', { name: new RegExp(`^${strings.row}`) });

/** Opens that address of the Bots page. A Hub that serves no Feed page has no such tab (besideFeed.test.tsx). */
async function open(page: Page, w: number, h: number, path: string, state = 'beside') {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(hubUrl('/feed'));
  const missing = page.getByText(kit['page.notFound.title'], { exact: true });
  await expect(missing.or(page.locator('[data-hub-title]')).first()).toBeAttached();
  test.skip(await missing.count() > 0, 'this Hub serves no Feed page');
  await page.goto(hubUrl(path, { state }));
  await expect(feedTab(page)).toBeVisible();
}

for (const [w, h] of [[1440, 900], [390, 844], [360, 740]] as const) {
  test(`${w}x${h}: the tab and its number are in sight, and the first card with its answers is under them`, async ({ page }) => {
    await open(page, w, h, `${BOT}&tab=feed`);
    await expect(feedTab(page)).toHaveAccessibleName('Feed 6 waiting');
    const tab = (await feedTab(page).boundingBox())!;
    expect(tab.x).toBeGreaterThanOrEqual(0);
    expect(tab.x + tab.width).toBeLessThanOrEqual(w);
    const answer = page.locator(PANE).getByRole('button', { name: 'Solo developers' });
    await expect(answer).toBeInViewport();
    // Only opened, nothing pressed: no frame of the keyboard stands around the cards.
    await expect(page).toHaveURL(/feed=feed_0001/);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    const box = (await answer.boundingBox())!;
    expect(box.y).toBeGreaterThan(tab.y + tab.height);
    // A phone's card has the page's edge and its own padding beside it, not one more around both.
    if (w < 600) expect(box.x).toBeLessThanOrEqual(36);
    await noSideScroll(page);
  });

  test(`${w}x${h}: the sentence at the top stands there to its end and promises no yes, with the buttons on its line`, async ({ page }) => {
    await open(page, w, h, `${BOT}&tab=feed`);
    const what = page.locator(`${PANE} [data-feed-what]`);
    await expect(what).toContainText('carries on.');
    // Not true with "Allow everything" on.
    await expect(what).not.toContainText('without your yes');
    const said = (await what.boundingBox())!;
    expect(said.x).toBeGreaterThanOrEqual(0);
    const more = (await page.locator(PANE).getByRole('button', { name: 'More', exact: true }).boundingBox())!;
    expect(said.x + said.width).toBeLessThanOrEqual(more.x);
    expect(more.x + more.width).toBeLessThanOrEqual(w);
    // One line: neither starts below the end of the other.
    expect(more.y).toBeLessThan(said.y + said.height);
    expect(said.y).toBeLessThan(more.y + more.height);
  });
}

test('1440x900: the cards scroll in the tab, the tabs stay', async ({ page }) => {
  await open(page, 1440, 900, `${BOT}&tab=feed`);
  const answer = page.locator(PANE).getByRole('button', { name: 'Solo developers' });
  await expect(answer).toBeVisible();
  const before = (await feedTab(page).boundingBox())!;
  await page.mouse.move(1000, 650);
  await page.mouse.wheel(0, 900);
  await expect(answer).not.toBeInViewport();
  expect((await feedTab(page).boundingBox())!.y).toBe(before.y);
});

test('390x844: an address of before the tab opens it at the same Feed (with room it opens the side: besideFeed.spec.ts)', async ({ page }) => {
  await open(page, 390, 844, `${BOT}&details=${encodeURIComponent('feed~feed_000l')}`);
  await expect(page).toHaveURL(/tab=feed&feed=feed_000l/);
  await expect(feedTab(page)).toHaveAttribute('aria-selected', 'true');
});

for (const [w, h] of [[1440, 900], [390, 844]] as const) {
  test(`${w}x${h}: "Start a Feed" begins one in the tab, the keyboard stays in it, and a page load goes on there`, async ({ page }) => {
    await open(page, w, h, `${BOT}&tab=feed`, 'besideNone');
    await page.getByRole('button', { name: strings.begin, exact: true }).press('Enter');
    await expect(page).toHaveURL(/feed=new/);
    await expect.poll(() => page.evaluate((pane) => document.querySelector(`${pane} [role=region]`)?.contains(document.activeElement) ?? false, PANE)).toBe(true);
    await page.reload();
    await expect(feedTab(page)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(strings['none.body'])).toHaveCount(0);
  });
}
