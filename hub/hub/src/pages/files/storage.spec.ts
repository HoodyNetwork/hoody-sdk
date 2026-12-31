// Playwright: Files' Storage tab in a real browser. The storage lists of the computer on the From side, the add
// action, the computer's own disk and the storage kinds an empty list names, axe finds nothing; at phone width nothing
// scrolls sideways, the kinds wrap inside the viewport and Add storage stays reachable.
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import ss from './storage/strings.en.json';
import ts from './transfers/transfers.strings.en.json';

const STORAGE = '/files?files=old&a=atlas.00a1&tab=storage';
async function axeClean(page: Page) {
  const r = await new AxeBuilder({ page }).include('#hub-main').analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)}`).join(' | ')}`)).toEqual([]);
}

test('files storage tab: the lists of atlas and Add storage; axe finds nothing', async ({ page }) => {
  test.setTimeout(120_000);
  await gotoHub(page, STORAGE);
  await expect(page.getByRole('tab', { name: ts['tab.storage'] })).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
  await expect(page.getByText(ss['backends.empty'])).toBeVisible({ timeout: 30_000 });
  // Under the title: the best-known storage kinds as one plain sentence.
  const kinds = page.locator('p', { hasText: /^Works with/ });
  await expect(kinds).toBeVisible();
  expect((await kinds.textContent() ?? '').replace(/\s+/g, ' ').trim())
    .toMatch(/^Works with Amazon S3, Google Drive, Dropbox, Microsoft OneDrive, Box, MEGA and \d+ more$/);
  await expect(page.getByText(ts['storage.for'].replace('{{name}}', 'atlas'))).toBeVisible();
  // The computer's own disk (the fixture's 12.4 GiB of 200, worded 12 GB of 200 GB), with its meter.
  await expect(page.getByRole('meter', { name: ss['glance.disk.n'].replace('{{used}}', '12 GB').replace('{{total}}', '200 GB') })).toBeVisible();
  await axeClean(page);
});

test('files storage tab at phone width: no sideways scroll, Add storage reachable', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, STORAGE);
  const add = page.getByRole('button', { name: ss.add });
  await expect(add).toBeVisible({ timeout: 30_000 });
  // The button is drawn anew once the lists have answered.
  await expect(page.getByText(ss['backends.empty'])).toBeVisible({ timeout: 30_000 });
  await add.scrollIntoViewIfNeeded();
  await expect(add).toBeInViewport();
  await noSideScroll(page);
  // The storage kinds fit inside the viewport with no sideways scroll.
  const kinds = page.locator('p', { hasText: /^Works with/ });
  await kinds.scrollIntoViewIfNeeded();
  await expect(kinds).toBeInViewport();
});
