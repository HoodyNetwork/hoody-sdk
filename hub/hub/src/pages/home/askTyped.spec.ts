// Playwright: the first page's message box takes words from the moment it is drawn: what is typed while the rest of the page still loads
// stays, with the keyboard and the cursor in the same field. It holds back scripts by a route, so it has a page of its own (app/e2e.ts).
import { expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';

test('typed while the rest still loads: the words, the keyboard and the cursor stay in the same field', async ({ page }) => {
  // Every script asked for once the box stands waits; those before it do not.
  let hold = false;
  await page.route(/\.js(?:\?|$)/, async (route) => {
    if (hold) await new Promise((r) => { setTimeout(r, 1500); });
    await route.continue();
  });
  const url = new URL(hubUrl('/overview'));
  url.searchParams.set('ask', '1');
  await page.goto(url.toString(), { waitUntil: 'commit' });
  const field = page.locator('[data-message-box] textarea').first();
  await field.waitFor();
  hold = true;
  await field.evaluate((el) => { el.dataset.first = 'yes'; });
  await field.click();
  await page.keyboard.type('Restart the ste');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('i');
  await page.waitForTimeout(4000);
  await expect(field).toHaveValue('Restart the site');
  await expect(field).toBeFocused();
  expect(await field.evaluate((el: HTMLTextAreaElement) => ({ same: el.dataset.first, at: el.selectionStart }))).toEqual({ same: 'yes', at: 'Restart the si'.length });
});
