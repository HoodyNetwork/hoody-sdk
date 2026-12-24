// Playwright: a conversation's sender is its first participant then +N. The list says both in a row's second line, at
// every width. In the table view the +N sits outside the part an ellipsis cuts, so it always shows, and at wide widths the
// column leaves room for the whole semibold unread sender; the subject keeps its room before the email count does.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import kit from '@kit/strings.en.json';
import strings from './strings.en.json';

for (const width of [390, 768, 1100, 1440, 1920]) test(`the sender +N always shows, and a table sender is never cut, at ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await gotoHub(page, '/mail');
  await expect(page.locator('tr[data-row-id]').filter({ hasText: /\+\d+:/ }), 'list rows with +N').not.toHaveCount(0);
  if (width < 768) return; // a phone has the list only
  if (width < 1100) {
    // A toolbar with no room for the switch keeps it in its View options menu.
    await page.getByRole('button', { name: kit['table.view'], exact: true }).click();
    await page.getByRole('menuitemcheckbox', { name: strings['list.table'], exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
  } else {
    // The table view: a switch in the list's toolbar. Its drawn track covers the input, so its label is pressed, as a person does.
    const table = page.getByRole('switch', { name: strings['list.table'], exact: true });
    await page.locator('label').filter({ has: table }).click();
    await expect(table).toBeChecked();
  }
  const senders = page.locator('[data-weight]').filter({ hasText: '@' });
  await expect(senders).not.toHaveCount(0);
  const seen = await senders.evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0).map((e) => {
    const after = e.nextElementSibling as HTMLElement | null;
    return { text: e.textContent ?? '', cut: e.scrollWidth > e.clientWidth, more: /\+\d+/.test(after?.textContent ?? ''), moreShown: (after?.getBoundingClientRect().width ?? 0) > 0 };
  }));
  const withMore = seen.filter((s) => s.more);
  expect(withMore.length, 'rows with +N').toBeGreaterThan(0);
  expect(withMore.filter((s) => !s.moreShown).map((s) => s.text), '+N hidden').toEqual([]);
  if (width >= 1100) expect(seen.filter((s) => s.cut).map((s) => s.text), 'senders cut').toEqual([]);
  // A table row's subject is never cut while a lower column (the email count) still holds room.
  const subjects = page.locator('[data-weight]').filter({ hasNotText: '@' }).filter({ hasNotText: /\d{4}/ });
  const cut = await subjects.evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.scrollWidth > e.clientWidth).map((e) => e.textContent ?? ''));
  expect(cut, 'subjects cut').toEqual([]);
});
