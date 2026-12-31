// Playwright: "Keep a program running" (?win=keep) at desktop and phone width. It opens from its address and from the link
// under the page's field, fits with no sideways scroll with every fold closed and open, Just once hides the folder and the
// port, and a wrong value in a closed fold opens it, sending nothing. Shots go to HUB_SHOTS_DIR when it is set.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import keep from './keep/strings.en.json';
import { links } from './links';
import run from './run/strings.en.json';
import np from './sandbox/strings.en.json';

const shot = async (page: Page, name: string) => {
  const dir = process.env.HUB_SHOTS_DIR;
  if (dir) await page.screenshot({ path: `${dir}/keep-${name}.png` });
};

for (const [label, viewport] of [
  ['1440', { width: 1440, height: 900 }],
  ['390', { width: 390, height: 844 }],
] as const) {
  test.describe(`@keep at ${label}`, () => {
    test.use({ viewport });
    const dialog = (page: Page) => page.getByRole('dialog', { name: np['np.title'] });
    const fold = (page: Page, name: string) => dialog(page).getByRole('button', { name: new RegExp(`^${name}`) }).first();
    // The card draws the radio's input under its label: a person presses the label.
    const card = (page: Page, name: string) => dialog(page).locator('label').filter({ has: page.getByRole('radio', { name, exact: true }) });

    test('opens from the link on the page, and fits', async ({ page }) => {
      await gotoHub(page, '/programs');
      await page.getByRole('button', { name: new RegExp(`^(${run['run.command']}|${run['run.commandShort']})$`) }).click();
      await expect(dialog(page)).toBeVisible();
      await expect(dialog(page).getByText(keep.needCommand)).toBeVisible();
      await noSideScroll(page);
      await shot(page, label);
    });

    test('Just once has a folder and no port, and its button says so', async ({ page }) => {
      await gotoHub(page, links.newProgram);
      await dialog(page).getByRole('textbox', { name: np['np.command'] }).fill('df -h');
      await card(page, keep['when.once']).click();
      await expect(fold(page, keep.port)).toHaveCount(0);
      await expect(dialog(page).getByText(keep.folder, { exact: true })).toBeVisible();
      await expect(dialog(page).getByRole('button', { name: keep.once, exact: true })).toBeVisible();
      await noSideScroll(page);
      await shot(page, `${label}-once`);
    });

    test('every fold opens and fits; a wrong value in a closed one opens it again', async ({ page }) => {
      await gotoHub(page, links.newProgram);
      await dialog(page).getByRole('textbox', { name: np['np.command'] }).fill('node server.js');
      for (const name of [keep.stops, keep.port, keep.more, np['np.env'], keep['sec.output'], keep['sec.started'], keep['sec.limits']]) {
        await expect(fold(page, name)).toHaveAttribute('aria-expanded', 'false');
        await fold(page, name).click();
        await expect(fold(page, name)).toHaveAttribute('aria-expanded', 'true');
      }
      await expect(dialog(page).getByText(np['sb.ed.presets'])).toBeVisible();
      await noSideScroll(page);
      await shot(page, `${label}-open`);
      await dialog(page).getByRole('textbox', { name: np['np.startSecs'] }).fill('soon');
      await fold(page, keep.more).click();
      await dialog(page).getByRole('button', { name: keep.start, exact: true }).click();
      await expect(fold(page, keep.more)).toHaveAttribute('aria-expanded', 'true');
      await expect(dialog(page).getByText(np['np.err.number'])).toBeVisible();
      await expect(dialog(page).getByText(np['np.fixFirst'])).toBeVisible();
      await shot(page, `${label}-fix`);
    });
  });
}
