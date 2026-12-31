// Playwright: New realm on fixtures (run by hub:check --page realms, and by the whole-Hub run). One window: a name, a colour and
// what the realm starts with. What it sends is page.test.tsx's; here is what only a browser shows.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import pickWords from '@kit/pick/strings.en.json';
import strings from './strings.en.json';

const win = (page: Page) => page.getByRole('dialog', { name: strings.title, exact: true });
/** By label alone 'Name' would also match a question about the name: the field is the one textbox of that exact name. */
const nameField = (page: Page) => win(page).getByRole('textbox', { name: strings['name.label'], exact: true });
const create = (page: Page) => win(page).getByRole('button', { name: strings.create, exact: true }).click();
/** A computer in the open list: an option, and on a narrow window (its list is a sheet of its own) a button that is pressed or not. */
const options = (page: Page) => page.getByRole('option').or(page.getByRole('dialog', { name: strings['summary.computers'], exact: true }).locator('button[aria-pressed]'));

/** A create made in full goes on to the new realm's own page; the shell takes ?open_realm= out of the address only once that
 *  realm is the one shown, and the realm switcher names it. */
async function madeInFull(page: Page) {
  await expect(page).toHaveURL(/#\/realms\/[0-9a-f]{24}(\?|$)/);
  await expect(page).not.toHaveURL(/open_realm=/);
  await expect(page.locator('header [data-hub-switch="realm"]')).toContainText('Studio');
  await expect(win(page)).toHaveCount(0);
}

/** Opens the list of computers the realm can start with. */
async function openComputers(page: Page) {
  await win(page).getByRole('radio', { name: new RegExp(strings['new.with']) }).check({ force: true });
  await win(page).getByRole('button', { name: new RegExp(`${strings['summary.computers']}$`) }).click();
  await expect(options(page).first()).toBeVisible();
}
async function closeComputers(page: Page) {
  await page.keyboard.press('Escape');
  await expect(options(page)).toHaveCount(0);
  await expect(win(page)).toBeVisible();
}

test('a taken name keeps the window and says why', async ({ page }) => {
  await gotoHub(page, '/realms/new');
  await nameField(page).fill('lab');
  await create(page);
  await expect(win(page).getByText(strings['name.taken'])).toBeVisible();
  await expect(nameField(page)).toHaveValue('lab');
  await expect(page).toHaveURL(/#\/realms\/new/);
});

test('one picked computer: the realm is made with it, and its own page opens in place of the window', async ({ page }) => {
  await gotoHub(page, '/realms/new');
  await nameField(page).fill('Studio');
  await openComputers(page);
  await options(page).filter({ hasText: 'atlas' }).first().click();
  await closeComputers(page);
  await create(page);
  await madeInFull(page);
  await expect(page.locator('#hub-main').getByText('atlas', { exact: true }).first()).toBeVisible(); // reason: the realm's page may name its computer more than once, one is the proof
});

test('a lost name answer: Check again reads, then Try again sends it once more and it lands', async ({ page }) => {
  await gotoHub(page, '/realms/new', { state: 'nameLost' });
  await nameField(page).fill('Studio');
  await create(page);
  await expect(page.locator('[data-outcome="pending"]')).toBeVisible();
  await page.getByRole('button', { name: /check again/i }).click();
  await expect(page.getByText(strings['name.notSeen'])).toBeVisible();
  await page.getByRole('button', { name: /try again/i }).click();
  await madeInFull(page);
  await expect(page.getByRole('button', { name: /try again/i })).toHaveCount(0);
});

test('the list of computers is as it was once a search is cleared, at every width', async ({ page }) => {
  test.slow(); // seven widths, a search at each
  await gotoHub(page, '/realms/new', { state: 'many' });
  for (const width of [1320, 1200, 1080, 960, 860, 600, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await openComputers(page);
    const search = page.getByPlaceholder(pickWords['computer.search']);
    // What stands in the list, and how far below the search field it begins.
    const drawn = async () => ({
      names: await options(page).allInnerTexts(),
      drop: Math.round(((await options(page).first().boundingBox())?.y ?? 0) - ((await search.boundingBox())?.y ?? 0)),
    });
    const before = await drawn();
    await search.fill('node-0');
    await expect.poll(() => options(page).count()).toBeLessThan(before.names.length);
    await search.fill('');
    await expect.poll(drawn, { message: `${width} px wide, after the search` }).toEqual(before);
    await closeComputers(page);
  }
});

// The closed field cuts the names on its one line. The button under it opens all of them: reached with Tab, no scrollbar of its own.
test('at 390 wide the button under the field opens all 24 picked computers without an inner scrollbar', async ({ page }) => {
  test.slow(); // 24 presses in the list
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, '/realms/new', { state: 'many' });
  await openComputers(page);
  await expect(options(page)).toHaveCount(24);
  for (let i = 0; i < 24; i++) await options(page).nth(i).click();
  await closeComputers(page);
  const list = win(page).getByRole('list', { name: strings['summary.picked'] });
  const names = list.getByRole('listitem');
  const more = win(page).getByRole('button', { name: strings['summary.names'].replace('{{n}}', '24'), exact: true });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(list).toHaveCount(0);
  // Reached with Tab from the window's first field (a bounded walk), never by a script focus.
  await nameField(page).click();
  let reached = false;
  for (let i = 0; i < 80 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await more.evaluate((el) => el === document.activeElement);
  }
  expect(reached).toBe(true);
  await page.keyboard.press('Enter');
  const less = win(page).getByRole('button', { name: strings['summary.less'], exact: true });
  await expect(less).toBeFocused();
  await expect(less).toHaveAttribute('aria-expanded', 'true');
  await expect(names).toHaveCount(24);
  await expect(less).toHaveAttribute('aria-controls', await list.getAttribute('id') ?? '');
  const box = await list.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
  expect(box.scroll).toBeLessThanOrEqual(box.client + 1);
  await names.last().scrollIntoViewIfNeeded();
  await expect(names.last()).toBeInViewport({ ratio: 1 });
  await noSideScroll(page);
  await page.keyboard.press('Space');
  await expect(more).toBeFocused();
  await expect(list).toHaveCount(0);
  await noSideScroll(page);
});
