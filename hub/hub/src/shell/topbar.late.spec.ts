import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

test('AI and the rightmost bell stay put during a press while Skills / SDK arrives', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  let requested = false;
  const part = /\/guide\/parts\/TopBarLinks\.tsx(?:\?.*)?$/;
  await page.route(part, async (route) => {
    requested = true;
    await held;
    await route.continue();
  });
  try {
    await gotoHub(page, '/home');
    const person = page.locator('[data-hub-sidebar]').getByRole('button', { name: new RegExp(strings['top.account']) });
    await person.click();
    await expect.poll(() => requested).toBe(true);
    await page.keyboard.press('Escape');
    await expect(person).not.toHaveAttribute('aria-expanded', 'true');
    const bar = page.locator('[data-hub-shell] > header');
    const buttons = bar.getByRole('button');
    const end = buttons.last();
    const ai = buttons.nth(-2);
    await expect(end).toHaveAccessibleName(new RegExp('^' + strings['top.notifications']));
    await expect(ai).toHaveAccessibleName(strings['top.ask']);
    const aiBefore = await ai.boundingBox();
    const before = await end.boundingBox();
    if (!before || !aiBefore) throw new Error('Missing bell or AI button');
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    const arrived = page.waitForResponse(part);
    release();
    await (await arrived).finished();
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    expect(await end.boundingBox()).toEqual(before);
    expect(await ai.boundingBox()).toEqual(aiBefore);
    await expect(bar.locator('[data-hub-topbar-part]')).toHaveCount(0);
    await page.mouse.up();
    await expect(page).toHaveURL(/\/notifications(?:[/?#]|$)/);
  } finally {
    release();
  }
});
