import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

test('the idea badge shares the name line and descriptions keep script rows even', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await gotoHub(page, '/scripts');
  const rows = page.getByRole('table', { name: strings.title }).locator('tr[data-row-id]');
  const digest = rows.filter({ hasText: strings['tag.idea'] }).filter({ hasText: 'Daily digest' });
  const tag = digest.locator('[data-hx-tag]');
  await expect(tag).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const name = digest.locator('bdi').filter({ hasText: 'Daily digest' });
  const badge = await tag.boundingBox();
  const label = await name.boundingBox();
  expect(Math.abs(badge!.y + badge!.height / 2 - label!.y - label!.height / 2)).toBeLessThan(2);
  expect(await name.evaluate((el) => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(rows.filter({ hasText: 'Health check' })).toBeVisible();
  await expect.poll(() => rows.evaluateAll((list) => new Set(list.map((r) => r.getBoundingClientRect().height)).size)).toBe(1);
  await name.locator('strong').evaluate((el) => { el.textContent = el.textContent!.repeat(12); });
  expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect((await tag.boundingBox())!.width).toBe(badge!.width);
  expect((await tag.boundingBox())!.y).toBe(badge!.y);
});

test('a cut description is revealed on hover and row focus', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await gotoHub(page, '/scripts', { theme: 'light' });
  const row = page.locator('tr[data-row-id]').filter({ hasText: 'Old report' });
  const note = row.locator('td').first().locator('[data-row-note]');
  await expect(note).toHaveCSS('text-overflow', 'ellipsis');
  await note.evaluate((el) => { el.textContent = el.textContent!.repeat(3); });
  const text = await note.innerText();
  expect(await note.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await note.hover();
  await expect(page.locator('[data-title-tip]')).toContainText(text);
  await row.focus();
  await expect(note).toHaveCSS('white-space', 'normal');
  expect(await note.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('phone rows and cards keep the description and badge with the script', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, '/scripts');
  const row = page.locator('tr[data-row-id]').filter({ hasText: strings['tag.idea'] }).filter({ hasText: 'Daily digest' });
  const note = row.getByText('Writes a summary of the day.', { exact: true });
  await expect(note).toBeVisible();
  await expect(row.locator('[data-list-name]')).toContainText(strings['status.working']);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('radio', { name: 'Cards' }).click();
  await expect(note).toBeVisible();
  await expect(note).toHaveCSS('white-space', 'normal');
});
