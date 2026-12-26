// Playwright: the Domains page's flows on fixtures (run by hub:check --page domains).
// The six tagged tests are the functional e2e of the list (Your domains): search, a chip, sort, paging, reload, no match.
// The sample account holds 35 domains (31 active), 25 a page; three of them have "raven" in their name (the world's
// sample names: core manyNames).
import { type Page, expect, test } from '@playwright/test';
import { expectLinkSearchDroppedOnReload, expectSearchStaysOutOfUrl, gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const table = (page: Page, name = strings['list.title']) => page.getByRole('table', { name });
const dataRows = (page: Page, name?: string) => table(page, name).locator('tbody tr');

test('@search the search box narrows the domains and never writes ?q', async ({ page }) => {
  await gotoHub(page, '/domains');
  await expectSearchStaysOutOfUrl(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'raven',
    searched: async () => {
      await expect(dataRows(page)).toHaveCount(3);
      for (const row of await dataRows(page).all()) await expect(row).toContainText('raven');
    },
  });
});

test('@filter a chip filters the domains and shows its value with ×', async ({ page }) => {
  await gotoHub(page, '/domains');
  // The list's toolbar keeps its chips behind one button, which names the required choice ("Filters · Current").
  await page.getByRole('button', { name: `Filters · ${strings['show.current']}`, exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Filters' });
  await panel.getByRole('button', { name: strings['filter.status'] }).click();
  await page.getByRole('menuitemradio', { name: strings['status.expired'], exact: true }).click();
  await expect(page).toHaveURL(/[?&]status=expired/);
  await expect(panel.getByRole('button', { name: strings['filter.status'] }).first()).toContainText(strings['status.expired']); // reason: the chip; the second match is the chip's own Clear button, checked next
  await expect(panel.getByRole('button', { name: `Clear ${strings['filter.status']}` })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(dataRows(page)).toHaveCount(1);
  await expect(dataRows(page).first()).toContainText('borealis.shop');
});

test('@sort the Sort by menu sorts the domains both ways and keeps ?sort', async ({ page }) => {
  await gotoHub(page, '/domains');
  await expect(dataRows(page).first()).toBeVisible();
  // List rows have no column header to press: the toolbar's menu sorts. A row's name is the first word with a dot in it.
  const names = async () => (await dataRows(page).allInnerTexts()).map((text) => /[\w-]+(?:\.[\w-]+)+/.exec(text)?.[0] ?? text);
  const { compare } = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  const choose = async (item: string) => {
    await page.getByRole('button', { name: strings['sort.by'], exact: true }).click();
    await page.getByRole('menuitemradio', { name: item, exact: true }).click();
  };
  const inOrder = (dir: 1 | -1) => expect.poll(async () => {
    const got = await names();
    return got.length === 25 && got.join() === [...got].sort((a, b) => dir * compare(a, b)).join();
  }).toBe(true);
  await choose(strings['col.domain']);
  await expect(page).toHaveURL(/[?&]sort=name(?:&|$)/);
  await inOrder(1);
  await choose(strings['sort.desc']);
  await expect(page).toHaveURL(/[?&]sort=-name(?:&|$)/);
  await inOrder(-1);
});

test('@page the pager moves to page 2, keeps ?page and shows the next domains', async ({ page }) => {
  await gotoHub(page, '/domains');
  await expect(dataRows(page).first()).toBeVisible();
  const first = await dataRows(page).first().innerText();
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(dataRows(page).first()).not.toHaveText(first);
  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]page=/);
});

test('@reload chip, sort and page survive a reload, the search does not', async ({ page }) => {
  // Active domains: 31, page 2 = rows 26-31. With "raven" three rows match, all on page 1 (a page past the last shows the last).
  await expectLinkSearchDroppedOnReload(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'raven',
    path: '/domains',
    keep: { status: 'active', sort: 'name', page: '2' },
    searched: async () => {
      await expect(dataRows(page)).toHaveCount(3);
      for (const row of await dataRows(page).all()) await expect(row).toContainText('raven');
    },
    unsearched: async () => {
      await expect(dataRows(page)).toHaveCount(6);
    },
    after: async () => {
      await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('26');
    },
  });
});

test('@no-match a search with no result shows the no-match state; Clear filters restores the rows', async ({ page }) => {
  await gotoHub(page, '/domains');
  await expect(dataRows(page).first()).toBeVisible();
  const before = await dataRows(page).count();
  await page.getByRole('searchbox').fill('zzzz-no-such-domain');
  await expect(page.getByText(strings.noMatch)).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect.poll(() => dataRows(page).count()).toBe(before);
});

test('a row opens the domain page, and its breadcrumb leads back', async ({ page }) => {
  await gotoHub(page, '/domains');
  await dataRows(page).filter({ hasText: 'ada.dev' }).click();
  await expect(page).toHaveURL(/\/domains\/ada\.dev/);
  await expect(page.getByRole('heading', { name: 'ada.dev', level: 1 })).toBeVisible();
  await page.getByRole('list', { name: 'Breadcrumbs' }).getByRole('link', { name: strings.title, exact: true }).click();
  await expect(page).toHaveURL(/\/domains(?:\?|$)/);
});

test('find: each name gets its answer, and an available one opens its checkout with Buy off until the agreement', async ({ page }) => {
  await gotoHub(page, '/domains/new');
  await page.getByLabel(strings['find.names']).fill('ada-labs.shop taken-name.com ada.unknownending');
  await page.getByRole('button', { name: strings['find.check'], exact: true }).click();
  const results = dataRows(page, strings['find.results']);
  await expect(results).toHaveCount(3);
  await expect(results.filter({ hasText: 'ada-labs.shop' })).toContainText(strings['check.status.available']);
  await expect(results.filter({ hasText: 'taken-name.com' })).toContainText(strings['check.status.taken']);
  await expect(results.filter({ hasText: 'ada.unknownending' })).toContainText(strings['check.status.unsupported_tld']);
  await results.filter({ hasText: 'ada-labs.shop' }).getByRole('button', { name: strings['buy.ctaNoPrice'], exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Buy ada-labs.shop' });
  await expect(drawer.getByText('$2.99', { exact: true })).toBeVisible();
  // Then each year, and the ending's late renewal price.
  await expect(drawer.getByText('$39.99', { exact: true })).toHaveCount(2);
  await expect(drawer.getByRole('button', { name: 'Buy ada-labs.shop for $2.99' }).last()).toHaveAttribute('aria-disabled', 'true');
});

test('buy: the agreement accepted, Buy places the order and opens it; the domain lists it', async ({ page }) => {
  await gotoHub(page, '/domains/new?quote=ada-studio.com');
  const drawer = page.getByRole('dialog', { name: 'Buy ada-studio.com' });
  await drawer.getByText(strings['buy.agree']).click();
  await drawer.getByRole('button', { name: 'Buy ada-studio.com for $18.99' }).last().click();
  await expect(page).toHaveURL(/\/domains\/orders\/e1[0-9a-f]{22}/);
  await expect(page.getByText(/^ada-studio\.com is yours until /)).toBeVisible();
  await page.getByRole('link', { name: 'Open ada-studio.com' }).click();
  await page.getByRole('tab', { name: strings['tab.orders'] }).click();
  await expect(dataRows(page, strings['orders.title']).filter({ hasText: 'Registration, 1 year' })).toBeVisible();
});

test('renew: Renew now places the renewal and opens its order', async ({ page }) => {
  await gotoHub(page, '/domains/ada.dev');
  await page.getByRole('button', { name: strings['renew.now'] }).click();
  const drawer = page.getByRole('dialog', { name: 'Renew ada.dev' });
  await drawer.getByRole('button', { name: 'Renew for $16.99' }).last().click();
  await expect(page).toHaveURL(/\/domains\/orders\/e1[0-9a-f]{22}/);
  // The receipt names the order's own result date only (the sample API sends none): "is renewed."
  await expect(page.getByText(/^ada\.dev is renewed\.$/)).toBeVisible();
});

test('DNS: a record added shows in the list with the new version', async ({ page }) => {
  await gotoHub(page, '/domains/ada.dev?tab=dns');
  await expect(dataRows(page, strings['dns.title']).filter({ hasText: '_dmarc' })).toBeVisible();
  await page.getByRole('button', { name: strings['dns.add'], exact: true }).click();
  const drawer = page.getByRole('dialog', { name: strings['dns.addTitle'] });
  await drawer.getByRole('textbox', { name: strings['dns.f.name'] }).fill('files');
  await drawer.getByRole('textbox', { name: strings['dns.f.value.A'] }).fill('192.0.2.21');
  await drawer.getByRole('button', { name: strings['dns.add'], exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(dataRows(page, strings['dns.title']).filter({ hasText: '192.0.2.21' })).toBeVisible();
});
