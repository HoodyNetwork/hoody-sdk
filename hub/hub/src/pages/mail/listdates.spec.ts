// Playwright: an unread email's date is drawn semibold, a little wider than the regular text its column is measured
// in; the When column leaves that room, so no unread date is cut, at any list or table width, in either theme.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

for (const theme of ['light', 'dark'] as const) {
  test(`unread dates are never cut in the When column (${theme})`, async ({ page }) => {
    for (const width of [768, 1100, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/mail?group=0', { theme });
      const strong = page.locator('table [data-weight="strong"]').filter({ hasText: /\d{4}|\d:\d\d/ });
      await expect(strong).not.toHaveCount(0);
      const cut = await strong.evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
      expect(cut, `${theme} ${width}: unread dates cut`).toEqual([]);
    }
  });
}
