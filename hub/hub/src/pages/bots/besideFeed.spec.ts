// Playwright: the Feed beside a Bot's conversation. Things only the whole Hub in a browser can tell, the first three wrong once:
//   - at 1440 the panel folds the list of Bots away; after a visit to the Feed's page it was gone again on the way back;
//   - the button in the Bot's header broke that header into three rows;
//   - on a phone the sentence at the top lost its promise ("Nothing goes out without your yes");
//   - what is typed to the Bot stays, whatever is pressed in the panel, and a number typed there answers no question;
//   - of a Bot's two Feeds the button named one and opened the other: both pages' samples together show which one opens.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import kit from '@kit/strings.en.json';
import strings from './parts/InFeed.strings.en.json';

const BOT = `/bots?sel=${encodeURIComponent('c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~support-desk')}&details=feed`;
const PROMISE = 'Nothing goes out without your yes.';

/** Opens the Bot with its Feed beside it. A Hub that serves no Feed page has no panel either (besideFeed.test.tsx). */
async function open(page: Page, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(hubUrl('/feed'));
  const missing = page.getByText(kit['page.notFound.title'], { exact: true });
  await expect(missing.or(page.locator('[data-hub-title]')).first()).toBeAttached();
  test.skip(await missing.count() > 0, 'this Hub serves no Feed page');
  await page.goto(hubUrl(BOT, { state: 'beside' }));
  // A column beside the conversation; on a phone a sheet over it, which has no mark of the column.
  await expect(page.locator('[data-feed-panel]')).toHaveCount(w < 700 ? 0 : 1);
  await expect(page.locator('[data-feed-question]')).toBeVisible();
}

test('1440x900: from the panel to the Feed\'s page and back by the Bot\'s name, the panel and the words to the Bot are still there', async ({ page }) => {
  await open(page, 1440, 900);
  const panel = page.locator('[data-feed-panel]');
  const say = page.locator('[data-say-dock] textarea');
  await say.fill('half a line');
  await panel.getByRole('button', { name: strings.page, exact: true }).click();
  await expect(page).toHaveURL(/#\/feed\?/);
  await page.locator('[data-feed-what] a').first().click();
  await expect(page).toHaveURL(/details=feed/);
  await expect(panel).toBeVisible();
  await expect(say).toHaveValue('half a line');
  // The button in the header closes it and opens it again, as before the visit.
  await page.locator('[data-feed-toggle]').click();
  await expect(panel).toHaveCount(0);
  await page.locator('[data-feed-toggle]').click();
  await expect(panel).toBeVisible();
});

test('1440x900: a Bot in two Feeds: the one pressed in Details is the one that opens, there and on the Feed\'s page', async ({ page }) => {
  await open(page, 1440, 900);
  // Loaded anew: from the open panel the list it folded away would come back first, and take Details with it.
  await page.goto('about:blank');
  await page.goto(hubUrl(BOT.replace('details=feed', 'details=1'), { state: 'beside' }));
  await page.getByRole('button', { name: strings.openOne.replace('{{feed}}', 'Reading club'), exact: true }).click();
  const panel = page.locator('[data-feed-panel]');
  await expect(panel.getByRole('button', { name: /^Reading club: / })).toBeVisible();
  await panel.getByRole('button', { name: strings.page, exact: true }).click();
  await expect(page).toHaveURL(/#\/feed\?/);
  await expect(page.getByRole('tab', { name: /^Reading club/ })).toHaveAttribute('aria-selected', 'true');
});

test('1440x900: a number typed to the Bot answers no question', async ({ page }) => {
  await open(page, 1440, 900);
  const question = page.locator('[data-feed-panel] [data-feed-question]');
  const asked = await question.innerText();
  const say = page.locator('[data-say-dock] textarea');
  await say.click();
  await page.keyboard.type('1 2 3');
  await expect(say).toHaveValue('1 2 3');
  expect(await question.innerText()).toBe(asked);
});

for (const w of [1440, 1800]) {
  test(`${w}x900: the button of the Feed stands whole in one row with the buttons beside it`, async ({ page }) => {
    await open(page, w, 900);
    const seen = await page.locator('[data-feed-toggle]').evaluate((el) => {
      const mid = (e: Element) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
      const row = [...(el.closest('header')?.querySelectorAll('[data-header-fold]') ?? [])].filter((e) => e.getBoundingClientRect().width > 0);
      const box = el.getBoundingClientRect();
      const parts = [...el.querySelectorAll('svg, span')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1);
      return {
        row: row.every((e) => Math.abs(mid(e) - mid(el)) <= 1),
        sign: !!el.querySelector('svg'),
        whole: parts.every((r) => r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom),
      };
    });
    expect(seen).toEqual({ row: true, sign: true, whole: true });
    await noSideScroll(page);
  });
}

for (const [w, h] of [[390, 844], [360, 740]] as const) {
  test(`${w}x${h}: the sentence at the top keeps its promise, and nothing is wider than the sheet`, async ({ page }) => {
    await open(page, w, h);
    const what = page.locator('[data-feed-what]');
    await expect(what).toContainText(PROMISE);
    const box = (await what.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(w);
    await noSideScroll(page);
  });
}
