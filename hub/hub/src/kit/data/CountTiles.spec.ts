// Playwright: CountTiles where it is used, over the Bots list (pages/bots/parts/Team.tsx TeamFilters). Just wide enough for four
// beside each other, the first one's note ("auf 2 Computern") has no room beside its word: the word once broke in its middle
// ("Bot / s"). Now the note goes on a line of its own, all four tiles are as high as that one, and no text comes near a tile's
// edge. In Turkish the last tile's longest word has no room beside the count at 840 and 390 px: it goes below the count, whole,
// and is not cut at its end.
import { expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';

// The second value: at 1024 px the note stands on a line of its own.
for (const [lang, two] of [['de', true], ['en', false], ['tr', true]] as const) {
  test(`the tiles are of one height and no word breaks, from four in a row to two (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    const url = new URL(hubUrl('/bots'));
    url.searchParams.set('lang', lang);
    await page.goto(url.toString());
    const tiles = page.locator('#hub-main dl button:has(bdi)');
    await expect(tiles).toHaveCount(4);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    let one = 0;
    for (const width of [1440, 1100, 1024, 1010, 900, 860, 840, 820, 700, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const seen = await tiles.evaluateAll((all) => {
        const broken: string[] = [];
        const cut: string[] = [];
        let gap = Infinity;
        for (const tile of all) {
          const box = tile.getBoundingClientRect();
          for (const part of tile.querySelectorAll('bdi')) {
            const text = part.firstChild as Text;
            if (part.getClientRects().length === 0) continue;
            for (const word of text.data.matchAll(/[\p{L}\p{N}]+/gu)) {
              const r = document.createRange();
              r.setStart(text, word.index);
              r.setEnd(text, word.index + word[0].length);
              const lines = [...r.getClientRects()];
              if (new Set(lines.map((l) => Math.round(l.top))).size > 1) broken.push(word[0]);
              // The button's label hides what reaches past it: a word may stand clear of the tile's edge and still lose its end.
              for (let el: Element = part; el !== tile; el = el.parentElement!) {
                const clip = el.getBoundingClientRect();
                if (getComputedStyle(el).overflowX !== 'visible' && lines.some((l) => l.left < clip.left - 1 || l.right > clip.right + 1)) cut.push(word[0]);
              }
              for (const l of lines) gap = Math.min(gap, l.top - box.top, box.bottom - l.bottom, l.left - box.left, box.right - l.right);
            }
          }
        }
        const rows = new Map<number, Set<number>>();
        for (const tile of all) {
          const box = tile.getBoundingClientRect();
          const top = Math.round(box.top);
          rows.set(top, (rows.get(top) ?? new Set()).add(Math.round(box.height)));
        }
        const first = [...all[0]!.querySelectorAll('bdi')].filter((e) => e.getClientRects().length > 0).map((e) => e.getBoundingClientRect());
        return { broken, cut, near: gap < 6, high: Math.round(all[0]!.getBoundingClientRect().height), uneven: [...rows.values()].some((heights) => heights.size > 1), rows: rows.size, noteBelow: first.length === 3 && first[2]!.top >= first[1]!.bottom - 1 };
      });
      expect({ width, ...seen }).toMatchObject({ width, broken: [], cut: [], near: false, uneven: false });
      if (width === 1024) expect(seen).toMatchObject({ rows: 1, noteBelow: two });
      // One line is as high as the buttons in the page's head, on a wide page and wherever one line is enough: only a second line
      // makes the tiles grow.
      if (width === 1440) {
        one = seen.high;
        expect(one).toBe(await page.locator('#hub-main header button').last().evaluate((e) => Math.round(e.getBoundingClientRect().height)));
      }
      if (width === 1024 && !two) expect(seen.high).toBe(one);
      if (width === 1024 && two) expect(seen.high).toBeGreaterThan(one);
    }
  });
}
