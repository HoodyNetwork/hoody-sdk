// Playwright, on a phone with touch and on a desktop: Stop is one quiet word at the end of the line that says what runs, in the
// same place while the Bot works and while it waits for the person, in the Bot chat and in the AI chat. Its press area is a
// finger's size though the word looks small, and touches neither Send nor the approval's Allow once and Deny: in the AI chat a
// press stops at once.
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

const BOT = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const CHAT = '/ai/c/s-today?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1';
const FINGER = 44;

const phone = async (browser: Browser, url: string, state?: string) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await gotoHub(page, url, state ? { state } : {});
  return page;
};
/** Where Stop can be pressed, and every other button of the page it touches. */
const press = (stop: Locator) => stop.evaluate((el) => {
  const a = el.getBoundingClientRect();
  // What of a button is there to be pressed: a tall card's last buttons lie past the edge of the box it scrolls in, and that box cuts them off.
  const drawn = (b: HTMLElement) => {
    const { left, right, top, bottom, width } = b.getBoundingClientRect();
    const r = { left, right, top, bottom, width };
    for (let p = b.parentElement; p && p !== document.body; p = p.parentElement) {
      if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) continue;
      const box = p.getBoundingClientRect();
      r.top = Math.max(r.top, box.top);
      r.bottom = Math.min(r.bottom, box.bottom);
    }
    return r;
  };
  const near = [...document.querySelectorAll<HTMLElement>('#hub-main button, #hub-main a[href], #hub-main textarea')].filter((b) => {
    const r = drawn(b);
    return b !== el && r.width > 0 && r.top < r.bottom && r.left < a.right && a.left < r.right && r.top < a.bottom && a.top < r.bottom;
  });
  return { w: Math.round(a.width), h: Math.round(a.height), right: Math.round(a.right), touches: near.map((b) => b.getAttribute('aria-label') ?? b.textContent) };
});
/** How a kit button is drawn: its fill and its frame are the plate's two colours (Button.module.css), never its own background or border. */
const plateOf = (el: Locator) => el.evaluate((b) => { const s = getComputedStyle(b); return [s.getPropertyValue('--plate').trim(), s.getPropertyValue('--plate-line').trim(), s.boxShadow]; });
const lookOf = async (el: Locator) => [...await plateOf(el), await el.evaluate((b) => { const s = getComputedStyle(b); return `${s.opacity} ${s.color}`; })];
const botStop = (page: Page) => page.locator('#hub-main [data-line-slot] [data-activity-line]').getByRole('button', { name: 'Stop Chief', exact: true });
const send = (page: Page) => page.locator('#hub-main').getByRole('button', { name: strings['say.send'], exact: true });

test('the Bot chat on a phone: the same Stop at work and while it waits, a finger wide, clear of every other button', async ({ browser }) => {
  const seen = [];
  for (const state of ['workingNoTasks', 'waitingApprove']) {
    const page = await phone(browser, BOT, state);
    const stop = botStop(page);
    await expect(stop).toBeVisible();
    if (state === 'waitingApprove') await expect(page.getByRole('button', { name: /^Allow once/ })).toBeVisible();
    // Two waiting requests make a tall card: the line under it may lie past the thread's edge.
    await stop.scrollIntoViewIfNeeded();
    const p = await press(stop);
    expect(p.w, `${state}: width`).toBeGreaterThanOrEqual(FINGER);
    expect(p.h, `${state}: height`).toBeGreaterThanOrEqual(FINGER);
    expect(p.touches, `${state}: other buttons under it`).toEqual([]);
    // The word ends where the message box does.
    const ends = await stop.evaluate((el) => {
      const words = document.createRange();
      words.selectNodeContents(el.querySelector('[data-btn-label]') ?? el);
      return words.getBoundingClientRect().right - el.closest('[data-activity-line]')!.getBoundingClientRect().right;
    });
    expect(Math.abs(ends), `${state}: the word's end and the line's`).toBeLessThanOrEqual(1);
    await noSideScroll(page);
    seen.push({ right: p.right, w: p.w, send: await lookOf(send(page)) });
    // A shorter word (Japanese, Chinese) keeps the finger's width.
    await stop.evaluate((el) => { (el.querySelector('[data-btn-label]') ?? el).textContent = '停止'; });
    expect((await press(stop)).w, `${state}: width of a two-letter word`).toBeGreaterThanOrEqual(FINGER);
    // It asks first.
    await stop.tap();
    await expect(page.getByRole('alertdialog')).toContainText(strings['bot.stopTitle'].replace('{{name}}', 'Chief'));
    await page.context().close();
  }
  expect(seen[1], 'the same place, and a Send that cannot be pressed looks the same').toEqual(seen[0]);
});

test('the Bot chat on a desktop: Stop has no frame, and the header has none beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, BOT, { state: 'waitingApprove' });
  await expect(botStop(page)).toBeVisible();
  await expect(page.locator('#hub-main').getByRole('button', { name: strings['bot.stop'], exact: true })).toHaveCount(0);
  await page.mouse.move(2, 2);
  expect(await plateOf(botStop(page))).toEqual(['transparent', 'transparent', 'none']);
});

test('the AI chat on a phone: the same Stop at work and while an approval waits, a finger wide, clear of Send, Allow once and Deny; it asks nothing', async ({ browser }) => {
  const right: number[] = [];
  for (const [url, waits] of [[CHAT.replace('s-today', 's-think'), false], [CHAT, true]] as const) {
    const page = await phone(browser, url);
    if (waits) {
      await expect(page.getByRole('button', { name: /^Allow once/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Deny/ })).toBeVisible();
    }
    const stop = page.locator('#hub-main').getByRole('button', { name: 'Stop reply', exact: true });
    await expect(stop).toHaveCount(1);
    const p = await press(stop);
    expect(p.w, 'width').toBeGreaterThanOrEqual(FINGER);
    expect(p.h, 'height').toBeGreaterThanOrEqual(FINGER);
    expect(p.touches, 'other buttons under it').toEqual([]);
    await noSideScroll(page);
    right.push(p.right);
    if (!waits) {
      await stop.tap();
      // Held, or gone already: read in one look, for it can go between two.
      await expect.poll(() => stop.evaluateAll((all) => all.every((b) => b.getAttribute('aria-disabled') === 'true')), 'the press is taken at once').toBe(true);
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
    }
    await page.context().close();
  }
  expect(right[1], 'the same place in both states').toBe(right[0]);
});
