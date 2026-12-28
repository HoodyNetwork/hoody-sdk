// Playwright: the side nav's blocks and lines. Workspace, On <computer> and Account stand 13 px apart with one hairline in
// the middle of each gap, and one hairline above the foot; the computer's block has a frame of its own. Rows have no line.
// All rows share the height the window leaves (Sidebar.module.css --nav-item-h: 26 px at least, 40 at most). Where 26 px
// rows do not all fit, the blocks scroll as one list, the foot stays, and the current page's row is in view. In the rail
// a hairline on the block itself takes the gap line's place. A touch screen keeps its 44 px rows.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const GAP = 13; // 6 px, the hairline, 6 px (--nav-gap)
const PAD = 8; // above and below the blocks, and in the foot (--nav-pad)
/** Rows share a height that is no whole number of pixels, and a scroll place is one: the last row may stand under a pixel off. */
const PX = 1;

const mainNav = (page: Page) => page.getByRole('navigation', { name: strings['nav.label'] });
const collapsed = (page: Page) => page.addInitScript(() => { try { window.localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: true })); } catch { /* none */ } });

/** The nav as drawn. A block's `line` is the hairline in the gap above it, `border` its own top line. */
async function drawn(page: Page) {
  const nav = mainNav(page);
  await expect.poll(() => nav.getByRole('group').count(), 'the three blocks are drawn').toBeGreaterThan(2);
  return nav.evaluate((el) => {
    const scroller = Array.from(el.children).find((c) => c.querySelector('[role="group"]')) as HTMLElement;
    const foot = el.lastElementChild as HTMLElement;
    const sc = scroller.getBoundingClientRect();
    const own = (e: Element) => { const c = getComputedStyle(e); return c.borderTopStyle === 'none' ? 'none' : `${c.borderTopWidth} ${c.borderTopStyle} ${c.borderTopColor}`; };
    const groups = Array.from(scroller.querySelectorAll('[role="group"]')).map((g) => {
      const r = g.getBoundingClientRect();
      const before = getComputedStyle(g, '::before');
      const style = getComputedStyle(g);
      return {
        name: g.getAttribute('aria-label'), top: r.top, bottom: r.bottom, border: own(g), padTop: style.paddingTop,
        line: before.content === 'none' ? 'none' : `${before.height} ${before.backgroundColor}`,
      };
    });
    const rows = Array.from(el.querySelectorAll('li'));
    const heights = rows.map((li) => li.getBoundingClientRect().height);
    const current = el.querySelector('[aria-current="page"]')?.closest('li')?.getBoundingClientRect();
    return {
      width: Math.round(el.getBoundingClientRect().width),
      rule: getComputedStyle(el).borderInlineEndColor,
      groups,
      rowLines: Array.from(new Set(rows.map(own))),
      count: rows.length,
      navRows: Number(getComputedStyle(el).getPropertyValue('--nav-rows')),
      rowH: Math.max(...heights),
      sameHeight: Math.max(...heights) - Math.min(...heights) < 0.5,
      allInWindow: rows.every((li) => { const r = li.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight + 0.5; }),
      scrolls: scroller.scrollHeight > scroller.clientHeight,
      view: { top: sc.top, bottom: sc.bottom },
      current: current ? { top: current.top, bottom: current.bottom } : null,
      foot: { top: foot.getBoundingClientRect().top, bottom: foot.getBoundingClientRect().bottom, line: own(foot), padTop: getComputedStyle(foot).paddingTop },
    };
  });
}

for (const theme of ['light', 'dark'] as const)
  test(`${theme}: one hairline between the blocks and above the foot, none between rows`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1080 });
    await gotoHub(page, '/home', { theme });
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-hx-theme') ?? 'light')).toBe(theme);
    const m = await drawn(page);
    const line = `1px ${m.rule}`;
    const [workspace, computer, account] = m.groups;
    expect(m.groups.length).toBe(3);
    expect([workspace!.line, workspace!.border], 'nothing above the first block').toEqual(['none', 'none']);
    expect([computer!.line, computer!.border], 'the computer block: a hairline above it and a frame').toEqual([line, `1px solid ${m.rule}`]);
    expect([account!.line, account!.border], 'Account: a hairline above it, no frame').toEqual([line, 'none']);
    expect(computer!.top - workspace!.bottom).toBeCloseTo(GAP, 1);
    expect(account!.top - computer!.bottom).toBeCloseTo(GAP, 1);
    expect(m.rowLines, 'no row has a line').toEqual(['none']);
    expect([m.foot.line, m.foot.padTop]).toEqual([`1px solid ${m.rule}`, `${PAD}px`]);
    // Collapse has no row in the foot: it is the small button beside the brand.
    await expect(mainNav(page).locator('xpath=./div[last()]').getByRole('button', { name: strings['nav.collapse'] })).toHaveCount(0);
  });

test('rail: 56 px wide, a hairline over the two later blocks and the foot', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await collapsed(page);
  await gotoHub(page, '/home');
  const m = await drawn(page);
  const line = `1px solid ${m.rule}`;
  expect(m.width).toBe(56);
  expect(m.groups.map((g) => g.border)).toEqual(['none', line, line]);
  expect(m.groups.map((g) => g.line), 'the block line alone, not a second one in the gap').toEqual(['none', 'none', 'none']);
  expect(m.groups.slice(1).map((g) => g.padTop)).toEqual(['12px', '12px']);
  expect(m.rowLines).toEqual(['none']);
  expect([m.foot.line, m.foot.padTop]).toEqual([line, `${PAD}px`]);
});

for (const [height, scrolls] of [[700, true], [900, false], [1080, false], [1300, false]] as const)
  test(`${height} px tall: every row takes the same share of the height${scrolls ? ', the blocks scroll' : ' and is in the window'}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height });
    await gotoHub(page, '/home');
    const m = await drawn(page);
    expect(m.navRows, '--nav-rows is the number of rows drawn').toBe(m.count);
    expect(m.sameHeight, 'the foot rows too').toBe(true);
    expect(m.rowH, 'at least 26 px').toBeGreaterThanOrEqual(26);
    expect(m.rowH, 'at most 40 px').toBeLessThanOrEqual(40);
    expect(m.scrolls).toBe(scrolls);
    expect(m.allInWindow).toBe(!scrolls);
    expect(m.foot.bottom, 'the foot ends at the bottom of the window').toBeCloseTo(height, 0);
    expect(m.foot.top - m.view.bottom, 'the blocks end 8 px above it').toBeCloseTo(PAD, 0);
  });

test('a taller window gives the rows more height, up to 40 px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/home');
  const low = (await drawn(page)).rowH;
  await page.setViewportSize({ width: 1440, height: 1080 });
  const mid = (await drawn(page)).rowH;
  await page.setViewportSize({ width: 1440, height: 1300 });
  expect(mid).toBeGreaterThan(low + 2);
  expect((await drawn(page)).rowH).toBe(40);
});

test('one more row at 900 px tall: the rows give way or the list scrolls, and none is lost under the foot', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/home');
  const before = await drawn(page);
  // One more row in a block and --nav-rows one higher, as Sidebar.tsx would draw it.
  await mainNav(page).evaluate((el, n) => {
    const li = el.querySelector('[role="group"] li + li') as HTMLElement;
    li.parentElement!.append(li.cloneNode(true));
    (el as HTMLElement).style.setProperty('--nav-rows', String(n + 1));
  }, before.count);
  const after = await drawn(page);
  expect(after.count).toBe(before.count + 1);
  expect(after.rowH).toBeLessThan(before.rowH);
  expect(after.rowH).toBeGreaterThanOrEqual(26);
  expect(after.scrolls || after.groups.at(-1)!.bottom <= after.foot.top, 'every row is above the foot, or the list scrolls').toBe(true);
});

/** The current page's row stands whole in the blocks' box. */
async function currentInView(page: Page) {
  const m = await drawn(page);
  return m.current !== null && m.current.top >= m.view.top - PX && m.current.bottom <= m.view.bottom + PX;
}

for (const height of [560, 700])
  test(`${height} px tall: the current page at the end of the nav is in view, the foot at the bottom`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height });
    await gotoHub(page, '/account');
    await expect.poll(() => currentInView(page)).toBe(true);
    const m = await drawn(page);
    expect(m.scrolls).toBe(true);
    expect(m.foot.bottom).toBeCloseTo(height, 0);
    expect(m.foot.top).toBeGreaterThanOrEqual(m.view.bottom);
  });

test('a window made shorter keeps the current page in view', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await gotoHub(page, '/account');
  await expect.poll(() => currentInView(page)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 560 });
  await expect.poll(async () => (await drawn(page)).scrolls, 'the blocks scroll at 560 px').toBe(true);
  await expect.poll(() => currentInView(page)).toBe(true);
});

test.describe('a touch screen', () => {
  test.use({ viewport: { width: 1440, height: 700 }, hasTouch: true, isMobile: true });

  test('rows and the computer switch keep a 44 px touch height', async ({ page }) => {
    await gotoHub(page, '/home');
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'the run emulates a coarse pointer').toBe(true);
    expect((await drawn(page)).rowH).toBe(44);
    const button = (await mainNav(page).locator('[role="group"] > button').boundingBox())!;
    expect(button.height).toBeGreaterThanOrEqual(44);
  });
});

test('the "On <computer>" switch: a row of its own at the top of the frame, all of it its press area, none of it over the first row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await gotoHub(page, '/home');
  const button = mainNav(page).locator('[role="group"] > button');
  await expect(button).toBeVisible();
  const hit = await button.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const at = (y: number) => document.elementFromPoint(r.left + r.width / 2, y)?.closest('button') === el;
    const row = el.parentElement!.querySelector('li')!.getBoundingClientRect();
    return { h: r.height, top: at(r.top + 1), bottom: at(r.bottom - 1), row: at(row.top + 1), overlap: r.bottom - row.top };
  });
  expect(hit).toMatchObject({ top: true, bottom: true, row: false });
  expect(hit.h).toBeGreaterThanOrEqual(32);
  expect(hit.overlap).toBeLessThanOrEqual(0.5);
});

for (const rail of [false, true])
  test(`${rail ? 'rail' : 'sidebar'}, 1300 px tall: Account at the bottom just above the foot, the free space above it`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1300 });
    if (rail) await collapsed(page);
    await gotoHub(page, '/home');
    const m = await drawn(page);
    const [first, before, account] = m.groups;
    expect(account!.name).toBe(strings['nav.group.account']);
    expect(first!.top, 'Workspace stays at the top').toBeCloseTo(m.view.top, 0);
    expect(m.scrolls).toBe(false);
    expect(Math.abs(m.view.bottom - account!.bottom), 'Account ends the blocks').toBeLessThanOrEqual(PX);
    expect(account!.top - before!.bottom, 'the free space').toBeGreaterThan(GAP + 40);
  });

test('short window: Account follows On <computer> in the one scrolling list, and its last row comes whole above the foot', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await gotoHub(page, '/home');
  const m = await drawn(page);
  expect(m.scrolls).toBe(true);
  expect(m.groups[2]!.top - m.groups[1]!.bottom, 'no free space between them').toBeCloseTo(GAP, 0);
  const last = mainNav(page).getByRole('group', { name: strings['nav.group.account'] }).getByRole('listitem').last();
  await last.evaluate((el) => { const s = el.closest('[role="group"]')!.parentElement!; s.scrollTop = s.scrollHeight; });
  const row = (await last.boundingBox())!;
  expect(row.y).toBeGreaterThanOrEqual(m.view.top);
  expect(row.y + row.height).toBeLessThanOrEqual(m.view.bottom + PX);
});

// The phone's More drawer is the same nav in two columns, so its 44 px rows fit a usual phone; on a short one they scroll.
for (const [height, scrolls] of [[640, true], [844, false], [1400, false]] as const)
  test.describe(`the phone drawer, 390x${height}`, () => {
    test.use({ viewport: { width: 390, height }, hasTouch: true, isMobile: true });

    test(`Account is the last block, ${scrolls ? 'at the end of the scrolling list' : 'just above the foot, and nothing scrolls'}`, async ({ page }) => {
      await gotoHub(page, '/home');
      // The button's name says it too when something in More is unread.
      const more = page.getByRole('navigation', { name: strings['bottom.label'] }).getByRole('button', { name: new RegExp(`^${strings['bottom.more']}(?:,|$)`) });
      await more.click();
      await expect(more).toHaveAttribute('aria-expanded', 'true');
      const m = await drawn(page);
      const [, before, account] = m.groups;
      expect(account!.name).toBe(strings['nav.group.account']);
      expect(m.rowH).toBe(44);
      expect(m.scrolls).toBe(scrolls);
      expect(m.foot.bottom).toBeLessThanOrEqual(height + 0.5);
      if (scrolls) {
        expect(account!.top - before!.bottom, 'no free space between them').toBeCloseTo(GAP, 0);
        const last = mainNav(page).getByRole('group', { name: strings['nav.group.account'] }).getByRole('listitem').last();
        await last.scrollIntoViewIfNeeded();
        const row = (await last.boundingBox())!;
        expect(row.y + row.height, 'its last row comes above the foot').toBeLessThanOrEqual(m.foot.top + PX);
      } else {
        expect(m.view.bottom - account!.bottom, 'only the 12 px padding under it').toBeCloseTo(12, 0);
      }
    });
  });
