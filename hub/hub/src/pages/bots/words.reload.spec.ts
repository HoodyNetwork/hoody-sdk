// Playwright: a form of a Bot's link, opened with the page's button, the page loaded again with the form open, then half filled in, the
// browser's Back, "Keep editing": the form and its words stay. The waits are long: on a busy test computer one load takes a minute or more.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import kit from '@kit/overlays/strings.en.json';
import strings from './strings.en.json';

const CHIEF = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const FORMS = [
  { what: 'a link for a Bot', state: 'noLink', from: CHIEF, open: strings['link.give'], title: strings['giveLink.title'], field: strings['giveLink.labelField'] },
  { what: 'a new key', state: 'idle', from: `${CHIEF}&tab=link`, open: strings['keys.new'], title: strings['keyForm.newTitle'], field: strings['keyForm.name'] },
] as const;
const WORDS = 'front-desk-x7';
const LONG = { timeout: 200_000 };

for (const { what, state, from, open, title, field } of FORMS)
  test(`${what}: loaded again with the form open, then Back and Keep editing: the words are still there`, async ({ page }) => {
    test.setTimeout(600_000);
    const box = page.getByRole('dialog', { name: title }).getByLabel(field, { exact: true });
    const ask = page.getByText(kit.discardAsk);

    await gotoHub(page, from, { state });
    await page.getByRole('button', { name: open, exact: true }).first().click(LONG); // reason: the page can offer it in its header and in the tab, and either one opens this form
    await expect(box).toBeEnabled(LONG);
    await page.reload(LONG);
    await page.locator('#hub-main').waitFor(LONG);
    await expect(box).toBeEnabled(LONG);
    await box.fill(WORDS);
    const asked: string[] = [];
    page.on('dialog', (d) => { asked.push(d.type()); void d.dismiss(); });
    await page.goBack({ waitUntil: 'commit', timeout: 10_000 }).catch(() => null);
    await expect(ask).toBeVisible(LONG);
    await page.getByRole('button', { name: kit.keepEditing }).click();
    await expect(ask).toBeHidden(LONG);
    await page.waitForTimeout(1000);
    await expect(box).toHaveValue(WORDS);
    expect(asked, 'the browser asked by itself').toEqual([]);
  });
