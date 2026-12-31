import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

test('tabs move below before search wraps and the focused field stays in the head', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await gotoHub(page, '/computers');
  const main = page.locator('#hub-main');
  const head = main.locator('header:has(h1)');
  const search = main.getByRole('searchbox');
  await expect(head.getByRole('searchbox')).toBeVisible();
  const tabs = head.locator('[data-head-slot="tabs"]').getByRole('tablist');
  const parts = [head.locator('h1'), tabs, search, head.getByRole('button', { name: 'Get a computer' })];
  const onOneLine = async () => {
    const boxes = await Promise.all(parts.map(part => part.boundingBox()));
    return boxes.every(b => b && b.width > 0) &&
      Math.max(...boxes.map(b => b!.y)) < Math.min(...boxes.map(b => b!.y + b!.height));
  };
  await expect.poll(onOneLine).toBe(true);

  await search.fill('cedar');
  const field = await search.elementHandle();
  const full = await head.evaluate(el => {
    const row = el.querySelector<HTMLElement>('[data-head-row]')!;
    const widths = Array.from(row.querySelectorAll(':scope > :not([data-head-gap])'), child => child.getBoundingClientRect().width)
      .filter(width => width > 0);
    const gap = row.querySelector('[data-head-gap]')!.getBoundingClientRect().width;
    return Math.ceil(widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1));
  });
  for (const [width, tabsInHead] of [[full - 16, 0], [320, 0], [full - 16, 0], [full + 48, 1], [full - 16, 0], [full + 48, 1]] as const) {
    await head.evaluate((el, w) => { el.style.inlineSize = w + 'px'; }, width);
    await expect(head.getByRole('searchbox')).toHaveCount(1);
    await expect(tabs).toHaveCount(tabsInHead);
    await expect.poll(() => head.locator('h1').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (tabsInHead) {
      await expect.poll(() => tabs.evaluate(el => el.scrollWidth <= el.parentElement!.clientWidth + 1)).toBe(true);
    }
    await expect(search).toHaveCount(1);
    await expect(search).toHaveValue('cedar');
    expect(await field.evaluate(el => el === document.activeElement)).toBe(true);
  }
  await expect.poll(onOneLine).toBe(true);
});
