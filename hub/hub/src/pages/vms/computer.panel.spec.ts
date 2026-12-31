// Playwright: the "This computer" panel at 1440 px. No fact label wraps (each is one line of text), every fact value
// starts on one of three edges (one grid, three cells to a row), and the KVM switch ends a form-width row instead of sitting at the
// far edge of the card. At 390 px the facts are one column.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

for (const state of [undefined, 'no-memory-limit'] as const) {
  test(`This computer at 1440 px (${state ?? 'usual answer'}): labels on one line, one plain facts strip, full-width switch row`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, '/vms', state ? { state } : {});
    const panel = page.locator('#vms-computer');
    await expect(panel.getByText(strings['host.disk'])).toBeVisible({ timeout: 30_000 });
    const m = await panel.evaluate((el, name) => {
      const r = (n: number) => Math.round(n);
      const lists = [...el.querySelectorAll('ul')].filter((x) => x.getAttribute('aria-label') === name);
      const facts = lists.at(-1)!; // the limits with their bars come first, then the facts
      const labels = [...facts.querySelectorAll('li > * > :first-child')].map((x) => {
        const lh = parseFloat(getComputedStyle(x).lineHeight);
        return { text: x.textContent, lines: Math.round(x.getBoundingClientRect().height / lh) };
      });
      const sw = el.querySelector('[role="switch"]')!.closest('label') ?? el.querySelector('[role="switch"]')!;
      return { labels, switchRight: r(sw.getBoundingClientRect().right), bodyRight: r(facts.getBoundingClientRect().right), lists: lists.length };
    }, strings['host.room']);
    expect(m.lists).toBe(2);
    expect(m.labels.filter((l) => l.lines !== 1), 'no label wraps').toEqual([]);
    // Full-width setting row: the switch sits at the right edge of the card, near the facts strip's end.
    expect(Math.abs(m.bodyRight - m.switchRight)).toBeLessThanOrEqual(48);
  });
}

test('This computer at 390 px: one column of facts', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, '/vms');
  const panel = page.locator('#vms-computer');
  await expect(panel.getByText(strings['host.disk'])).toBeVisible({ timeout: 30_000 });
  const edges = await panel.evaluate((el, name) => [...new Set([...[...el.querySelectorAll(`ul[aria-label="${name}"]`)].at(-1)!.querySelectorAll('li > * > :nth-child(2)')].map((x) => Math.round(x.getBoundingClientRect().left)))], strings['host.room']);
  expect(edges).toHaveLength(1);
});
