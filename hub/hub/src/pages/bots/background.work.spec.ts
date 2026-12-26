// Playwright: the Bot's tasks at work in the background (parts/BackgroundWork). An idle Bot with one task on an approval and one
// working: the conversation's line says both, once, above the message box; hovering its button shows each task at work;
// a press opens the panel with every open task; a task's title opens its own view, where its request is approved in place
// (the panel decides nothing). The header says the tasks, not Idle. At 390 and 1440 wide nothing runs past its box.
import { expect } from '@playwright/test';
import { gotoHub, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

const BASE = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const SUMMARY = '1 task needs approval · 1 working';
const fill = (s: string, vars: Record<string, string>) => Object.entries(vars).reduce((x, [k, v]) => x.replace(`{{${k}}}`, v), s);

for (const width of [390, 1440]) {
  test.describe(`background work at ${width}px`, () => {
    test.beforeEach(async ({ hubPage }) => {
      await hubPage.setViewportSize({ width, height: 900 });
    });

    test("the conversation's line says both, once, above the message box, and the header is not Idle", async ({ hubPage: page }) => {
      await gotoHub(page, BASE, { state: 'tasksBackground' });
      const opener = page.getByRole('button', { name: fill(strings['bg.trigger'], { summary: SUMMARY }) });
      const line = page.locator('#hub-main [data-line-slot] [data-activity-line]').filter({ has: opener });
      await expect(line).toBeVisible();
      await expect(line).toContainText(SUMMARY);
      await expect(page.locator('#hub-main [data-activity]').getByText(SUMMARY, { exact: true })).toHaveCount(1);
      const dock = page.locator('[data-say-dock]');
      const box = dock.getByRole('textbox').first(); // reason: the message box is the dock's first text field (a reason field may follow)
      const a = await line.boundingBox();
      const b = await box.boundingBox();
      expect(a && b && a.y + a.height <= b.y + 1, 'the line is above the message box').toBe(true);
      // One line high (its words whole at this width).
      expect((a?.height ?? 0) < 48).toBe(true);
      const head = page.locator('header').filter({ has: page.getByRole('heading', { level: 2, name: 'Chief' }) });
      await expect(head.getByText(SUMMARY)).toBeVisible();
      await expect(head.getByText(strings['status.idle'], { exact: true })).toHaveCount(0);
      await noSideScroll(page);
    });

    test('the panel lists every open task; a title opens the waiting task, whose request is approved in place', async ({ hubPage: page }) => {
      await gotoHub(page, BASE, { state: 'tasksBackground' });
      await page.getByRole('button', { name: fill(strings['bg.trigger'], { summary: SUMMARY }) }).click();
      const panel = page.getByRole('dialog', { name: strings['work.title'] });
      await expect(panel).toBeVisible();
      for (const title of ['Deploy the staging site', 'Fix the failing checkout tests', 'Plan the backup job']) {
        await expect(panel.getByRole('link', { name: fill(strings['work.openOne'], { title }) })).toBeVisible();
      }
      await expect(panel.getByText('bash: ./deploy.sh staging')).toBeVisible();
      await expect(panel.getByRole('button', { name: /^(Allow|Approve|Deny)/ })).toHaveCount(0);
      // In every row, a short title included, the state is under the title and the chevron is level with the title's words.
      for (const [title, state] of [['Deploy the staging site', strings['work.state.waiting']], ['Plan the backup job', strings['work.state.idle']]] as const) {
        const row = panel.getByRole('listitem').filter({ hasText: title });
        const link = row.getByRole('link', { name: fill(strings['work.openOne'], { title }) });
        const words = (await link.boundingBox())!;
        const cue = (await link.locator('svg').boundingBox())!;
        const pill = (await row.getByText(state, { exact: true }).boundingBox())!;
        expect(pill.y, `${title}: the state is under the title`).toBeGreaterThanOrEqual(words.y + words.height - 1);
        expect(Math.abs(cue.y + cue.height / 2 - (words.y + words.height / 2)), `${title}: the chevron is on the title line`).toBeLessThanOrEqual(2);
      }
      // Nothing in the panel runs past its box.
      const over = await panel.evaluate((root) => {
        const edge = root.getBoundingClientRect();
        return [...root.querySelectorAll<HTMLElement>('button, a, li')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.right > edge.right + 1 || r.left < edge.left - 1);
        }).map((el) => (el.textContent ?? '').trim().slice(0, 40));
      });
      expect(over).toEqual([]);
      await panel.getByRole('link', { name: fill(strings['work.openOne'], { title: 'Deploy the staging site' }) }).click();
      const view = page.getByRole('dialog', { name: 'Deploy the staging site' });
      await expect(view).toBeVisible();
      await expect(page).toHaveURL(/wsel=s-wait/);
      const allow = view.getByRole('button', { name: /^Allow once/ });
      await expect(allow).toBeVisible();
      // A press counts only once the button has stood for a moment (kit useStandingPress), so it is brought into view first: on a
      // phone the click itself would scroll to it and press at once.
      await allow.scrollIntoViewIfNeeded();
      // The task's saved progress comes above the card a moment after it opens and moves the button once more, so what counts
      // is a whole second at one place, not a second from now.
      await allow.evaluate((el) => new Promise<void>((done) => {
        let top = NaN;
        let since = 0;
        const look = (at: number): void => {
          const now = el.getBoundingClientRect().top;
          if (now !== top) { top = now; since = at; }
          if (at - since >= 1000) done();
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }));
      await allow.click();
      await expect(view.getByRole('button', { name: /^Allow once/ })).toHaveCount(0);
      await noSideScroll(page);
    });
  });
}

test('hovering the line shows each task at work', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, BASE, { state: 'tasksBackground' });
  const line = page.getByRole('button', { name: fill(strings['bg.trigger'], { summary: SUMMARY }) });
  const tip = page.getByRole('tooltip');
  // A tooltip closes when the thread under it scrolls (the thread settles to its newest message as it loads), so the
  // pointer comes off and back on until the tip stays, as a person would.
  await expect(async () => {
    await page.mouse.move(0, 0);
    await line.hover();
    await expect(tip).toBeVisible({ timeout: 5000 });
  }).toPass();
  await expect(tip).toContainText('Deploy the staging site');
  await expect(tip).toContainText('Fix the failing checkout tests');
  // The idle task is not at work: it is in the panel, not in the tip.
  await expect(tip).not.toContainText('Plan the backup job');
});

test('with nothing at work there is no line', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, BASE, { state: 'tasksDone' });
  await expect(page.locator('[data-say-dock]').getByRole('textbox').first()).toBeVisible(); // reason: proves the dock drew; its first field is the message box
  await expect(page.getByRole('button', { name: /Show open tasks$/ })).toHaveCount(0);
});
