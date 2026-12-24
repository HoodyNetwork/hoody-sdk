// Playwright: the Email page's flows on fixtures (run by hub:check --page mail).
// The six functional tags run on the Addresses table (search, chips, sort and paging in the URL). The mail list itself
// is a newest-first cursor stream with no sort and no page: its own tests prove the server filters, the search and
// Show more.
import { type Page, expect, test } from '@playwright/test';
import { expectLinkSearchDroppedOnReload, expectSearchStaysOutOfUrl, gotoHub } from '@app/e2e';
import kit from '@kit/strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import strings from './strings.en.json';
import domainStrings from './parts/domains/Domains.strings.en.json';

const table = (page: Page, name: string) => page.getByRole('table', { name });
const rows = (page: Page, name = strings['tab.addresses']) => table(page, name).locator('tbody tr');

test('@search the search box narrows the addresses and never writes ?q', async ({ page }) => {
  await gotoHub(page, '/mail/addresses');
  await expectSearchStaysOutOfUrl(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'invoices',
    searched: async () => {
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toContainText('invoices@');
    },
  });
});

test('@filter a chip filters the addresses and shows its value with ×', async ({ page }) => {
  await gotoHub(page, '/mail/addresses');
  await page.getByRole('group', { name: 'Filters' }).getByRole('button', { name: strings['filter.kind'] }).click();
  await page.getByRole('menuitemradio', { name: strings['addr.kind.alias'] }).or(page.getByRole('menuitem', { name: strings['addr.kind.alias'] })).click();
  await expect(page).toHaveURL(/[?&]kind=alias/);
  for (const row of await rows(page).all()) await expect(row).toContainText(strings['addr.kind.alias']);
});

test('@sort a column header sorts the addresses and keeps ?sort', async ({ page }) => {
  await gotoHub(page, '/mail/addresses');
  const header = table(page, strings['tab.addresses']).getByRole('columnheader', { name: strings['col.address'] });
  await header.getByRole('button').click();
  await expect(page).toHaveURL(/[?&]sort=-?address/);
  await expect(header).toHaveAttribute('aria-sort', /ascending|descending/);
});

// The addresses table grows (Show more, 8 rows at a time; parts/Addresses.tsx `more`): no numbered pager. Each Show
// more is one more page in the address (?page), so Back and a reload come back to the same length.
test('@page Show more adds the next addresses under the first, keeps ?page, and Back shows the first ones again', async ({ page }) => {
  await gotoHub(page, '/mail/addresses');
  await expect(rows(page).first()).toBeVisible();
  const before = await rows(page).count();
  // Rows by their id (the table's data-row-id), not their text: one value to compare, whatever the cells hold.
  const first = await rows(page).first().getAttribute('data-row-id');
  const last = await rows(page).last().getAttribute('data-row-id');
  expect(first && last).toBeTruthy();
  await expect(page.getByRole('navigation', { name: tableStrings['pager.label'] })).toHaveCount(0);
  await page.getByRole('button', { name: tableStrings.more }).click();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(before);
  await expect(rows(page).first()).toHaveAttribute('data-row-id', first!);
  await expect(rows(page).last()).not.toHaveAttribute('data-row-id', last!);
  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(rows(page)).toHaveCount(before);
});

test('@reload chip, sort and page survive a reload, the search does not', async ({ page }) => {
  await expectLinkSearchDroppedOnReload(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'newsletter',
    path: '/mail/addresses',
    keep: { kind: 'throwaway', sort: 'address', page: '2' },
    searched: async () => {
      for (const row of await rows(page).all()) await expect(row).toContainText(/newsletter/i);
    },
    unsearched: async () => {
      await expect(rows(page).first()).toBeVisible();
    },
    // ?page=2 of a table that grows: two pages of throwaways (16 of the 61), Show more still offered.
    after: async () => {
      await expect(rows(page)).toHaveCount(16);
      await expect(page.getByRole('button', { name: tableStrings.more })).toBeVisible();
    },
  });
});

test('@no-match a search with no result shows the no-match state; Clear filters restores the rows', async ({ page }) => {
  await gotoHub(page, '/mail/addresses');
  await expect(rows(page).first()).toBeVisible();
  // The list reads its pages one after another: count once the row count holds still.
  let before = -1;
  await expect.poll(async () => {
    const n = await rows(page).count();
    const settled = n === before;
    before = n;
    return settled;
  }, { intervals: [300] }).toBe(true);
  await page.getByRole('searchbox').fill('zzzz-no-such-address');
  await expect(page.getByText(strings['addr.noMatch'])).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect.poll(() => rows(page).count()).toBe(before);
});

test('the mail list filters by folder on the server and opens a conversation', async ({ page }) => {
  await gotoHub(page, '/mail');
  const list = rows(page, strings['tab.mail']);
  await expect(list.first()).toBeVisible();
  const inboxFirst = (await list.first().textContent()) ?? '';
  const inboxCount = await list.count();
  // Another folder: the server answers that folder's mail only (the fixture holds a few spam messages, many in the inbox).
  await gotoHub(page, '/mail?box=spam');
  await expect(page).toHaveURL(/[?&]box=spam/);
  await expect(list.first()).not.toHaveText(inboxFirst);
  await expect.poll(() => list.count()).toBeLessThan(inboxCount);
  await expect(list.first()).toBeVisible();
  await list.first().click();
  await expect(page).toHaveURL(/[?&]sel=/);
  await expect(page.getByRole('button', { name: strings['reader.reply'], exact: true })).toBeVisible();
});

test('Show more reads the next page of the mail list and keeps the rows above', async ({ page }) => {
  await gotoHub(page, '/mail?group=0');
  const list = rows(page, strings['tab.mail']);
  await expect(list.first()).toBeVisible();
  const before = await list.count();
  const firstRow = (await list.first().textContent()) ?? '';
  await page.getByRole('button', { name: tableStrings.more }).click();
  await expect.poll(() => list.count()).toBeGreaterThan(before);
  await expect(list.first()).toHaveText(firstRow);
});

/** Sends one email in a state whose send answer never comes; the held band is up. */
async function sendHeld(page: Page, state: string): Promise<void> {
  await gotoHub(page, '/mail?new=1', { state });
  await page.getByRole('textbox', { name: strings['compose.to'], exact: true }).fill('billing@acme.example.test');
  await page.keyboard.press('Enter');
  await page.getByLabel(strings['compose.subject']).fill('Hello');
  await page.getByRole('button', { name: strings['compose.send'] }).click();
  await expect(page.getByText(strings['held.send']).first()).toBeVisible(); // reason: the held band and its live announcement carry the same words
}

test('a send whose answer never came is held: Check again and the warned Stop tracking', async ({ page }) => {
  await sendHeld(page, 'sendUnknown');
  await expect(page.getByRole('button', { name: kit['outcome.pending.check'] }).first()).toBeVisible(); // reason: one Check again per held send; this state holds one
  await page.getByRole('button', { name: kitStates['err.stopTracking'] }).first().click(); // reason: one Stop tracking per held send; this state holds one
  await page.getByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] }).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }).click();
  await expect(page.getByText(strings['held.send'])).toHaveCount(0);
  await expect(page.getByRole('button', { name: kitStates['err.stopTracking'] })).toHaveCount(0);
});

test('Check again on a send that never went out: the held band goes and the draft stays to send again', async ({ page }) => {
  await sendHeld(page, 'sendUnknown');
  await page.getByRole('button', { name: kit['outcome.pending.check'] }).first().click(); // reason: the held send's band offers Check again once; pressing it reads by the key
  await expect(page.getByRole('button', { name: kit['outcome.pending.check'] })).toHaveCount(0);
  await expect(page.getByText(strings['held.sentProved'])).toHaveCount(0);
  await expect(page.getByLabel(strings['compose.subject'])).toHaveValue('Hello');
});

test('Check again on a send that went out: the drawer says it in its state, closes, and a new Compose stays open', async ({ page }) => {
  await sendHeld(page, 'sendLanded');
  await page.getByRole('button', { name: kit['outcome.pending.check'] }).first().click(); // reason: the landed send's band has a single Check again; it finds the send
  await expect(page.getByText(strings['compose.sentQueued']).first()).toBeVisible(); // reason: the toast text and its live region repeat the words
  await expect(page.getByRole('button', { name: kit['outcome.pending.check'] })).toHaveCount(0);
  await expect(page.getByLabel(strings['compose.subject'])).toHaveCount(0);
  // A later Compose is a new draft: the old verdict never closes it.
  await page.getByRole('button', { name: strings.compose, exact: true }).click();
  await expect(page.getByLabel(strings['compose.subject'])).toBeVisible();
  await page.getByLabel(strings['compose.subject']).fill('Second');
  await expect(page.getByLabel(strings['compose.subject'])).toHaveValue('Second');
});

// A whole-account sign-in that picked one realm gets the owner's reduced view of a domain (fixture state domainReduced,
// realm Personal): the page says the steps are in All realms, and its Show all realms opens the full page there.
test('a domain seen in one realm says where its steps are, and Show all realms opens its full page', async ({ page }) => {
  await gotoHub(page, '/mail/domains/d00000000000000000000002', { state: 'domainReduced' });
  await expect(page.getByText(domainStrings['reduced.proveTitle'], { exact: true })).toBeVisible();
  await page.getByRole('button', { name: strings['realm.showAll'] }).click();
  await expect(page.getByText(strings['domain.step.prove']).first()).toBeVisible(); // reason: the step's name is on its row and in the plate's list
  await expect(page.getByText(domainStrings['reduced.proveTitle'], { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: strings['realm.showAll'] })).toHaveCount(0);
});
