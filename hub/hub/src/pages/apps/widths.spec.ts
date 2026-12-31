// Playwright: the shelf at phone and window widths: no button cuts its label, and the page never scrolls sideways.
import { type Locator, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import shelf from './shelf/strings.en.json';

/** Whether a control or anything inside it draws wider than its box (its label cut). */
const cut = (l: Locator): Promise<boolean> => l.evaluate((r) => [r, ...r.querySelectorAll('*')].some((e) => e.scrollWidth > e.clientWidth + 1));

for (const width of [360, 390, 1100]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('every tile keeps its buttons whole', async ({ page }) => {
      await gotoHub(page, '/apps');
      const list = page.getByRole('list', { name: shelf.shelf });
      for (const name of [shelf.showName, shelf.newName].map((x) => x.replace('{{name}}', 'Firefox')).concat(shelf.openName.replace('{{name}}', 'GIMP'), shelf.installName.replace('{{name}}', 'Gemini CLI'))) {
        const button = list.locator(`[aria-label="${name}"]`);
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeVisible();
        expect(await cut(button), `${name} keeps its whole label`).toBe(false);
      }
      await noSideScroll(page);
    });
  });
}
