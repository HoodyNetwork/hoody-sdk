// Playwright: the links of a page draft, as a browser takes them. The owner pressed "About" in a draft and the frame showed the Hub's
// own server: in a frame that is filled with words, "/about/" and even "#price" count from the Hub's address. Now an opened draft is a
// picture of itself, so no press on it leads anywhere, and the websites it links to stand in a list under it.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';
import own from './parts/DraftFrame.strings.en.json';
import strings from './strings.en.json';

const pictureOf = (page: Page) => page.getByRole('img', { name: strings['made.frame'].replace('{{title}}', 'Your landing page'), exact: true });
async function open(page: Page): Promise<void> {
  await page.goto(hubUrl('/feed?sheet=made', { state: 'played' }));
  // (The draft card offers it too.)
  await page.getByRole('button', { name: 'Open Your landing page' }).last().click();
  await expect(pictureOf(page)).toBeVisible();
}

for (const [how, modifiers] of [['a press', []], ['a new tab asked for', ['ControlOrMeta']]] as const) {
  test(`${how}: nothing in the picture of a draft leads anywhere`, async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    const picture = pictureOf(page);
    // It is drawn: a picture that could not be read has no size of its own.
    expect(await picture.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(300);
    await expect(page.locator('iframe[srcdoc]')).toHaveCount(0);
    await expect(page.locator('[data-feed-page] a')).toHaveCount(0);
    const [address, steps] = [page.url(), await page.evaluate(() => history.length)];
    const asked: string[] = [];
    page.on('request', (r) => { if (r.isNavigationRequest()) asked.push(r.url()); });
    // All over its upper part, where its menu and its button are drawn.
    const { width } = (await picture.boundingBox())!;
    for (let y = 12; y < 240; y += 24) {
      for (let x = 20; x < width - 20; x += 60) await picture.click({ position: { x, y }, modifiers: [...modifiers] });
    }
    await expect(picture).toBeVisible();
    expect([asked, context.pages().length, page.url(), await page.evaluate(() => history.length)]).toEqual([[], 1, address, steps]);
  });
}

test('another website is opened from the list under the page, in a tab of its own', async ({ page, context }) => {
  await context.route('https://github.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>outside</title>' }));
  await open(page);
  await page.getByRole('button', { name: new RegExp(`^${own.web}`) }).click();
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: /^https:\/\/github\.com\// }).click()]);
  await expect(tab).toHaveURL('https://github.com/');
  await expect(pictureOf(page)).toBeVisible();
});
