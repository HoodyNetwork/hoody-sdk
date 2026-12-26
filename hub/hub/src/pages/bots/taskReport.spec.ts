// Playwright, wide and at 390 px: a task's report in the thread (parts/TaskReport.tsx) is folded to a few lines, and opening it
// moves nothing that is being read, also when the thread stood at its end, which it follows otherwise. Folded again it is where
// it was. The keyboard on a control under the fold opens the report.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './parts/TaskReport.strings.en.json';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
// The last report of the fixture, on screen when the thread opens at its end; and the long one above it.
const LAST = 705;
const LONG = 702;

const card = (page: Page, seq: number) => page.locator(`#hub-main li[data-seq="${seq}"]`);
const button = (page: Page, seq: number, name: string) => card(page, seq).getByRole('button', { name: new RegExp(`^${name}`) });
/** Where the row's first words stand, how tall its words are in lines, and how far the thread is from its end. */
const measure = (page: Page, seq: number) =>
  page.evaluate((n) => {
    const li = document.querySelector(`#hub-main li[data-seq="${n}"]`)!;
    const report = li.querySelector('[data-task-report]')!;
    const box = report.firstElementChild!;
    let sc: Element = document.scrollingElement!;
    for (let el = li.parentElement; el; el = el.parentElement) if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) { sc = el; break; }
    return { top: li.getBoundingClientRect().top, lines: box.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(box).lineHeight), left: sc.scrollHeight - sc.clientHeight - sc.scrollTop };
  }, seq);

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`opened at the end of the thread, a report grows under what is read, and folds back, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'taskReport' });
    await expect(button(page, LAST, strings['report.showAll'])).toBeVisible();
    await expect.poll(async () => (await measure(page, LAST)).left, 'opened at its end').toBeLessThanOrEqual(1);
    const before = await measure(page, LAST);
    expect(before.lines, 'folded to about five lines').toBeLessThanOrEqual(5.1);
    await button(page, LAST, strings['report.showAll']).click();
    await expect(button(page, LAST, strings['report.showLess'])).toHaveAttribute('aria-expanded', 'true');
    // The thread hears its new size a frame later, and a thread that follows its end scrolls then: measured after that.
    await page.waitForTimeout(300);
    const open = await measure(page, LAST);
    expect(open.lines, 'whole').toBeGreaterThan(before.lines + 2);
    expect(Math.abs(open.top - before.top), 'nothing read has moved').toBeLessThanOrEqual(1);
    expect(open.left, 'the new lines are under it').toBeGreaterThan(20);
    await noSideScroll(page);
    await button(page, LAST, strings['report.showLess']).click();
    await page.waitForTimeout(300);
    const folded = await measure(page, LAST);
    expect(Math.abs(folded.top - before.top), 'folded, it stands where it stood').toBeLessThanOrEqual(1);
    expect(folded.left, 'and the thread is at its end again').toBeLessThanOrEqual(1);
  });
}

test('the keyboard on a control under the fold opens the report', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, URL, { state: 'taskReport' });
  await expect(button(page, LONG, strings['report.showAll'])).toBeAttached();
  // The code block's Copy, far under the fifth line.
  await card(page, LONG).locator('[data-task-report] pre').locator('xpath=ancestor::*[.//button][1]').getByRole('button').first().focus();
  await expect(button(page, LONG, strings['report.showLess'])).toBeAttached();
});
