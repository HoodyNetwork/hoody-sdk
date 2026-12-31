// Playwright: a settings group decides by its width alone whether a value and a long button stand beside the name or under
// it. Reached from a wider or from a narrower window, the same width shows the same layout, and beside the value the
// button keeps its words on one line. Measured on the gallery's own group with a longer label: the group judges by what a
// real browser draws.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

// German breaks between its few long words, Japanese between almost any two letters: it gives way soonest.
const LONG = { German: 'Automatische Verlängerung deaktivieren', Japanese: '自動更新をオフにして期限で終了する設定に変更' };

/** The first group with a value and a button in one row, its button with these words, in a box this wide. */
async function setUp(page: Page, width: number, words: string) {
  await gotoHub(page, '/_kit?tab=groups');
  await page.locator('[data-sg-actions] > button[data-variant]').first().waitFor(); // reason: the group below is found by its parts
  await page.evaluate(
    ({ words, width }) => {
      const row = [...document.querySelectorAll('[data-sg-row]')].find((r) => {
        const classes = `${r.className} ${r.parentElement!.className}`;
        return !/__(noValue|switchRow|field|fact)/.test(classes) && r.querySelectorAll('[data-sg-actions] > *').length === 1 && r.querySelector('[data-sg-actions] > button[data-variant] [data-btn-label]');
      })!;
      row.setAttribute('data-test-row', '');
      row.querySelector('[data-sg-actions] [data-btn-label]')!.textContent = words;
      const wrap = row.parentElement!.parentElement!;
      wrap.setAttribute('data-test-wrap', '');
      wrap.style.cssText = `inline-size: ${width}px; max-inline-size: none`;
    },
    { words, width },
  );
  await settled(page);
}

/** Two frames after a change of width: the group has judged and drawn. */
const settled = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))));

async function at(page: Page, width: number) {
  await page.locator('[data-test-wrap]').evaluate((wrap, w) => { (wrap as HTMLElement).style.inlineSize = `${w}px`; }, width);
  await settled(page);
  return page.locator('[data-test-wrap]').evaluate((wrap) => {
    const row = wrap.querySelector('[data-test-row]')!;
    const button = row.querySelector('[data-sg-actions] > button')!.getBoundingClientRect();
    const label = document.createRange();
    label.selectNodeContents(row.querySelector('[data-sg-actions] [data-btn-label]')!);
    const box = wrap.getBoundingClientRect();
    return {
      stacked: wrap.hasAttribute('data-stack'),
      button: [Math.round(button.width), Math.round(button.height)],
      lines: new Set([...label.getClientRects()].map((r) => Math.round(r.top))).size,
      inside: button.left >= box.left - 0.5 && button.right <= box.right + 0.5,
    };
  });
}

test.use({ viewport: { width: 1350, height: 900 } });

for (const [language, words] of Object.entries(LONG)) {
  test(`a value row with a long button looks the same from a wider and from a narrower window (${language})`, async ({ page }) => {
    await setUp(page, 1000, words);
    const wide = await at(page, 1000);
    expect(wide, 'with room: beside the value, on one line').toMatchObject({ stacked: false, lines: 1, inside: true });
    for (const width of [640, 660, 680, 700, 720, 760]) {
      await at(page, 1000);
      const fromWide = await at(page, width);
      await at(page, 420);
      const fromNarrow = await at(page, width);
      expect.soft(fromNarrow, `${width}: from narrow and from wide`).toEqual(fromWide);
      expect.soft(fromWide, `${width}: whole words on one line`).toMatchObject({ lines: 1, inside: true });
    }
  });

  test(`in a narrow group the long button wraps inside it (${language})`, async ({ page }) => {
    await setUp(page, 1000, words);
    const narrow = await at(page, 260);
    expect(narrow).toMatchObject({ stacked: true, inside: true });
    expect(narrow.lines).toBeGreaterThan(1);
  });
}
