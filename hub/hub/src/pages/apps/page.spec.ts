// Playwright: the Apps page's opened apps in a real browser: one app and Back, the words, the state in the address, and
// what a reload keeps. What each state shows is shelf.page.test.tsx's.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';
import shelf from './shelf/strings.en.json';

const words = (page: Page) => page.getByRole('searchbox', { name: strings.search });
const app = (page: Page, name: string) => page.locator('#hub-main').getByRole('link', { name, exact: true }).first(); // reason: a row's own Show may carry the name too

test('one opened app, then Back leads to the list again', async ({ page }) => {
  await gotoHub(page, '/apps?app=opened', { state: 'many' });
  await app(page, 'JupyterLab').click();
  await expect(page).toHaveURL(/app=run(:|%3A)a1b2c3/);
  await expect(page.getByRole('heading', { level: 1, name: 'JupyterLab' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/app=opened/);
  await expect(words(page)).toBeVisible();
});

test('words narrow the opened apps and never stand in the address', async ({ page }) => {
  await gotoHub(page, '/apps?app=opened', { state: 'many' });
  await words(page).fill('jupy');
  await expect(app(page, 'JupyterLab')).toBeVisible();
  await expect(page.locator('#hub-main').getByText('btop', { exact: true })).toHaveCount(0);
  await expect(page).not.toHaveURL(/jupy/);
});

test('the state stands in the address and survives a reload, the words do not', async ({ page }) => {
  await gotoHub(page, '/apps?app=opened&appf=stopped', { state: 'many' });
  await expect(page.getByRole('heading', { name: strings['filter.stopped'] })).toBeVisible();
  await expect(app(page, 'Shared folder')).toBeVisible();
  await words(page).fill('shared');
  await page.reload();
  await page.locator('#hub-main').waitFor();
  await expect(words(page)).toHaveValue('');
  await expect(page).toHaveURL(/[?&]appf=stopped/);
  await expect(page.getByRole('heading', { name: strings['filter.stopped'] })).toBeVisible();
});

test('the shelf leads to every opened app', async ({ page }) => {
  await gotoHub(page, '/apps');
  await expect(page.getByRole('list', { name: shelf.shelf })).toBeVisible();
  await page.locator('#hub-main a[href*="app=opened"]').first().click(); // reason: the phone and the wide page may both offer it
  await expect(page).toHaveURL(/app=opened/);
});
