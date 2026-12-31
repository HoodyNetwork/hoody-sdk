// The bar's account menu while the window changes its width: GitHub stands in the bar or in the menu, never in both and never in
// neither; crossing the phone's width keeps the menu open; the focus goes into the menu and back to the icon. Container widths and
// where the focus lands are a browser's matter; the rows themselves are in AccountPart.test.tsx.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from '../strings.en.json';

const icon = (page: Page) => page.getByRole('banner').getByRole('button', { name: strings['top.account'], exact: true });
const menu = (page: Page) => page.getByRole('menu', { name: strings['top.account'] });

test('GitHub stands in exactly one place at every width, with the menu open all along', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/vault');
  await icon(page).focus();
  await page.keyboard.press('Enter');
  await expect(menu(page)).toBeVisible();
  for (const width of [1440, 800, 1440, 700, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const wide = width >= 1000;
    await expect(menu(page), `open at ${width}`).toBeVisible();
    await expect(menu(page).getByRole('menuitem', { name: strings['social.github'] }), `row at ${width}`).toHaveCount(wide ? 0 : 1);
    await expect(page.locator('[data-bar-github]:visible'), `mark at ${width}`).toHaveCount(wide ? 1 : 0);
  }
});

for (const [from, to] of [[1440, 700], [700, 1440]] as const) {
  test(`Escape gives the focus back to the icon also after the window went from ${from} to ${to} with the menu open`, async ({ page }) => {
    await page.setViewportSize({ width: from, height: 900 });
    await gotoHub(page, '/vault');
    await icon(page).focus();
    await page.keyboard.press('Enter');
    await expect(menu(page).locator(':focus')).toHaveCount(1);
    await page.setViewportSize({ width: to, height: 900 });
    await expect(menu(page).locator(':focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await expect(icon(page)).toBeFocused();
  });
}

for (const width of [1440, 700]) {
  test(`the first window opened from the menu gives the focus back to the icon at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/vault');
    await icon(page).focus();
    await page.keyboard.press('Enter');
    await menu(page).locator('[data-key="look"]').press('Enter');
    await expect(menu(page)).toBeHidden();
    await expect(page.locator('[role="dialog"]:focus-within').first()).toBeVisible(); // reason: the window's box and the dialog in it both count as one, either holds the focus
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(icon(page)).toBeFocused();
  });
}

test('a menu whose code does not arrive says so, closes on Escape and gives the focus back', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await gotoHub(page, '/vault');
  await page.route(/PersonBody/, (route) => route.abort());
  await icon(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByRole('button')).not.toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(icon(page)).toBeFocused();
});

test('Enter puts the focus in the menu, Escape gives it back to the icon', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/vault');
  await icon(page).focus();
  await page.keyboard.press('Enter');
  await expect(menu(page).locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect(icon(page)).toBeFocused();
});
