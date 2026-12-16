// Playwright: a key whose change is not confirmed keeps a compact dot+word pill in its State cell (no mini buttons
// crammed in the cell). Check again and Stop tracking sit inside the inspector's ONE OutcomeBanner and the row's ⋯
// menu, and another page's held change shows its link inside the inspector.
import { type Locator, type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import kitStrings from '@kit/strings.en.json';
import strings from './strings.en.json';

async function deleteUnconfirmed(page: Page, width: number) {
  await page.goto('about:blank');
  await page.setViewportSize({ width, height: 900 });
  await gotoHub(page, '/keys', { state: 'deleteUnknown', theme: 'light', latency: 'instant' });
  const name = page.getByRole('row').filter({ hasText: 'ci-deploy' }).getByText('ci-deploy', { exact: true });
  await name.waitFor({ timeout: 30_000 });
  await name.click();
  // Delete key… is an item of the inspector header's ⋯ ("More for ci-deploy").
  await page.getByRole('button', { name: strings['insp.more'].replace('{{name}}', 'ci-deploy'), exact: true }).click();
  await page.getByRole('menuitem', { name: strings['act.deleteKey'], exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: strings['del.go'] }).click();
  // An answer that does not confirm may keep the Delete dialog up: close it (the outcome's own toast stays).
  const confirm = page.getByRole('alertdialog').filter({ has: page.getByRole('button', { name: strings['del.go'] }) });
  await page.waitForTimeout(1500); // reason: the pending answer lands within the fixture's instant latency
  if (await confirm.count()) await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  // On a phone the detail covers the list: back to it.
  if (width < 600) await page.goBack();
}

const rowOf = (page: Page, words: string) =>
  page.locator('tr, [role=row]').filter({ hasText: 'ci-deploy' }).filter({ hasText: words }).first();

/** Every part of the cell's state pill sits inside the cell and shows its words whole. */
async function partsFit(part: Locator, what: string) {
  await expect(part).toBeVisible();
  const fit = await part.evaluate((el) => {
    const cell = el.closest('td, [role=cell], [role=gridcell]') as HTMLElement | null;
    if (!cell) return { inside: true, whole: true };
    const c = cell.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const inside = r.width > 0 && r.left >= c.left - 0.5 && r.right <= c.right + 0.5 && r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5;
    const whole = [el, ...el.querySelectorAll('*')].every((n) => {
      const e = n as HTMLElement;
      return e.clientWidth === 0 || (e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 2);
    });
    return { inside, whole };
  });
  expect(fit, what).toEqual({ inside: true, whole: true });
}

for (const width of [1350, 390]) {
  test(`${width}: Not confirmed fits cleanly in the State cell and Check again / Stop tracking live in the row menu`, async ({ page }) => {
    await deleteUnconfirmed(page, width);
    const row = rowOf(page, strings['state.unknown']);
    await expect(row).toBeVisible({ timeout: 15_000 });
    await partsFit(row.getByText(strings['state.unknown'], { exact: true }), `Not confirmed at ${width}`);
    await expect(row.getByRole('button', { name: strings['state.checkAgain'] })).toHaveCount(0);
    await row.getByRole('button', { name: kitStrings['table.rowActions'] }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: strings['state.checkAgain'] })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: new RegExp(strings['dismiss.act']) })).toBeVisible();
  });

  test(`${width}: after a Check that proved nothing, its pill stays whole inside the State cell`, async ({ page }) => {
    await deleteUnconfirmed(page, width);
    const row = rowOf(page, strings['state.unknown']);
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.getByRole('button', { name: kitStrings['table.rowActions'] }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: strings['state.checkAgain'] }).click();
    const said = rowOf(page, strings['said.notYet']);
    await expect(said).toBeVisible({ timeout: 15_000 });
    await partsFit(said.getByText(strings['said.notYet'], { exact: true }), `the Check's pill at ${width}`);
  });

  test(`${width}: a change held by another page shows its compact status pill inside the State cell`, async ({ page }) => {
    await deleteUnconfirmed(page, width);
    await page.evaluate(() => {
      const k = 'hub.v3.changes';
      // eslint-disable-next-line no-restricted-globals -- the test marks core's stored change as another page's, in the browser
      const rows = JSON.parse(localStorage.getItem(k) ?? '[]') as { meta?: { page?: string; by?: string } }[];
      for (const r of rows)
        if (r.meta) {
          r.meta.page = 'account';
          if (r.meta.by) r.meta.by = r.meta.by.replace(/@\/keys$/, '@/account');
        }
      // eslint-disable-next-line no-restricted-globals -- the test marks core's stored change as another page's, in the browser
      localStorage.setItem(k, JSON.stringify(rows));
    });
    // reason: the same URL again is a same-document navigation; a reload reads the record afresh
    await page.reload();
    await page.locator('#hub-main').waitFor();
    const row = rowOf(page, strings['state.heldElsewhere']);
    await expect(row).toBeVisible({ timeout: 30_000 });
    await partsFit(row.getByText(strings['state.heldElsewhere'], { exact: true }), `the words at ${width}`);
  });
}
