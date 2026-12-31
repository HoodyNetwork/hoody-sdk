// Playwright: the first page's message box. On small phones the field and Send stand inside the box, in languages with a short and with a
// long word on a button. What is typed while the page still loads: askTyped.spec.ts.
import { expect } from '@playwright/test';
import { hubUrl, noSideScroll, test } from '@app/e2e';

for (const width of [320, 360]) {
  for (const lang of ['en', 'de', 'fr', 'ko', 'ar']) {
    test(`${width} ${lang}: the field and Send stand inside the box`, async ({ hubPage: page }) => {
      await page.setViewportSize({ width, height: 700 });
      const url = new URL(hubUrl('/overview'));
      url.searchParams.set('ask', '1');
      url.searchParams.set('lang', lang);
      await page.goto(url.toString());
      const form = page.locator('[data-message-box]').first();
      await form.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const at = await form.evaluate((f) => {
        const box = (e: Element) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right }; };
        return { card: box(f), field: box(f.querySelector('textarea')!), button: box(f.querySelector('[data-box-end] button:last-of-type')!) };
      });
      for (const part of [at.field, at.button]) {
        expect(part.left).toBeGreaterThanOrEqual(at.card.left);
        expect(part.right).toBeLessThanOrEqual(at.card.right);
      }
      await noSideScroll(page);
    });
  }
}
