// Playwright: a theme's tallest top bar (FRAME_TOKENS 'topbar-h' max, 80 px) in the shell, written as the shell writes a
// resolved frame (frameCss on the document element: nothing below 600, where the phone's 48 px holds). At 390, 1024 and
// 1440 the top bar is the height it should be, every control in it is inside it and on screen, none overlaps another,
// the page starts under it, and the phone bar's More stays reachable at 390 (a pointer at its centre hits it).
import { expect, test } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import { FRAME_TOKENS, frameCss, resolveFrame, topbarFor } from './frame';

const MAX = FRAME_TOKENS['topbar-h'].max;

for (const width of [390, 1024, 1440]) {
  test(`a ${MAX} px theme top bar at ${width}: drawn at its height, nothing in it clipped or overlapping`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(hubUrl('/home'));
    await page.locator('#hub-main').waitFor();
    const frame = resolveFrame({ 'topbar-h': MAX });
    const css = frameCss(frame, width);
    await page.evaluate((props) => {
      for (const [k, v] of Object.entries(props)) document.documentElement.style.setProperty(k, v);
    }, css);
    const want = topbarFor(frame, width);
    const header = page.locator('[data-hub-shell] > header');
    await expect.poll(async () => Math.round((await header.boundingBox())?.height ?? 0), { timeout: 10_000 }).toBe(want);
    const facts = await page.evaluate(() => {
      const bar = document.querySelector('[data-hub-shell] > header')!.getBoundingClientRect();
      const main = document.getElementById('hub-main')!.getBoundingClientRect();
      const ctl = [...document.querySelectorAll<HTMLElement>('[data-hub-shell] > header :is(button, a, [role=button], input)')]
        .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
        .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? el.tagName, r: el.getBoundingClientRect() }));
      const outside = ctl.filter(({ r }) => r.top < bar.top - 0.5 || r.bottom > bar.bottom + 0.5 || r.left < -0.5 || r.right > innerWidth + 0.5).map((c) => c.name);
      const overlaps: string[] = [];
      for (let i = 0; i < ctl.length; i++)
        for (let j = i + 1; j < ctl.length; j++) {
          const a = ctl[i]!.r, b = ctl[j]!.r;
          const inside = (x: DOMRect, y: DOMRect) => x.left >= y.left && x.right <= y.right && x.top >= y.top && x.bottom <= y.bottom;
          if (inside(a, b) || inside(b, a)) continue; // a control nested in another (a split button's parts)
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) overlaps.push(`${ctl[i]!.name} / ${ctl[j]!.name}`);
        }
      return { count: ctl.length, outside, overlaps, mainTop: main.top, barBottom: bar.bottom };
    });
    expect(facts.count, 'the top bar holds controls').toBeGreaterThan(0);
    expect(facts.outside, 'controls outside the top bar or the window').toEqual([]);
    expect(facts.overlaps, 'controls overlapping each other').toEqual([]);
    expect(facts.mainTop, 'the page starts under the top bar').toBeGreaterThanOrEqual(facts.barBottom - 0.5);
    await noSideScroll(page);
    if (width < 600) {
      const more = page.locator('[data-hub-tabbar]').getByRole('button').last();
      await expect(more).toBeVisible();
      const hit = await more.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!at && (at === el || el.contains(at));
      });
      expect(hit, "the phone bar's last button is reachable").toBe(true);
    }
  });
}
