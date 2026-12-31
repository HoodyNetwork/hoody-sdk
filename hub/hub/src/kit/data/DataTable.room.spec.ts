// Playwright: no list reaches past the box that shows it, in every look. A box that hides what stands past its end (a table whose
// columns are planned to its width) cuts the last column without a sign: "+$12.0" for an amount. Only a browser lays this out.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, type GotoOptions } from '@app/e2e';
import { OFFERED } from '@kit/look/looksOf';

const PLACES = ['/billing?view=wallet&show=movements', '/billing?view=wallet&show=usage', '/scripts'];

/** Each list of the page: how far its table reaches past the end of its box, and past its start: px, 0 or less is right. */
const past = (page: Page) => page.evaluate(async () => {
  // A new width is measured and drawn first.
  await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); });
  const rtl = document.documentElement.dir === 'rtl';
  return [...document.querySelectorAll('[data-scroll-box]')].flatMap((box) => {
    const table = box.querySelector(':scope > table')?.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    // Only one that is planned to its box: another may scroll sideways.
    if (!table || b.width < 1 || box.getAttribute('data-x') !== 'fit') return [];
    return [Math.round(rtl ? b.left - table.left : table.right - b.right), Math.round(rtl ? table.right - b.right : b.left - table.left)];
  });
});

for (const look of OFFERED) {
  test(`${look}: every list ends inside its box`, async ({ page }) => {
    test.setTimeout(120_000);
    const opts: GotoOptions = { look, theme: 'light' };
    for (const place of PLACES) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await gotoHub(page, place, opts);
      // Here each of them is such a table; a narrower page may draw its lists another way.
      await expect.poll(async () => (await past(page)).length, { message: `${place} has a table` }).toBeGreaterThan(0);
      for (const width of [1440, 1920, 1280, 1100]) {
        await page.setViewportSize({ width, height: 900 });
        expect(Math.max(0, ...(await past(page))), `${place} ${width}`).toBe(0);
      }
    }
  });
}
