// Playwright: the Feed beside a Bot's conversation, in the whole Hub (both pages' samples together, state `beside`). Things only a
// browser can tell:
//   - what is typed to the Bot stays whole and in its place while a card is answered beside it, and a number typed there answers none;
//   - it folds the list of Bots away where there is room for one of them only, and opening the list closes it;
//   - a page load opens it again; its button stands whole in one row of the header;
//   - without room there is neither the button nor the side, only the tab, also for the addresses of before the tab.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import kit from '@kit/strings.en.json';
import strings from './parts/InFeed.strings.en.json';
import pageStrings from './strings.en.json';

const BOT = `/bots?sel=${encodeURIComponent('c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~support-desk')}`;
const OLD = `${BOT}&details=${encodeURIComponent('feed~feed_000l')}`;
const PANE = '[data-bot-pane]';
const side = (page: Page) => page.locator('[data-feed-panel]');
const toggle = (page: Page) => page.locator('[data-feed-toggle]');
const say = (page: Page) => page.locator('[data-say-dock] textarea');
const feedTab = (page: Page) => page.locator(PANE).getByRole('tab', { name: new RegExp(`^${strings.row}`) });

/** Opens that address of the Bots page. A Hub that serves no Feed page has nothing of a Feed (besideFeed.test.tsx). */
async function open(page: Page, w: number, h: number, path = BOT) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(hubUrl('/feed'));
  const missing = page.getByText(kit['page.notFound.title'], { exact: true });
  await expect(missing.or(page.locator('[data-hub-title]')).first()).toBeAttached();
  test.skip(await missing.count() > 0, 'this Hub serves no Feed page');
  await page.goto(hubUrl(path, { state: 'beside' }));
  await expect(feedTab(page)).toBeVisible();
}

test('1440x900: an answer beside the conversation moves and takes nothing of what is typed, and typed numbers answer nothing', async ({ page }) => {
  await open(page, 1440, 900);
  await toggle(page).click();
  const question = side(page).locator('[data-now]');
  await expect(question).toBeVisible();
  // The keyboard went with the press: to the side itself where the cards were still read, else to the card on show.
  expect(await side(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);
  const asked = await question.innerText();
  await say(page).click();
  await page.keyboard.type('half a line, 1 2 3');
  expect(await question.innerText()).toBe(asked);
  const before = await say(page).boundingBox();
  await side(page).getByRole('button', { name: 'Solo developers' }).click();
  await expect(question).not.toHaveText(asked, { useInnerText: true });
  await expect(say(page)).toHaveValue('half a line, 1 2 3');
  expect(await say(page).boundingBox()).toEqual(before);
});

test('1440x900: it folds the list away, stands again after a page load, and gives the list its place back', async ({ page }) => {
  await open(page, 1440, 900);
  await toggle(page).click();
  await expect(side(page)).toBeVisible();
  await expect(page).toHaveURL(/list=0/);
  await toggle(page).click();
  await expect(side(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/list=0/);
  await toggle(page).click();
  await expect(side(page)).toBeVisible();
  await page.reload();
  await expect(side(page).locator('[data-now]')).toBeVisible();
  expect(await side(page).evaluate((el) => el.contains(document.activeElement))).toBe(false);
});

test('1440x900: from the Feed at the side to its tab and back, it stands in one place only', async ({ page }) => {
  await open(page, 1440, 900, OLD);
  await expect(side(page)).toBeVisible();
  await expect(page).toHaveURL(/feed=feed_000l/);
  await feedTab(page).click();
  await expect(page.locator(`${PANE} [data-now]`)).toBeVisible();
  await expect(side(page)).toHaveCount(0);
  await page.getByRole('button', { name: strings['side.show'], exact: true }).press('Enter');
  await expect(side(page)).toBeVisible();
  await expect(page.locator(`${PANE} [data-feed-run]`)).toHaveCount(1);
  await expect.poll(() => side(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);
});

test('1440x900: the Feed\'s menu stands in the head of the side, on one line between its two buttons', async ({ page }) => {
  await open(page, 1440, 900);
  await toggle(page).click();
  // It comes with the cards, and the button before it makes room then.
  await expect(side(page).locator('[data-now]')).toBeVisible();
  const at = async (name: string) => (await side(page).getByRole('button', { name, exact: true }).boundingBox())!;
  const [tab, menu, close] = [await at(strings['side.tab']), await at('More'), await at(strings['side.close'])];
  expect(tab.x + tab.width).toBeLessThanOrEqual(menu.x + 0.5);
  expect(menu.x + menu.width).toBeLessThanOrEqual(close.x + 0.5);
  for (const b of [tab, close]) expect(Math.abs(b.y + b.height / 2 - menu.y - menu.height / 2)).toBeLessThanOrEqual(1);
  await side(page).getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.getByRole('menu')).toBeVisible();
});

for (const w of [1050, 1440, 1920]) {
  test(`${w}x900: its button stands whole in one row with the buttons beside it, open and closed`, async ({ page }) => {
    await open(page, w, 900);
    for (const wanted of [0, 1]) {
      if (wanted) await toggle(page).click();
      await expect(side(page)).toHaveCount(wanted);
      const seen = await toggle(page).evaluate((el) => {
        const mid = (e: Element) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
        const row = [...(el.closest('header')?.querySelectorAll('[data-header-fold]') ?? [])].filter((e) => e.getBoundingClientRect().width > 0);
        return { row: row.every((e) => Math.abs(mid(e) - mid(el)) <= 1), words: el.textContent, cut: el.scrollWidth > el.clientWidth + 1 };
      });
      expect(seen).toEqual({ row: true, words: strings.row, cut: false });
      await noSideScroll(page);
    }
  });
}

for (const [w, h] of [[800, 900], [390, 844]] as const) {
  test(`${w}x${h}: no room for both: no button and no side, the old address opens the tab`, async ({ page }) => {
    await open(page, w, h, OLD);
    await expect(feedTab(page)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: strings['side.show'], exact: true })).toHaveCount(0);
    await page.locator(PANE).getByRole('tab', { name: new RegExp(`^${pageStrings['tab.activity']}`) }).click();
    await expect(say(page)).toBeVisible();
    await expect(toggle(page)).toHaveCount(0);
    await expect(side(page)).toHaveCount(0);
  });
}
