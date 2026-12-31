// Playwright: a TODO's actions in the whole Hub, desktop and phone width. Run confirms that the worker runs
// unattended; a run waiting for approval is approved or denied with one press; a TODO a worker holds says that an agent is
// working on it and offers Cancel run, never Run. Nothing spills sideways at 390.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './auto/todos/Actions.strings.en.json';
import listStrings from './auto/todos/List.strings.en.json';
import kitStrings from '../../kit/strings.en.json';
import { links } from './links';

const rows = (page: Page) => page.getByRole('table', { name: listStrings.title }).locator('tbody tr');
/** A change's outcome line: the kit Outcome is its own live region, a status when done and an alert when it may have
 *  gone through (the StatusLine beside it only says what is going on now). */
const outcomeLine = (page: Page, text: string, role: 'status' | 'alert' = 'status') => page.getByRole(role).filter({ hasText: text });
const outcome = (page: Page, text: string, role: 'status' | 'alert' = 'status') => outcomeLine(page, text, role).getByText(text, { exact: true });

/** The opened TODO's own buttons: beside its title, on a phone behind the title's "More actions". */
async function headActions(page: Page) {
  if ((page.viewportSize()?.width ?? 0) < 768) await page.getByRole('main').getByRole('button', { name: kitStrings['action.more'], exact: true }).click();
}

async function openTodo(page: Page, title: string, tab?: string) {
  await gotoHub(page, `${links.todos}?tab=${tab ?? 'open'}`);
  // The screen loads lazily: a first visit on a busy dev server compiles its chunk first.
  await expect(rows(page).getByText(title, { exact: true })).toBeVisible({ timeout: 20_000 });
  await rows(page).getByText(title, { exact: true }).click();
  await expect(page).toHaveURL(/[?&]sel=/);
}

test('two proposals share one warning and their answers move below on phones', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, `${links.todos}?tab=waiting`);
  const card = rows(page).filter({ hasText: 'Fix rounding of response times' });
  const warning = card.getByText(strings['approve.note'], { exact: true });
  await expect(warning).toBeVisible();
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const agent of ['implementer', 'reviewer']) {
      const title = card.getByText(`Proposed: run as ${agent}`, { exact: true });
      const approve = card.getByRole('button', { name: new RegExp(`^${strings['a.approve']}.*${agent}`) });
      const [note, words, button] = await Promise.all([warning.boundingBox(), title.boundingBox(), approve.boundingBox()]);
      expect(note && words && button && note.y + note.height <= words.y &&
        (width === 1440 ? button.x >= words.x + words.width && button.y < words.y + words.height : button.y >= words.y + words.height)).toBeTruthy();
    }
    await noSideScroll(page);
  }
});

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`${size.width}px`, () => {
    test.beforeEach(async ({ page }) => page.setViewportSize(size));

    test('run asks first, says the worker runs unattended, then reports the start', async ({ page }) => {
      await openTodo(page, 'Answer the support email');
      await headActions(page);
      await page.getByRole('button', { name: strings['a.run'], exact: true }).click();
      const ask = page.getByRole('alertdialog');
      await expect(ask).toContainText(strings['run.effect']);
      await noSideScroll(page);
      await ask.getByRole('button', { name: strings['run.confirm'] }).click();
      await expect(outcome(page, strings['o.done.run'])).toBeVisible();
    });

    test('one run waiting for approval is approved with one press, another denied', async ({ page }) => {
      // A TODO with runs waiting for approval is on Waiting for you (logic.ts: pending_proposals), not Open.
      await openTodo(page, 'Fix rounding of response times', 'waiting');
      // Each answer says which run it is for, so the two are never confused.
      const answer = (word: string, agent: string) => page.getByRole('main').getByRole('button', { name: `${word}: Proposed: run as ${agent}`, exact: true });
      const proposal = (agent: string) => page.getByRole('main').getByText(`Proposed: run as ${agent}`, { exact: true });
      await expect(proposal('implementer')).toBeVisible();
      await expect(proposal('reviewer')).toBeVisible();
      // What a yes starts, and that it costs, stands there before the press; so one press is enough, and no question follows.
      await expect(page.getByRole('main').getByText(strings['approve.note'], { exact: true })).toBeVisible();
      await answer(strings['a.approve'], 'implementer').click();
      await expect(outcome(page, strings['o.done.approve'])).toBeVisible();
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      // the approved one is no longer offered; the other still waits
      await expect(answer(strings['a.approve'], 'implementer')).toHaveCount(0);
      await expect(answer(strings['a.approve'], 'reviewer')).toBeVisible();
      await outcomeLine(page, strings['o.done.approve']).getByRole('button', { name: 'Dismiss' }).click();
      await answer(strings['a.deny'], 'reviewer').click();
      await expect(outcome(page, strings['o.done.deny'])).toBeVisible();
      await expect(answer(strings['a.deny'], 'reviewer')).toHaveCount(0);
      await noSideScroll(page);
      // None waits any more: the row leaves Waiting for you and reads on Open. The list is shown by a hash change, not a
      // reload, so the fixtures keep both decisions (a reload starts them again).
      const checkout = rows(page).filter({ hasText: 'Fix rounding of response times' });
      const list = (tab: string) => page.evaluate((h) => { location.hash = h; }, `#${links.todos}?tab=${tab}`);
      await list('waiting');
      // The TODO that asks a person a question still waits: the Waiting list is drawn, and the checkout row is not on it.
      await expect(rows(page).getByText('Decide the release date', { exact: true })).toBeVisible();
      await expect(checkout).toHaveCount(0);
      await list('open');
      await expect(checkout).toBeVisible();
    });

    test('a TODO a worker holds is claimed, read only, and offers Cancel run; an end naming no run leaves it unsure', async ({ page }) => {
      await openTodo(page, 'Migrate the requests table', 'running');
      await expect(page.getByText(strings.claimed)).toBeVisible();
      await headActions(page);
      await expect(page.getByRole('button', { name: strings['a.cancelRun'], exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: strings['a.run'], exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: strings['a.cancelRun'], exact: true }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: strings['cancel.confirm'] }).click();
      // Its end is not read yet: unknown, so an alert with Check again, never "Run cancelled".
      await expect(outcome(page, strings['o.cancel.answered'], 'alert')).toBeVisible();
      await expect(page.getByText(strings['o.cancel.unnamed'], { exact: false })).toBeVisible();
      await expect(page.getByText(strings['o.done.cancelRun'], { exact: true })).toHaveCount(0);
      await noSideScroll(page);
    });
  });
}
