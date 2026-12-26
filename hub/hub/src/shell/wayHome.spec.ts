// Playwright: a design without a menu keeps its way Home (TopBar.tsx HomeButton). From Home to Email, by the address as a
// button of the design leads there, and back with the bar's first button; it stands at the same place on both pages, as
// high as the bar's other controls. Below 768 px the design has no tab bar either.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

/** Tries out the usual Hub without its menu at every width, the phone's tab bar included. */
const tryOut = (page: Page) =>
  page.evaluate(async () => {
    const { buildFull } = await import('/src/kit/theme/v3/documents.ts' as string);
    const { readProposal } = await import('/src/kit/theme/v3/read.ts' as string);
    const { previewTheme } = await import('/src/core/themeApply.ts' as string);
    const doc = structuredClone(buildFull());
    for (const tier of Object.values(doc.layout.shell.tiers) as { nav: string; tabbar: string }[]) {
      tier.nav = 'none';
      tier.tabbar = 'none';
    }
    const read = readProposal(JSON.stringify(doc));
    if (!read.ok) throw new Error(`the design is refused: ${read.code} ${read.path}`);
    previewTheme(read.value);
  });

for (const width of [390, 800, 1440])
  test(`${width}: Home, Email and Home again with the button in the bar`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 844 });
    await gotoHub(page, '/home');
    await expect(page.locator('header [data-hub-home]')).toHaveCount(0);
    await tryOut(page);
    const home = page.locator('header').getByRole('link', { name: 'Home', exact: true });
    await expect(home).toBeVisible();
    await expect(page.locator(':is([data-hub-sidebar], [data-hub-tabbar]):visible')).toHaveCount(0);
    await expect(home).toHaveAttribute('aria-current', 'page');
    const at = await home.boundingBox();
    // By its name: a page may have a header with buttons of its own.
    const account = await page.locator(`header button[aria-label="${strings['top.account']}"]`).boundingBox();
    expect(Math.abs(at!.y + at!.height / 2 - (account!.y + account!.height / 2)), 'on the line of the other controls').toBeLessThanOrEqual(1);
    if (width >= 768) expect(Math.abs(at!.height - account!.height), 'as high as they are').toBeLessThanOrEqual(1);
    await page.evaluate(() => { location.hash = '#/mail'; });
    await expect(page).toHaveURL(/#\/mail/);
    await expect(home).not.toHaveAttribute('aria-current', 'page');
    expect(await home.boundingBox(), 'the same place on every page').toEqual(at);
    await home.click();
    await expect(page).toHaveURL(/#\/(home)?$/);
    await expect(home).toHaveAttribute('aria-current', 'page');
  });
