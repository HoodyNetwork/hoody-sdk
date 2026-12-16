// Playwright: a conversation's sender line is its first participant then +N; the +N sits outside the part an ellipsis
// cuts, so it shows at every width, and at wide table widths the column leaves room for the whole semibold unread sender;
// the subject keeps its room before the email count does.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

test('the sender +N always shows, and a table sender is never cut', async ({ page }) => {
  for (const width of [390, 768, 1100, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/mail');
    const senders = page.locator('[data-weight]').filter({ hasText: '@' });
    await expect(senders).not.toHaveCount(0);
    const seen = await senders.evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0).map((e) => {
      const after = e.nextElementSibling as HTMLElement | null;
      return { text: e.textContent ?? '', cut: e.scrollWidth > e.clientWidth, more: /\+\d+/.test(after?.textContent ?? ''), moreShown: (after?.getBoundingClientRect().width ?? 0) > 0 };
    }));
    const withMore = seen.filter((s) => s.more);
    expect(withMore.length, `${width}: rows with +N`).toBeGreaterThan(0);
    expect(withMore.filter((s) => !s.moreShown).map((s) => s.text), `${width}: +N hidden`).toEqual([]);
    if (width >= 1100) expect(seen.filter((s) => s.cut).map((s) => s.text), `${width}: senders cut`).toEqual([]);
    // A table row's subject is never cut while a lower column (the email count) still holds room: from 768 px up the
    // fixture subjects all show whole.
    if (width >= 768) {
      const subjects = page.locator('[data-weight]').filter({ hasNotText: '@' }).filter({ hasNotText: /\d{4}/ });
      const cut = await subjects.evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.scrollWidth > e.clientWidth).map((e) => e.textContent ?? ''));
      expect(cut, `${width}: subjects cut`).toEqual([]);
    }
  }
});
