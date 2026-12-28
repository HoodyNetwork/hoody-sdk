// Playwright: a new Feed that is begun in a Bot's tab "Feed", in the whole Hub. Wrong once: "Start" there led to another page, and
// whoever left before the third answer began again. begun.test.tsx has the rest, and pages/bots/besideFeed.test.tsx that what is
// written to the Bot stays; here is what only a browser can tell: the address of the Bots page, a real reload, and that the answers and their
// last row stand whole.
import { expect, test } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import kit from '@kit/strings.en.json';
import first from './parts/First.strings.en.json';
import strings from './strings.en.json';

const BOT = `/bots?sel=${encodeURIComponent('c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~scout')}&tab=feed`;

for (const [w, h] of [[1440, 900], [390, 844]] as const) {
  test(`${w}x${h}: from Start to the first card, with a reload between: the address stays the Bot's, and no answer is cut or lost`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    // A Hub that serves no Feed page has no such tab either.
    await page.goto(hubUrl('/feed'));
    const missing = page.getByText(kit['page.notFound.title'], { exact: true });
    await expect(missing.or(page.locator('[data-hub-title]')).first()).toBeAttached();
    test.skip(await missing.count() > 0, 'this Hub serves no Feed page');
    await page.goto('about:blank');
    await page.goto(hubUrl(BOT, { state: 'besideNone' }));
    const press = async (name: string | RegExp): Promise<void> => {
      const button = page.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      // A press right after a question came belongs to the one before it, and is let go (still.ts).
      await expect(page.locator('[data-early]')).toHaveCount(0);
      await button.click();
    };
    // The Bots page's own words, for the Bot is in no Feed yet.
    await press('Start a Feed');
    // The first question has the longest line at the foot: the last row stands whole over it too, and the tap moves no answer.
    const top = async (): Promise<number> => Math.round((await page.locator('[data-feed-answers] button').first().boundingBox())!.y);
    const clear = async (): Promise<number> => {
      const own = (await page.getByRole('button', { name: strings['card.own'], exact: true }).boundingBox())!;
      return (await page.locator('[data-feed-note]').boundingBox())!.y - own.y - own.height;
    };
    await expect(page.locator('[data-early]')).toHaveCount(0);
    await expect(page.locator('[data-feed-note]')).toContainText(first.long);
    expect(await clear()).toBeGreaterThanOrEqual(0);
    const before = await top();
    await press(/^my-cli/);
    await expect(page.getByRole('button', { name: first['need.page'], exact: true })).toBeVisible();
    expect(await top()).toBe(before);
    await page.reload();
    await press(first['need.page']);
    await expect(page.getByRole('button', { name: first['when.never'], exact: true })).toBeVisible();
    expect(await clear()).toBeGreaterThanOrEqual(0);
    await press(first['when.never']);
    await press(strings['start.press']);
    // Its first card, in the same tab.
    const card = page.locator('[data-now]');
    await expect(card.locator('[data-feed-answers] button').first()).toBeVisible();
    await expect(card.locator('[data-feed-next]').getByRole('button')).toBeVisible();
    await expect(page).toHaveURL(/#\/bots\?.*tab=feed&feed=feed_/);
    await noSideScroll(page);
  });
}
