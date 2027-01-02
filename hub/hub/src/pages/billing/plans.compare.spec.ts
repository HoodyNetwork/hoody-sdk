// Plans in the browser: one row of plan columns, Free first, each plan once with its one
// action, the actions lined up along the bottom, no table. A phone stacks the columns, every action in reach, and
// The switch (Buy a new server, Upgrade a server) stays a radio group inside the page, long server names wrapped. No width scrolls the page sideways, left to right or right to left, light or dark.
import { type Page, expect } from '@playwright/test';
import { gotoHub, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

const section = (page: Page) => page.locator('[data-section="plans"]');
// The plan columns; the Bare metal band, the grid's wide last card, is not one of them.
const columns = (page: Page) => section(page).locator('[data-kit="plan-card"]:not([data-wide])');
const boxes = (page: Page) => columns(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
const actionBottoms = (page: Page) =>
  columns(page).locator('[data-plan-part="action"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().bottom)));

/** The cells of a table whose contents lie over another cell's. */
const overlaps = (page: Page) => page.getByRole('dialog').locator('table').evaluate((t) => {
  const cells = [...t.querySelectorAll<HTMLElement>('th, td')].filter((c) => c.getBoundingClientRect().height > 2).map((c) => {
    const r = document.createRange();
    r.selectNodeContents(c);
    const inner = [r.getBoundingClientRect(), ...[...c.querySelectorAll('*')].map((x) => x.getBoundingClientRect())].filter((x) => x.width > 1 && x.height > 1);
    return { says: c.innerText.slice(0, 30), top: Math.min(...inner.map((x) => x.top)), bottom: Math.max(...inner.map((x) => x.bottom)), left: Math.min(...inner.map((x) => x.left)), right: Math.max(...inner.map((x) => x.right)) };
  });
  return cells.flatMap((a, i) => cells.slice(i + 1).filter((b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1).map((b) => `${a.says} / ${b.says}`));
});

// Firefox too: it alone read the head's 100% as one line's height, and the prices lay over the first rows.
for (const engine of ['chromium', 'firefox'] as const)
  test(`${engine}: the comparison opened in the upgrade window at 1071 and 1440: no cell lies over another`, async ({ playwright }) => {
    const browser = await playwright[engine].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1071, height: 1100 } });
      await gotoHub(page, '/billing?view=plans&checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=plan-pro-v2&exact=true', { state: 'codes' });
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: /^Everything in Pro/ }).click();
      await dialog.getByRole('button', { name: /^Compare with Plus/ }).click();
      await expect(dialog.locator('thead th')).toHaveCount(4);
      for (const width of [1071, 1440]) {
        await page.setViewportSize({ width, height: 1100 });
        await expect.poll(() => overlaps(page)).toEqual([]);
      }
      // Scrolled, the head stands at the very top of what scrolls: no row is seen above it.
      const head = dialog.locator('thead th').first();
      await dialog.locator('tbody tr').nth(9).evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await expect.poll(() => head.evaluate((e) => {
        let box = e.parentElement;
        while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
        return box && Math.round(e.getBoundingClientRect().top - box.getBoundingClientRect().top);
      })).toBe(0);
    } finally {
      await browser.close();
    }
  });

// 1100 is narrower than four 260 px columns beside the page's rail, so the grid wraps (auto-fit,
// minmax(260px, 1fr)): every column still has the same width and the actions in each row line up.
for (const [width, theme, rows] of [[1440, 'light', 1], [1440, 'dark', 1], [1100, 'light', 2], [2400, 'light', 1]] as const) {
  test(`at ${width} ${theme}: Free and the three plans in ${rows === 1 ? 'one row' : 'two rows'}, equal widths, actions lined up, no table`, async ({ hubPage: page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await gotoHub(page, '/billing?view=plans', { theme });
    await expect(columns(page)).toHaveCount(4);
    await expect(section(page).getByRole('table')).toHaveCount(0);
    const b = await boxes(page);
    expect(new Set(b.map((x) => Math.round(x.top))).size, 'rows').toBe(rows);
    expect(Math.max(...b.map((x) => x.width)) - Math.min(...b.map((x) => x.width)), 'equal widths').toBeLessThanOrEqual(1);
    const bottoms = await actionBottoms(page);
    // Free has nothing to buy, but its action place holds its details link (offer-first cards): four action places.
    expect(bottoms).toHaveLength(4);
    // per row of columns: the action places of the columns that share a top line up
    const tops = b.map((x) => Math.round(x.top));
    for (const top of new Set(tops)) {
      const row = bottoms.filter((_, i) => tops[i] === top);
      expect(Math.max(...row) - Math.min(...row), 'actions on one line').toBeLessThanOrEqual(1);
    }
    for (const name of ['Small', 'Medium', 'Large']) await expect(section(page).getByRole('button', { name: `Choose ${name}`, exact: true })).toHaveCount(1);
    await noSideScroll(page);
  });
}

test('live-shaped data at 1440: Free, Plus ×2 and Pro ×5 over bars, no catalogue description, whole-dollar prices', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await gotoHub(page, '/billing?view=plans', { state: 'plans-live' });
  await expect(columns(page)).toHaveCount(3);
  await expect(columns(page).nth(1).getByText('Included Hoody AI', { exact: true })).toBeVisible();
  await expect(columns(page).nth(2).getByText('Included Hoody AI', { exact: true })).toBeVisible();
  await expect(section(page)).not.toContainText('vCPU, 6 GB');
  await expect(columns(page).nth(1).locator('[data-plan-part="price"]')).toHaveText('$10');
  await expect(columns(page).nth(2).locator('[data-plan-part="price"]')).toHaveText('$25');
  await noSideScroll(page);
});

test('a picked server at 1440: Upgrade on the bigger plans, nothing on its own, one row still', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await gotoHub(page, '/billing?view=plans&sub=a1b2c3d4e5f60718293a4b01');
  await expect(section(page).getByRole('button', { name: 'Upgrade to Medium: Swift Otter' })).toBeVisible();
  await expect(section(page).getByRole('button', { name: 'Upgrade to Large: Swift Otter' })).toBeVisible();
  await expect(section(page).getByRole('button', { name: /^Choose / })).toHaveCount(0);
  // Two servers can upgrade: the switch row's server Select shows the picked one.
  await expect(section(page).getByRole('button', { name: new RegExp(strings['plans.pickServer']) })).toContainText('Swift Otter · Small');
  const b = await boxes(page);
  expect(new Set(b.map((x) => Math.round(x.top))).size).toBe(1);
  await noSideScroll(page);
});

for (const dir of ['ltr', 'rtl'] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`at 390 coarse ${dir} ${theme}: the columns stacked, every action in reach and 44 px tall, the switch a radio group, no sideways scroll`, async ({ hubPageCoarse: page }) => {
      await page.setViewportSize({ width: 390, height: 1000 });
      await gotoHub(page, '/billing?view=plans', { theme });
      if (dir === 'rtl') await page.evaluate(() => void (document.documentElement.dir = 'rtl'));
      expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'a coarse pointer').toBe(true);
      await expect(columns(page)).toHaveCount(4);
      const b = await boxes(page);
      for (let i = 1; i < b.length; i++) expect(b[i]!.top, 'stacked').toBeGreaterThanOrEqual(b[i - 1]!.bottom);
      const main = await page.locator('#hub-main').boundingBox();
      for (const x of b) {
        expect(x.left).toBeGreaterThanOrEqual(main!.x - 1);
        expect(x.right).toBeLessThanOrEqual(main!.x + main!.width + 1);
      }
      for (const name of ['Small', 'Medium', 'Large']) {
        const btn = section(page).getByRole('button', { name: `Choose ${name}`, exact: true });
        const bb = await btn.boundingBox();
        expect(bb!.height, `Choose ${name} touch height`).toBeGreaterThanOrEqual(44);
      }
      // What the plans are for: the switch row's two tabs, one radio group.
      const group = section(page).getByRole('radiogroup', { name: strings['plans.intentLabel'] });
      await expect(group).toBeVisible();
      await expect(group.getByRole('radio')).toHaveCount(2);
      await noSideScroll(page);
    });

for (const dir of ['ltr', 'rtl'] as const)
  test(`at 390 coarse ${dir}: long server names keep the switch inside the page, each tab in reach, the server picked from the Select`, async ({ hubPageCoarse: page }) => {
    await page.setViewportSize({ width: 390, height: 1000 });
    await gotoHub(page, '/billing?view=plans', { state: 'plans-long-names' });
    if (dir === 'rtl') await page.evaluate(() => void (document.documentElement.dir = 'rtl'));
    const group = section(page).getByRole('radiogroup', { name: strings['plans.intentLabel'] });
    await expect(group).toBeVisible();
    const main = await page.locator('#hub-main').boundingBox();
    const radios = group.getByRole('radio');
    await expect(radios).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const r = await radios.nth(i).boundingBox();
      expect(r!.x, 'choice inside the page').toBeGreaterThanOrEqual(main!.x - 1);
      expect(r!.x + r!.width, 'choice inside the page').toBeLessThanOrEqual(main!.x + main!.width + 1);
      expect(r!.height, 'choice touch height').toBeGreaterThanOrEqual(44);
    }
    await radios.filter({ hasText: strings['plans.intentUpgrade'] }).click();
    const pick = section(page).getByRole('button', { name: new RegExp(strings['plans.pickServer']) });
    const pb = await pick.boundingBox();
    expect(pb!.x + pb!.width, 'the server choice inside the page').toBeLessThanOrEqual(main!.x + main!.width + 1);
    await pick.click();
    await page.getByRole('option', { name: /^Singapore Medium build/ }).click();
    await expect(section(page).getByRole('button', { name: /^Upgrade to Large: Singapore Medium build/ })).toBeVisible();
    await noSideScroll(page);
  });
