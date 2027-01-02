// Playwright: the Files One pane / Two panes toggle in a real browser. One pane is the default; Two panes is
// remembered across a reload; a link saying one pane still opens one; axe finds nothing in either mode.
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const APP = '/files?files=old&a=atlas.00a1&ap=%2Fsrv%2Fapp';
const paneA = (page: Page) => page.getByRole('region', { name: strings['pane.a'] });
const paneB = (page: Page) => page.getByRole('region', { name: strings['pane.b'] });
const rows = (page: Page) => paneA(page).locator('tbody tr');

// Every axe finding fails, the pane picker's Label in Name (label-content-name-mismatch) included. (The kit table's
// Row actions header carries visually hidden text, so empty-table-header is checked too.)
async function axeClean(page: Page) {
  const r = await new AxeBuilder({ page }).include('#hub-main').analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)}`).join(' | ')}`)).toEqual([]);
}
async function choose(page: Page, label: string) {
  await page.getByRole('radiogroup', { name: strings['view.label'] }).getByRole('radio', { name: label }).click();
}

test('one pane by default; Two panes is remembered across a reload; axe finds nothing', async ({ page }) => {
  test.setTimeout(90_000); // three loads, two reloads and an axe pass; the 30 s default runs out under host load
  await gotoHub(page, APP);
  await expect(rows(page).first()).toBeVisible();
  await expect(paneB(page)).toHaveCount(0);
  await axeClean(page);

  await expect(page.getByRole('radio', { name: strings['view.one'] })).toHaveAttribute('aria-checked', 'true');
  await choose(page, strings['view.two']);
  await expect(paneB(page)).toBeVisible();
  await expect(page).toHaveURL(/[?&]panes=two/);
  await axeClean(page);

  // The remembered choice: an address that names no mode opens two panes after a reload.
  await gotoHub(page, APP);
  await expect(rows(page).first()).toBeVisible();
  await expect(paneB(page)).toBeVisible();

  // The address still wins: a link saying one pane opens one (without changing what is remembered); One picked on the
  // toggle is remembered in turn. A radio sends nothing for the choice already shown, so it is picked from Two.
  await gotoHub(page, `${APP}&panes=one`);
  await expect(rows(page).first()).toBeVisible();
  await expect(paneB(page)).toHaveCount(0);
  await choose(page, strings['view.two']);
  await expect(paneB(page)).toBeVisible();
  await choose(page, strings['view.one']);
  await expect(paneB(page)).toHaveCount(0);
  await gotoHub(page, APP);
  await expect(rows(page).first()).toBeVisible();
  await expect(paneB(page)).toHaveCount(0);
});

// The rows pass under the path, the search line and the column heading, which stay: in one folder, in each of two, as icons (no
// heading), and with the folders or the columns beside them. A low window keeps the path alone, a phone nothing.
const MEDIA = '/files?a=atlas.00a1&ap=%2Fsrv%2Fmedia';
/** Every folder in sight that is longer than its room, scrolled far down: what of its top can still be seen and pressed, and how many
 *  points above the end of it show a row. */
const scrolledDown = (page: Page) => page.evaluate(async () => {
  const all = [];
  for (const box of document.querySelectorAll<HTMLElement>('[data-files-desk] [data-scroll-box]')) {
    if (box.getBoundingClientRect().width === 0) continue;
    let around = box.parentElement;
    while (around && (!/auto|scroll/.test(getComputedStyle(around).overflowY) || around.scrollHeight <= around.clientHeight + 1)) around = around.parentElement;
    if (!around) continue;
    around.scrollTop = 600;
    await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
    const edge = around.getBoundingClientRect().top;
    // In sight: the point in its middle is its own, nothing lies over it.
    const end = (e: Element | null | undefined) => {
      const r = e?.getBoundingClientRect();
      const on = r && r.height > 2 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return r && on && e?.contains(on) ? r.bottom - edge : 0;
    };
    const shown = (e: Element) => e.getBoundingClientRect().height > 2;
    const path = end([...box.closest('section')!.querySelectorAll('button')].find(shown));
    const search = end(box.parentElement!.querySelector('input'));
    const heading = end([...box.querySelectorAll('thead th')].filter(shown)[1]);
    const beside = [...box.closest('[data-pin-scope]')?.querySelectorAll('[data-folder-tree], [data-columns]') ?? []].filter(shown).map((e) => Math.round(e.getBoundingClientRect().top - edge - search));
    const r = box.getBoundingClientRect();
    let rows = 0;
    for (let y = 1; y < Math.max(path, search, heading) - 1; y++) if (document.elementFromPoint(r.left + r.width / 2, edge + y)?.closest('tbody')) rows++;
    all.push({ down: around.scrollTop > 300, path: path > 0, search: search > 0, heading: heading > 0, rows, beside: beside.every((d) => Math.abs(d) < 24) ? beside.length : 'not level' });
  }
  return all;
});
const open = async (page: Page, q = '') => { await gotoHub(page, `${MEDIA}${q}`); await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 20_000 }); };

const ALL = { down: true, path: true, search: true, heading: true, rows: 0, beside: 0 };
for (const [what, width, height, q, press, stays] of [
  ['one folder', 1440, 900, '', null, [ALL]],
  ['a narrower window', 1024, 768, '', null, [ALL]],
  ['each of two folders', 1440, 900, '&b=atlas.00a1&bp=%2Fsrv%2Fmedia&panes=two', null, [ALL, ALL]],
  ['a folder as icons', 1440, 700, '', 'Icons', [{ ...ALL, heading: false }]],
  ['a folder in columns', 1440, 900, '', 'Columns', [{ ...ALL, beside: 1 }]],
  ['a folder beside the tree', 1440, 900, '', 'Show folders', [{ ...ALL, beside: 1 }]],
  ['a window of 1071', 1071, 800, '', null, [ALL]],
  ['a low window', 1440, 560, '', null, [{ ...ALL, search: false, heading: false }]],
  ['a phone (nothing)', 390, 844, '', null, [{ ...ALL, path: false, search: false, heading: false }]],
] as const) {
  test(`the top of ${what} stays while the rows scroll under it`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, q);
    if (press) await page.getByRole(press === 'Show folders' ? 'button' : 'radio', { name: press, exact: true }).click();
    await expect.poll(() => scrolledDown(page)).toEqual(stays);
  });
}

for (const [what, at, state] of [['a folder', MEDIA, undefined], ['a folder of 2,000 files', '/files?a=atlas.00a1&ap=%2Fhome%2Fada%2Fprojects', 'bigFolder']] as const) {
  test(`a row of ${what} reached with the keys stands below what stays`, async ({ page }) => {
    test.setTimeout(90_000); // 18 keys, each looked at
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, at, state ? { state } : {});
    const row = page.locator('tbody tr[data-row-id]');
    await row.nth(20).focus();
    for (let i = 0; i < 18; i++) {
      await page.keyboard.press('ArrowUp');
      await expect.poll(() => page.evaluate(() => {
        const on = document.activeElement?.closest('tr'), heading = on?.closest('table')?.querySelector('thead th');
        return on && heading ? on.getBoundingClientRect().top - heading.getBoundingClientRect().bottom : -999;
      })).toBeGreaterThanOrEqual(-1);
    }
  });
}

/** Whether what has the focus can be seen (of a checkbox its drawn box, the input has no size): the point in its middle is its own. */
const focusSeen = (page: Page) => page.evaluate(() => {
  const on = document.activeElement?.closest('label') ?? document.activeElement, r = on?.getBoundingClientRect();
  const top = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return Boolean(on && top && (on.contains(top) || top.contains(on)));
});

test('the heading and the search line of a low window come out from under the path when a key reaches them', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 560 });
  await open(page);
  // The heading and the search line stand under the path, the first row just below it.
  await page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('[data-files-desk] tbody tr[data-row-id]')!;
    const path = row.closest('section')!.querySelector('button')!;
    let around = row.parentElement;
    while (around && (!/auto|scroll/.test(getComputedStyle(around).overflowY) || around.scrollHeight <= around.clientHeight + 1)) around = around.parentElement;
    around!.scrollTop += row.getBoundingClientRect().top - path.getBoundingClientRect().bottom - 20;
    row.focus({ preventScroll: true });
  });
  let inTable = 0;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab');
    if (!await page.evaluate(() => Boolean(document.activeElement?.closest('[data-pinned]')))) break;
    inTable++;
    await expect.poll(() => focusSeen(page)).toBe(true);
  }
  expect(inTable).toBeGreaterThan(3);
});

test('a row with the focus is still seen when a low window grows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 560 });
  await open(page);
  await page.locator('tbody tr[data-row-id]').nth(30).focus();
  for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowUp');
  await expect.poll(() => focusSeen(page)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 700 });
  await expect(page.locator('[data-files-desk] [data-pinned] > :first-child').first()).toBeAttached();
  await expect.poll(() => focusSeen(page)).toBe(true);
});

for (const [what, width] of [['a wide window', 1440], ['a window of 1071', 1071]] as const) {
  test(`another search or order half way down begins at its first row in ${what}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const first = page.locator('tbody tr[data-row-id]').first();
    const room = () => first.evaluate((row) => {
      const r = row.getBoundingClientRect();
      const on = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(on && row.contains(on));
    });
    await scrolledDown(page);
    expect(await room()).toBe(false);
    await page.locator('[data-files-desk] input[type="search"], [data-files-desk] [role="searchbox"]').first().fill('photo-0');
    await expect.poll(room).toBe(true);
    await scrolledDown(page);
    expect(await room()).toBe(false);
    await page.locator('thead').getByRole('button', { name: /^Name/ }).click();
    await expect.poll(room).toBe(true);
  });
}

test('a window made narrow as a phone and wide again half way down has its top back', async ({ page }) => {
  await page.setViewportSize({ width: 1071, height: 800 });
  await open(page);
  await expect.poll(() => scrolledDown(page)).toEqual([ALL]);
  await page.setViewportSize({ width: 500, height: 800 });
  await expect.poll(() => scrolledDown(page)).toEqual([{ ...ALL, path: false, search: false, heading: false }]);
  await page.setViewportSize({ width: 1071, height: 800 });
  await expect.poll(() => scrolledDown(page)).toEqual([ALL]);
});

test('Back to another order of the same folder keeps its place',async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await scrolledDown(page);
  const place = () => page.locator('[data-files-desk] [data-scroll-box]').first().evaluate((box) => Math.round(box.getBoundingClientRect().top));
  const was = await place();
  await page.waitForTimeout(300); // the router notes a scroll at most every 100 ms
  await page.evaluate((at) => { location.hash = at; }, `#${MEDIA}&asort=-name`);
  await expect(page.locator('tbody tr[data-row-id]').first()).toContainText('photo-120');
  await page.goBack();
  await expect(page.locator('tbody tr[data-row-id]').first()).toContainText('photo-001');
  await expect.poll(place).toBe(was);
});
