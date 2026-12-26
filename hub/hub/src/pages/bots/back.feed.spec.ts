// Playwright: a Bot the Feed opened, on phones and on a wide screen. "Back to the Feed" is on screen beside a long approval, and it
// covers neither the tab strip under it nor the first line of the command (the card's own rules: approve.phone.spec.ts).
import { expect, test } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import kit from '@kit/strings.en.json';
import strings from './strings.en.json';

const BOT = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&from=feed&feed=card-7';

for (const size of [[390, 664], [360, 640], [412, 780], [1350, 900]] as const) {
  test(`${size.join('x')}: the way back, the tabs and the command are on screen together`, async ({ page }) => {
    // /feed itself says whether this Hub serves the Feed (no menu names it); without it a Bot has no way back to it
    // (back.feed.test.tsx).
    await page.setViewportSize({ width: size[0], height: size[1] });
    await page.goto(hubUrl('/feed'));
    const missing = page.getByText(kit['page.notFound.title'], { exact: true });
    await expect(missing.or(page.locator('[data-hub-title]')).first()).toBeAttached();
    test.skip(await missing.count() > 0, 'this Hub serves no Feed page');
    await page.goto(hubUrl(BOT, { state: 'waitingApproveLong' }));
    const card = page.locator('#hub-main [data-card-end] [data-ask-gate]');
    await expect(card.locator('button[aria-keyshortcuts="Y"]')).toBeEnabled();
    await page.waitForTimeout(900);
    const back = page.getByRole('link', { name: strings['bot.backToFeed'] });
    await expect(back).toBeInViewport({ ratio: 1 });
    const seen = await page.evaluate(() => {
      const on = (el: Element | null | undefined, x: number, y: number) => {
        const at = document.elementFromPoint(x, y);
        return !!el && !!at && (el === at || el.contains(at));
      };
      const middle = (el: Element | null | undefined) => {
        const r = el?.getBoundingClientRect();
        return !!r && on(el, r.left + r.width / 2, r.top + r.height / 2);
      };
      const main = document.querySelector('#hub-main')!;
      const first = main.querySelector('[data-card-end] [data-ask-gate] pre');
      const lines = first?.getBoundingClientRect();
      return {
        back: middle(main.querySelector('a[href*="/feed"]')),
        tab: middle(main.querySelector('[role="tab"][aria-selected="true"]')),
        command: !!lines && on(first, lines.left + 24, lines.top + 14),
      };
    });
    expect(seen).toEqual({ back: true, tab: true, command: true });
    await noSideScroll(page);
  });
}
