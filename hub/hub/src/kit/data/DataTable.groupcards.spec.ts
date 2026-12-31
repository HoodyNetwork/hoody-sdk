// Playwright: above cards, a group's header is as high as what it says, in every look. Under 600 px its sentence takes a line of its
// own; the header kept one line's height and the first card lay over the sentence ("Runs an older Scripts program").
import { expect, test } from '@playwright/test';
import { gotoHub, type GotoOptions } from '@app/e2e';
import { OFFERED } from '@kit/look/looksOf';
import kit from '@kit/strings.en.json';
import scripts from '../../pages/scripts/strings.en.json';

for (const look of OFFERED) {
  test(`${look}: no card lies over a group's sentence`, async ({ page }) => {
    test.setTimeout(60_000);
    const opts: GotoOptions = { look, theme: 'light' };
    await page.setViewportSize({ width: 1440, height: 1200 });
    await gotoHub(page, '/scripts', opts);
    await page.getByRole('radio', { name: kit['table.present.cards'], exact: true }).click();
    const note = page.getByText(scripts['group.problem.old']);
    for (const width of [1440, 1100, 800, 390]) {
      await page.setViewportSize({ width, height: 1200 });
      await expect(note, `${width}`).toBeVisible();
      const over = await note.evaluate((el) => {
        const row = el.closest('tr')!;
        return Math.round(el.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom);
      });
      expect(over, `the sentence reaches past its header at ${width}`).toBeLessThanOrEqual(0);
    }
  });
}
