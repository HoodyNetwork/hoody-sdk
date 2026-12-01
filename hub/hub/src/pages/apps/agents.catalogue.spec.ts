// Playwright: Launch an app > Coding agents in Programs' picker drawer: one picker row per agent (its radio), its own
// mark beside its name, its maker on the row and no command lines and no Open of its own (the drawer's Open app opens the
// pick), on a wide mouse window and on a phone, in both themes. Screenshots are saved for inspection.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

const NAMES = ['Claude Code', 'Codex CLI', 'Gemini CLI', 'OpenCode'];
const ABOUT = [strings['agents.about.claude'], strings['agents.about.codex'], strings['agents.about.gemini'], strings['agents.about.opencode']];

async function agents(page: Page, theme: 'light' | 'dark') {
  await gotoHub(page, '/programs?tab=apps&launch=1', { theme });
  // the Hub draws the theme asked for (its root's colour scheme), not only the browser's preference
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toContain(theme);
  const dialog = page.getByRole('dialog', { name: strings['launch.title'] });
  const table = dialog.getByRole('table', { name: strings['agents.tab'] });
  await table.scrollIntoViewIfNeeded();
  // The agents' rows: each a picker row with its radio (a header row has none).
  const rows = table.getByRole('row').filter({ has: page.getByRole('radio') });
  await expect(rows).toHaveCount(NAMES.length);
  return { dialog, table, rows };
}

for (const scheme of ['light', 'dark'] as const) {
  for (const [label, size, touch] of [
    ['1440 mouse', { width: 1440, height: 900 }, false],
    ['390 touch', { width: 390, height: 844 }, true],
  ] as const) {
    test.describe(`${label}, ${scheme}`, () => {
      test.use({ viewport: size, hasTouch: touch, isMobile: touch, colorScheme: scheme });

      test('each agent is a picker row: its own mark, its name and maker, no Open of its own and no command line', async ({ page }, info) => {
        const { dialog, table, rows } = await agents(page, scheme);
        for (let i = 0; i < NAMES.length; i++) {
          const row = rows.nth(i);
          await row.scrollIntoViewIfNeeded();
          await expect(row).toContainText(NAMES[i]!);
          const mark = row.locator('svg').first();
          await expect(mark).toBeVisible();
          const box = (await mark.boundingBox())!;
          // the mark is square, beside the name (to its inline start)
          expect(box.width, `${NAMES[i]} mark width`).toBeGreaterThanOrEqual(12);
          expect(Math.abs(box.width - box.height), `${NAMES[i]} mark square`).toBeLessThan(1);
          // The name's own text (the mark and the name share one cell): where its first letter is drawn.
          const nameX = await row.evaluate((r, n) => {
            const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
            for (let t = w.nextNode(); t; t = w.nextNode()) {
              const at = (t.textContent ?? '').indexOf(n);
              if (at < 0) continue;
              const range = document.createRange();
              range.setStart(t, at);
              range.setEnd(t, at + n.length);
              return range.getBoundingClientRect().left;
            }
            return -1;
          }, NAMES[i]!);
          expect(nameX, `${NAMES[i]} name drawn`).toBeGreaterThan(0);
          expect(box.x + box.width, `${NAMES[i]} mark before the name`).toBeLessThanOrEqual(nameX + 0.5);
          // the mark is drawn in the text colour, never transparent
          expect(await mark.evaluate((el) => getComputedStyle(el).fill)).not.toMatch(/none|rgba\(0, 0, 0, 0\)/);
          await expect(row.getByText(ABOUT[i]!, { exact: true })).toBeVisible();
          // a press picks the row (its radio); the drawer's one primary opens it
          await expect(row.getByRole('radio')).toBeVisible();
          await expect(row.getByRole('button', { name: strings['act.open'], exact: true })).toHaveCount(0);
          const text = (await row.textContent()) ?? '';
          expect(text, `${NAMES[i]} shows no command`).not.toMatch(/npm|sudo|install -g|auth login/);
          await expect(row.locator('pre, code')).toHaveCount(0);
        }
        await expect(dialog.getByRole('button', { name: strings['pick.open'] })).toBeVisible();
        // no sideways page scroll (the page scrolls in #hub-main)
        await noSideScroll(page);
        await table.scrollIntoViewIfNeeded();
        await page.screenshot({ path: info.outputPath(`agents-${label.replace(' ', '-')}-${scheme}.png`) });
      });
    });
  }
}
