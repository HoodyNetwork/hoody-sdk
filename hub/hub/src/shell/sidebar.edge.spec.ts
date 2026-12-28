// Playwright: the sidebar's brand row and end edge. Collapse is one small button at the end of the brand row, always
// shown; in the rail Expand has a band of its own under that row. The edge itself is a resize handle (kit
// PaneSeparator) whose width the grid draws and this browser remembers; dragged under the snap point it is the rail.
// (API's place in the main list: pages/api/nav.spec.ts.)
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const nav = (page: Page) => page.getByRole('navigation', { name: strings['nav.label'] });
const navWidth = (page: Page) => nav(page).evaluate((el) => Math.round(el.getBoundingClientRect().width));

/** The brand row is the top bar's height, whatever that is in this window. */
const barHeight = async (page: Page) => (await page.getByRole('banner').boundingBox())!.height;

test('the collapse button: always shown in the brand row, clear of the lockup and the edge; it collapses and expands', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/home');
  const collapse = nav(page).getByRole('button', { name: strings['nav.collapse'], exact: true });
  await page.mouse.move(800, 450); // reason: the pointer starts at 0,0, which is on the sidebar
  await expect(collapse.locator('xpath=..'), 'shown without the pointer near it').toHaveCSS('opacity', '1');
  const box = (await collapse.boundingBox())!;
  const side = (await nav(page).boundingBox())!;
  const art = (await nav(page).locator('[data-brand-mark="sm"] > svg').boundingBox())!;
  expect(box.width, 'a 24 px button with a mouse').toBe(24);
  expect(Math.abs(box.y + box.height / 2 - (side.y + (await barHeight(page)) / 2)), 'in the middle of the brand row').toBeLessThanOrEqual(1);
  expect(box.x, 'after the lockup').toBeGreaterThan(art.x + art.width);
  expect(box.x + box.width, 'before the edge, which resizes').toBeLessThan(side.x + side.width - 4);
  // Both halves are the button's: neither the lockup nor the resize handle takes a press on it.
  for (const dx of [-10, 10]) {
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? null, { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 });
    expect(hit, `the point ${dx} px from its middle`).toBe(strings['nav.collapse']);
  }
  await collapse.click();
  await expect.poll(() => navWidth(page)).toBe(56);
  await nav(page).getByRole('button', { name: strings['nav.expand'], exact: true }).click();
  await expect.poll(() => navWidth(page)).toBe(240);
});

test('the edge resizes the sidebar, the width is remembered; under the snap point it is the rail', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/home');
  const edge = page.getByRole('separator', { name: strings['nav.resize'] });
  const drag = async (to: number) => {
    const b = (await edge.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, 600);
    await page.mouse.down();
    await page.mouse.move(to, 600, { steps: 6 });
    await page.mouse.up();
  };
  const near = (w: number, to: number) => Math.abs(w - to) <= 1; // the grab point is the handle's middle, half a pixel either way
  expect(await navWidth(page)).toBe(240);
  await drag(320);
  await expect.poll(async () => near(await navWidth(page), 320)).toBe(true);
  const dragged = await navWidth(page);
  await expect(edge).toHaveAttribute('aria-valuenow', String(dragged));
  // the page beside it starts where the sidebar ends
  const main = (await page.locator('#hub-main').boundingBox())!;
  expect(Math.round(main.x)).toBeGreaterThanOrEqual(dragged);
  await page.reload();
  await page.locator('#hub-main').waitFor();
  await expect.poll(() => navWidth(page)).toBe(dragged);
  await drag(90);
  await expect.poll(() => navWidth(page)).toBe(56);
  await expect(nav(page).getByRole('button', { name: strings['nav.expand'], exact: true })).toHaveCount(1);
  await edge.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => navWidth(page)).toBe(240);
});

// The top-left Hoody Hub lockup. At 1350 px the 32 px mark sits 20 px in from the sidebar's start, the words follow it in
// the one drawing, and its row is level with the top bar and as high; the words draw in the place's ink and stay in the
// page as hidden text. Collapsed (56 px), the mark alone, the name still there.
const MARK = 32;
for (const theme of ['light', 'dark'] as const) {
  test(`the Hoody Hub lockup at 1350 px, ${theme}: mark at x 20, 32 px tall, the words after it; the rail keeps the mark`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1350, height: 900 });
    await gotoHub(page, '/home', { theme });
    const side = (await nav(page).boundingBox())!;
    const brand = nav(page).locator('[data-brand-mark="sm"]');
    const row = brand.locator('xpath=..');
    const art = brand.locator('svg');
    await expect(art).toHaveAttribute('aria-hidden', 'true');
    await expect(art).toHaveAttribute('focusable', 'false');
    const square = (await art.locator('path').first().boundingBox())!; // reason: the square is the art's first path
    const words = (await art.locator('g').boundingBox())!;
    const whole = (await art.boundingBox())!;
    const near = (a: number, b: number) => Math.abs(a - b) <= 0.1;
    expect(near(square.x - side.x, 20), `mark x ${square.x - side.x}`).toBe(true);
    expect(near(square.width, MARK) && near(square.height, MARK), `mark ${square.width} × ${square.height}`).toBe(true);
    expect(near(whole.height, MARK), `art height ${whole.height}`).toBe(true);
    expect(near(whole.width, (332.54333333 * MARK) / 64), `art width ${whole.width}`).toBe(true);
    // The words' own box starts at their H, a third of the mark after it (within half a pixel of glyph edges).
    expect(Math.abs(words.x - (square.x + square.width + MARK / 3)), `words x ${words.x - side.x}`).toBeLessThanOrEqual(0.5);
    // The row is the top bar's height and level with it.
    const bar = (await page.getByRole('banner').boundingBox())!;
    const r = (await row.boundingBox())!;
    expect(r.height).toBeCloseTo(bar.height, 0);
    expect(Math.abs(r.y - bar.y)).toBeLessThanOrEqual(0.5);
    await expect(row.locator('.hxSrOnly')).toHaveText('Hoody Hub');
    // Ink of the place: the header text colour in each theme, and the h is see-through (evenodd).
    await expect(art.locator('path').first()).toHaveAttribute('fill-rule', 'evenodd'); // reason: the square
    const [ink, headerInk] = [await brand.evaluate((el) => getComputedStyle(el).color), await page.getByRole('banner').evaluate((el) => getComputedStyle(el).color)];
    expect(ink).toBe(headerInk);
    // Collapsed: the mark alone, as large, its name still hidden text in the row.
    await nav(page).hover({ position: { x: 100, y: 300 } });
    await nav(page).getByRole('button', { name: strings['nav.collapse'], exact: true }).click();
    await expect.poll(() => navWidth(page)).toBe(56);
    await expect(art).toHaveAttribute('viewBox', '0 0 64 64');
    await expect(art.locator('g')).toHaveCount(0);
    const m = (await art.boundingBox())!;
    expect(near(m.width, MARK) && near(m.height, MARK)).toBe(true);
    await expect(row.locator('.hxSrOnly')).toHaveText('Hoody Hub');
  });
}

test.describe('a touch screen', () => {
  test.use({ viewport: { width: 1440, height: 768 }, hasTouch: true, isMobile: true }); // 1280 and wider: expanded by default

  /** What a press at (x, y) lands on: the resize handle, a nav link (its href), or another button's name. */
  const at = (page: Page, x: number, y: number) =>
    page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      if (el?.closest('[role="separator"]')) return 'handle';
      const a = el?.closest('a[href]');
      if (a) return a.getAttribute('href');
      return el?.closest('button')?.getAttribute('aria-label') ?? `${el?.tagName}.${el?.className}`;
    }, { x, y });

  test('expanded: the 44 px handle is all handle, the rows keep the rest; the 44 px button is in the brand row', async ({ page }) => {
    test.setTimeout(90_000);
    await gotoHub(page, '/home');
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'the run emulates a coarse pointer').toBe(true);
    const side = (await nav(page).boundingBox())!;
    const edge = (await page.getByRole('separator', { name: strings['nav.resize'] }).boundingBox())!;
    expect(Math.round(edge.width)).toBe(44);
    expect(Math.abs(edge.x + edge.width / 2 - (side.x + side.width))).toBeLessThanOrEqual(1);
    const end = side.x + side.width;
    const row = (await nav(page).getByRole('group').first().getByRole('link').first().boundingBox())!; // reason: the main list's first row
    const href = await nav(page).getByRole('group').first().getByRole('link').first().getAttribute('href'); // reason: the same row
    const y = row.y + row.height / 2;
    // across the whole handle, on a row's height, a press resizes; just inside it, the row
    for (const dx of [-20, -12, -2, 2, 12, 20]) expect(await at(page, end + dx, y), `${dx} px from the edge`).toBe('handle');
    expect(await at(page, end - 24, y)).toBe(href);
    // the button: drawn small, its press area 44 px (its holder), inside the brand row (the top bar's height), its own area
    const collapse = nav(page).getByRole('button', { name: strings['nav.collapse'], exact: true });
    const holder = collapse.locator('xpath=..');
    await expect(holder).toHaveCSS('opacity', '1');
    const b = (await holder.boundingBox())!;
    expect(Math.round(b.width)).toBe(44);
    expect(Math.round(b.height)).toBe(44);
    expect(b.x + b.width).toBeLessThanOrEqual(end + 0.5);
    expect(b.y).toBeGreaterThanOrEqual(side.y - 0.5);
    expect(b.y + b.height).toBeLessThanOrEqual(side.y + (await barHeight(page)) + 0.5);
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    for (const dy of [-21, 0, 21]) expect(await at(page, cx, cy + dy), `${dy} px from its centre`).toBe(strings['nav.collapse']);
  });

  test('a drag that crosses into the rail and back before it ends is the sidebar again (the handle stays while it lasts)', async ({ page }) => {
    test.setTimeout(90_000);
    await gotoHub(page, '/home');
    const edge = page.getByRole('separator', { name: strings['nav.resize'] });
    const b = (await edge.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, 600);
    await page.mouse.down();
    await page.mouse.move(90, 600, { steps: 6 });
    await expect.poll(() => navWidth(page)).toBe(56);
    // still drawn while the drag lasts: a hidden handle can lose its pointer (Chromium keeps it; the spec lets go)
    await expect(edge).toBeVisible();
    await page.mouse.move(300, 600, { steps: 6 });
    await expect.poll(async () => Math.abs((await navWidth(page)) - 300) <= 1).toBe(true);
    await page.mouse.up();
    await expect(edge).toBeVisible();
    // released in the rail, the handle goes
    await page.mouse.move((await edge.boundingBox())!.x + 22, 600);
    await page.mouse.down();
    await page.mouse.move(90, 600, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => navWidth(page)).toBe(56);
    await expect(edge).toBeHidden();
  });

  test('rail: no handle, the mark in the brand row, the expand button in its own band under it, every row whole', async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => { try { window.localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: true })); } catch { /* none */ } });
    await gotoHub(page, '/home');
    await expect.poll(() => navWidth(page)).toBe(56);
    await expect(page.getByRole('separator', { name: strings['nav.resize'] })).toBeHidden();
    const side = (await nav(page).boundingBox())!;
    const bar = await barHeight(page);
    // The rail keeps the mark, centred in the brand row, its name hidden text.
    const mark = nav(page).locator('[data-brand-mark="sm"] > svg');
    await expect(mark).toBeVisible();
    await expect(mark).toHaveAttribute('viewBox', '0 0 64 64');
    const m = (await mark.boundingBox())!;
    expect(Math.round(m.width)).toBe(MARK);
    expect(Math.abs(m.x + m.width / 2 - (side.x + side.width / 2))).toBeLessThanOrEqual(1);
    expect(Math.abs(m.y + m.height / 2 - (side.y + bar / 2))).toBeLessThanOrEqual(1);
    await expect(nav(page).locator('[data-brand-mark="sm"]').locator('xpath=..').locator('.hxSrOnly')).toHaveText('Hoody Hub');
    // Expand: its 44 px holder a small step (4 px) under the brand row, inside the rail, above the groups' scroller.
    const expand = nav(page).getByRole('button', { name: strings['nav.expand'], exact: true });
    const b = (await expand.locator('xpath=..').boundingBox())!;
    expect(Math.round(b.width)).toBe(44);
    expect(Math.round(b.height)).toBe(44);
    expect(b.x).toBeGreaterThanOrEqual(side.x - 0.5);
    expect(b.x + b.width).toBeLessThanOrEqual(side.x + side.width + 0.5);
    expect(Math.abs(b.y - (side.y + bar + 4))).toBeLessThanOrEqual(0.5);
    const groupsTop = await nav(page).evaluate((el) => (Array.from(el.children).find((c) => c.querySelector('[role="group"]')) as HTMLElement).getBoundingClientRect().top);
    expect(b.y + b.height).toBeLessThanOrEqual(groupsTop + 0.5);
    for (const dy of [-21, 0, 21]) expect(await at(page, b.x + b.width / 2, b.y + b.height / 2 + dy), `${dy} px from its middle`).toBe(strings['nav.expand']);
    // every row in view is its link from edge to edge
    const rows = await nav(page).evaluate((el) =>
      Array.from(el.querySelectorAll('[role="group"] a[href]')).map((a) => { const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), x0: r.left + 2, x1: r.right - 2, y: r.top + r.height / 2, h: r.height }; }),
    );
    const scroller = await nav(page).evaluate((el) => (Array.from(el.children).find((c) => c.querySelector('[role="group"]')) as HTMLElement).getBoundingClientRect().toJSON() as DOMRect);
    for (const r of rows.filter((r) => r.y > scroller.top + r.h / 2 && r.y < scroller.bottom - r.h / 2)) {
      expect(await at(page, r.x0, r.y), `${r.href} start`).toBe(r.href);
      expect(await at(page, r.x1, r.y), `${r.href} end`).toBe(r.href);
    }
    await expand.click();
    await expect.poll(() => navWidth(page)).toBe(240);
  });
});

// The phone's More drawer is the same sidebar: the whole lockup, and Rent servers with the Host icon, a 44 px target.
test.describe('a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('More shows the Hoody Hub lockup and Rent servers with the Host icon; Rent opens Bare metal', async ({ page }) => {
    test.setTimeout(90_000);
    await gotoHub(page, '/home');
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'the run emulates a coarse pointer').toBe(true);
    // The button's name says it too when something in More is unread.
    await page.getByRole('navigation', { name: strings['bottom.label'] }).getByRole('button', { name: new RegExp(`^${strings['bottom.more']}(?:,|$)`) }).click();
    const art = nav(page).locator('[data-brand-mark="sm"] > svg');
    await expect(art).toBeVisible();
    await expect(art.locator('g')).toHaveCount(1);
    const rent = nav(page).getByRole('link', { name: strings['nav.rent'], exact: true });
    // The Host icon leads the row; an arrow ends it (the row goes to the server shop).
    await expect(rent.locator('svg')).toHaveCount(2);
    await expect(rent.locator('svg').first().locator('path')).toHaveAttribute('d','M1 1h14v9H1zm2 2v5h10V3zM1 12h9v3H1zm11 0h3v3h-3z');
    expect((await rent.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await rent.click();
    await expect(page).toHaveURL(/#\/billing\?view=servers(?:&|$)/);
    await expect(nav(page)).toBeHidden();
  });
});
