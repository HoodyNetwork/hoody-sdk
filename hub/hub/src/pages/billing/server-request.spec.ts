import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './servers/strings.en.json';
import { serverRequestShots as shots } from './shots';

const opener = (page: Page) => page.getByRole('button', { name: strings['request.open'] });
const specs = '16 cores, 64 GB RAM\nFrankfurt by Friday';

if (process.env.HUB_PAGE === 'billing') {
  test('Bare metal without Support has no ticket invitation', async ({ page }) => {
    await gotoHub(page, '/billing?view=servers');
    await expect(page.locator('[data-row-id="l01"]')).toBeVisible();
    await expect(opener(page)).toHaveCount(0);
    await expect(page.getByText(strings['request.title'])).toHaveCount(0);
  });
} else {
  for (const width of [1100, 390]) {
    test(`the first machine is in view before scrolling at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await gotoHub(page, '/billing?view=servers', { state: 'servers-many' });
      await expect(opener(page)).toHaveCount(1);
      await expect(page.locator('[data-row-id="l01"]')).toBeInViewport();
    });
  }

  for (const width of shots.widths) for (const theme of shots.themes) {
    test.describe(`Bare metal requests at ${width}px in ${theme}`, () => {
      test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

      async function capture(page: Page, info: TestInfo, name: string) {
        await noSideScroll(page);
        await page.screenshot({ path: info.outputPath(`${name}-${width}-${theme}.png`), animations: 'disabled' });
      }

      test('each catalogue placement and the unavailable inspector', async ({ page }, info) => {
        test.slow();
        for (const shot of shots.catalogue) {
          await gotoHub(page, '/billing' + shot.path, { state: shot.fx, theme });
          const share = opener(page);
          await expect(share).toHaveCount(1);
          if (shot.fx === 'servers-empty') {
            await expect(page.getByText(strings['empty.title'])).toBeVisible();
            await expect(page.getByRole('button', { name: strings['empty.reservations'] })).toBeVisible();
          } else {
            await expect(page.getByText(strings['request.title'])).toBeVisible();
            if (shot.path.includes('cores=')) await expect(page.getByRole('button', { name: 'Clear filters' })).toBeVisible();
          }
          await share.evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await expect(share).toBeInViewport();
          await capture(page, info, shot.name);
          await share.click();
          await expect(page.getByRole('textbox', { name: 'Server requirements' })).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(share).toBeFocused();
        }
        await gotoHub(page, '/billing' + shots.unavailable.path, { state: 'servers-many', theme });
        const similar = page.getByRole('button', { name: strings['buy.similar'] });
        await expect(similar).toBeVisible();
        await similar.scrollIntoViewIfNeeded();
        await expect(opener(page)).toHaveCount(0);
        await capture(page, info, shots.unavailable.name);
      });

      test('one field, a sent request and the Support thread', async ({ page }, info) => {
        await gotoHub(page, '/billing' + shots.drawer.path, { theme });
        await opener(page).click();
        const drawer = page.getByRole('dialog', { name: 'What kind of server do you need?' });
        const box = drawer.getByRole('textbox');
        await expect(box).toBeFocused();
        await expect(drawer).toContainText('Browsing: Germany (DE)');
        await capture(page, info, shots.drawer.name);
        await box.fill(specs);
        await capture(page, info, shots.filled);
        await drawer.getByRole('button', { name: shots.sent.click }).click();
        const sent = page.getByRole('dialog', { name: 'Request sent' });
        await expect(sent).toBeVisible();
        await capture(page, info, shots.sent.name);
        await sent.getByRole('link', { name: 'View ticket' }).click();
        await expect(page).toHaveURL(/support\?sel=[a-f0-9]{24}/);
        await expect(page.getByRole('heading', { name: 'Custom server request' })).toBeVisible();
        await expect(page.locator('[data-support-text]')).toHaveText(specs + '\n\nBrowsing: Germany (DE)');
      });

      for (const shot of shots.outcomes) {
        test(shot.name, async ({ page }, info) => {
          await gotoHub(page, '/billing' + shots.drawer.path, { state: shot.fx, theme });
          await opener(page).click();
          const drawer = page.getByRole('dialog', { name: 'What kind of server do you need?' });
          const box = drawer.getByRole('textbox');
          await box.fill(specs);
          await drawer.getByRole('button', { name: shot.click }).click();
          await expect(drawer.getByText(shot.words)).toBeVisible();
          await expect(box).toHaveValue(specs);
          if (shot.fx === 'sendUnknown') await expect(box).not.toBeEditable();
          else await expect(box).toBeEditable();
          await capture(page, info, shot.name);
        });
      }
    });
  }
}
