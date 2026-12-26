// Playwright, wide and at 390 px: the top bar's computer was stopped from somewhere else. The chat list's place says so in one
// notice at its top, inside the list's own column, with the sentence, Start and Open computer, and the way to all computers
// under one another on one edge. The top bar says "Stopped" too: its older "Running" is read again.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`a stopped computer's notice stands at the top of the chat list, on one edge, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, '/ai', { state: 'chatsStopped' });
    const words = page.locator('#hub-main [data-computer-band="stopped"]');
    await expect(words).toHaveText('atlas is stopped.');
    const at = await words.evaluate((el) => {
      const place = el.closest('[data-dataview-empty]')!;
      const box = (e: Element) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
      return { place: box(place), notice: box(el.closest('[data-notice]')!), words: box(el), buttons: [...place.querySelectorAll('button')].map((b) => ({ name: b.textContent, ...box(b) })) };
    });
    expect(at.buttons.map((b) => b.name)).toHaveLength(3);
    for (const b of [at.words, ...at.buttons]) {
      expect(b.left).toBeGreaterThanOrEqual(at.place.left);
      expect(b.right).toBeLessThanOrEqual(at.place.right);
    }
    const [start, open, all] = at.buttons as [typeof at.buttons[0], typeof at.buttons[0], typeof at.buttons[0]];
    expect(at.notice.top - at.place.top, 'at the top of the place, not in its middle').toBeLessThanOrEqual(16);
    expect(start.top, 'the ways stand under the sentence').toBeGreaterThanOrEqual(at.words.bottom);
    expect(all.top, 'the way to all computers stands under them').toBeGreaterThanOrEqual(Math.max(start.bottom, open.bottom));
    for (const b of [start, all]) expect(Math.abs(b.left - at.words.left), `${b.name}: on the sentence's edge`).toBeLessThanOrEqual(1);
    // The phone's top bar shows the state as a dot only.
    if (width === 1440) await expect(page.getByRole('banner')).toContainText('Stopped');
  });
}
