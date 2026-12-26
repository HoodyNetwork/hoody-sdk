// Playwright: on a phone the Guide's section strip sticks over the cards that scroll under it, and covers them: its
// ground is opaque from end to end. Only the list on it scrolls and fades out at its two ends; a mask on the strip itself
// faded the ground too, and the card's edge showed through. Read from the drawn pixels: in the strip's first and last
// columns nothing but the ground's own colour is drawn beside the words, whatever lies under it.
import { expect, test } from '@playwright/test';
import { gotoHub, hubUrl, noSideScroll } from '@app/e2e';

for (const theme of ['light', 'dark'] as const) {
  test(`the section strip hides what scrolls under it, up to both ends (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoHub(page, '/guide', { theme });
    const strip = page.locator('nav[class*="index"]');
    await expect(strip).toBeVisible();
    // Into the middle of the page: the strip is stuck, scrolled away from its start, and a card lies under it.
    await page.evaluate(() => { const m = document.getElementById('hub-main')!; m.scrollTop = 2 * m.clientHeight; });
    await expect.poll(() => strip.evaluate((n) => n.firstElementChild!.scrollLeft)).toBeGreaterThan(0);
    // The current section's word is whole inside the strip, clear of both fades.
    await expect.poll(() => strip.evaluate((n) => {
      const r = n.getBoundingClientRect();
      const w = n.querySelector('[aria-current="location"]')!.getBoundingClientRect();
      return w.left >= r.left + 12 && w.right <= r.right - 28;
    })).toBe(true);
    const under = await strip.evaluate((n) => {
      const r = n.getBoundingClientRect();
      return [...document.querySelectorAll('[class*="content"] > section')].some((e) => {
        const b = e.getBoundingClientRect();
        return b.top < r.top && b.bottom > r.bottom;
      });
    });
    expect(under, 'a card lies under the strip').toBe(true);

    const at = await strip.evaluate((n) => {
      const s = getComputedStyle(n);
      const list = n.firstElementChild!;
      return { mask: s.maskImage, words: getComputedStyle(list).maskImage, ground: s.backgroundColor, wide: list.scrollWidth > list.clientWidth };
    });
    expect(at.mask).toBe('none');
    expect(at.words).toContain('linear-gradient');
    expect(at.ground).toMatch(/^rgb\(/); // opaque
    expect(at.wide).toBe(true);

    // The two outermost pixel columns of the strip, where a fade is at its strongest: the ground's colour only.
    const png = (await strip.screenshot()).toString('base64');
    const ends = await page.evaluate(async ([data, ground]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const want = ground!.match(/\d+/g)!.map(Number);
      // How far a column's worst pixel is from the ground.
      const off = (x: number) => {
        const d = g.getImageData(x, 0, 1, c.height).data;
        let worst = 0;
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(d[i + k]! - want[k]!));
        return worst;
      };
      return [off(0), off(c.width - 1)];
    }, [png, at.ground]);
    for (const e of ends) expect(e).toBeLessThanOrEqual(12); // a word cut at the very end may still tint its column a little
    await noSideScroll(page);
  });
}

// The fade says that more words follow. Where none follow, at the strip's start and once it is scrolled to its end, the
// outermost word is whole and clear of it: the fade is 28 px at the end the reading goes to and 12 px at the other.
for (const lang of ['en', 'ar'] as const) {
  test(`the first and the last word of the strip stand clear of the fade (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const url = new URL(hubUrl('/guide'));
    url.searchParams.set('lang', lang);
    await page.goto(url.href);
    await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    const list = page.locator('nav[class*="index"] > :first-child');
    await expect(list).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    /** The words' own box (not their link's) against the list's: the room left of and right of the word. */
    const room = (which: 'first' | 'last') => list.evaluate((el, w) => {
      const links = el.querySelectorAll('a');
      const link = links[w === 'first' ? 0 : links.length - 1]!;
      const r = document.createRange();
      r.selectNodeContents(link);
      const [word, box] = [r.getBoundingClientRect(), el.getBoundingClientRect()];
      const [left, right] = [word.left - box.left, box.right - word.right];
      return getComputedStyle(el).direction === 'rtl' ? { start: right, end: left } : { start: left, end: right };
    }, which);
    expect(await list.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    // The wide end of the fade lies where the reading goes to.
    const fade = await list.evaluate((el) => getComputedStyle(el).maskImage);
    const [left, right] = lang === 'ar' ? [28, 12] : [12, 28];
    expect(fade).toMatch(new RegExp(`^linear-gradient\\(to right, .* ${left}px, .* calc\\(100% - ${right}px\\), .* 100%\\)$`));
    // Scrolled to one end and to the other: far past it, the browser stops at the end.
    const to = (end: 'start' | 'end') => list.evaluate((el, e) => {
      const forward = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
      el.scrollLeft = (e === 'end' ? 1 : -1) * forward * 99_999;
    }, end);
    await to('start');
    expect(Math.round((await room('first')).start)).toBeGreaterThanOrEqual(12);
    await to('end');
    expect(Math.round((await room('last')).end)).toBeGreaterThanOrEqual(28);
  });
}
