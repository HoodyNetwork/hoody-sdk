// Playwright: adding a custom domain opens its page in the drawer's place. The drawer never opens again by itself (no
// queued Back lands on it), and Back from the new page leads to the domain list.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

test('after Add, the new domain page stays; Back goes to the list without the drawer', async ({ page }) => {
  await gotoHub(page, '/mail/domains');
  await gotoHub(page, '/mail/domains?new=1');
  const drawer = page.getByRole('dialog', { name: /Add domain/ });
  await drawer.getByRole('textbox', { name: 'Domain' }).fill('shop.example.test');
  await drawer.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/\/mail\/domains\/[0-9a-f]{24}(?:[?#]|$)/);
  await page.waitForTimeout(800);
  await expect(page).toHaveURL(/\/mail\/domains\/[0-9a-f]{24}(?:[?#]|$)/);
  await expect(page.getByRole('dialog', { name: /Add domain/ })).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/mail\/domains(?:$|[?#](?!.*new=))/);
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog', { name: /Add domain/ })).toHaveCount(0);
});
