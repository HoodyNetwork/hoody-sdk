// Playwright: on a phone the names in Home's rows are never cut, and the four counts above the list of Bots never break a word in the
// middle, in every language of the Hub.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';

const languages = ['ar', 'de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'];

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

async function open(page: Page, path: string, lang: string, ready: string) {
  const url = new URL(hubUrl(path));
  url.searchParams.set('lang', lang);
  await page.goto('about:blank');
  await page.goto(url.href);
  await page.locator(ready).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

test('Home at 360: every row of a card shows its whole name, and what stands beside it stays in the card', async ({ page }) => {
  test.setTimeout(180_000);
  for (const lang of languages) await test.step(lang, async () => {
    // The realms card has rows of its own (pages/home/parts/home.module.css), not the kit's: there a realm's name gives way to its count.
    const rows = '#hub-main section[data-acts] li:not(:has(> [data-realm]))';
    await open(page, '/home', lang, rows);
    const wrong = await page.locator(rows).evaluateAll((els) => els.flatMap((row) => {
      const edge = row.closest('section')!.getBoundingClientRect(), found: string[] = [];
      for (const el of row.querySelectorAll<HTMLElement>('*')) {
        if (!el.textContent?.trim() || el.getClientRects().length === 0) continue;
        if (getComputedStyle(el).overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1) found.push(`cut: ${el.textContent.trim()}`);
        const box = el.getBoundingClientRect();
        if (box.width > 1 && (box.left < edge.left - 0.5 || box.right > edge.right + 0.5)) found.push(`outside: ${el.textContent.trim()}`);
      }
      return found;
    }));
    expect.soft(wrong).toEqual([]);
  });
});

test('Bots at 360: no word of the four counts above the list is broken', async ({ page }) => {
  test.setTimeout(180_000);
  for (const lang of languages) await test.step(lang, async () => {
    const counts = '#hub-main dl dd button[aria-pressed]';
    await open(page, '/bots', lang, counts);
    await expect(page.locator(counts)).toHaveCount(4);
    // Words as the language itself has them: Japanese and Chinese write them without spaces and may break between any two.
    const broken = await page.locator(counts).evaluateAll((els, tag) => /^(ja|zh)/.test(tag) ? [] : els.flatMap((button) => {
      const texts = document.createTreeWalker(button, NodeFilter.SHOW_TEXT), found: string[] = [];
      for (let node = texts.nextNode(); node; node = texts.nextNode()) for (const word of (node as Text).data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
        if (lines.size > 1 && !word[0].includes('-')) found.push(word[0]);
      }
      return found;
    }), lang);
    expect.soft(broken).toEqual([]);
  });
});
