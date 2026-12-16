// Playwright: on a phone, the Apps tab's primary action is the floating Launch an app button (the kit FAB),
// while the Running tab keeps New program alone without a competing Launch FAB.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('@launch the phone FAB is Launch an app on the Apps tab and opens the launcher', async ({ page }) => {
  await gotoHub(page, '/programs?tab=apps');
  await expect(page.getByRole('tab', { name: strings['tab.apps'], selected: true })).toBeVisible();
  const launch = page.getByRole('button', { name: strings['runApp'], exact: true });
  await expect(launch).toHaveCount(1);
  await expect(launch).toHaveAttribute('data-variant', 'primary');
  await launch.tap();
  await expect(page.getByRole('dialog', { name: 'Launch an app' /* the apps page's launch.title */ })).toBeVisible();
  await expect(page.getByRole('tab', { name: strings['tab.apps'], selected: true })).toBeVisible();
});
