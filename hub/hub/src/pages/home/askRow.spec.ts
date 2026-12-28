// Playwright: Home's Ask row on small phones. The field and the whole Ask button stand inside their card, in languages with a
// short and with a long word on the button.
import { expect } from '@playwright/test';
import { hubUrl, noSideScroll, test } from '@app/e2e';

for (const width of [320, 360]) {
  for (const lang of ['en', 'de', 'fr', 'ko', 'ar']) {
    test(`${width} ${lang}: the field and the Ask button stand inside the card`, async ({ hubPage: page }) => {
      await page.setViewportSize({ width, height: 700 });
      const url = new URL(hubUrl('/home'));
      url.searchParams.set('ask', '1');
      url.searchParams.set('lang', lang);
      await page.goto(url.toString());
      const form = page.locator('form', { has: page.locator('ul button') }).first();
      await form.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const at = await form.evaluate((f) => {
        const box = (e: Element) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right }; };
        return { card: box(f), field: box(f.querySelector('input')!), button: box(f.querySelector('button[type=submit]')!) };
      });
      for (const part of [at.field, at.button]) {
        expect(part.left).toBeGreaterThanOrEqual(at.card.left);
        expect(part.right).toBeLessThanOrEqual(at.card.right);
      }
      await noSideScroll(page);
    });
  }
}
