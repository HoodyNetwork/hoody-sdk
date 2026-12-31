import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

test('app and script destinations fit below their computers at the height of disconnected rows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await gotoHub(page, '/domains');
  const rows = page.getByRole('table', { name: strings['adr.all'] }).locator('tr[data-row-id]');
  await expect(rows.filter({ hasText: strings['adr.nothing'] }).first()).toBeVisible();
  // The room of one column is not taken from another: who can open an address still has its own.
  await expect(page.getByRole('columnheader', { name: strings['adr.who'] })).toBeVisible();
  for (const [address, text] of [['release-notes.hoody.link', 'App on port 3000'], ['signup-form.hoody.link', 'Script /hooks/signup']] as const) {
    const cell = rows.filter({ hasText: address }).locator('td').nth(1);
    const note = cell.getByText(text, { exact: true });
    await expect(note).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await expect(note).toHaveCSS('white-space', 'nowrap');
    expect(await note.evaluate((el) => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await cell.evaluate((el) => el.querySelector('b')!.getBoundingClientRect().bottom <= el.querySelector('[data-row-note]')!.getBoundingClientRect().top + 1)).toBe(true);
  }
  await expect.poll(() => rows.evaluateAll((list) => new Set(list.map((r) => r.getBoundingClientRect().height)).size)).toBe(1);
});

test('a long destination is readable by pointer and keyboard in a narrow frame', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await gotoHub(page, '/domains', { theme: 'light' });
  const row = page.locator('tr[data-row-id]').filter({ hasText: 'signup-form.hoody.link' });
  const note = row.locator('[data-row-note]').filter({ hasText: '/hooks/signup' });
  await expect(note).toBeVisible();
  const path = await note.innerText();
  // Leave the actual destination and its tooltip intact while limiting the space for the text.
  await note.evaluate((el) => { el.style.maxInlineSize = '8ch'; });
  await expect(note).toHaveCSS('text-overflow', 'ellipsis');
  expect(await note.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await note.hover();
  await expect(page.locator('[data-title-tip]')).toContainText(path);
  await row.focus();
  await expect(note).toHaveCSS('white-space', 'normal');
  expect(await note.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

for (const width of [1024, 390]) {
  test(`who can open an address is in its menu where the list has no column for it (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/domains');
    const row = page.locator('tr[data-row-id]').filter({ hasText: 'release-notes.hoody.link' });
    await expect(row).toBeVisible();
    await expect(page.getByRole('columnheader', { name: strings['adr.who'] })).toHaveCount(0);
    await row.hover();
    await row.getByRole('button', { name: /^Row actions/ }).click();
    await page.getByRole('menuitem', { name: strings['adr.who'] }).click();
    await expect(page).toHaveURL(/computers/);
  });
}

test('a phone keeps the state and the full destination under the address', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, '/domains');
  const row = page.locator('tr[data-row-id]').filter({ hasText: 'release-notes.hoody.link' });
  await expect(row).toContainText(strings['adr.online']);
  await expect(row.getByText('atlas, App on port 3000')).toHaveCSS('white-space', 'normal');
});
