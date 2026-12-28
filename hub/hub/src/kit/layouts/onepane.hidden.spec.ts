// Playwright: a list hidden on a wide window (`\`, ?list=0, the stored fold) does not narrow the open detail where the page
// holds one pane only: at 390 and 800 px the detail is as wide as the page, with the list hidden as without. On a wide
// window the hidden list keeps its columns: the pictures (a page that has them), the grip, the detail. Real layout, so a real browser.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const BOT = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief'; // pictures for its rows: a strip while the list is hidden
const SCRIPT = '/scripts?sel=atlas.00a1~daily-digest.ts'; // no pictures: the grip only

/** The split's drawn columns and the detail's width, by what stays the same in every build (class names are hashed). */
async function panes(page: Page) {
  await page.locator('#hub-main h2[data-hub-title]').first().waitFor();
  return page.evaluate(() => {
    const ld = [...document.querySelectorAll<HTMLElement>('#hub-main *')].find((el) => getComputedStyle(el).containerName.split(' ').includes('ldpage'));
    const split = [...(ld?.children ?? [])].find((el) => getComputedStyle(el).display === 'grid' && el.querySelector('h2[data-hub-title]'));
    const detail = [...(split?.children ?? [])].find((el) => el.querySelector('h2[data-hub-title]'));
    if (!split || !detail) throw new Error('no list/detail split');
    return {
      columns: getComputedStyle(split).gridTemplateColumns.split(' ').map((c) => Math.round(Number.parseFloat(c))),
      split: Math.round(split.getBoundingClientRect().width),
      detail: Math.round(detail.getBoundingClientRect().width),
      strip: !!split.querySelector('[data-list-strip]')?.checkVisibility(),
    };
  });
}

for (const width of [390, 800])
  test(`a Bot fills the page at ${width} with the list hidden by its address`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await gotoHub(page, `${BOT}&list=0`);
    await expect.poll(async () => { const p = await panes(page); return p.split - p.detail; }, { message: 'the detail is as wide as the page' }).toBe(0);
    const p = await panes(page);
    expect(p.columns, JSON.stringify(p)).toHaveLength(1);
    expect(p.detail, JSON.stringify(p)).toBeGreaterThan(300);
    expect(p.strip, 'no pictures of the list beside it').toBe(false);
  });

for (const [name, path, before] of [['a Bot', BOT, [56, 6]], ['a script', SCRIPT, [6]]] as const)
  test(`${name} with Hide list pressed at 1440 fills the page once it is narrow, also when only the browser remembers it, and has its columns back when wide`, async ({ page }) => {
    test.slow(); // reason: the page is loaded twice
    const wide = async () => {
      await expect.poll(async () => (await panes(page)).columns.slice(0, -1), { message: 'the hidden list\'s columns' }).toEqual([...before]);
      const p = await panes(page);
      expect(p.strip, JSON.stringify(p)).toBe(before.length === 2);
      expect(p.detail, JSON.stringify(p)).toBe(p.columns.at(-1));
    };
    const fills = async (width: number) => {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(async () => { const p = await panes(page); return p.split - p.detail; }, { message: `the detail is as wide as the page at ${width}` }).toBe(0);
    };
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, path);
    await page.getByRole('button', { name: /^Hide list/ }).click();
    await wide();
    await fills(800);
    await fills(390);
    // The address without list=0: what the browser kept hides the list.
    await gotoHub(page, path);
    await page.reload();
    await fills(390);
    await fills(800);
    await page.setViewportSize({ width: 1440, height: 900 });
    await wide();
  });

test('a detail that takes the list\'s place (a theme\'s `detail: replace`) fills the page at 1440 with the list hidden', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, SCRIPT);
  await page.getByRole('button', { name: /^Hide list/ }).click();
  await expect.poll(async () => (await panes(page)).columns).toHaveLength(2);
  // Only the page's class is set here (its hashed name read from the style sheets): the columns are the CSS's own.
  await page.evaluate(() => {
    const selectors = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).flatMap(function all(r): string[] {
      return [...(r instanceof CSSStyleRule ? [r.selectorText] : []), ...('cssRules' in r ? [...(r.cssRules as CSSRuleList)].flatMap(all) : [])];
    });
    const ld = [...document.querySelectorAll<HTMLElement>('#hub-main *')].find((el) => getComputedStyle(el).containerName.split(' ').includes('ldpage'));
    const name = selectors.map((s) => /^\.([\w-]*replace[\w-]*)\.[\w-]*hasDetail/.exec(s)?.[1]).find(Boolean);
    if (!ld || !name) throw new Error('no page or no replace class');
    ld.classList.add(name);
  });
  const p = await panes(page);
  expect(p.columns, JSON.stringify(p)).toHaveLength(1);
  expect(p.detail, JSON.stringify(p)).toBe(p.split);
});
