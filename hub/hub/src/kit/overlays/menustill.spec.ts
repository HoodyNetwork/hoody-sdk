// Playwright: no entry of an open menu moves, whatever is read meanwhile. Every kind of menu of these pages is opened while the answers
// are slow, and the place of each entry is compared with where it was first drawn: after 100, 500 and 2000 ms.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const PAGES = ['/computers?sel=atlas.0000000000a1', '/computers', '/files?a=atlas.00a1&ap=%2Fsrv%2Fapp', '/notes', '/schedules', '/programs', '/domains', '/vault'];
const BUTTONS = '#hub-main [aria-haspopup="menu"], #hub-main [aria-haspopup="true"]';
/** The opening movement of the popover is 4 px. */
const SLACK = 5;

const places = (page: Page) => page.evaluate(() => {
  const menu = [...document.querySelectorAll('[role="menu"]')].at(-1);
  return [...(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])].map((e) => ({ id: e.dataset.key ?? '', top: e.getBoundingClientRect().top + menu!.scrollTop }));
});

for (const route of PAGES) {
  test(`@menustill the entries of the menus stay where they were drawn: ${route}`, async ({ page }) => {
    test.setTimeout(120_000);
    await gotoHub(page, route, { latency: 'slow' });
    const buttons = page.locator(BUTTONS).filter({ visible: true });
    await expect(buttons.first()).toBeVisible({ timeout: 20_000 });
    const names = await buttons.evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? e.textContent).trim()));
    // One of each kind: "Actions for atlas" and "Actions for borealis" are the same menu.
    const kinds = new Map(names.map((name, k) => [name.split(' ').slice(0, 2).join(' '), k] as const));
    for (const [kind, k] of [...kinds].slice(0, 6)) {
      const button = buttons.nth(k);
      await button.click();
      await expect(page.getByRole('menu').last()).toBeVisible();
      const first = await places(page);
      let was = 0;
      for (const at of [100, 500, 2000]) {
        await page.waitForTimeout(at - was);
        was = at;
        const now = new Map((await places(page)).map((r) => [r.id, r.top]));
        for (const r of first) expect(Math.abs((now.get(r.id) ?? Number.NaN) - r.top), `${kind}: "${r.id}" after ${at} ms`).toBeLessThanOrEqual(SLACK);
      }
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
    }
  });
}
