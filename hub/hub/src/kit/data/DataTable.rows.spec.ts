// Playwright: a table draws its rows whatever their number and wherever the page puts it. Above 200 rows a table with a
// scroll box of its own draws only the rows near the ones in sight; one whose box is as tall as its rows has nothing to
// measure by, and drew none at all: a list emptied at its 201st row, also when "Show more" took it there. Here, each way
// a page places its table (gallery/table.tsx WAYS) at 200, 201, 500 and 5,000 rows: rows in sight at once, and the last
// row in sight after the End key. Needs a real browser: the rows drawn follow the box's laid-out height.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import gallery from '../gallery/table.strings.en.json';
import strings from './DataTable.strings.en.json';

test.use({ viewport: { width: 1280, height: 900 } });

const LISTS = ['page-list', 'page-groups', 'page-rail', 'open-list', 'bare-list', 'fill-list', 'fill-groups', 'cap-list', 'rail'];
const TABLES = ['page-table', 'open-table', 'fill-table', 'cap-table'];

const open = async (page: Page, query: string) => {
  await gotoHub(page, `/_kit?tab=table&${query}`);
  return page.locator('[data-specimen="many-rows"]').getByRole('table', { name: gallery['detail.title'] });
};

for (const way of [...LISTS, ...TABLES]) {
  test(`${way}: rows in sight at 200, 201, 500 and 5,000, the last one too`, async ({ page }) => {
    test.slow(); // eight pages' worth of rows, the largest with 5,000 of them
    for (const count of [200, 201, 500, 5000]) {
      const table = await open(page, `rows=${count}&way=${way}`);
      const rows = table.locator('tr[data-row-id]');
      // Wherever the page stands: it comes back to where the visit before left it.
      await expect.poll(() => rows.evaluateAll((all) => all.filter((r) => r.getBoundingClientRect().height > 0 && r.getBoundingClientRect().bottom > 0 && r.getBoundingClientRect().top < innerHeight).length), `${count} rows: a screenful`).toBeGreaterThan(3);
      await rows.first().focus();
      await page.keyboard.press('Home');
      const first = way.endsWith('groups') ? rows.first() : table.locator('tr[data-row-id="m0"]');
      await expect(first, `${count} rows: the first in sight after Home`).toBeInViewport();
      await expect(first).toBeFocused();
      await page.keyboard.press('End');
      const last = way.endsWith('groups') ? rows.last() : table.locator(`tr[data-row-id="m${count - 1}"]`);
      await expect(last, `${count} rows: the last in sight after End`).toBeInViewport();
      await expect(last).toBeFocused();
    }
  });
}

for (const way of ['page-list', 'page-table', 'fill-list', 'cap-list', 'rail']) {
  test(`${way}: "Show more" past 200 rows adds rows and keeps those there`, async ({ page }) => {
    const table = await open(page, `rows=300&way=${way}&more=198`);
    await expect(table.locator('tr[data-row-id="m0"]')).toBeInViewport();
    await page.getByRole('button', { name: strings.more }).click();
    await expect(table.locator('tr[data-row-id="m198"]')).toBeAttached();
    await expect.poll(() => table.locator('tr[data-row-id]').evaluateAll((all) => all.filter((r) => r.getBoundingClientRect().height > 0).length)).toBeGreaterThan(3);
  });
}
