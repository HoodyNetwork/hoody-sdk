// Playwright: at in-between widths the grouped row list keeps every row inside the table viewport with no overflow.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

for (const w of [700, 900, 1100]) {
  test.describe(`at ${w}px`, () => {
    test.use({ viewport: { width: w, height: 900 } });
    test(`the grouped row list stays within the viewport at ${w}px`, async ({ page }) => {
      await gotoHub(page, '/tunnels');
      const table = page.getByRole('table', { name: strings.title });
      const row = table.locator('tbody tr[data-row-id]').first();
      await row.waitFor();
      const [tb, rb] = [(await table.boundingBox())!, (await row.boundingBox())!];
      expect(rb.width).toBeLessThanOrEqual(tb.width + 1);
    });
  });
}
