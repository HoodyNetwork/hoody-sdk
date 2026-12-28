// Playwright: the row another page puts on Home (the Feed's). The owner saw it as a loose line at the top of the page, with its
// action at the far edge: it stands under "Ask your agent", as wide as that, and what the press opens stands beside the words.
import { expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';

const HOME_ONLY = process.env.HUB_PAGE === 'home';

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`${width}: the Feed's row stands right under the Ask box, as wide as it, its action beside the words`, async ({ page }) => {
    test.skip(HOME_ONLY, 'a home-only server has no Feed');
    await page.setViewportSize({ width, height });
    await page.goto(hubUrl('/home', { state: 'running' }));
    const row = page.locator('[data-feed-rows]');
    await expect(row).toBeVisible({ timeout: 20_000 });
    const ask = page.locator('main form').first().locator('xpath=ancestor::*[parent::*[*[@data-feed-rows]]]');
    // The box and the row, once both have stopped moving.
    await expect.poll(async () => {
      const [a, r] = [await ask.boundingBox(), await row.boundingBox()];
      return a && r ? { wide: Math.abs(a.width - r.width) <= 1, gap: r.y - (a.y + a.height) >= 0 && r.y - (a.y + a.height) <= 32 } : null;
    }, { timeout: 10_000 }).toEqual({ wide: true, gap: true });
    const link = row.getByRole('link');
    await expect(link).toHaveCount(1);
    const words = await link.evaluate((a) => {
      const spans = [...a.querySelectorAll('span')].filter((x) => x.childElementCount === 0 && x.textContent);
      const at = (x: Element) => x.getBoundingClientRect();
      const [last, before] = [at(spans.at(-1)!), at(a.querySelector('span')!)];
      return { left: last.left - before.left, room: at(a).width };
    });
    // Beside the words, not at the other edge of a wide page.
    expect(words.left).toBeLessThan(700);
    await link.click();
    await expect(page).toHaveURL(/#\/feed\?feed=/);
  });
}
