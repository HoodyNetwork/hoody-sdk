// Playwright: a form of a Bot's link, half filled in, then the browser's Back, then "Keep editing": the form and its words stay,
// whichever way the form was reached. Back once more, and Discard closes it.
//   button    the page's own button
//   bookmark  the Hub is open, and its address is changed to the form's (a bookmark or a link opened in the same tab, or typed)
//   visited   as bookmark, after two other pages of the Hub were visited in this tab
// The page loaded again with the form open is words.reload.spec.ts.
// If the browser itself asks ("Leave site?"), that is written down and answered with Stay, as a person would who wants to keep the words.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import kit from '@kit/overlays/strings.en.json';
import strings from './strings.en.json';

const CHIEF = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const FORMS = [
  { what: 'a link for a Bot', state: 'noLink', from: CHIEF, at: `${CHIEF}&drawer=link`, open: strings['link.give'], title: strings['giveLink.title'], field: strings['giveLink.labelField'] },
  { what: 'a new key', state: 'idle', from: `${CHIEF}&tab=link`, at: `${CHIEF}&tab=link&drawer=key`, open: strings['keys.new'], title: strings['keyForm.newTitle'], field: strings['keyForm.name'] },
] as const;
const WAYS = ['button', 'bookmark', 'visited'] as const;
const WORDS = 'front-desk-x7';

for (const way of WAYS)
  for (const { what, state, from, at, open, title, field } of FORMS)
    test(`${what}, reached by ${way}: Back, Keep editing, and the words are still there`, async ({ page }) => {
      test.setTimeout(180_000);
      let loads = 0;
      const asked: string[] = [];
      page.on('domcontentloaded', () => { loads += 1; });
      const form = page.getByRole('dialog', { name: title });
      const box = form.getByLabel(field, { exact: true });
      const ask = page.getByText(kit.discardAsk);

      await gotoHub(page, from, { state });
      await expect(page.getByRole('heading', { name: 'Chief', exact: true }).first()).toBeVisible({ timeout: 60_000 }); // reason: any heading with the Bot's name says its page is drawn
      if (way === 'visited')
        for (const to of ['computers', 'bots']) {
          await page.locator(`a[href$="#/${to}"]`).first().click();
          await expect(page).toHaveURL(new RegExp(`#/${to}`));
          await page.waitForTimeout(1500);
        }
      if (way === 'button') await page.getByRole('button', { name: open, exact: true }).first().click(); // reason: the page can offer it in its header and in the tab, and either one opens this form
      else await page.evaluate((h) => { location.hash = h; }, at);
      await expect(box).toBeEnabled({ timeout: 60_000 });
      await box.fill(WORDS);
      page.on('dialog', (d) => { asked.push(d.type()); void d.dismiss(); });
      const before = loads;

      await page.goBack({ waitUntil: 'commit', timeout: 5000 }).catch(() => null);
      await page.waitForTimeout(2000);
      await expect(ask).toBeVisible();
      await page.getByRole('button', { name: kit.keepEditing }).click();
      await expect(ask).toBeHidden();
      await page.waitForTimeout(1000);
      await expect(box).toHaveValue(WORDS);
      await page.goBack({ waitUntil: 'commit', timeout: 5000 }).catch(() => null);
      await expect(ask).toBeVisible();
      await page.getByRole('button', { name: kit.discard }).click();
      await expect(form).toBeHidden();
      expect(loads - before, 'the page was loaded again').toBe(0);
      expect(asked, 'the browser asked by itself').toEqual([]);
    });
