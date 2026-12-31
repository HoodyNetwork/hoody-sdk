// Playwright: the Details panel's Status (a link row and a two-fact Facts list) and the Work tab
// (a Section head, the task rows with Message at their end, in the row's menu on a phone) draw whole from 320 to 1350 wide:
// nothing runs past its box or is cut, no side scroll, Message is reachable and opens the message form.
import { expect, type Locator } from '@playwright/test';
import { gotoHub, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

const BASE = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

/** Text lines and controls in `box` that run past its left or right edge. The Bot's line of places slides sideways where it is longer
 *  than the page: what is in it can be reached, so there only the line itself has to stay inside. */
async function pastEdge(box: Locator): Promise<string[]> {
  return box.evaluate((root) => {
    const edge = root.getBoundingClientRect();
    const out: string[] = [];
    const row = root.querySelector('[role="tablist"]')?.parentElement ?? null;
    const slides = row !== null && /auto|scroll/.test(getComputedStyle(row).overflowX);
    if (slides && (row.getBoundingClientRect().right > edge.right + 1 || row.getBoundingClientRect().left < edge.left - 1)) out.push('the line of places');
    for (const el of root.querySelectorAll<HTMLElement>('button, a, dt, dd, h2, h3, p, th, td')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || (slides && row.contains(el))) continue;
      if (r.right > edge.right + 1 || r.left < edge.left - 1) out.push(`${el.tagName} ${(el.textContent ?? '').trim().slice(0, 40)}`);
    }
    return out;
  });
}

for (const width of [320, 390, 768, 1024, 1350]) {
  test.describe(`Details and Work at ${width}px`, () => {
    test.beforeEach(async ({ hubPage }) => {
      await hubPage.setViewportSize({ width, height: 900 });
    });

    test('Details: Status shows the link, when it was last active and its identifier, not the state or the computer again', async ({ hubPage: page }) => {
      await gotoHub(page, `${BASE}&details=1`, { state: 'working' });
      // A side panel where the page has room for it, else a drawer (a dialog).
      const panel = page.getByRole('complementary', { name: strings['rail.details'] }).or(page.getByRole('dialog', { name: strings['rail.details'] }));
      await expect(panel.getByRole('heading', { name: strings['rail.status'], exact: true })).toBeVisible();
      for (const k of ['rail.link', 'rail.lastActive', 'rail.id'] as const) await expect(panel.getByText(strings[k], { exact: true })).toBeVisible();
      await expect(panel.getByText('State', { exact: true })).toHaveCount(0);
      await expect(panel.getByText('Computer', { exact: true })).toHaveCount(0);
      // The page says both, at this width too: the state in the header, the computer there or at the end of the line of places.
      const head = page.getByRole('heading', { level: 2, name: 'Chief' }).locator('xpath=ancestor::header[1]');
      await expect(head.getByText(strings['status.working'], { exact: true })).toBeVisible();
      const places = page.getByRole('navigation', { name: strings['place.runsOn'].replace('{{computer}}', 'atlas') });
      await expect(head.or(places).getByText('atlas', { exact: true }).filter({ visible: true }).first()).toBeVisible(); // reason: a wide page says it in both places; either is enough
      expect(await pastEdge(panel)).toEqual([]);
      await noSideScroll(page);
    });

    test('Work: the section head, the table and Message on the task row', async ({ hubPage: page }) => {
      // The sample this Bot's address belongs to: without a name the Hub opens with its whole sample world, where Chief has another one.
      await gotoHub(page, `${BASE}&tab=work&wview=list`, { state: 'many' });
      // The head says how many are open, and the tasks start right under it.
      await expect(page.getByRole('region', { name: new RegExp(`^${strings['work.title']} · \\d+$`) })).toBeVisible();
      const row = page.getByRole('row').filter({ hasText: 'Read deploy log' });
      await expect(row).toBeVisible();
      // Message is the row's inline action; on a phone the row's menu holds it, so no lone button stands under each task.
      const message = row.getByRole('button', { name: new RegExp(`^${strings['task.message']}`) });
      const inMenu = page.getByRole('menuitem', { name: new RegExp(`^${strings['task.message']}`) });
      if (width < 600) {
        await expect(message).toHaveCount(0);
        await row.getByRole('button', { name: /Row actions|More/ }).click();
        await expect(inMenu).toHaveCount(1);
        await inMenu.click();
        await expect(page.getByRole('dialog').getByRole('textbox')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      } else {
        await expect(message).toHaveCount(1);
        await expect(message).toBeVisible();
        await message.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        // The same row's menu holds the other actions and not a second Message.
        await row.getByRole('button', { name: /Row actions|More/ }).click();
        await expect(inMenu).toHaveCount(0);
        await page.keyboard.press('Escape');
      }
      expect(await pastEdge(page.locator('main'))).toEqual([]);
      await noSideScroll(page);
    });
  });
}
