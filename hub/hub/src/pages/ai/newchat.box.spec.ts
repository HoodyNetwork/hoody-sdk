// Playwright, wide and at 390 px: New chat's message box grows with its text and goes back to its first height once the text is
// deleted. On a phone that box is a grid that stretches its rows, so a height held on it while the text is measured would be
// measured as the text's.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`New chat's message box grows and shrinks with its text at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, '/ai/new');
    const box = page.locator('#hub-main textarea').first();
    await expect(box).toBeVisible();
    const tall = () => box.evaluate((el) => (el as HTMLTextAreaElement).offsetHeight);
    await box.focus();
    await page.keyboard.type('a');
    const first = await tall();
    expect(first, 'three lines at most').toBeLessThanOrEqual(80);
    for (let i = 1; i <= 6; i += 1) {
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.type(`line ${i}`);
    }
    await expect.poll(tall).toBeGreaterThan(first + 40);
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('a');
    await expect.poll(tall).toBe(first);
  });
}
