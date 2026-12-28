// Playwright: a link to a computer's Aliases as a chat opens it (core/linkRead.ts, links.aliases), on the running page. The section's
// heading is in view and focused, `at` is out of the address and nothing is open; wide, on a phone, and also followed from Programs,
// which has a section for aliases of its own.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import { readLink } from '@core/linkRead';

const PLACE = '/computers?sel=atlas.0000000000a1&tab=ports&at=aliases';
const SETTLE_MS = 1200;

/** The address a chat opens for a link to `path`. */
const fromChat = (path: string): string => {
  const href = readLink(`https://hub.test/auth/home#${path}`, { proxy: '', origin: 'https://hub.test' })?.href ?? '';
  return href.slice(href.indexOf('#') + 1);
};
/** In the page shown (the Board alone stays in the document once it is left). */
const heading = (page: Page) => page.locator('[data-hub-page="computers"]:not([data-hub-page-hidden])').getByRole('heading', { name: 'Aliases', exact: true });

async function landed(page: Page) {
  // The page's own code loads first.
  await expect(page).toHaveURL(/#\/computers\?sel=atlas\.0000000000a1&tab=ports$/, { timeout: 45_000 });
  await expect(heading(page)).toBeFocused();
  await expect(heading(page)).toBeInViewport();
  await page.waitForTimeout(SETTLE_MS);
  await expect(heading(page)).toBeInViewport();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test.beforeEach(() => { test.slow(); expect(fromChat(PLACE)).toBe(PLACE); });

test('wide: it opens at the heading', async ({ page }) => {
  await gotoHub(page, fromChat(PLACE));
  await landed(page);
});

test('phone: it opens at the heading', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, fromChat(PLACE));
  await landed(page);
});

test('followed from Programs, it opens at the heading, and Back leads to where the person was',async ({ page }) => {
  await gotoHub(page, '/programs?tab=ports');
  await expect(page.getByText('shop-front').first()).toBeVisible({ timeout: 45_000 }); // the row and its details both name it: either proves the tab
  await page.evaluate((path) => { location.hash = `#${path}`; }, fromChat(PLACE));
  await landed(page);  await page.goBack();
  await expect(page).toHaveURL(/#\/programs\?tab=ports$/);
});
