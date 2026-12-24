// Playwright: on a phone the paper clip of an email with files stands on the same line as the last word of its subject,
// never alone on a line below it, at every width a phone has.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

test('the paper clip stays with the last word of the subject', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await gotoHub(page, '/mail');
  const clips = page.locator('tr[data-row-id]').getByRole('img', { name: strings['col.attMark'], exact: true });
  await expect(clips).not.toHaveCount(0);
  let wrapped = 0;
  for (let width = 320; width <= 460; width += 10) {
    await page.setViewportSize({ width, height: 900 });
    const seen = await clips.evaluateAll((els) => els.map((clip) => {
      const title = clip.closest('tr')!.querySelector('[data-message-title]')!;
      const words = document.createRange();
      words.selectNodeContents(title);
      const lines = Array.from(words.getClientRects()).filter((r) => r.width > 0);
      const last = lines.at(-1)!;
      const box = clip.getBoundingClientRect();
      const middle = (box.top + box.bottom) / 2;
      return { subject: title.textContent, apart: middle < last.top || middle > last.bottom, two: last.top > lines[0]!.bottom - 1 };
    }));
    expect(seen.filter((x) => x.apart).map((x) => x.subject), `${width}: the paper clip stands apart from its subject`).toEqual([]);
    wrapped += seen.filter((x) => x.two).length;
  }
  // Some subject took two lines on the way, so the clip did go to the next line with its last word.
  expect(wrapped).toBeGreaterThan(0);
});
