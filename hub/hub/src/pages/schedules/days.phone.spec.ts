// Playwright: on a phone the seven days of a weekly schedule stand in one line, each a full touch target with its whole
// name, in every language of the Hub.
import { expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';

const languages = ['ar', 'de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'];

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

// One test per language: each has the time of its own page load.
for (const lang of languages) {
  test(`the seven days of a weekly schedule stand in one line: ${lang}`, async ({ page }) => {
    test.setTimeout(90_000);
    const days = page.locator('fieldset button[aria-pressed]');
    const url = new URL(hubUrl('/schedules?edit=cron%3Auser%2Fa2'));
    url.searchParams.set('lang', lang);
    await page.goto(url.href);
    await days.first().waitFor();
    await expect(days).toHaveCount(7);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [360, 375, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const wrong = () => days.evaluateAll((els, width) => {
        const found: string[] = [];
        if (window.innerWidth !== width) found.push(`the window is ${window.innerWidth} wide`);
        const top = els[0]!.getBoundingClientRect().top;
        for (const el of els) {
          const box = el.getBoundingClientRect(), range = document.createRange();
          range.selectNodeContents(el.querySelector('[data-btn-label]')!);
          const name = range.getBoundingClientRect();
          if (Math.abs(box.top - top) > 1) found.push(`next line: ${el.textContent}`);
          if (box.width < 43.9 || box.height < 43.9) found.push(`small: ${el.textContent} ${box.width} x ${box.height}`);
          if (name.left < box.left || name.right > box.right || new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) found.push(`cut: ${el.textContent}`);
        }
        return found;
      }, width);
      await expect.poll(wrong, { message: `${lang} at ${width}` }).toEqual([]);
    }
  });
}
