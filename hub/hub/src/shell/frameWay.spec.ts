// Playwright: whatever frame a design names by its word (kit/theme/v3/short.ts FRAMES) or writes itself, a person finds back:
// to Home, to the account menu and to Sign out, and keeps the bell, with the pointer and with the keyboard, on a computer and on a phone. Sign out is only
// reached here, never pressed.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, hubUrl } from '@app/e2e';
import { gotoKept, showKept, switchOn } from '@app/e2e-themes';
import strings from './strings.en.json';

const WORDS = ['simple', 'icons', 'no-menu', 'menu-right'] as const;
/** The words whose bar holds the bell and the account menu alone (short.ts QUIET_BAR): the search, AI and the choice of realm
 *  and computer are rows of that menu, and none of Hoody's own links is there. */
const QUIET = ['simple', 'icons', 'no-menu'] as const;
const SEARCH = /^Search or jump to/;
/** Opens the search: from its field in the bar, or from the account menu of a design that leaves the field out. */
async function openSearch(page: Page) {
  const field = page.locator('header').first().getByRole('button', { name: SEARCH });
  if (await field.count()) await field.click();
  else {
    await page.locator(ACCOUNT).click();
    await page.getByRole('menuitem', { name: SEARCH }).click();
  }
  return page.getByRole('dialog', { name: strings['palette.label'] });
}

/** A frame of a design's own, whose list of bar parts names the search and the account alone, and no menu from the tablet on. (One that
 *  leaves out the account too is refused: kit/theme/v3/read.ts, account-reach.) */
const OWN_BAR = ['palette', 'account'];
const OWN = { tiers: { phone: { topbar: OWN_BAR }, tablet: { nav: 'none', topbar: OWN_BAR }, desktop: { nav: 'none', topbar: OWN_BAR } } };
const FRAMES_TRIED: readonly [string, string | object][] = [...WORDS.map((w): [string, string] => [w, w]), ['an own list without the actions', OWN]];

/** Tries out the usual Hub in the frame named by its word or written out, as a design's is; gives the words there are. */
const tryOut = (page: Page, frame: string | object) =>
  page.evaluate(async (shell) => {
    const { completeDocument, FRAMES } = await import('/src/kit/theme/v3/short.ts' as string);
    const { readProposal } = await import('/src/kit/theme/v3/read.ts' as string);
    const { previewTheme } = await import('/src/core/themeApply.ts' as string);
    const read = readProposal(JSON.stringify(completeDocument({ layout: { shell } })));
    if (!read.ok) throw new Error(`the frame is refused: ${read.code} ${read.path}`);
    previewTheme(read.value);
    return Object.keys(FRAMES);
  }, frame);

/** Tab from the top of the page until `selector` has the focus. */
async function tabTo(page: Page, selector: string, what: string) {
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); getSelection()?.removeAllRanges(); });
  for (let i = 0; i < 200; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate((s) => document.activeElement?.matches(s) === true, selector)) return;
  }
  throw new Error(`Tab never reached ${what}`);
}

const HOME = ':is(header, [data-hub-sidebar], [data-hub-tabbar]) a[href$="/home"]';
const ACCOUNT = `header button[aria-label="${strings['top.account']}"]`;
const BELL = `header button[aria-label^="${strings['top.notifications']}"]`;

// The computer that is chosen here is cedar: Home's sample data (pages/home/fixtures.ts) lists the computers of Personal alone.

/** A phone, a tablet held upright, a computer and a large screen. */
const WIDTHS = [375, 768, 1440, 1920] as const;

for (const width of WIDTHS)
  for (const [name, frame] of FRAMES_TRIED)
    test(`${name} at ${width}: Home, the bell, the account menu and Sign out with the pointer and with the keyboard`, async ({ page }) => {
      test.setTimeout(360_000); // the two walks by Tab are some 160 presses, up to a second each on a busy computer
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await gotoHub(page, '/mail');
      expect(await tryOut(page, frame), 'every word a design may use is tried here').toEqual([...WORDS]);
      const home = page.locator(`${HOME}:visible`).first();
      const menu = page.getByRole('menu', { name: strings['top.account'] });
      const signOut = menu.getByRole('menuitem', { name: strings['account.signOut'], exact: true });

      // At the end of the bar, whatever else is left out of it.
      const at = (await page.locator(ACCOUNT).boundingBox())!;
      const bar = (await page.locator('header').first().boundingBox())!;
      expect(bar.x + bar.width - at.x - at.width, 'the account menu ends the bar').toBeLessThan(40);

      // The pointer.
      await page.locator(ACCOUNT).click();
      await signOut.click({ trial: true });
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await page.locator(BELL).click();
      await expect(page).toHaveURL(/#\/notifications/);
      await home.click();
      await expect(page).toHaveURL(/#\/(home)?$/);

      // The keyboard, from another page again.
      await page.evaluate(() => { location.hash = '#/mail'; });
      await expect(page).toHaveURL(/#\/mail/);
      await tabTo(page, BELL, 'the bell');
      await tabTo(page, ACCOUNT, 'the account menu');
      await page.keyboard.press('Enter');
      await expect(menu).toBeVisible();
      await page.keyboard.press('End');
      await expect(signOut).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await tabTo(page, HOME, 'Home');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/#\/(home)?$/);
    });

for (const width of [1440, 375])
  for (const word of QUIET)
    test(`${word} at ${width}: the realm and the computer are changed through the search, and the Guide is found`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      // One realm is open, as a person left it (core-boot.ts fxrealm; core/world.ts).
      await page.goto(hubUrl('/home').replace('/?', '/?fxrealm=f2f2f2f2f2f2f2f2f2f2f2f2&'));
      await page.locator('#hub-main').waitFor();
      const shown = page.locator('#hub-main header').first();
      await expect(shown).toContainText('Acme client');
      await tryOut(page, word);
      const bar = page.locator('header').first();
      await expect(bar.getByText('Acme client'), 'no choice of realm in the bar').toHaveCount(0);
      await expect(page.locator('[data-hub-topbar-part="guide:links"]'), 'no Skills / SDK').toHaveCount(0);
      await expect(bar.getByRole('button', { name: SEARCH }), 'no search in the bar').toHaveCount(0);
      await expect(bar.getByRole('button', { name: strings['top.ask'], exact: true }), 'no AI in the bar').toHaveCount(0);
      const find = async (name: string, kind: string) => {
        const palette = await openSearch(page);
        await palette.getByRole('searchbox').fill(name);
        await palette.getByRole('menuitem', { name: new RegExp(`^${name}`) }).filter({ hasText: kind }).first().click(); // reason: more than one row of a kind can match what was typed, and the search puts the best match first
        await expect(palette).toBeHidden();
      };
      for (const realm of ['Lab', strings['top.realmAll']]) {
        await find(realm, strings['top.realm']);
        await expect(shown).toContainText(realm);
        await tryOut(page, word); // A try-out ends with the realm (core/themeApply.ts), a kept design does not.
      }
      // The computer: the search opens it on the Computers page, which switches to it (on a phone in the menu of actions).
      await expect(shown).not.toContainText('cedar');
      await find('cedar', strings['top.computer']);
      await expect(page).toHaveURL(/#\/computers/);
      const detail = page.locator('#hub-main');
      if (width < 768) await detail.getByRole('button', { name: 'Actions for cedar' }).click();
      await (width < 768 ? page.getByRole('menuitem', { name: 'Switch to this computer' }) : detail.getByRole('button', { name: 'Switch to this computer' })).click();
      await page.evaluate(() => { location.hash = '#/home'; });
      await expect(shown).toContainText('cedar');
      await page.locator(ACCOUNT).click();
      await page.getByRole('menuitem', { name: strings['account.connect'], exact: true }).click();
      await expect(page).toHaveURL(/#\/guide/);
    });

for (const width of WIDTHS)
  for (const word of QUIET)
    test(`${word} at ${width}: the realm and the computer are changed from the account menu, and a page that needs a computer opens the same sheet`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await page.goto(hubUrl('/home').replace('/?', '/?fxrealm=f2f2f2f2f2f2f2f2f2f2f2f2&'));
      await page.locator('#hub-main').waitFor();
      const main = page.locator('#hub-main');
      const shown = main.locator('header').first();
      await expect(shown).toContainText('Acme client');
      await tryOut(page, word);
      const sheet = page.getByRole('dialog', { name: strings['top.context'] });
      const row = page.getByRole('menuitem', { name: strings['top.context'], exact: true });
      const pick = async (name: string) => {
        await page.locator(ACCOUNT).click();
        await row.click();
        await sheet.getByRole('button', { name: new RegExp(`^${name}`) }).click();
        await expect(sheet).toBeHidden();
        await tryOut(page, word); // As above: the choice of a realm or a computer ends a try-out.
      };
      await pick('Lab');
      await expect(shown).toContainText('Lab');
      await pick(strings['top.realmAll']);
      await expect(shown).toContainText(strings['top.realmAll']);
      await pick('cedar');
      await expect(shown).toContainText('cedar');
      await pick(strings['top.computerAll']);
      await expect(shown).not.toContainText('cedar');

      // Closed without a choice, with the keyboard: the focus is back on the account menu's button.
      await tabTo(page, ACCOUNT, 'the account menu');
      await page.keyboard.press('Enter');
      await row.press('Enter');
      await expect(sheet).toBeVisible();
      const box = await sheet.boundingBox();
      expect(box?.width, 'the whole window on a phone, a panel beside the page on a wide one').toBe(width < 768 ? width : 480);
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(page.locator(ACCOUNT)).toBeFocused();

      // A page that needs a computer.
      await page.evaluate(() => { location.hash = '#/programs'; });
      const need = main.getByRole('button', { name: strings['cr.pickComputer'], exact: true });
      await expect(need).toBeVisible();
      await expect(main).not.toContainText('top bar');
      await need.click();
      await sheet.getByRole('button', { name: /^cedar/ }).click();
      await expect(need).toHaveCount(0);
    });

/** The search is open, ready to be typed into, and leads somewhere. */
async function searches(page: Page, how: string) {
  const palette = page.getByRole('dialog', { name: strings['palette.label'] });
  await expect(palette, how).toBeVisible();
  await expect(palette.getByRole('searchbox'), `${how}: the field has the focus`).toBeFocused();
  await page.keyboard.type('mail');
  await expect(palette.getByRole('menuitem', { name: /^Email/ }), `${how}: it finds a page`).not.toHaveCount(0);
  // The first Escape can clear what was typed.
  await expect(async () => {
    if (await palette.isVisible()) await page.keyboard.press('Escape');
    await expect(palette).toBeHidden({ timeout: 1_000 });
  }).toPass();
}

for (const width of [1440, 375])
  for (const word of QUIET)
    test(`${word} at ${width}: Ctrl K opens the search, and by hand it is at most one press further away than in the usual Hub`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await gotoHub(page, '/home');
      const field = page.locator('header').first().getByRole('button', { name: SEARCH });
      /** Opens the search by hand; answers how many presses it took. */
      const presses = async (): Promise<number> => {
        if (await field.count()) { await field.click(); return 1; }
        await page.locator(ACCOUNT).click();
        await page.getByRole('menuitem', { name: SEARCH }).click();
        return 2;
      };
      const usual = await presses();
      expect(usual, 'the usual Hub has the search in its bar').toBe(1);
      await searches(page, 'the usual Hub');

      await tryOut(page, word);
      await expect(field, 'no search in the bar').toHaveCount(0);
      expect(await presses()).toBeLessThanOrEqual(usual + 1);
      await searches(page, 'by hand');
      await page.keyboard.press('ControlOrMeta+k');
      await searches(page, 'Ctrl K');
      // With the account menu open too, where the key is written beside the row.
      await page.locator(ACCOUNT).click();
      await expect(page.getByRole('menuitem', { name: SEARCH })).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('ControlOrMeta+k');
      await searches(page, 'Ctrl K over the account menu');
    });

const RESET = strings['palette.resetTheme'];
/** Both ways to Reset, in the account menu and in the search, then the first one taken: the usual Hub draws again on the
 *  same page, with nothing left of it in the address. */
async function reset(page: Page) {
  const row = page.getByRole('menuitem', { name: RESET, exact: true });
  const palette = await openSearch(page);
  await palette.getByRole('searchbox').fill('reset');
  await expect(palette.getByRole('menuitem', { name: RESET })).toBeVisible();
  // The first Escape can clear what was typed.
  await expect(async () => {
    if (await palette.isVisible()) await page.keyboard.press('Escape');
    await expect(palette).toBeHidden({ timeout: 1_000 });
  }).toPass();
  const hash = await page.evaluate(() => location.hash);
  await page.locator(ACCOUNT).click();
  await Promise.all([page.waitForEvent('load'), row.click()]);
  await page.locator('#hub-main').waitFor();
  expect(await page.evaluate(() => location.hash)).toBe(hash);
  expect(page.url()).not.toContain('hub-theme');
  // A wall screen hides the menu and the bar again.
  if (hash.startsWith('#/dashboards/')) {
    await showKept(page);
    await page.locator('[data-hub-chrome-restore] button').click();
  }
  await page.locator(ACCOUNT).click();
  await expect(page.getByRole('menuitem', { name: strings['account.signOut'], exact: true })).toBeVisible();
  await expect(row, 'nothing to reset any more').toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: strings['top.context'], exact: true }), 'the choice is in the bar again').toHaveCount(0);
  await page.keyboard.press('Escape');
}

for (const width of WIDTHS)
  for (const word of QUIET)
    test(`${word} tried out at ${width}: Reset beside the page, in the search and in the account menu`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await switchOn(page);
      await gotoHub(page, '/mail');
      await tryOut(page, word);
      const link = page.locator('[data-hub-reset]');
      await expect(link).toBeInViewport({ ratio: 1 });
      await link.click({ trial: true });
      await reset(page);
    });

const framed = (shell: string) => ({ layout: { shell } });

for (const width of WIDTHS)
  for (const word of QUIET)
    test(`${word} kept and on at ${width}: after a load Home, the choice of realm and computer, Sign out and Reset are there`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await gotoKept(page, framed(word));
      await expect(page.locator('[data-hub-preview]'), 'a kept design, not a preview').toHaveCount(0);
      const shown = page.locator('#hub-main header').first();
      await expect(shown).toContainText('Personal');
      await page.locator(ACCOUNT).click();
      await page.getByRole('menuitem', { name: strings['account.signOut'], exact: true }).click({ trial: true });
      await page.getByRole('menuitem', { name: strings['top.context'], exact: true }).click();
      const sheet = page.getByRole('dialog', { name: strings['top.context'] });
      await sheet.getByRole('button', { name: /^cedar/ }).click();
      await expect(sheet).toBeHidden();
      await expect(shown).toContainText('cedar');
      await page.evaluate(() => { location.hash = '#/mail'; });
      await page.locator(`${HOME}:visible`).first().click();
      await expect(page).toHaveURL(/#\/(home)?$/);
      await reset(page);
    });

for (const width of WIDTHS)
  for (const word of [null, 'simple'] as const)
    test(`a kept wall screen at ${width}, ${word ?? 'the usual Hub'} around it: its restore button brings Home, the choice of realm and computer and Reset`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      if (word) await gotoKept(page, framed(word));
      await gotoKept(page, framed('default'), { place: 'screen' });
      const home = page.locator(`${HOME}:visible`).first();
      const back = page.locator('[data-hub-chrome-restore] button');
      await expect(back).toBeVisible();
      await expect(home).toBeHidden();
      await back.click();
      await expect(home).toBeVisible();
      if (word) {
        await page.locator(ACCOUNT).click();
        await page.getByRole('menuitem', { name: strings['top.context'], exact: true }).click();
        await expect(page.getByRole('dialog', { name: strings['top.context'] })).toBeVisible();
        await page.keyboard.press('Escape');
        await reset(page);
      } else {
        await expect(page.locator('header [data-hub-switch]:visible').first(), 'the choice in the bar').toBeVisible();
      }
      await home.click();
      await expect(page).toHaveURL(/#\/(home)?$/);
    });

test('a design that keeps the choice in the bar has no such row in the account menu', async ({ page }) => {
  await gotoHub(page, '/home');
  for (const frame of [null, 'menu-right'] as const) {
    if (frame) await tryOut(page, frame);
    await page.locator(ACCOUNT).click();
    await expect(page.getByRole('menuitem', { name: strings['account.signOut'], exact: true })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: strings['top.context'], exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});
