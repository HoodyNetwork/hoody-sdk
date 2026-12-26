// Guide Connect's ways to connect (a list with icons) and their panel stand side by side with no frame of their own,
// and every kit step code line is a 34 px box with its copy button attached as a 36 px cell. Measured through the real
// page and the kit gallery in both themes; text and code colours keep 4.5:1 on their new fills.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';
import kit2 from '@kit/gallery/kit2.strings.en.json';

type Rgb = [number, number, number, number];
function rgb(c: string): Rgb {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`not a colour: ${c}`);
  const p = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
  return [p[0]!, p[1]!, p[2]!, p[3] ?? 1];
}
function lum([r, g, b]: Rgb): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}
const style = (l: Locator, prop: string) => l.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

async function connect(page: Page, theme: 'light' | 'dark') {
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/guide#connect', { theme });
  const rail = page.getByRole('group', { name: strings['connect.pickDoor'] });
  await expect(rail).toBeVisible();
  const box = rail.locator('xpath=../..'); // the box that holds the list of ways and the panel
  return { rail, box, panel: box.getByRole('region').first() }; // reason: the panel's own region comes before any region inside it
}

/** The first solid background under an element's text. */
const fill = (l: Locator) =>
  l.evaluate((el) => {
    for (let n: Element | null = el; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (/^rgb\([^/]*\)$/.test(c)) return c;
    }
    return 'rgb(255, 255, 255)';
  });

for (const theme of ['light', 'dark'] as const) {
  test.describe(`ways to connect (${theme})`, () => {
    test('the ways and their panel stand side by side with no frame, each way with its icon', async ({ page }) => {
      const { rail, box, panel } = await connect(page, theme);
      const doors = rail.getByRole('button');
      expect(await style(box, 'border-top-width')).toBe('0px');
      expect(await style(box, 'background-color')).toBe('rgba(0, 0, 0, 0)');
      expect(await style(panel, 'background-color')).toBe('rgba(0, 0, 0, 0)');
      // the ways are 176 px wide, a gap stands before the panel, and both begin at one height
      const rb = (await rail.boundingBox())!;
      const qb = (await panel.boundingBox())!;
      expect(Math.round(rb.width)).toBe(176);
      expect(qb.x).toBeGreaterThan(rb.x + rb.width);
      expect(Math.round(qb.y)).toBe(Math.round(rb.y));
      await expect(doors.locator('svg')).toHaveCount(await doors.count());
      // text keeps 4.5:1 on its fill
      for (const way of [rail.locator('[aria-pressed="true"]'), rail.locator('[aria-pressed="false"]').first()]) {
        expect(contrast(rgb(await style(way, 'color')), rgb(await fill(way)))).toBeGreaterThanOrEqual(4.5);
      }
    });

    test('the arrow keys, Home and End pick a way and focus it, and the focused way shows the ring', async ({ page }) => {
      const { rail } = await connect(page, theme);
      const way = (id: 'ai' | 'coding' | 'browser') => rail.getByRole('button', { name: strings[`door.${id}`] });
      const current = rail.locator('[aria-pressed="true"]');
      await current.focus();
      await page.keyboard.press('Home');
      await expect(way('ai')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(way('coding')).toBeFocused();
      await expect(way('coding')).toHaveAttribute('aria-pressed', 'true');
      expect(await style(way('coding'), 'box-shadow')).not.toBe('none');
      await page.keyboard.press('End');
      await expect(way('browser')).toBeFocused();
    });

    test('a refused copy cell keeps its fill on hover', async ({ page }) => {
      await page.setViewportSize({ width: 1350, height: 900 });
      await gotoHub(page, '/_kit?tab=text', { theme });
      const fig = page.getByRole('figure', { name: kit2['code.title'] }).nth(1); // reason: the second specimen is the one with a placeholder step
      await fig.scrollIntoViewIfNeeded();
      const copy = fig.locator('ol > li').nth(1).locator('div:has(> code) > button').first(); // reason: the one copy cell of the placeholder line
      const rest = await style(copy, 'background-color');
      await copy.hover();
      await expect(copy).toHaveAttribute('data-hovered');
      expect(await style(copy, 'background-color'), 'hovered: the refused cell keeps its fill').toBe(rest);
      expect(rest).not.toBe('rgba(0, 0, 0, 0)');
    });

    test('a Guide code line is a 34 px box with its copy cell attached', async ({ page }) => {
      const { panel } = await connect(page, theme);
      await codeLineLook(panel, theme);
    });

    test('a step code line outside the Guide (kit gallery) has the same box', async ({ page }) => {
      await page.setViewportSize({ width: 1350, height: 900 });
      await gotoHub(page, '/_kit?tab=text', { theme });
      const fig = page.getByRole('figure', { name: kit2['code.title'] }).first(); // reason: the gallery shows the code block specimen more than once
      await fig.scrollIntoViewIfNeeded();
      await codeLineLook(fig, theme);
    });
  });
}

async function codeLineLook(scope: Locator, theme: 'light' | 'dark') {
  const line = scope.locator('ol > li').first().locator('div:has(> code)').first();
  const code = line.locator('> code');
  const copy = line.locator('> button').first();
  await expect(line).toBeVisible();
  expect(Math.round((await line.boundingBox())!.height)).toBe(34);
  expect(await style(line, 'border-top-width')).toBe('1px');
  expect(await style(code, 'padding-left')).toBe('12px');
  expect(await style(code, 'padding-right')).toBe('12px');
  // the copy cell: 36 px wide, full inner height, a line on its left, at the right end, always shown
  const lb = (await line.boundingBox())!;
  const cb = (await copy.boundingBox())!;
  expect(Math.round(cb.width)).toBe(36);
  expect(Math.round(cb.height)).toBe(32);
  expect(Math.round(cb.x + cb.width)).toBe(Math.round(lb.x + lb.width - 1));
  expect(await style(copy, 'border-left-width')).toBe('1px');
  expect(await style(copy, 'border-top-left-radius')).toBe('0px');
  expect(await style(copy, 'opacity')).toBe('1');
  // code text keeps 4.5:1 on the line's fill, every coloured run included
  const bg = rgb(await style(line, 'background-color'));
  const colours = await code.evaluate((el) => [el, ...el.querySelectorAll('*')].map((n) => getComputedStyle(n).color));
  for (const c of colours) expect(contrast(rgb(c), bg), c).toBeGreaterThanOrEqual(4.5);
  if (theme === 'light') {
    expect(await style(line, 'background-color')).toBe('rgb(255, 255, 255)');
    expect(await style(line, 'border-top-color')).toBe('rgb(156, 156, 156)');
    expect(await style(copy, 'border-left-color')).toBe('rgb(156, 156, 156)');
    expect(await style(copy, 'background-color')).toBe('rgb(232, 232, 232)');
  }
}

test.describe('ways to connect, coarse pointer', () => {
  test.use({ viewport: { width: 1024, height: 900 }, hasTouch: true, isMobile: true });
  test('a coarse pointer keeps the copy cell at --touch-min', async ({ page }) => {
    await gotoHub(page, '/_kit?tab=text');
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    const fig = page.getByRole('figure', { name: kit2['code.title'] }).first(); // reason: the first of the gallery's code block specimens
    await fig.scrollIntoViewIfNeeded();
    const copy = fig.locator('ol > li').first().locator('div:has(> code) > button').first();
    const b = (await copy.boundingBox())!;
    expect(Math.round(b.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(b.height)).toBeGreaterThanOrEqual(44);
  });
});
