// Playwright: on Computer › Connect the SSH section's key row takes the section's whole width, and the two other ways in
// (the command line, the public gateway) share it: two equal parts side by side where the detail is wide (1440 with the
// computer list hidden (\), 1920), one below the other, each the section wide, on a phone. Nothing sits alone in a half
// row. Layout needs a real browser.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

async function parts(page: Page, hideList = false) {
  await gotoHub(page, '/computers?sel=atlas.00a1&tab=connect');
  const section = page.locator('section#connect-ssh');
  await section.getByRole('heading', { name: strings['ssh.gateway.title'] }).waitFor({ timeout: 15_000 });
  if (hideList) {
    const before = await section.evaluate((sec) => sec.getBoundingClientRect().width);
    await page.keyboard.press('Backslash');
    await expect.poll(() => section.evaluate((sec) => sec.getBoundingClientRect().width)).toBeGreaterThan(before + 100);
  }
  return section.evaluate((sec) => {
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, width: r.width }; };
    // Each way in is a part of the section (a section of its own), in a box that holds its padding.
    const ways = [...sec.querySelectorAll('section')].map((e) => box(e.parentElement!));
    return { section: box(sec), key: box(sec.querySelector('dl')!), ways };
  });
}
type Parts = Awaited<ReturnType<typeof parts>>;

const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(3);

/** The key row runs edge to edge, and there are two ways in of the same width. */
const whole = (p: Parts): readonly [Parts['key'], Parts['key']] => {
  near(p.key.width, p.section.width);
  expect(p.ways).toHaveLength(2);
  const [a, b] = p.ways as [Parts['key'], Parts['key']];
  near(a.width, b.width);
  return [a, b];
};

for (const [width, hideList] of [[1440, true], [1920, false]] as const)
  test.describe(`${width} px${hideList ? ', computer list hidden' : ''}`, () => {
    test.use({ viewport: { width, height: 900 } });
    test('the two other ways in stand side by side and fill the section', async ({ page }) => {
      const p = await parts(page, hideList);
      const [a, b] = whole(p);
      near(a.top, b.top);
      near(a.left, p.section.left);
      near(b.left, a.right);
      near(b.right, p.section.right);
    });
  });

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the two other ways in stack, each the section wide', async ({ page }) => {
    const p = await parts(page);
    const [a, b] = whole(p);
    expect(b.top).toBeGreaterThan(a.top + 50);
    near(a.width, p.section.width);
  });
});
