// Playwright: the rows of the open folder stand beside the columns and beside the folder panel, never under them, in every look.
// The room is a margin on the table's scroll box, and a look may have a stronger rule for that same margin (Studio's did, and the
// list lay under the columns): only a browser can tell, jsdom lays nothing out.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, type GotoOptions } from '@app/e2e';
import { OFFERED } from '@kit/look/looksOf';
import strings from './strings.en.json';
import frame from './places/frame.strings.en.json';
import folders from './places/folderTree.strings.en.json';

const HOME = '/files?a=atlas.00a1&ap=%2Fhome%2Fada';
const VIEWS = [strings['show.list'], frame['show.columns'], strings['show.icons'], strings['show.list']];
const show = (page: Page, view: string) => page.getByRole('radio', { name: view, exact: true }).click();

/** How far the rows, and what stands under them, reach in under what is beside them: px, 0 or less is right. Undefined while nothing is beside them. */
const under = (page: Page) => page.evaluate(() => {
  const side = document.querySelector('[data-columns], [data-folder-tree]')?.getBoundingClientRect();
  const box = document.querySelector('[data-open-folder] [data-scroll-box]');
  if (!side || !box) return undefined;
  const rtl = document.documentElement.dir === 'rtl';
  const parts = [...box.querySelectorAll('table, tbody > tr'), ...(box.parentElement?.querySelectorAll('[data-scroll-box] ~ *') ?? [])].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 1 && r.height > 1);
  return Math.round(Math.max(...parts.map((r) => (rtl ? r.right - side.left : side.right - r.left))));
});
const clear = async (page: Page, what: string) => {
  await expect.poll(() => under(page), { message: what }).toBeDefined();
  expect(await under(page), what).toBeLessThanOrEqual(0);
};

for (const look of OFFERED) {
  test(`${look}: the list stands beside the columns and beside the folders`, async ({ page }) => {
    test.setTimeout(90_000);
    const opts: GotoOptions = { look, theme: look === 'objects' ? 'dark' : 'light' };
    await gotoHub(page, HOME, opts);
    for (const view of VIEWS) {
      await show(page, view);
      await expect(page.locator('[data-columns]')).toHaveCount(view === frame['show.columns'] ? 1 : 0);
      if (view === frame['show.columns']) await clear(page, `${look}, ${view}`);
    }
    await page.getByRole('button', { name: folders.show }).click();
    await clear(page, `${look}, ${folders.title}`);
    await page.getByRole('button', { name: folders.hide }).click();
    await expect(page.locator('[data-folder-tree]')).toHaveCount(0);
  });
}

// At 1280 px the files area had no room for a column, and pressing Columns changed nothing but the switch.
test('what is offered shows something at every width, and a kept choice comes back with the room', async ({ page }) => {
  test.setTimeout(90_000);
  const columns = page.getByRole('radio', { name: frame['show.columns'], exact: true });
  const list = page.getByRole('radio', { name: strings['show.list'], exact: true });
  const tree = page.getByRole('button', { name: folders.show });
  await page.setViewportSize({ width: 1640, height: 900 });
  await gotoHub(page, HOME);
  for (const width of [1100, 1280, 1366, 1440, 1640]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(list).toBeVisible();
    await page.waitForTimeout(300); // the areas around the list settle after the window's change
    await list.click();
    if (await tree.count()) {
      await tree.click();
      await clear(page, `${width}, ${folders.title}`);
      await page.getByRole('button', { name: folders.hide }).click();
    }
    if (await columns.count()) {
      await columns.click();
      await clear(page, `${width}, ${frame['show.columns']}`);
    }
  }
  // Chosen where there is room (1640, above).
  await expect(columns).toHaveAttribute('aria-checked', 'true');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(columns).toHaveCount(0);
  await expect(list).toHaveAttribute('aria-checked', 'true');
  await page.setViewportSize({ width: 1640, height: 900 });
  await expect(columns).toHaveAttribute('aria-checked', 'true');
  await clear(page, 'back at 1640');
});
