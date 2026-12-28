// Playwright: the New schedule window in a real browser. The keyboard starts in its one box; the time in the words is read and stands
// on the When chip and on the side; Create starts a new Agent conversation beside the list, and the window then says what is left. On
// a phone it fits the screen and the side never covers Create. Every other state is vitest: new.window.test.tsx, new.ask.test.tsx.
import { expect, type Page } from '@playwright/test';
import { hubUrl, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

const TASK = 'Every morning at 8, check my backups and tell me if one failed';
const open = async (page: Page, width: number) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.goto(hubUrl('/schedules?edit=new').replace('/?', '/?ask=1&'));
  await page.locator('#hub-main').waitFor();
};
const win = (page: Page) => page.getByRole('dialog', { name: strings['new.title'] });

test('desktop: written, its time read, created: the page stays and the window says what is left', async ({ hubPage: page }) => {
  await open(page, 1440);
  const box = win(page).getByRole('textbox', { name: strings['nw.ai.what'] });
  await expect(box).toBeFocused();
  await page.keyboard.insertText(TASK);
  await expect(win(page).getByRole('button', { name: /^When: Every day at 08:00/ })).toBeVisible({ timeout: 15_000 });
  await expect(win(page).getByText('08:00', { exact: true })).toBeVisible();
  await win(page).getByRole('button', { name: strings['ed.create'] }).click();
  const left = page.getByRole('dialog', { name: strings['nw.wait'] });
  await expect(left).toBeVisible({ timeout: 45_000 });
  await expect(left.getByRole('textbox')).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).hash.split('?')[0]).toBe('#/schedules');
});

test('phone: it fits the screen, and Create is in view with the side below the box', async ({ hubPageCoarse: page }) => {
  await open(page, 390);
  // The examples stand only while the box is empty: each is whole on the screen, and none of its words is cut.
  for (const name of [strings['nw.ex.backups'], strings['nw.ex.disk'], strings['nw.ex.logs']]) {
    const example = win(page).getByRole('button', { name: new RegExp(name) });
    await example.scrollIntoViewIfNeeded();
    await expect(example).toBeInViewport({ ratio: 1 });
    // The card's own lines cut themselves (PickCard), so every part inside is asked, and a cut one is named by its words.
    expect(await example.evaluate((b) => [b, ...b.querySelectorAll('*')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)), name).toEqual([]);
  }
  await win(page).getByRole('textbox', { name: strings['nw.ai.what'] }).fill(TASK);
  await expect(win(page).getByRole('button', { name: strings['ed.create'] })).toBeInViewport();
  await noSideScroll(page);
});
