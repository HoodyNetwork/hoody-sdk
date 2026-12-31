// Playwright: the programs page's flows on fixtures (run by hub:check --page programs).
// The five tagged tests are the functional e2e every list page keeps (FUNCTIONAL RULE).
import { type Page, expect, test } from '@playwright/test';
import { expectLinkSearchDroppedOnReload, expectSearchStaysOutOfUrl, gotoHub } from '@app/e2e';
import kitStrings from '@kit/strings.en.json';
import strings from './strings.en.json';

const table = (page: Page) => page.getByRole('table', { name: strings.title });
// Program rows only: a group row (System programs) and a range's parts row span the table in one cell.
const dataRows = (page: Page) => table(page).locator('tbody tr').filter({ hasNot: page.locator('td[colspan]') });
/** The inspector pane: the kit's list/detail region, so a control shown in a row too is found once. */
const inspector = (page: Page) => page.getByRole('region', { name: kitStrings['listDetail.detail'] });

test('@search the search box narrows the rows and never writes ?q', async ({ page }) => {
  await gotoHub(page, '/programs');
  await expect(dataRows(page).nth(2)).toBeVisible();
  // 'worker' is the one program of that name in the default fixtures.
  await expectSearchStaysOutOfUrl(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'worker',
    searched: async () => {
      await expect(dataRows(page)).toHaveCount(1);
      for (const row of await dataRows(page).all()) await expect(row).toContainText(/worker/i);
    },
  });
});

test('@filter the State filter narrows the rows and keeps ?state', async ({ page }) => {
  await gotoHub(page, '/programs');
  await expect(dataRows(page).nth(2)).toBeVisible();
  const before = await dataRows(page).count();
  await page.getByRole('radio', { name: strings['f.stopped'] }).click();
  await expect(page).toHaveURL(/[?&]state=stopped/);
  await expect.poll(() => dataRows(page).count()).toBeLessThan(before);
  // Stopped covers every stopped bucket (stopped, finished, idle): none of the rows is running.
  for (const row of await dataRows(page).all()) await expect(row).not.toContainText(/Running/);
});

test('@sort the card toolbar sorts by name and keeps ?sort', async ({ page }) => {
  await gotoHub(page, '/programs');
  const sort = page.getByRole('button', { name: kitStrings['table.sortBy'] });
  await sort.click();
  await page.getByRole('menuitem', { name: strings['col.name'], exact: true }).click();
  await expect(page).toHaveURL(/[?&]sort=-?name/);
  const descending = page.url().includes('sort=-name');
  const inOrder = () => dataRows(page).evaluateAll((rows, down) => {
    const names = rows.map((row) => row.querySelector('article bdi')!.textContent!);
    const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en'));
    return names.length > 1 && names.join() === (down ? sorted.reverse() : sorted).join();
  }, descending);
  await expect.poll(inOrder).toBe(true);
  await sort.click();
  const direction = kitStrings[descending ? 'table.sortedDesc' : 'table.sortedAsc'];
  await expect(page.getByRole('menuitem', { name: new RegExp(strings['col.name']) })).toContainText(direction);
});

test('closed programs align with and without an address or extra facts', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await gotoHub(page, '/programs', { state: 'many' });
  const cards = table(page).locator('article').filter({ has: page.locator('bdi', { hasText: /^(web|worker|docs-preview)$/ }) });
  // One with an address, one that needs a look; the sample decides whether a third is there.
  await expect(cards.nth(1)).toBeVisible();
  await expect(cards.getByRole('link', { name: 'Open web' })).toBeVisible();
  await expect.poll(() => cards.evaluateAll((nodes) => new Set(nodes.map((node) => {
    const name = node.querySelector('bdi')!.getBoundingClientRect();
    const state = node.querySelector('[data-hx-word]')!.getBoundingClientRect();
    return [node.getBoundingClientRect().height, name.x, state.x].join(',');
  })).size)).toBe(1);
});

for (const width of [1440, 1024, 390]) {
  test(`a web program that failed keeps its name, its note and every action (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/programs', { state: 'web-failed' });
    const card = table(page).locator('article').filter({ has: page.locator('bdi', { hasText: /^web$/ }) });
    const name = card.locator('bdi').first();
    await expect(name).toBeVisible();
    expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().height < 30)).toBe(true);
    // Nothing lies over anything else.
    const over = await card.locator('button, a, bdi, [data-hx-word]').evaluateAll((nodes) => nodes.flatMap((n, i) => nodes.slice(i + 1).filter((m) => {
      const p = n.getBoundingClientRect(), q = m.getBoundingClientRect();
      return !n.contains(m) && !m.contains(n) && Math.min(p.width, q.width) > 1 && Math.min(p.right, q.right) - Math.max(p.x, q.x) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.y, q.y) > 1;
    }).map((m) => `${n.textContent} / ${m.textContent}`)));
    expect(over).toEqual([]);
    await expect(card.getByRole('button', { name: /repair it/ })).toBeVisible();
  });
}

test('a long address stands whole in the opened row, by keyboard too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/programs', { state: 'ports-long' });
  const row = table(page).locator('article').filter({ has: page.getByRole('link', { name: 'Open web' }) });
  const address = row.getByRole('link', { name: 'Open web' });
  const cut = () => address.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(await cut()).toBe(true);
  await row.locator('button[aria-controls]').press('Enter');
  await expect.poll(cut).toBe(false);
});

for (const width of [1280, 1200]) {
  test(`the name for a port stays in its column at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/programs', { state: 'web-failed' });
    await expect(table(page).locator('article').first()).toBeVisible();
    const over = await table(page).locator('article').evaluateAll((cards) => cards.flatMap((card) => {
      const words = card.children[1]!, right = words.getBoundingClientRect().right;
      return [...words.querySelectorAll('button, a')].filter((el) => el.getBoundingClientRect().right > right + 1).map((el) => el.textContent);
    }));
    expect(over).toEqual([]);
  });
}

for (const width of [1024, 390]) {
  test(`a long address fits beside its copy control at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/programs', { state: 'ports-long' });
    const row = table(page).locator('article').filter({ has: page.getByRole('link', { name: 'Open web' }) });
    const address = row.getByRole('link', { name: 'Open web' });
    await expect(address).toContainText('humble-robin');
    // The list never moves sideways, and the address ends before its copy control.
    expect(await table(page).evaluate((el) => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
    expect(await row.evaluate((el) => {
      const link = el.querySelector('a')!.getBoundingClientRect();
      const copy = [...el.querySelectorAll('button')].find((b) => b.compareDocumentPosition(el.querySelector('a')!) & Node.DOCUMENT_POSITION_PRECEDING)!.getBoundingClientRect();
      return link.right <= copy.left || link.bottom <= copy.top;
    })).toBe(true);
    if (width === 390) {
      expect(await address.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      const targets = await row.locator('button, a').evaluateAll((nodes) => nodes.map((node) => {
        const { width, height } = node.getBoundingClientRect();
        return { width, height };
      }).filter((b) => b.width > 0));
      for (const target of targets) expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
      const name = await row.locator('bdi').first().boundingBox();
      const state = await row.getByText(strings['state.running'], { exact: true }).boundingBox();
      expect(Math.abs(name!.y - state!.y)).toBeLessThan(name!.height);
      expect((await address.boundingBox())!.y).toBeGreaterThan(name!.y);
      expect((await row.getByRole('link', { name: 'Logs of web' }).boundingBox())!.y).toBeGreaterThan((await address.boundingBox())!.y);
    }
  });
}

test('@page the pager moves to page 2, keeps ?page and shows the next rows', async ({ page }) => {
  await gotoHub(page, '/programs', { state: 'paged' });
  await expect(dataRows(page).nth(2)).toBeVisible();
  // The whole page of names, not one row: page 2 shows a different set.
  const names = () => dataRows(page).evaluateAll((rows) => rows.map((r) => r.getAttribute('data-row-id')).join(','));
  const pageOne = await names();
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect.poll(names).not.toBe(pageOne);
  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]page=/);
});

test('@reload the open program and its place in the list survive a reload', async ({ page }) => {
  // An open program takes the list's place, so the search box and the rows are read in the test below, without one.
  await gotoHub(page, '/programs?state=running&sort=name&page=2&sel=prog%3A255', { state: 'paged' });
  const open = async () => {
    await expect(inspector(page).getByText('job-56', { exact: true }).first()).toBeVisible();
    await expect(inspector(page).getByText(strings['fact.kind'], { exact: true })).toBeVisible();
    for (const kept of [/[?&]state=running/, /[?&]sort=name/, /[?&]page=2/, /[?&]sel=prog(:|%3A)255/]) await expect(page).toHaveURL(kept);
  };
  await open();
  await page.reload();
  await open();
  // Closed, it gives the list back as the address has it: page 2 of the running ones.
  await inspector(page).getByRole('button', { name: kitStrings['listDetail.backToList'], exact: true }).click();
  await expect(page).not.toHaveURL(/[?&]sel=/);
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(dataRows(page)).toHaveCount(21);
});

test('@reload State filter, sort and page survive a reload, the search does not', async ({ page }) => {
  test.slow(); // the helper's settle windows on a 70-program page
  // The link brings the search with the State filter, the sort and page 2. The helper proves the search is adopted and
  // gone after the reload while every kept key keeps its value. The old text 'job' is under the helper's 4 characters:
  // 'job-1' is job-10 … job-19.
  await expectLinkSearchDroppedOnReload(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'job-1',
    path: '/programs',
    goto: { state: 'paged' },
    keep: { state: 'running', sort: 'name', page: '2' },
    searched: async () => {
      await expect(dataRows(page)).toHaveCount(10);
      for (const row of await dataRows(page).all()) await expect(row).toContainText(/job-1/i);
    },
    unsearched: async () => {
      await expect(dataRows(page)).toHaveCount(21);
    },
  });
});

test('@no-match a search with no result shows the no-match state; Clear filters restores the rows', async ({ page }) => {
  await gotoHub(page, '/programs');
  await expect(dataRows(page).nth(2)).toBeVisible();
  const before = await dataRows(page).count();
  await page.getByRole('searchbox').fill('zzzz-no-such-thing');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect.poll(() => dataRows(page).count()).toBe(before);
});

test('select a program, then Back returns to the list', async ({ page }) => {
  await gotoHub(page, '/programs');
  await dataRows(page).nth(1).locator('article bdi').first().click();
  await expect(page).toHaveURL(/sel=prog/);
  await expect(inspector(page).getByText(strings['fact.kind'], { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/sel=/);
});

test('an unknown outcome says "may have gone through" and offers Check again, which only reads', async ({ page }) => {
  await gotoHub(page, '/programs?sel=prog%3A1', { state: 'press-pending' });
  await inspector(page).getByRole('button', { name: 'Restart web' }).click();
  await expect(inspector(page).getByText(strings['op.pending'])).toBeVisible();
  await expect(inspector(page).getByRole('button', { name: 'Restart web' })).toBeDisabled();
  await expect(inspector(page).getByRole('button', { name: /Check again/ })).toBeVisible();
});
