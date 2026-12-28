// Playwright: Escape closes "Customize Home" after a card's switch was pressed and after a card was moved by its arrow.
import { expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';

for (const [width, height] of [[390, 844], [1440, 900]] as const) for (const what of ['a switch', 'an arrow'] as const) {
  test(`${width} px: Escape closes Customize after ${what} was pressed`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(hubUrl('/home?customize=1'));
    const drawer = page.getByRole('dialog', { name: 'Customize Home' });
    const row = drawer.locator('li[data-key]').nth(1);
    await expect(row).toBeVisible({ timeout: 20_000 });
    if (what === 'a switch') {
      const card = row.getByRole('switch');
      await card.click({ force: true });
      await expect(card).not.toBeChecked();
    } else {
      const key = await row.getAttribute('data-key');
      await row.getByRole('button').last().click();
      await expect(drawer.locator('li[data-key]').nth(2)).toHaveAttribute('data-key', key!);
    }
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  });
}
