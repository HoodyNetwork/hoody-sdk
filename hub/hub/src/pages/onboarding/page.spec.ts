// Playwright: the onboarding page on fixtures (run by hub:check --page onboarding). The whole first run as the page's
// own reads move it (no computer, one being added, starting, running), the topic paging and timed play, reduced motion
// hiding Play/Pause while paging stays usable, and nothing scrolling sideways on a phone or desktop.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

const steps = (page: Page) => page.getByRole('list', { name: strings['steps.label'] });

// The buttons that leave (Skip, Open my computer) are links to other pages: hub:check --page serves this page alone, so
// they are proved in page.test.tsx, where every page counts as served.
test('@firstrun the steps follow the reads, one step a read: no computer, being added, starting, running', async ({ page }) => {
  // The page's clock is driven here, so each 5 s read lands on the fixture's next stage.
  await page.clock.install();
  await gotoHub(page, '/onboarding', { state: 'firstRun' });
  await expect(steps(page)).toBeVisible();
  await expect(page.locator('[data-step="account"]')).toHaveAttribute('data-state', 'done');
  await page.clock.runFor(5000);
  await expect(page.locator('[data-step="computer"]')).toHaveAttribute('data-state', 'now');
  await page.clock.runFor(5000);
  await expect(page.locator('[data-step="running"]')).toHaveAttribute('data-state', 'now');
  await expect(page.getByText(strings['now.making'].replace('{{name}}', 'atlas'))).toBeVisible();
  await page.clock.runFor(5000);
  await expect(page.locator('[data-step="running"]')).toHaveAttribute('data-state', 'done');
  await expect(page.getByText(strings['now.ready'].replace('{{name}}', 'atlas'))).toBeVisible();
  await expect(page.locator('[data-load-screen]')).toHaveAttribute('data-load-screen', 'done');
});

test('@cards the tour pages through eight topics in two sets of four and supports Play/Pause', async ({ page }) => {
  await gotoHub(page, '/onboarding', { state: 'making' });
  await expect(page.getByText(strings['card.computers'])).toBeVisible();
  await expect(page.getByText(strings['card.keys'])).toBeHidden();
  await page.getByRole('button', { name: strings['tour.more'] }).click();
  await expect(page.getByRole('button', { name: strings['tour.previous'] })).toBeVisible();
  await expect(page.getByText(strings['card.keys'])).toBeVisible();
  // Play turns at once: the press is answered on the page, not only after the first stay.
  await page.getByRole('button', { name: strings['tour.play'] }).click();
  await expect(page.getByText(strings['card.keys'])).toBeHidden();
  await expect(page.getByRole('button', { name: strings['tour.pause'] })).toBeVisible();
  await page.getByRole('button', { name: strings['tour.pause'] }).click();
  await expect(page.getByRole('button', { name: strings['tour.play'] })).toBeVisible();
});

test('@still reduced motion: paging stays usable, no Play or Pause, and no animation runs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoHub(page, '/onboarding', { state: 'making' });
  await expect(page.getByRole('button', { name: strings['tour.play'] })).toHaveCount(0);
  await expect(page.getByRole('button', { name: strings['tour.pause'] })).toHaveCount(0);
  await page.getByRole('button', { name: strings['tour.more'] }).click();
  await expect(page.getByText(strings['card.files'])).toBeVisible();
  const running = await page.evaluate(() => {
    const root = document.querySelector('[data-load-screen]');
    const css = document.getAnimations().filter((a) => a.playState === 'running' && root?.contains((a.effect as KeyframeEffect | null)?.target ?? null)).length;
    return css + (root?.querySelectorAll('animateMotion').length ?? 0);
  });
  expect(running).toBe(0);
});

// The tour scrolls in its own box, which hides what is wider than it: that box is measured too (#hub-main never sees it).
const cases = [
  { name: 'ready with the questions open (Edit)', state: 'ready', width: 390, edit: true },
  { name: 'making', state: 'making', width: 390, edit: false },
  { name: 'a 100-character name', state: 'longName', width: 390, edit: false },
  { name: 'a 100-character name', state: 'longName', width: 1350, edit: false },
] as const;
for (const c of cases) {
  test(`@overflow ${c.name}: nothing scrolls sideways at ${c.width} px, the page or the tour's own box`, async ({ page }) => {
    await page.setViewportSize({ width: c.width, height: 844 });
    await gotoHub(page, '/onboarding', { state: c.state });
    await expect(steps(page)).toBeVisible();
    if (c.edit) {
      await page.locator('[data-load-answers]').getByRole('button', { name: strings['ask.edit'] }).click();
      await expect(page.locator('[data-load-ask]')).toBeVisible();
    }
    await noSideScroll(page);
    const over = await page.locator('[data-tour-scroll]').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
  });
}
