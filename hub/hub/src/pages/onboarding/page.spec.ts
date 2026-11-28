// Playwright: the onboarding page on fixtures (run by hub:check --page onboarding). The whole first run as the page's
// own reads move it (no computer, one being added, starting, running), the topic tabs by keyboard and their timed play,
// one stage height for every topic at 1350 px and ultrawide, reduced motion keeping the tabs usable with nothing
// running, and nothing scrolling sideways on a phone.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

const bar = (page: Page) => page.getByRole('progressbar');

// The buttons that leave (Skip, Open my computer) are links to other pages: hub:check --page serves this page alone, so
// they are proved in page.test.tsx, where every page counts as served.
test('@firstrun the steps follow the reads, one step a read: no computer, being added, starting, running', async ({ page }) => {
  // The page's clock is driven here, so each 5 s read lands on the fixture's next stage (1/4, 2/4, 3/4, 4/4).
  await page.clock.install();
  await gotoHub(page, '/onboarding', { state: 'firstRun' });
  await expect(bar(page)).toHaveAttribute('aria-valuemax', '4');
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '1');
  await page.clock.runFor(5000);
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '2');
  await expect(page.locator('[data-step="computer"]')).toHaveAttribute('data-state', 'now');
  await page.clock.runFor(5000);
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '3');
  await expect(page.getByText(strings['now.making'].replace('{{name}}', 'atlas'))).toBeVisible();
  await page.clock.runFor(5000);
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '4');
  await expect(page.getByText(strings['now.ready'].replace('{{name}}', 'atlas'))).toBeVisible();
  await expect(page.locator('[data-load-screen]')).toHaveAttribute('data-load-screen', 'done');
});

test('@cards the topic tabs: arrows move, Enter picks, Pause holds the topic, one panel throughout', async ({ page }) => {
  await gotoHub(page, '/onboarding', { state: 'making' });
  const tabs = page.getByRole('tablist', { name: strings['cards.label'] });
  const panel = page.getByRole('tabpanel');
  await expect(tabs.getByRole('tab')).toHaveCount(8);
  await expect(panel.getByRole('heading', { name: strings['card.computers'] })).toBeVisible();
  const id = await panel.getAttribute('id');
  await tabs.getByRole('tab', { name: strings['card.computers'] }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('heading', { name: strings['card.programs'] })).toBeVisible();
  await page.getByRole('button', { name: strings['tour.pause'] }).click();
  await expect(page.getByRole('button', { name: strings['tour.play'] })).toBeVisible();
  // Paused: past a whole dwell the topic stays.
  await page.waitForTimeout(16000);
  await expect(panel.getByRole('heading', { name: strings['card.programs'] })).toBeVisible();
  expect(await page.getByRole('tabpanel').getAttribute('id')).toBe(id);
});

test('@rotate setup plays: after its dwell the next topic is the one question 1 moved up (Run AI agents: the agent)', async ({ page }) => {
  await gotoHub(page, '/onboarding', { state: 'making' });
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByRole('heading', { name: strings['card.computers'] })).toBeVisible();
  await expect(panel.getByRole('heading', { name: strings['card.agent'] })).toBeVisible({ timeout: 20000 });
});

for (const [name, width] of [['1350', 1350], ['ultrawide', 2560]] as const) {
  test(`@heights ${name}: every topic keeps the stage's height, and the stage ends where the card ends`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1200 });
    await gotoHub(page, '/onboarding', { state: 'ready' });
    const stage = page.locator('[data-tour-stage]');
    const plate = page.locator('[data-tour-plate]');
    await expect(stage).toBeVisible();
    const tabs = page.getByRole('tablist', { name: strings['cards.label'] }).getByRole('tab');
    const heights = new Set<number>();
    for (let i = 0; i < 8; i++) {
      await tabs.nth(i).click(); // reason: the eight tabs are walked by place, each one in turn
      heights.add(Math.round((await stage.boundingBox())!.height));
    }
    expect([...heights]).toHaveLength(1);
    const stageBottom = (await stage.boundingBox())!;
    const plateBottom = (await plate.boundingBox())!;
    expect(Math.abs(stageBottom.y + stageBottom.height - (plateBottom.y + plateBottom.height))).toBeLessThanOrEqual(1);
  });
}

test('@still reduced motion: eight usable tabs, one panel, no Play or Pause, and no animation runs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoHub(page, '/onboarding', { state: 'making' });
  const tabs = page.getByRole('tablist', { name: strings['cards.label'] });
  await expect(tabs.getByRole('tab')).toHaveCount(8);
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await expect(page.getByRole('button', { name: strings['tour.pause'] })).toHaveCount(0);
  await tabs.getByRole('tab', { name: strings['card.files'] }).click();
  await expect(page.getByRole('tabpanel').getByRole('heading', { name: strings['card.files'] })).toBeVisible();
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
    await expect(bar(page)).toBeVisible();
    if (c.edit) {
      await page.locator('[data-load-answers]').getByRole('button', { name: strings['ask.edit'] }).click();
      await expect(page.locator('[data-load-ask]')).toBeVisible();
    }
    await noSideScroll(page);
    const over = await page.locator('[data-tour-scroll]').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
  });
}
