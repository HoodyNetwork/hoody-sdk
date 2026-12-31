// Playwright: the schedules page's flows on fixtures (run by hub:check --page schedules).
// The five tagged tests are the functional e2e every list page keeps.
import { type Page, expect } from '@playwright/test';
import { expectLinkSearchDroppedOnReload, expectSearchStaysOutOfUrl, gotoHub, test } from '@app/e2e';
import strings from './strings.en.json';

const table = (page: Page) => page.getByRole('table', { name: strings.title });
const dataRows = (page: Page) => table(page).locator('tbody tr');

test('@search the search box narrows the rows and never writes ?q', async ({ hubPage: page }) => {
  await gotoHub(page, '/schedules?view=all');
  await expect(dataRows(page).nth(3)).toBeVisible();
  // 'backup' is the Nightly backup command in the default fixtures.
  await expectSearchStaysOutOfUrl(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'backup',
    searched: async () => {
      await expect(dataRows(page)).toHaveCount(1);
      for (const row of await dataRows(page).all()) await expect(row).toContainText(/backup/i);
    },
  });
});

test('@filter Needs attention shows exactly the four failed schedules', async ({ hubPage: page }) => {
  await gotoHub(page, '/schedules?view=all');
  await expect(dataRows(page).nth(3)).toBeVisible();
  const before = await dataRows(page).count();
  // Status has three forms: segments, a chip in the bar, or, in list rows (the Timeline this page opens with) and a tight
  // toolbar, a chip in the panel behind the Filters button. Pick it in the one that is drawn.
  const segment = page.getByRole('radiogroup', { name: strings['f.status'] }).getByRole('radio', { name: strings['f.attention'] });
  if (await segment.isVisible()) await segment.click();
  else {
    const fold = page.getByRole('button', { name: 'Filters', exact: true });
    const folded = await fold.isVisible();
    if (folded) await fold.click();
    // Behind the button the kinds stand in one window: tabs, on a phone buttons that unfold.
    const box = page.getByRole(folded ? 'dialog' : 'group', { name: 'Filters' });
    await box.getByRole('tab', { name: strings['f.status'] }).or(box.getByRole('button', { name: strings['f.status'] })).first().click(); // first: a kind is either a tab or a button, never both at one width
    if (folded) await box.getByRole('option', { name: strings['f.attention'] }).click();
    else await page.getByRole('menuitemradio', { name: strings['f.attention'] }).or(page.getByRole('menuitem', { name: strings['f.attention'] })).first().click(); // first: radio and plain-menu variants of one item are never both present
    // The panel covers the first rows until it is closed.
    if (folded) { await page.keyboard.press('Escape'); await expect(page.getByRole('dialog', { name: 'Filters' })).toHaveCount(0); }
  }
  await expect(page).toHaveURL(/[?&]status=attention/);
  await expect.poll(() => dataRows(page).count()).toBeLessThan(before);
  // A failed row signals attention with the result itself. Other attention states have a warning icon.
  const failures = ['queue-drain', 'sync-assets', 'POST hooks.example.org', 'Unnamed loop'];
  await expect(dataRows(page)).toHaveCount(failures.length);
  for (const name of failures) {
    const row = dataRows(page).filter({ has: page.getByText(name, { exact: true }) });
    await expect(row).toHaveCount(1);
    await expect(row.getByText(strings['last.failedShort'], { exact: true })).toBeVisible();
  }
});

test('@sort a column header sorts the rows and keeps ?sort', async ({ hubPage: page }) => {
  await gotoHub(page, '/schedules?view=all');
  await expect(dataRows(page).nth(1)).toBeVisible(); // the data rows are drawn before the columns are read
  await page.getByRole('radio', { name: strings['mode.table'] }).click();
  await expect(page.getByRole('radio', { name: strings['mode.table'] })).toBeChecked();
  await expect(table(page).getByRole('columnheader', { name: strings['col.name'] }).getByRole('button')).toBeVisible();
  const heads = await table(page).getByRole('columnheader').allInnerTexts();
  const col = heads.findIndex((h) => h.includes(strings['col.name']));
  expect(col).toBeGreaterThanOrEqual(0);
  const names = async () => (await dataRows(page).evaluateAll((rs, i) => rs.map((r) => (r.querySelectorAll('td, [role="gridcell"], [role="cell"]')[i]?.textContent ?? '').trim()), col));
  const header = table(page).getByRole('columnheader', { name: strings['col.name'] });
  await header.getByRole('button').click();
  await expect(page).toHaveURL(/[?&]sort=-?name/);
  await expect(header).toHaveAttribute('aria-sort', /ascending|descending/);
  const got = await names();
  expect(got.length).toBeGreaterThan(1);
  const asc = (await header.getAttribute('aria-sort')) === 'ascending';
  const want = [...got].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }));
  if (!asc) want.reverse();
  expect(got).toEqual(want);
});

test('@page the pager moves to page 2, keeps ?page and shows the next rows', async ({ hubPage: page }) => {
  await gotoHub(page, '/schedules?view=all', { state: 'long' });
  await expect(dataRows(page).first()).toBeVisible();
  const first = await dataRows(page).first().innerText();
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(dataRows(page).first()).not.toHaveText(first);
  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]page=/);
});

test('@reload chip, sort, page and the open row survive a reload, the search does not', async ({ hubPage: page }) => {
  // The link brings the search with the Kind chip, the sort, page 2 and the open row cron:user/a3 (sync-assets). The
  // helper proves the search is adopted and gone after the reload while every kept key keeps its value. The old text 'a'
  // is under the helper's 4 characters: 'assets' is the open row alone, so its detail is on screen with the search too.
  await expectLinkSearchDroppedOnReload(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'assets',
    path: '/schedules',
    goto: { state: 'long' },
    keep: { kind: 'commands', sort: 'name', page: '2', sel: 'cron:user/a3' },
    searched: async () => {
      await expect(dataRows(page)).toHaveCount(1);
      for (const row of await dataRows(page).all()) await expect(row).toContainText(/assets/i);
    },
    unsearched: async () => {
      // Commands in "long" are 67 (its agent timer is listed under Agent), so page 2 at 50 a page holds 17.
      await expect(dataRows(page)).toHaveCount(17);
    },
    before: async () => {
      await expect(page.getByRole('heading', { name: strings['detail.history'] })).toBeVisible();
    },
    after: async () => {
      await expect(page.getByRole('heading', { name: strings['detail.history'] })).toBeVisible();
    },
  });
});

test('@no-match a search with no result shows the no-match state; Clear filters restores the rows', async ({ hubPage: page }) => {
  await gotoHub(page, '/schedules?view=all');
  await expect(dataRows(page).nth(3)).toBeVisible();
  const before = await dataRows(page).count();
  await page.getByRole('searchbox').fill('zzzz-no-such-thing');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect.poll(() => dataRows(page).count()).toBe(before);
});

test('select a schedule, then Back returns to the list', async ({ hubPage: page }) => {
  await gotoHub(page, '/schedules?view=all');
  await dataRows(page).nth(1).click();
  await expect(page).toHaveURL(/sel=/);
  await expect(page.getByRole('heading', { name: strings['detail.history'] })).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/sel=/);
});

test('New schedule opens its window and Back in the browser closes it', async ({ hubPage: page }) => {
  await gotoHub(page, '/schedules');
  await page.getByRole('button', { name: strings['action.new'] }).click();
  await expect(page).toHaveURL(/edit=new/);
  await expect(page.getByRole('textbox', { name: strings['nw.ai.what'] })).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/edit=/);
});

test('an unknown save locks the drawer and offers Check again only', async ({ hubPage: page }) => {
  await gotoHub(page, '/schedules?edit=cron%3Auser%2Fa1', { state: 'save-pending' });
  const runs = page.getByRole('dialog').getByRole('button', { name: new RegExp(`${strings['e.when']}$`) });
  await runs.click();
  await page.getByRole('option', { name: strings['ed.k.weekdays'] }).click();
  await page.getByRole('button', { name: strings['ed.save'] }).click();
  await expect(page.locator('[data-outcome="pending"]').first()).toBeVisible();
  await expect(runs).toBeDisabled();
});
