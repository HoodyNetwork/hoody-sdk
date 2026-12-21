// Playwright: Billing > Documents on fixtures (run by hub:check --page billing). The $34.90 flow end to end (an invoice
// created for a past purchase, opened and saved as a PDF), and the documents table's six URL-state tags: its keys carry
// the `doc` prefix (docsort, docpage, dockind), and the number search never enters the URL.
import { type Page, expect, test } from '@playwright/test';
import { expectLinkSearchDroppedOnReload, expectSearchStaysOutOfUrl, gotoHub, noSideScroll } from '@app/e2e';
import { pickFilter } from '@app/e2e-toolbar';
import strings from './strings.en.json';

const PATH = '/billing?view=documents';
const docs = (page: Page) => page.getByRole('table', { name: strings['doc.list.title'] });
const rows = (page: Page) => docs(page).locator('tbody').getByRole('row');
const box = (page: Page) => docs(page).locator('xpath=ancestor::section[1]').getByPlaceholder(strings['doc.search']);
const cents = (s: string) => Math.round(Number(s.replace(/[^\d.−-]/g, '').replace('−', '-')) * 100);

test('the $34.90 rental: Create invoice from Past purchases, the invoice opens, its PDF is saved', async ({ page }) => {
  await gotoHub(page, PATH);
  const bought = page.getByRole('table', { name: strings['doc.buy.title'] }).getByRole('row').filter({ hasText: 'Dedicated server rental' });
  await expect(bought).toContainText('$34.90');
  await bought.getByRole('button', { name: strings['doc.gen.action'] }).click();
  const ask = page.getByRole('alertdialog', { name: strings['doc.gen.title'] }).or(page.getByRole('dialog', { name: strings['doc.gen.title'] }));
  await expect(ask).toContainText('Acme Client Ltd');
  await ask.getByRole('button', { name: strings['doc.gen.confirm'] }).click();
  const doc = page.getByRole('dialog', { name: /^Invoice INV-20261217-0001\d\d$/ });
  await expect(doc).toBeVisible();
  await expect(doc).toContainText('$34.90');
  await expect(page).toHaveURL(/[?&]docsel=[0-9a-f]{24}/);
  await noSideScroll(page);
  const saved = page.waitForEvent('download');
  await doc.getByRole('button', { name: strings['doc.download'] }).click();
  expect((await saved).suggestedFilename()).toMatch(/^Hoody-invoice-INV-20261217-0001\d\d\.pdf$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('table', { name: strings['doc.buy.title'] }).getByRole('row').filter({ hasText: 'Dedicated server rental' })).toHaveCount(0);
});

test('@search documents: the number search narrows the list and never writes ?q',async ({ page }) => {
  await gotoHub(page, PATH);
  await expect(rows(page).first()).toBeVisible();
  await expectSearchStaysOutOfUrl(page, { param: 'doc', box: box(page) }, {
    text: 'CN-2026',
    searched: async () => {
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toContainText('CN-20261215-000001');
    },
  });
});

test('@filter the Type filter asks the server for one kind and keeps ?dockind', async ({ page }) => {
  await gotoHub(page, PATH);
  await expect(rows(page).first()).toBeVisible();
  await pickFilter(docs(page).locator('xpath=ancestor::section[1]'), strings['doc.filter.kind'], strings['doc.kind.credit_note']);
  await expect(page).toHaveURL(/[?&]dockind=credit_note/);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText(strings['doc.kind.credit_note']);
});

test('@sort the Amount header sorts on the server and keeps ?docsort', async ({ page }) => {
  await gotoHub(page, PATH);
  const header = docs(page).getByRole('columnheader', { name: strings['doc.col.amount'] });
  await header.getByRole('button').click();
  await expect(page).toHaveURL(/[?&]docsort=-?amount/);
  await expect(header).toHaveAttribute('aria-sort', /ascending|descending/);
  const dir = (await header.getAttribute('aria-sort')) === 'descending' ? -1 : 1;
  // The Amount cells found by the header's own index (not the last cell, which may be the row actions).
  const heads = (await docs(page).getByRole('columnheader').allInnerTexts()).map((x) => x.trim());
  const at = heads.findIndex((x) => x.startsWith(strings['doc.col.amount']));
  expect(at).toBeGreaterThanOrEqual(0);
  const got: number[] = [];
  for (const r of await rows(page).all()) got.push(cents(await r.locator('th, td').nth(at).innerText()));
  // A sorted list of one value proves nothing: the page must hold different amounts.
  expect(new Set(got).size).toBeGreaterThan(1);
  expect(got.every(Number.isFinite)).toBe(true);
  expect(got).toEqual([...got].sort((a, b) => dir * (a - b)));
});

test('@page the pager reads page 2 from the server and keeps ?docpage', async ({ page }) => {
  await gotoHub(page, PATH);
  await expect(rows(page)).toHaveCount(20);
  const first = await rows(page).first().innerText();
  await docs(page).locator('xpath=ancestor::section[1]').getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/[?&]docpage=2/);
  await expect(rows(page)).toHaveCount(9);
  await expect(rows(page).first()).not.toHaveText(first);
});

test('@reload documents: filters, sort and page survive; the search is dropped',async ({ page }) => {
  test.slow(); // the proof opens the page three times and waits out a settle window after each
  await expectLinkSearchDroppedOnReload(page, { param: 'doc', box: box(page) }, {
    text: 'RCPT-20261216-000001',
    path: PATH,
    keep: { dockind: 'wallet_receipt', docsort: '-amount', docpage: '1' },
    searched: async () => {
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toContainText('RCPT-20261216-000001');
    },
    unsearched: async () => {
      await expect.poll(() => rows(page).count()).toBeGreaterThan(1);
      for (const r of await rows(page).all()) await expect(r).toContainText(strings['doc.kind.wallet_receipt']);
    },
  });
});

test('@no-match a number nothing has says so; Clear filters brings the documents back', async ({ page }) => {
  await gotoHub(page, PATH);
  await expect(rows(page).first()).toBeVisible();
  await box(page).fill('ZZZ-NONE');
  await expect(page.getByText(strings['doc.noMatch'])).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(rows(page)).toHaveCount(20);
});
