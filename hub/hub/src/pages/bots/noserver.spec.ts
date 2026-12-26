// Playwright: an account with no computer opens a Bot by an old link. The start page is the whole page, never a list's column
// beside a pane, and the two plan cards keep their price and their button whole at every width, also in a narrow place.
import { expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';

const OLD_LINK = `/bots?sel=${'d'.repeat(24)}~a1b2c3d4e5f60718293a4b5c~chief`;

for (const width of [1800, 1024, 390])
  test(`a Bot's old link with no computer at ${width}: one frame, prices and buttons whole`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(hubUrl(OLD_LINK, { state: 'buyer' }).replace('/?', '/?fxrealm=all&fxcomputer=none&'));
    const main = page.locator('#hub-main');
    const offers = main.locator('[data-offers]');
    await expect(offers.getByRole('link')).toHaveCount(2);
    await expect(offers).toContainText(/From \$\d/);
    await expect(main.getByText(/^This Bot's computer isn't here\./)).toBeVisible();
    await expect(main.getByRole('region', { name: 'Details' })).toHaveCount(0);
    const whole = () => offers.evaluate((el) => [...el.querySelectorAll('[data-kit="plan-card"]')].map((card) => {
      const edge = card.getBoundingClientRect();
      const button = card.querySelector('a')!;
      const at = button.getBoundingClientRect();
      const label = button.querySelector('[data-btn-label]') ?? button;
      // Every figure of the price ("$29.90") on one line of its own text.
      const texts = document.createTreeWalker(card.querySelector('[data-plan-part="price"]')!, NodeFilter.SHOW_TEXT);
      let split = 0;
      while (texts.nextNode()) {
        const node = texts.currentNode as Text;
        for (const m of node.data.matchAll(/\S*\d\S*/g)) {
          const range = document.createRange();
          range.setStart(node, m.index);
          range.setEnd(node, m.index + m[0].length);
          if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) split++;
        }
      }
      return { top: Math.round(edge.top), inside: at.left >= edge.left && at.right <= edge.right, words: label.scrollWidth <= label.clientWidth + 1, split };
    }));
    for (const card of await whole()) expect(card).toMatchObject({ inside: true, words: true, split: 0 });
    // The same cards in a list's column (298 px): one below the other, still whole.
    await offers.evaluate((el) => { el.parentElement!.style.inlineSize = '298px'; });
    const narrow = await whole();
    expect(narrow[1]!.top, 'one below the other').toBeGreaterThan(narrow[0]!.top);
    for (const card of narrow) expect(card).toMatchObject({ inside: true, words: true, split: 0 });
  });
