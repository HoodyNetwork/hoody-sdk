// Playwright: AI → Knowledge → Skills at /ai/knowledge/skills (the list and its
// end-to-end cases). The six tagged tests are the functional e2e of a list (FUNCTIONAL RULE): each proves its state in
// the URL. Fixtures: the ai page's states (default; skillsMany has 60 skills, a second page; skillsTrust answers the trust
// change).
import { type Page, expect, test } from '@playwright/test';
import { expectLinkSearchDroppedOnReload, expectSearchStaysOutOfUrl, gotoHub, noSideScroll } from '@app/e2e';
import { links } from './links';
import strings from './knowledge/skills/strings.en.json';
import trust from './knowledge/skills/trust.strings.en.json';

const table = (page: Page) => page.getByRole('table', { name: strings.title });
// A heading of the list (Needs you, Other skills) is a row of its own, without an id.
const dataRows = (page: Page) => table(page).locator('tbody tr[data-row-id]');
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');

test('skill rows align their sources and states and keep the full trust label on phones', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, links.skills);
  const deploy = dataRows(page).filter({ hasText: 'deploy-check' });
  const sql = dataRows(page).filter({ hasText: 'sql-review' });
  const from = deploy.getByText('hoody/deploy-check', { exact: true });
  const state = deploy.getByText(strings['state.onUntrusted'], { exact: true });
  await expect(state).toBeVisible();
  const [a, b, c, d] = await Promise.all([
    from.boundingBox(), sql.getByText('hoody/sql-review', { exact: true }).boundingBox(),
    state.boundingBox(), sql.getByText(strings['state.on'], { exact: true }).boundingBox(),
  ]);
  expect(a && b && c && d && a.y < b.y && a.x === b.x && c.x === d.x).toBeTruthy();
  for (const width of [1000, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    // The list redraws itself after the window changed; its words are measured against every box that could cut them.
    for (const words of [from, state]) {
      await expect.poll(() => words.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const text = range.getBoundingClientRect();
        for (let box: Element | null = el; box; box = box.parentElement) {
          const at = box.getBoundingClientRect();
          if (getComputedStyle(box).overflowX !== 'visible' && (text.left < at.left - 1 || text.right > at.right + 1)) return 'cut';
        }
        return range.getClientRects().length === 1 ? 'whole' : 'wrapped';
      })).toBe('whole');
    }
    await noSideScroll(page);
  }
});

// Search and filters stand above a list from seven skills on (auto/few.tsx), so the search and filter tests open the long one.
test('@search the search box narrows the skills and never writes ?q', async ({ page }) => {
  await gotoHub(page, links.skills, { state: 'skillsMany' });
  await expect(dataRows(page).first()).toBeVisible();
  // The search stays out of the URL, proved by the shared helper (the URL, history state and every link, sampled through a settle window).
  await expectSearchStaysOutOfUrl(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'pdf-tools',
    searched: async () => {
      await expect(dataRows(page)).toHaveCount(1);
      await expect(dataRows(page).first()).toContainText('pdf-tools');
    },
  });
});

test('@filter State = Off keeps ?state and only Off skills', async ({ page }) => {
  await gotoHub(page, links.skills, { state: 'skillsMany' });
  await page.getByRole('group', { name: 'Filters' }).getByRole('button', { name: strings['filter.state'] }).click();
  await page.getByRole('menuitemradio', { name: strings['state.off'] }).or(page.getByRole('menuitem', { name: strings['state.off'] })).click();
  await expect(page).toHaveURL(/[?&]state=off/);
  await expect(dataRows(page).first()).toBeVisible();
  for (const row of await dataRows(page).all()) await expect(row).toContainText(strings['state.off']);
  // The chosen filter shows as a chip with its own clear button; clearing it drops ?state and brings the On skills back.
  const clear = page.getByRole('group', { name: 'Filters' }).getByRole('button', { name: `Clear ${strings['filter.state']}` });
  await expect(clear).toBeVisible();
  await clear.click();
  await expect(page).not.toHaveURL(/[?&]state=/);
  await expect(dataRows(page).filter({ has: page.getByRole('cell', { name: strings['state.on'], exact: true }) }).first()).toBeVisible(); // any On row: the list is back
});

test('@sort the State header sorts the skills by what needs the person, and keeps ?sort', async ({ page }) => {
  await gotoHub(page, links.skills);
  const header = table(page).getByRole('columnheader', { name: strings['col.state'] });
  // The list's own rank (STATUSES in knowledge/skills/List.tsx), never the words' order: what needs the person comes first.
  const RANK = ['broken', 'onChanged', 'offChanged', 'onUntrusted', 'on', 'off', 'shadowed'] as const;
  const labels = RANK.map((k) => strings[`state.${k}`]);
  const shown = () =>
    dataRows(page).evaluateAll(
      // textContent: the cell's own words. A StatusPill may show them in capitals (CSS text-transform), which innerText returns.
      (trs, ls) => trs.map((tr) => Array.from((tr as HTMLTableRowElement).cells, (c) => ls.indexOf((c.textContent ?? '').trim())).find((i) => i >= 0) ?? -1),
      labels,
    );
  const ordered = (xs: number[], dir: 1 | -1) => xs.every((v, i) => i === 0 || dir * (v - xs[i - 1]!) >= 0);
  const inOrder = async (dir: 1 | -1) => {
    const all = await shown();
    return !all.includes(-1) && new Set(all).size > 2 && ordered(all, dir);
  };
  // The sort key of the hash route's own query.
  const urlKey = () => new URLSearchParams(page.url().split('#')[1]?.split('?')[1] ?? '').get('sort');
  // The list opens in this order, which needs no key.
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  await expect.poll(() => inOrder(1)).toBe(true);
  expect(urlKey()).toBeNull();
  // The first press turns it round and never ends the sorting; a reload keeps it.
  await header.getByRole('button').click();
  await expect.poll(urlKey).toBe('-state');
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  await expect.poll(() => inOrder(-1)).toBe(true);
  await page.reload();
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  await expect.poll(() => inOrder(-1)).toBe(true);
  // The second leaves the skills unsorted, as in every table; the third is the first order again.
  await header.getByRole('button').click();
  await expect.poll(urlKey).toBe('none');
  await header.getByRole('button').click();
  await expect.poll(urlKey).toBeNull();
  await expect.poll(() => inOrder(1)).toBe(true);
});

test('@page with 60 skills the pager moves to page 2 and keeps ?page', async ({ page }) => {
  await gotoHub(page, links.skills, { state: 'skillsMany' });
  await expect(dataRows(page).first()).toBeVisible();
  const first = await dataRows(page).first().innerText();
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(dataRows(page).first()).not.toHaveText(first);
  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]page=/);
});

test('@reload State, sort and page survive a reload, the search does not', async ({ page }) => {
  test.slow(); // the proof opens the page three times (preflight, link, reload) and waits out a settle window after each
  // The link brings the search with State, sort and page 2; the helper proves the search is adopted and gone after the
  // reload while every kept key keeps its value. 'team' is the description of the 54 notes-NN skills (the seed's
  // release-notes are not among them); 'notes' is not used: it is a nav link.
  await expectLinkSearchDroppedOnReload(page, { param: '', box: page.getByRole('searchbox') }, {
    text: 'team',
    path: links.skills,
    goto: { state: 'skillsMany' },
    keep: { state: 'on', sort: 'name', page: '2' },
    searched: async () => {
      await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('of 54');
      await expect(dataRows(page)).toHaveCount(4);
    },
    unsearched: async () => {
      await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('of 57');
      await expect(dataRows(page)).toHaveCount(7);
    },
    after: async () => {
      await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('51');
    },
  });
});

test('@no-match a search with no skill shows "No skills match."; Clear filters brings them back', async ({ page }) => {
  await gotoHub(page, links.skills, { state: 'skillsMany' });
  await expect(dataRows(page).first()).toBeVisible();
  const before = await dataRows(page).count();
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText(strings.noMatch)).toBeVisible();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect.poll(() => dataRows(page).count()).toBe(before);
});

test('an untrusted skill that is on says so; switching it off leaves it not trusted', async ({ page }) => {
  await gotoHub(page, links.skills);
  await dataRows(page).filter({ hasText: 'deploy-check' }).click();
  await expect(page.getByText(strings['use.untrustedOn'])).toBeVisible();
  const sw = page.getByRole('switch', { name: strings['use.switch'] });
  await expect(sw).toBeChecked();
  await page.locator('label').filter({ has: sw }).click(); // the drawn track covers the input: a press on it turns the switch, as a person would
  await expect(sw).not.toBeChecked();
  await expect(page.getByText(strings['use.done.off'])).toBeVisible();
  await page.goBack();
  const row = dataRows(page).filter({ hasText: 'deploy-check' });
  await expect(row.getByText(strings['state.off'], { exact: true })).toBeVisible();
  await row.click();
  await expect(page.getByText(strings['trust.untrusted'], { exact: true })).toBeVisible();
});

for (const width of [1440, 390]) {
  test(`at ${width}: Review and trust opens a confirm inside the viewport; Trust it trusts the skill and the list says so`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    await gotoHub(page, links.skills, { state: 'skillsTrust' });
    const row = dataRows(page).filter({ hasText: 'deploy-check' });
    await expect(row).toContainText(strings['state.onUntrusted']);
    await row.click();
    await page.getByRole('button', { name: trust['grant.open'], exact: true }).click();
    const dialog = page.getByRole('alertdialog', { name: fill(trust['grant.title'], { name: 'deploy-check' }) });
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.x >= 0 && box.x + box.width <= width + 0.5, 'the confirm fits the width').toBe(true);
    const go = dialog.getByRole('button', { name: trust['grant.confirm'], exact: true });
    await go.scrollIntoViewIfNeeded();
    await expect(go).toBeInViewport();
    await go.click();
    await expect(page.getByText(fill(trust['done.grant'], { name: 'deploy-check' }))).toBeVisible();
    await page.goBack();
    await expect(dataRows(page).filter({ hasText: 'deploy-check' }).getByText(strings['state.on'], { exact: true })).toBeVisible();
    await noSideScroll(page);
  });
}
