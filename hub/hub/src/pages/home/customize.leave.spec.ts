// Playwright: a card is switched in "Customize Home" and the page goes in the same moment (loaded again, another page, the tab
// closed): the choice is there on the next page. The save itself takes longer than that; the note of a page that goes
// (core/cryptStore.ts noteLeaving) carries it. The waits are long: on a busy test computer one load takes a minute or more.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const LONG = { timeout: 200_000 };
const AT = '/home?customize=1';
const first = (page: Page) => page.getByRole('dialog', { name: strings['customize.title'] }).getByRole('switch').first(); // reason: the first card, the one pressAndGo switches
const notes = async (page: Page) =>
  (await page.context().storageState()).origins.flatMap((o) => o.localStorage).filter((e) => e.name.startsWith('hub.v3.left.')).length;

/** Switches the first card and leaves in the same task, so that nothing of the save can have ended. */
const pressAndGo = (page: Page, how: 'reload' | 'away') =>
  page.evaluate((way) => {
    setTimeout(() => {
      document.querySelector<HTMLInputElement>('[role="dialog"] [role="switch"]')!.click();
      if (way === 'reload') location.reload(); else location.href = '/auth/favicon.svg';
    }, 30);
  }, how);

for (const how of ['reload', 'away', 'close'] as const)
  test(`a card switched as the page goes (${how}) stays as chosen, three times in a row`, async ({ page, context }) => {
    test.setTimeout(900_000);
    let tab = page;
    await gotoHub(tab, AT);
    for (let i = 0; i < 3; i++) {
      await expect(first(tab)).toBeVisible(LONG);
      const was = await first(tab).isChecked();
      if (how === 'close') {
        await tab.evaluate(() => { document.querySelector<HTMLInputElement>('[role="dialog"] [role="switch"]')!.click(); });
        const next = await context.newPage();
        await tab.close({ runBeforeUnload: true });
        tab = next;
        await gotoHub(tab, AT);
      } else {
        const gone = tab.waitForEvent('load', LONG);
        await pressAndGo(tab, how);
        await gone;
        if (how === 'away') await gotoHub(tab, AT);
      }
      await expect(first(tab)).toBeVisible(LONG);
      await expect(first(tab), `try ${i + 1}`).toBeChecked({ checked: !was, ...LONG });
    }
    await expect.poll(() => notes(tab), { ...LONG, message: 'notes left in the browser' }).toBe(0);
  });
