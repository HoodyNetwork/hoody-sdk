// Playwright: the Bot page loads its drawers' code after its first frame. When one does not arrive (the connection went in
// the first seconds), the page stays; only the drawer says so once it is opened, and its button brings it.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import panel from '@kit/lazyPanel.strings.en.json';
import kit from '@kit/strings.en.json';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const ARCHIVE = /\/ArchiveDrawer[^/]*\.(tsx|js)/;

for (const [width, height] of [[1440, 900], [390, 844]] as const) test(`a drawer whose code does not arrive leaves the Bot page as it is at ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  let refused = 0;
  await page.route(ARCHIVE, (route) => { refused += 1; return route.abort('internetdisconnected'); });
  await gotoHub(page, URL, { state: 'waitingApprove' });
  await expect.poll(() => refused, 'the drawer was asked for').toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: /^Allow once/ })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByText(kit['page.loadError'])).toHaveCount(0);
  await expect(page.getByText(kit['state.errorTitle'])).toHaveCount(0);

  await gotoHub(page, `${URL}&drawer=archive`, { state: 'waitingApprove' });
  const drawer = page.getByRole('dialog', { name: kit['state.errorTitle'] });
  await expect(drawer).toBeVisible();
  await expect(page.getByText(kit['page.loadError'])).toHaveCount(0);
  await page.unroute(ARCHIVE);
  await drawer.getByRole('button', { name: kit['action.retry'] }).click();
  // A browser that keeps a failed import never asks for the file again: there the button turns into a reload.
  const reload = drawer.getByRole('button', { name: panel.reload });
  await expect.poll(async () => (await drawer.count()) === 0 || (await reload.count()) === 1, 'the drawer comes, or a reload is offered').toBe(true);
  if (await drawer.count()) await reload.click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(1);
});
