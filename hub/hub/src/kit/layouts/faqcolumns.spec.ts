// The Questions card keeps its columns when a question opens (a real page, Domains, seven questions in three groups):
// three groups side by side on a wide window, two on a common one, one under the other on a phone, before and after the
// press. The answer opens inside its own group: the questions under it move down by one shared amount, the group beside
// it stays where it was, and nothing jumps sideways. At 2000, 1440 and 390.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const ITEM = '#faq [id^="faq-"]';
const Q = `${ITEM} button[aria-expanded]`;

/** Each question's place, and which group (its list) it stands in. */
const layout = (page: Page) =>
  page.evaluate((sel) => {
    const items = [...document.querySelectorAll(sel)];
    const lists = [...new Set(items.map((e) => e.parentElement))];
    return items.map((e) => {
      const r = e.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), group: lists.indexOf(e.parentElement) };
    });
  }, ITEM);

const columns = (m: { left: number }[]) => new Set(m.map((q) => q.left)).size;

test.describe.configure({ timeout: 90_000 });

for (const [width, cols] of [[2000, 3], [1440, 2], [390, 1]] as const) {
  test(`${width}: opening a question keeps the ${cols} column(s) of groups`, async ({ page }) => {
    // Tall enough that opening an answer scrolls nothing.
    await page.setViewportSize({ width, height: 2600 });
    await gotoHub(page, '/domains', { theme: 'light' });
    await page.locator('[data-faq-title]').click();
    await expect(page.locator(ITEM)).toHaveCount(7);
    await expect(page.locator(Q).first()).toBeVisible();
    const before = await layout(page);
    expect(columns(before), `${cols} column(s) at ${width} while every question is closed`).toBe(cols);

    // The card may stand at the page's bottom edge and grow upwards: places are compared with the first question's.
    await page.locator(Q).first().click();
    await expect(page.locator(Q).first()).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`${ITEM} p`).first()).toBeVisible();
    const after = await layout(page);
    expect(after.map((q) => q.left), 'nothing moves sideways').toEqual(before.map((q) => q.left));
    const moved = after.map((q, i) => q.top - after[0]!.top - (before[i]!.top - before[0]!.top));
    const under = moved.filter((_, i) => i > 0 && before[i]!.group === 0);
    expect(new Set(under).size, 'the questions under it move by one shared amount').toBe(1);
    expect(under[0]!, 'and that amount is down').toBeGreaterThan(0);
    if (cols > 1) expect(moved.filter((_, i) => before[i]!.group === 1), 'the group beside it stays put').toEqual([0, 0]);
  });
}
