// Playwright: a computer with no access rules says on its place Access what that asks of you, at every width. The row of places
// carries the same warning, but it is drawn only where the left menu does not stand beside the page: at desktop width the
// sentence once went with it, and no test without real styles can see that.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './parts/AccessDrawer.strings.en.json';

// Two computers of the sample: cedar has no access rules, atlas has some.
const at = (handle: string) => `/computers?sel=${handle}&tab=permissions`;

for (const [what, viewport] of [['desktop', { width: 1440, height: 900 }], ['wide', { width: 1811, height: 1000 }], ['phone', { width: 390, height: 844 }]] as const) {
  test.describe(what, () => {
    test.use({ viewport });

    test(`@access no access rules: the trust sentence is in sight on Access (${what})`, async ({ page }) => {
      await gotoHub(page, at('cedar.00c3'));
      const place = page.locator('[data-head-main]');
      await expect(place.getByText(strings['acc.short.anyone'].replace('{{name}}', 'cedar'))).toBeVisible();
      const line = place.getByText(strings['perm.why.trust'], { exact: false });
      await expect(line).toBeVisible();
      await expect(line).toBeInViewport({ ratio: 1 });
    });

    test(`@access with rules nothing is said about trust (${what})`, async ({ page }) => {
      await gotoHub(page, at('atlas.00a1'));
      const place = page.locator('[data-head-main]');
      await expect(place.getByRole('radiogroup', { name: strings['acc.choice'] })).toBeVisible();
      await expect(place.getByText(strings['perm.why.trust'], { exact: false })).toHaveCount(0);
    });
  });
}
