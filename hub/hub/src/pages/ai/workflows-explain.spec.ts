// AI > Workflows says what a workflow is, and the whole line shows: under the title on a desktop, and on a phone, where the head is one
// line, first in the panel of the "?" beside the title (kit PageLead). A cut line is cut silently, so the test reads the box itself: a
// clipped line scrolls further than it shows.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import { links } from './links';
import wfStrings from './auto/workflows/strings.en.json';
import kitStrings from '../../kit/strings.en.json';

test('step lines start at the same offset with and without parallel steps', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, links.workflows);
  const lines = page.getByRole('table', { name: wfStrings['wf.title'] }).locator('tbody tr[data-row-id] ol');
  await expect(lines).toHaveCount(4);
  const offsets = await lines.evaluateAll((lists) => lists.map((list) =>
    list.getBoundingClientRect().top - list.closest('tr')!.getBoundingClientRect().top));
  expect(new Set(offsets).size).toBe(1);
});

async function wholeLine(page: Page, phone: boolean) {
  await gotoHub(page, links.workflows);
  const line = page.getByText(wfStrings['wf.desc'], { exact: true });
  if (phone) {
    await page.getByRole('main').getByRole('button', { name: kitStrings['faq.title'], exact: true }).tap();
    await expect(page.getByRole('dialog', { name: kitStrings['faq.title'], exact: true })).toContainText(wfStrings['wf.desc']);
  }
  await expect(line).toBeVisible();
  const box = await line.evaluate((el) => ({ scroll: el.scrollHeight, shown: el.clientHeight, across: el.scrollWidth - el.clientWidth, line: parseFloat(getComputedStyle(el).lineHeight) }));
  expect(box.scroll, 'nothing is cut off below').toBeLessThanOrEqual(box.shown);
  expect(box.across, 'nothing is cut off at the end').toBeLessThanOrEqual(0);
  expect(Math.round(box.shown / box.line), 'lines drawn').toBeLessThanOrEqual(2);
  await noSideScroll(page);
}

for (const v of [
  { width: 360, height: 740, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 1440, height: 900, touch: false },
]) {
  test.describe(`at ${v.width} px`, () => {
    test.use({ viewport: { width: v.width, height: v.height }, hasTouch: v.touch, isMobile: v.touch });
    test('the line that says what a workflow is shows whole', ({ page }) => wholeLine(page, v.touch));
  });
}
