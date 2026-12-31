// Playwright: the coding agents on the shelf: each has its own square mark and one button, and shows no command line, on a
// wide window and on a phone, in both themes. Screenshots are saved for inspection.
import { expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import shelf from './shelf/strings.en.json';

const NAMES = ['Claude Code', 'Codex CLI', 'Gemini CLI', 'OpenCode'];

for (const scheme of ['light', 'dark'] as const) {
  for (const [label, size, touch] of [
    ['1440 mouse', { width: 1440, height: 900 }, false],
    ['390 touch', { width: 390, height: 844 }, true],
  ] as const) {
    test.describe(`${label}, ${scheme}`, () => {
      test.use({ viewport: size, hasTouch: touch, isMobile: touch, colorScheme: scheme });

      test('each agent: its mark, its name, one button, no command line', async ({ page }, info) => {
        await gotoHub(page, '/apps', { theme: scheme });
        const list = page.getByRole('list', { name: shelf.shelf });
        for (const name of NAMES) {
          const tile = list.getByRole('listitem').filter({ hasText: name });
          await tile.scrollIntoViewIfNeeded();
          const box = (await tile.locator('svg, img').first().boundingBox())!; // reason: the logo is the tile's first picture
          expect(box.width, `${name} mark width`).toBeGreaterThanOrEqual(12);
          expect(Math.abs(box.width - box.height), `${name} mark square`).toBeLessThan(1);
          await expect(tile.getByRole('button', { name: new RegExp(`^(Open|Install) ${name}$`) })).toBeVisible();
          expect((await tile.textContent()) ?? '', `${name} shows no command`).not.toMatch(/npm|sudo|install -g|auth login/);
        }
        await noSideScroll(page);
        await page.screenshot({ path: info.outputPath(`agents-${label.replace(' ', '-')}-${scheme}.png`) });
      });
    });
  }
}
