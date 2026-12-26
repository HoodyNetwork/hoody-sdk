// Playwright: at 1350 px the Bot's header is two rows, the name with its state and the meta line,
// with the actions beside them (a third row would push the actions under the meta when Stop and Bot settings are long). Measured
// on a running Bot, a paused one, the Link tab of a Bot with no link, the Work tab and two Bots needing a fix, in both
// reading directions.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

/** The header's rows: the distinct lines of the name and each meta item (centres 8 px apart count as one), and whether the
 *  actions start beside them (above the bottom of the name and meta) rather than on a row of their own. */
const rows = (page: Page) =>
  page.evaluate(() => {
    const h = Array.from(document.querySelectorAll('#hub-main header')).find((e) => e.querySelector('h2')?.textContent?.trim() === 'Chief')!;
    // The facts stand in one box of the meta line.
    const line = h.querySelector('h2')!.parentElement!.nextElementSibling;
    const meta = line?.children.length === 1 ? line.firstElementChild : line;
    const acts = h.lastElementChild!;
    const parts = [h.querySelector('h2')!, ...(meta ? Array.from(meta.children) : [])];
    const tops = parts.map((p) => p.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => r.top + r.height / 2).sort((a, b) => a - b);
    const lines: number[] = [];
    for (const t of tops) if (!lines.length || t - lines[lines.length - 1]! > 8) lines.push(t);
    const titles = h.querySelector('h2')!.parentElement!.parentElement!.getBoundingClientRect();
    const a = acts.getBoundingClientRect();
    return { lines: lines.length, metaKids: meta?.children.length ?? 0, beside: a.top < titles.bottom - 1 };
  });

for (const [name, state, extra] of [
  ['a running Bot', 'working', ''],
  ['a paused Bot', 'paused', ''],
  ['the Link tab of a Bot with no link', 'noLink', '&tab=link'],
  ['the Work tab', 'working', '&tab=work'],
] as const) {
  for (const dir of ['ltr', 'rtl'] as const) {
    test(`the header is two rows at 1350 px: ${name} (${dir})`, async ({ page }) => {
      await page.setViewportSize({ width: 1350, height: 900 });
      await gotoHub(page, `${URL}${extra}`, { state });
      if (dir === 'rtl') await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
      await expect(page.getByRole('heading', { level: 2, name: 'Chief' })).toBeVisible();
      await page.waitForTimeout(300);
      const r = await rows(page);
      expect(r.metaKids, 'the meta line holds the computer, the model and Allow everything, none folded away').toBeGreaterThanOrEqual(3);
      expect(r.lines, 'the name\'s line and one meta line').toBeLessThanOrEqual(2);
      expect(r.beside, 'the actions beside them, not on a row of their own').toBe(true);
    });
  }
}

// A running Bot that needs a fix: Stop and Fix are the actions that matter then, so Bot settings and the
// Details toggle stand as icons beside the Bot's ⋯ (in words they left the meta short of room).
// Stop, Fix, the two icons, More and the list toggle fit beside the name and the meta line in the 722 px header with the list beside it,
// and with it folded away. The reason beside the name lets the button say only "Fix".
for (const [name, state, quiet] of [
  ['a chat app with no owner (Fix in Chat apps)', 'chatAppAttention', ['Bot settings', 'Details']],
  // Fix opens the settings itself: no second button for them.
  ['a model whose provider needs a key (Fix in settings)', 'needsKey', ['Details']],
] as const) {
  for (const dir of ['ltr', 'rtl'] as const) {
    test(`a running Bot needing a fix at 1350 px: ${name} (${dir})`, async ({ page }) => {
      await page.setViewportSize({ width: 1350, height: 900 });
      for (const extra of ['', '&list=0']) {
        await gotoHub(page, `${URL}${extra}`, { state });
        if (dir === 'rtl') await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
        await expect(page.getByRole('heading', { level: 2, name: 'Chief' })).toBeVisible();
        await expect(page.getByRole('button', { name: /^Fix in / })).toHaveText(/^Fix$/);
        await page.waitForTimeout(300);
        const r = await rows(page);
        const where = extra ? 'list folded away' : 'list beside';
        expect(r.lines, `${where}: the name's line and one meta line`).toBe(2);
        expect(r.beside, `${where}: the actions beside them, not on a row of their own`).toBe(true);
        const head = page.getByRole('heading', { level: 2, name: 'Chief' }).locator('xpath=ancestor::header[1]');
        // They stay on the header on every tab, here as icons right before the ⋯: named, with no words drawn.
        const icons = head.getByRole('button', { name: /^(Bot settings|Details)$/ });
        await expect(icons, `${where}: ${quiet.join(' and ')} as icons on the header`).toHaveCount(quiet.length);
        for (const label of quiet) await expect(head.getByRole('button', { name: label, exact: true })).toHaveText('');
      }
      await page.getByRole('heading', { level: 2, name: 'Chief' }).locator('xpath=ancestor::header[1]').getByRole('button', { name: 'Details' }).click();
      // Beside the thread, or over it where the page has no room for a third column.
      await expect(page.getByRole('complementary', { name: 'Details' }).or(page.getByRole('dialog', { name: 'Details' }))).toBeVisible();
    });
  }
}
