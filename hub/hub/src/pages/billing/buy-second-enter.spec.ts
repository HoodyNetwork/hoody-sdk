// Playwright: Enter pressed twice, and Enter held down (the browser's own repeats), while buying a plan: the checkout goes
// into its paying step ([data-phase=posting]) at most once; every time it does is counted. A second request inside one
// paying step would not show here: the requests themselves are counted by recovery.test.tsx ("buy, sent from the page").
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const BUY = '/billing?checkout=buy&plan=fam-plus';

/** Count every paying step from here on, however short it is. */
const watch = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { sends: number };
  w.sends = 0;
  let was = '';
  new MutationObserver(() => {
    const is = document.querySelector('[role=dialog] [data-phase]')?.getAttribute('data-phase') ?? '';
    if (is === 'posting' && was !== 'posting') w.sends += 1;
    was = is;
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-phase'] });
});
const sends = (page: Page) => page.evaluate(() => (window as unknown as { sends: number }).sends);
/** Enter held down: the key goes down once and the browser repeats it, to whatever has the focus by then. */
async function hold(page: Page, times = 40): Promise<void> {
  for (let i = 0; i < times; i++) {
    await page.keyboard.down('Enter');
    await page.waitForTimeout(30); // reason: a held key repeats about every 30 ms
  }
}
const inDialog = (page: Page) => page.evaluate(() => document.activeElement?.closest('[role=dialog]') !== null);

test('Enter held on a plan\'s own button opens the checkout and does nothing in it; a second Enter neither', async ({ page }) => {
  await gotoHub(page, '/billing');
  await watch(page);
  // The one on the plan's card: the head of its column in Compare plans holds the same button again.
  await page.getByRole('group', { name: 'Plus', exact: true }).getByRole('button', { name: 'Choose Plus' }).focus();
  await page.keyboard.press('Enter');
  await hold(page);
  await page.keyboard.up('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('You pay now')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('You pay now')).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: /^I understand/ })).not.toBeChecked();
  expect(await inDialog(page)).toBe(true);
  expect(await sends(page)).toBe(0);
});

for (const held of [false, true]) {
  test(`Enter ${held ? 'held' : 'pressed twice'} on Buy: one paying step`, async ({ page }) => {
    await gotoHub(page, BUY, { latency: 'normal' });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('checkbox', { name: /^I understand/ }).press('Space');
    await watch(page);
    await dialog.getByRole('button', { name: /^Buy Plus for / }).focus();
    if (held) {
      // A button acts when the key comes up: however long it is held, that is once.
      await hold(page, 100);
      expect(await sends(page)).toBeLessThanOrEqual(1);
      await page.keyboard.up('Enter');
    } else {
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
    }
    await expect(dialog.getByText(/^Charged \$10\.00/)).toBeVisible();
    expect(await sends(page)).toBe(1);
    expect(await inDialog(page)).toBe(true);
  });
}
