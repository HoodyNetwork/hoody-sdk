// Playwright: the compose drawer's form scrolls above its docked summary and footer. Scrolled to the end, its last
// control (the unsubscribe switch) sits whole above the summary: what shows under the summary at the top is the form
// still to scroll to, never a control the summary covers for good.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

for (const [width, height] of [[1100, 800], [768, 1024], [1440, 900], [390, 844]] as const) {
  test(`compose ${width}x${height}: the last control scrolls whole into view above the docked summary`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, '/mail?new=1');
    const d = page.getByRole('dialog', { name: strings['compose.title'] });
    const last = d.getByText(strings['compose.unsub'], { exact: true });
    await last.scrollIntoViewIfNeeded();
    // To the end of the form's own scroll: the summary docks over the scroll area, so in view is not yet uncovered.
    await last.evaluate((el) => {
      for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) { p.scrollTop = p.scrollHeight; break; }
    });
    const sum = d.getByText(strings['compose.sumSends'], { exact: true });
    const lb = (await last.boundingBox())!;
    const sb = (await sum.boundingBox())!;
    expect(lb.y + lb.height, 'the last control ends above the summary').toBeLessThanOrEqual(sb.y);
    await expect(last).toBeInViewport({ ratio: 1 });
  });
}
