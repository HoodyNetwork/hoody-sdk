// Playwright: a list toolbar on a touch phone (390, coarse pointer, 44 px icons) keeps its controls on one row while they
// fit beside a search at its least width. Domains (search, folded Filters, View, Sort, Refresh) once gave Sort a row of
// its own (about 50 px of list lost); search now gives way first and still shows its placeholder.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
test.describe.configure({ timeout: 90_000 });

for (const path of ['/domains', '/scripts']) {
  test(`${path} at 390 on touch: the toolbar's controls share one row`, async ({ page }) => {
    await gotoHub(page, path, { theme: 'light' });
    const bar = page.locator('[class*="DataTable-module__toolbar_"]').first();
    await expect(bar.getByRole('searchbox')).toBeVisible();
    const out = await bar.evaluate((el) => {
      const tops = [...el.querySelectorAll('button, input')]
        .filter((b) => b.getClientRects().length > 0 && !b.closest('[class*="search"]'))
        .map((b) => Math.round(b.getBoundingClientRect().top));
      const search = el.querySelector('input')!.getBoundingClientRect();
      return { rows: new Set(tops).size, second: el.querySelector('[class*="toolbarRow2"]') !== null, searchW: Math.round(search.width), searchTop: Math.round(search.top), first: tops[0] };
    });
    expect(out.second, 'no second toolbar row').toBe(false);
    expect(out.rows, 'every icon on one row').toBe(1);
    expect(out.first, 'beside the search').toBe(out.searchTop);
    expect(out.searchW, 'search keeps at least its least width').toBeGreaterThanOrEqual(96);
  });
}
