// The account menu (the avatar in the desktop top bar) holds Support, in its group Help and under the same word as the left menu's own
// entry. It is reached with the menu's own keyboard (arrow keys, Enter) and opens /support. Whether it shows at all follows the page
// being served (a load can leave it out); this dev server serves every page (HUB_PAGE='*'), so the hidden case is proven in
// Switchers.menus.test.tsx, not here.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

// The page's nav label, as the left menu shows it (the shell's code never imports a page); an unread answer adds its count.
const SUPPORT = /^Support\b/;

test.use({ viewport: { width: 1440, height: 900 } });

test('the account menu holds Support in its group Help, named as in the left menu; Enter opens /support', async ({ page }) => {
  await gotoHub(page, '/billing');
  const nav = page.getByRole('navigation', { name: strings['nav.label'] });
  await expect(nav.getByRole('link', { name: SUPPORT }), 'the entry of the left menu').toBeVisible();
  const avatar = page.getByRole('banner').getByRole('button', { name: strings['top.account'] });
  await avatar.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: strings['top.account'] });
  await expect(menu).toBeVisible();
  const item = menu.getByRole('group', { name: 'Help' }).getByRole('menuitem', { name: SUPPORT });
  await expect(item).toHaveAttribute('href', /\/support$/);
  // The menu's own keyboard: arrow down until Support has focus, then Enter follows its link.
  const rows = await menu.locator('[role^="menuitem"]').count();
  for (let i = 0; i < rows && !(await item.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('ArrowDown');
  await expect(item, 'Support takes focus by arrow keys').toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect.poll(() => new URL(page.url()).hash, { message: 'Enter opens Support inside the Hub' }).toBe('#/support');
});
