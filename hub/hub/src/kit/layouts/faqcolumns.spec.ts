// The Questions well keeps its column count when a question opens (a real page, Domains, nine questions): two columns on
// a wide window, one on a phone, before and after the press. The open answer grows its own cell; the closed neighbour on
// its row stays where it was, and every later row moves down by the same amount, so nothing jumps sideways. At 2000,
// 1440 and 390.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const ITEM = '#faq [id^="faq-"]';
const Q = `${ITEM} button[aria-expanded]`;

/** The well's columns (distinct item starts) and each question's top. */
const layout = (page: Page) =>
  page.evaluate((sel) => {
    const items = [...document.querySelectorAll(sel.item)];
    const qs = [...document.querySelectorAll(sel.q)];
    return {
      cols: new Set(items.map((e) => Math.round(e.getBoundingClientRect().left))).size,
      tops: qs.map((e) => Math.round(e.getBoundingClientRect().top)),
    };
  }, { item: ITEM, q: Q });

test.describe.configure({ timeout: 90_000 });

for (const [width, cols] of [[2000, 2], [1440, 2], [390, 1]] as const) {
  test(`${width}: opening a question keeps ${cols === 2 ? 'both columns' : 'the one column'}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
    await gotoHub(page, '/domains', { theme: 'light' });
    await page.locator('#faq').scrollIntoViewIfNeeded();
    await expect(page.locator(ITEM)).toHaveCount(9);
    const before = await layout(page);
    expect(before.cols, `${cols} column(s) at ${width} while every question is closed`).toBe(cols);

    await page.locator(Q).first().click();
    await expect(page.locator(Q).first()).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`${ITEM} p`).first()).toBeVisible();
    const after = await layout(page);
    expect(after.cols, `still ${cols} column(s) at ${width} with an answer open`).toBe(cols);
    expect(after.tops[0], 'the opened question stays put').toBe(before.tops[0]);
    if (cols === 2) expect(after.tops[1], 'its closed neighbour on the same row stays put').toBe(before.tops[1]);
    // Every later question moves down by the answer's height, all by the same amount: no reflow into other places.
    const shifts = new Set(after.tops.slice(cols).map((t, i) => t - before.tops[i + cols]!));
    expect(shifts.size, 'every later question moves by one shared amount').toBe(1);
    expect([...shifts][0]!, 'and that amount is down').toBeGreaterThan(0);
  });
}
