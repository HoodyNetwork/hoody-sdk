// The account menu's Look row in a browser: it closes the menu and opens the choice of looks where the menu stood, with the
// focus in it, on a phone too; Escape gives the focus back to the menu's button. The rows, the names and the picks are in
// prefs.look.test.tsx.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import lookStrings from '@kit/look/looks.strings.en.json';
import strings from './strings.en.json';

for (const [name, width] of [['desktop', 1440], ['phone', 390]] as const) {
  test(`${name}: the Look row opens the looks with the focus in them; a pick stays open, Escape goes back to the menu's button`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await gotoHub(page, '/home');
    const button = page.getByRole('button', { name: strings['top.account'] }).filter({ visible: true }).first();
    await button.click();
    await page.getByRole('menuitem', { name: strings['account.style'], exact: true }).click();
    await expect(page.getByRole('menu', { name: strings['top.account'] })).toBeHidden();
    const looks = page.getByRole('dialog', { name: lookStrings.looks });
    await expect(looks).toBeVisible();
    expect(await looks.evaluate((e) => e.contains(document.activeElement)), 'the focus is in the looks').toBe(true);
    const box = (await looks.boundingBox())!;
    expect(box.x, 'inside the window').toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, 'inside the window').toBeLessThanOrEqual(width);
    const ink = looks.getByRole('radio', { name: strings['look.ink'], exact: true });
    await ink.click();
    await expect(ink).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-hx-skin', 'ink');
    await page.keyboard.press('Escape');
    await expect(looks).toBeHidden();
    await expect(button).toBeFocused();
  });
}
