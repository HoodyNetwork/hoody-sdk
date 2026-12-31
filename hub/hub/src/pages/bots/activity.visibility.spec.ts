import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

test('only older offscreen messages can skip layout after their first frame', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const selector = '#hub-main [data-activity] ol > li[data-seq="100"]';
  await page.addInitScript((sel) => {
    const watch = new MutationObserver(() => {
      const first = document.querySelector<HTMLElement>(sel);
      if (!first) return;
      watch.disconnect();
      first.dataset.initialVisibility = getComputedStyle(first).contentVisibility;
    });
    watch.observe(document, { childList: true, subtree: true });
  }, selector);
  await gotoHub(page, '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief', { state: 'waitingApprove' });
  const first = page.locator(selector);
  await expect(first).toHaveAttribute('data-initial-visibility', 'visible');
  await expect(first).toHaveCSS('content-visibility', 'auto');
  const tail = page.locator('#hub-main [data-activity] ol > li[data-seq]:nth-last-child(-n+10)');
  await expect(tail).toHaveCount(10);
  expect(await tail.evaluateAll((rows) => rows.every((row) => getComputedStyle(row).contentVisibility === 'visible'))).toBe(true);
  const question = page.locator('#hub-main [data-card-end] [data-ask-gate]');
  await expect(question).toBeAttached();
  expect(await question.evaluate((card) => card.closest('[data-chat-row]'))).toBeNull();
  // Read synchronously, before the log scrolls its focused control into view on the next frame.
  expect(await first.evaluate((row) => {
    const button = row.querySelector<HTMLElement>('[data-message-copy] button')!;
    button.focus({ preventScroll: true });
    const state = { focused: document.activeElement === button, visibility: getComputedStyle(row).contentVisibility };
    button.blur();
    return state;
  })).toEqual({ focused: true, visibility: 'visible' });
  await expect(first).toHaveCSS('content-visibility', 'auto');
  await page.emulateMedia({ media: 'print' });
  await expect(first).toHaveCSS('content-visibility', 'visible');
});
